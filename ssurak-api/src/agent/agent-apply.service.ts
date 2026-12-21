import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AgentRunStatus, type Owner } from "@ssurak/db";
import { agentProposalSchema } from "@ssurak/schema";
import { getBusinessDate } from "src/common/business-hours";
import {
  exceptionContentsIs,
  type ExceptionContentKeys,
} from "src/common/constants/exceptionContents";
import { PrismaService } from "src/prisma/prisma.service";
import { BusinessHoursService } from "src/stores/business-hours/business-hours.service";
import { MenuService } from "src/stores/menu/menu.service";

type AppliedRun = {
  runId: string;
  status: typeof AgentRunStatus.APPLIED;
  appliedAt: Date;
};

/** 메뉴 50개 갱신 + 휴무 5건이 들어가는 트랜잭션의 여유 */
const APPLY_TX_TIMEOUT_MS = 10_000;

const agentException = (
  key: ExceptionContentKeys,
  status: HttpStatus
): HttpException => new HttpException(exceptionContentsIs(key), status);

const stale = () => agentException("AGENT_PROPOSAL_STALE", HttpStatus.CONFLICT);

/**
 * 점주가 승인한 변경안을 저장한다. 모델은 호출하지 않으며, 저장하는 값은
 * 클라이언트 본문이 아니라 AgentRun.proposal뿐이다.
 */
@Injectable()
export class AgentApplyService {
  private readonly enabled: boolean;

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
      select: { id: true, timezone: true, businessDayCutoff: true },
    });
    const scope = { publicId: runId, ownerId: client.id, storeId: store.id };
    const now = new Date();

    const applied = await this.prismaService.$transaction(
      async (tx) => {
        // 선점. 동시에 두 번 눌러도 행 잠금 때문에 한 요청만 1건을 얻는다.
        const claimed = await tx.agentRun.updateMany({
          where: {
            ...scope,
            status: AgentRunStatus.PROPOSED,
            expiresAt: { gt: now },
          },
          data: { status: AgentRunStatus.APPLIED, appliedAt: now },
        });
        if (claimed.count === 0) return false;

        const run = await tx.agentRun.findUniqueOrThrow({
          where: { publicId: runId },
          select: { proposal: true },
        });
        const proposal = agentProposalSchema.parse(run.proposal);

        for (const isAvailable of [false, true]) {
          const menuIds = proposal.menus
            .filter((menu) => menu.to === isAvailable)
            .map((menu) => menu.menuId);
          const count = await this.menuService.setAvailabilityInTx(
            tx,
            store.id,
            menuIds,
            isAvailable
          );
          if (count !== menuIds.length) throw stale();
        }

        // 제안 뒤 영업일이 넘어갔으면 지난 날짜를 휴무로 만들지 않는다.
        const today = getBusinessDate(now, store);
        for (const closure of proposal.closures) {
          if (closure.date < today) throw stale();
          try {
            await this.businessHoursService.createClosure(
              client,
              storeId,
              { date: closure.date, reason: closure.reason },
              tx
            );
          } catch (error) {
            if (isClosureConflict(error)) throw stale();
            throw error;
          }
        }

        return true;
      },
      { timeout: APPLY_TX_TIMEOUT_MS }
    );

    if (applied) {
      return { runId, status: AgentRunStatus.APPLIED, appliedAt: now };
    }

    // 트랜잭션 밖에서 다시 읽는다. 안에서 읽으면 MySQL 기본 격리 수준(REPEATABLE READ)이
    // 동시 요청이 커밋하기 전의 스냅샷(PROPOSED)을 돌려줄 수 있다.
    const current = await this.prismaService.agentRun.findFirst({
      where: scope,
      select: { status: true, appliedAt: true },
    });

    if (current?.status === AgentRunStatus.APPLIED && current.appliedAt) {
      return {
        runId,
        status: AgentRunStatus.APPLIED,
        appliedAt: current.appliedAt,
      };
    }
    if (current?.status === AgentRunStatus.PROPOSED) {
      throw agentException("AGENT_PROPOSAL_EXPIRED", HttpStatus.CONFLICT);
    }
    throw agentException("AGENT_PROPOSAL_NOT_FOUND", HttpStatus.NOT_FOUND);
  }
}

function isClosureConflict(error: unknown): boolean {
  if (!(error instanceof HttpException)) return false;
  const body = error.getResponse();
  return (
    typeof body === "object" &&
    "code" in body &&
    body.code === exceptionContentsIs("CLOSURE_ALREADY_EXISTS").code
  );
}
