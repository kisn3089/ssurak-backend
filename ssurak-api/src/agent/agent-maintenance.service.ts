import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "src/prisma/prisma.service";

/** 점주의 요청 문장을 담은 실행 기록의 보관 기간(docs/AGENT_DESIGN.md) */
export const AGENT_RUN_RETENTION_DAYS = 30;

// 같은 결과로 수렴하는 삭제라 여러 인스턴스가 겹쳐 돌아도 안전해 락을 두지 않는다.
@Injectable()
export class AgentMaintenanceService {
  private readonly logger = new Logger(AgentMaintenanceService.name);

  constructor(private readonly prismaService: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_5AM, { timeZone: "Asia/Seoul" })
  async purgeExpiredRuns(now = new Date()): Promise<number | null> {
    try {
      const cutoff = new Date(
        now.getTime() - AGENT_RUN_RETENTION_DAYS * 24 * 60 * 60 * 1000
      );
      const { count } = await this.prismaService.agentRun.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
      if (count) {
        this.logger.log(
          `${AGENT_RUN_RETENTION_DAYS}일 지난 실행 기록 ${count}건 삭제`
        );
      }
      return count;
    } catch (error) {
      this.logger.error("실행 기록 삭제가 실패했습니다.", error);
      return null;
    }
  }
}
