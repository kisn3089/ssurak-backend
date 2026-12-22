import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AgentRunStatus,
  type AgentApplyResult,
  type AgentApplyResults,
  type AgentProposal,
  type Owner,
} from "@ssurak/db";
import {
  agentProposalSchema,
  createClosurePayloadSchema,
  storeIdAndMenuIdParamsSchema,
  updateMenuPayloadSchema,
} from "@ssurak/schema";
import {
  exceptionContentsIs,
  type ExceptionContentKeys,
} from "src/common/constants/exceptionContents";
import { GlobalExceptionFilter } from "src/common/filters/exception.filter";
import { PrismaService } from "src/prisma/prisma.service";
import { BusinessHoursService } from "src/stores/business-hours/business-hours.service";
import { MenuService } from "src/stores/menu/menu.service";
import { parseWithSchema } from "src/utils/guards/zod-validation.guard";

type AppliedRun = {
  runId: string;
  status: typeof AgentRunStatus.APPLIED;
  appliedAt: Date;
  results: AgentApplyResults | null;
  complete: boolean;
};

const agentException = (
  key: ExceptionContentKeys,
  status: HttpStatus
): HttpException => new HttpException(exceptionContentsIs(key), status);

/**
 * 점주가 승인한 변경안을 적용한다. 모델은 호출하지 않으며, 적용하는 값은
 * 클라이언트 본문이 아니라 AgentRun.proposal뿐이다.
 *
 * 항목마다 콘솔이 쓰는 기존 API(메뉴 수정·휴무 등록)와 같은 검증(@Validate 스키마)을 거쳐
 * 그 API의 서비스를 그대로 호출한다. 항목끼리 묶는 트랜잭션은 없어서 일부만 성공할 수 있고,
 * 항목별 성공·실패를 results에 남긴다.
 */
@Injectable()
export class AgentApplyService {
  private readonly enabled: boolean;
  private readonly errors = new GlobalExceptionFilter();

  constructor(
    private readonly prismaService: PrismaService,
    private readonly menuService: MenuService,
    private readonly businessHoursService: BusinessHoursService,
    configService: ConfigService
  ) {
    this.enabled = configService.get<boolean>("AGENT_ENABLED", false);
  }

  async apply(
    client: Owner,
    storeId: string,
    runId: string
  ): Promise<AppliedRun> {
    if (!this.enabled) {
      throw agentException("AGENT_DISABLED", HttpStatus.SERVICE_UNAVAILABLE);
    }

    const store = await this.prismaService.store.findFirstOrThrow({
      where: { publicId: storeId, ownerId: client.id },
      select: { id: true },
    });
    const scope = { publicId: runId, ownerId: client.id, storeId: store.id };
    const now = new Date();

    // 선점하기 전에 변경안을 읽고 파싱한다. 선점 뒤에 실패하면 APPLIED로 굳어 다시 적용할 수 없다.
    const pending = await this.prismaService.agentRun.findFirst({
      where: { ...scope, status: AgentRunStatus.PROPOSED },
      select: { proposal: true },
    });
    const proposal = pending?.proposal
      ? agentProposalSchema.parse(pending.proposal)
      : null;

    // 선점. 동시에 두 번 눌러도 한 요청만 1건을 얻는다.
    const claimed = proposal
      ? await this.prismaService.agentRun.updateMany({
          where: {
            ...scope,
            status: AgentRunStatus.PROPOSED,
            expiresAt: { gt: now },
          },
          data: { status: AgentRunStatus.APPLIED, appliedAt: now, results: [] },
        })
      : { count: 0 };

    if (!proposal || claimed.count === 0) {
      const current = await this.prismaService.agentRun.findFirst({
        where: scope,
        select: {
          status: true,
          appliedAt: true,
          results: true,
          proposal: true,
        },
      });
      if (current?.status === AgentRunStatus.APPLIED && current.appliedAt) {
        return {
          runId,
          status: AgentRunStatus.APPLIED,
          appliedAt: current.appliedAt,
          results: current.results,
          // 먼저 온 요청이 아직 적용 중이거나 중단됐으면 항목 수가 모자란다
          complete:
            (current.results?.length ?? 0) === itemCount(current.proposal),
        };
      }
      if (current?.status === AgentRunStatus.PROPOSED) {
        throw agentException("AGENT_PROPOSAL_EXPIRED", HttpStatus.CONFLICT);
      }
      throw agentException("AGENT_PROPOSAL_NOT_FOUND", HttpStatus.NOT_FOUND);
    }

    const results: AgentApplyResults = [];
    // 항목마다 결과를 바로 남긴다. 중간에 멈춰도 그때까지 무엇이 반영됐는지 알 수 있다.
    const record = async (result: AgentApplyResult) => {
      results.push(result);
      await this.prismaService.agentRun.updateMany({
        where: scope,
        data: { results },
      });
    };

    // 컨트롤러의 @Validate와 같은 스키마로 먼저 검증하고, 검증된 값만 서비스에 넘긴다.
    for (const menu of proposal.menus) {
      await record(
        await this.attempt(
          { kind: "menu", target: menu.menuId, label: menu.name },
          "PATCH",
          `/stores/${storeId}/menus/${menu.menuId}`,
          async () => {
            const params = parseWithSchema(
              storeIdAndMenuIdParamsSchema,
              { storeId, menuId: menu.menuId },
              "ZOD_PARAMS_FAILED"
            );
            const body = parseWithSchema(
              updateMenuPayloadSchema,
              { isAvailable: menu.to },
              "ZOD_PAYLOAD_FAILED"
            );
            // 기존 메뉴 수정 API는 삭제된 메뉴도 바꾸므로, 반영 직전에 다시 조회해 삭제됐으면 건너뛴다.
            // shortcut: 조회와 수정 사이에 삭제되면 못 막는다. 수정 API가 deletedAt을 보게 되면 이 조회를 뺀다.
            const current = await this.menuService.getMenuUnique(
              client,
              params.storeId,
              params.menuId
            );
            if (current.deletedAt) {
              throw agentException("AGENT_MENU_DELETED", HttpStatus.CONFLICT);
            }
            return this.menuService.partialUpdateMenu(
              client,
              params.storeId,
              params.menuId,
              body
            );
          }
        )
      );
    }
    for (const closure of proposal.closures) {
      await record(
        await this.attempt(
          { kind: "closure", target: closure.date, label: closure.date },
          "POST",
          `/stores/${storeId}/closures`,
          () =>
            this.businessHoursService.createClosure(
              client,
              storeId,
              parseWithSchema(
                createClosurePayloadSchema,
                { date: closure.date, reason: closure.reason },
                "ZOD_PAYLOAD_FAILED"
              )
            )
        )
      );
    }

    return {
      runId,
      status: AgentRunStatus.APPLIED,
      appliedAt: now,
      results,
      complete: true,
    };
  }

  /** 기존 API 하나를 호출하고, 실패하면 콘솔이 받을 것과 같은 code·message로 기록한다. */
  private async attempt(
    item: Pick<AgentApplyResult, "kind" | "target" | "label">,
    method: string,
    path: string,
    call: () => Promise<unknown>
  ): Promise<AgentApplyResult> {
    try {
      await call();
      return { ...item, ok: true, code: null, message: null };
    } catch (error) {
      const { code, message } = this.errors.describe(error, path, method);
      // 필터가 만드는 message는 항상 한 문장이지만 타입은 class-validator 형식(string[])도 허용한다
      const text = Array.isArray(message) ? message[0] : message;
      return { ...item, ok: false, code: code ?? null, message: text ?? null };
    }
  }
}

const itemCount = (proposal: AgentProposal | null): number =>
  proposal ? proposal.menus.length + proposal.closures.length : 0;
