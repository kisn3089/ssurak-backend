import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AgentRunStatus,
  type AgentApplyResult,
  type AgentApplyResults,
  type Owner,
} from "@ssurak/db";
import { agentProposalSchema } from "@ssurak/schema";
import {
  exceptionContentsIs,
  type ExceptionContentKeys,
} from "src/common/constants/exceptionContents";
import { GlobalExceptionFilter } from "src/common/filters/exception.filter";
import { PrismaService } from "src/prisma/prisma.service";
import { BusinessHoursService } from "src/stores/business-hours/business-hours.service";
import { MenuService } from "src/stores/menu/menu.service";

type AppliedRun = {
  runId: string;
  status: typeof AgentRunStatus.APPLIED;
  appliedAt: Date;
  results: AgentApplyResults | null;
};

const agentException = (
  key: ExceptionContentKeys,
  status: HttpStatus
): HttpException => new HttpException(exceptionContentsIs(key), status);

/**
 * 점주가 승인한 변경안을 적용한다. 모델은 호출하지 않으며, 적용하는 값은
 * 클라이언트 본문이 아니라 AgentRun.proposal뿐이다.
 *
 * 항목마다 콘솔이 쓰는 기존 API(메뉴 수정·휴무 등록)의 서비스를 그대로 호출한다.
 * 검증도 그 API가 한다. 항목끼리 묶는 트랜잭션은 없어서 일부만 성공할 수 있고,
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

    // 선점. 동시에 두 번 눌러도 한 요청만 1건을 얻는다.
    const claimed = await this.prismaService.agentRun.updateMany({
      where: {
        ...scope,
        status: AgentRunStatus.PROPOSED,
        expiresAt: { gt: now },
      },
      data: { status: AgentRunStatus.APPLIED, appliedAt: now },
    });

    if (claimed.count === 0) {
      const current = await this.prismaService.agentRun.findFirst({
        where: scope,
        select: { status: true, appliedAt: true, results: true },
      });
      if (current?.status === AgentRunStatus.APPLIED && current.appliedAt) {
        return {
          runId,
          status: AgentRunStatus.APPLIED,
          appliedAt: current.appliedAt,
          results: current.results,
        };
      }
      if (current?.status === AgentRunStatus.PROPOSED) {
        throw agentException("AGENT_PROPOSAL_EXPIRED", HttpStatus.CONFLICT);
      }
      throw agentException("AGENT_PROPOSAL_NOT_FOUND", HttpStatus.NOT_FOUND);
    }

    const run = await this.prismaService.agentRun.findFirstOrThrow({
      where: scope,
      select: { proposal: true },
    });
    const proposal = agentProposalSchema.parse(run.proposal);

    const results: AgentApplyResults = [];
    for (const menu of proposal.menus) {
      results.push(
        await this.attempt(
          { kind: "menu", target: menu.menuId, label: menu.name },
          "PATCH",
          `/stores/${storeId}/menus/${menu.menuId}`,
          () =>
            this.menuService.partialUpdateMenu(client, storeId, menu.menuId, {
              isAvailable: menu.to,
            })
        )
      );
    }
    for (const closure of proposal.closures) {
      results.push(
        await this.attempt(
          { kind: "closure", target: closure.date, label: closure.date },
          "POST",
          `/stores/${storeId}/closures`,
          () =>
            this.businessHoursService.createClosure(client, storeId, {
              date: closure.date,
              reason: closure.reason,
            })
        )
      );
    }

    await this.prismaService.agentRun.updateMany({
      where: scope,
      data: { results },
    });

    return { runId, status: AgentRunStatus.APPLIED, appliedAt: now, results };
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
