import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "src/prisma/prisma.service";
// 시드 데이터는 @ssurak/db 진입점이 내보내지 않아 상대 경로로 읽는다(번들에 함께 들어간다)
import { demoClosureSeeds } from "../../../db/prisma/data/businessHours";
import { menuSeeds, suffixed } from "../../../db/prisma/data/menus";
import { demoStoreSeed } from "../../../db/prisma/data/stores";

/** 점주의 요청 문장을 담은 실행 기록의 보관 기간(docs/AGENT_DESIGN.md) */
export const AGENT_RUN_RETENTION_DAYS = 30;

// 두 작업 모두 같은 결과로 수렴하는 삭제·갱신이라 여러 인스턴스가 겹쳐 돌아도 안전해 락을 두지 않는다.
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

  /**
   * 데모 매장(README에 공개된 계정)의 시드 메뉴 판매 여부와 휴무를 시드대로 되돌린다.
   * 방문자가 도우미로 바꾼 값이 다음 방문자에게 남지 않게 한다. 데모 매장이 없는 환경에서는 아무것도 하지 않는다.
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM, { timeZone: "Asia/Seoul" })
  async resetDemoStore(): Promise<boolean> {
    try {
      const store = await this.prismaService.store.findUnique({
        where: { publicId: demoStoreSeed.publicId },
        select: { id: true },
      });
      if (!store) return false;

      const seededMenus = (isAvailable: boolean) =>
        menuSeeds
          .filter((menu) => menu.isAvailable === isAvailable)
          .map((menu) => suffixed(menu.publicId, 0));
      // 시드는 실행한 해의 휴무만 만든다. 다른 해의 같은 월·일 휴무도 방문자가 만든 것으로 본다
      const year = new Intl.DateTimeFormat("en-CA", {
        timeZone: demoStoreSeed.timezone,
        year: "numeric",
      }).format(new Date());
      const seededClosures = demoClosureSeeds.map((closure) => ({
        date: `${year}-${closure.monthDay}`,
        reason: closure.reason,
        openMinute: closure.openMinute ?? null,
        closeMinute: closure.closeMinute ?? null,
      }));

      await this.prismaService.$transaction([
        ...[true, false].map((isAvailable) =>
          this.prismaService.menu.updateMany({
            where: {
              category: { storeId: store.id },
              publicId: { in: seededMenus(isAvailable) },
              isAvailable: !isAvailable,
            },
            data: { isAvailable },
          })
        ),
        this.prismaService.storeClosure.deleteMany({
          where: {
            storeId: store.id,
            date: { notIn: seededClosures.map(({ date }) => date) },
          },
        }),
        ...seededClosures.map(({ date, ...closure }) =>
          this.prismaService.storeClosure.upsert({
            where: { storeId_date: { storeId: store.id, date } },
            update: closure,
            create: { storeId: store.id, date, ...closure },
          })
        ),
      ]);
      return true;
    } catch (error) {
      this.logger.error("데모 매장 초기화가 실패했습니다.", error);
      return false;
    }
  }
}
