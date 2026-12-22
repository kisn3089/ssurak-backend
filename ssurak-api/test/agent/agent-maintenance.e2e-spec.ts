import { INestApplication } from "@nestjs/common";
import { AgentRunStatus } from "@ssurak/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AgentMaintenanceService } from "src/agent/agent-maintenance.service";
import { PrismaService } from "src/prisma/prisma.service";
import { createTestApp } from "test/helpers/create-test-app";
import {
  cleanupOwner,
  seedOwnerWithStores,
  SeededOwner,
} from "test/helpers/seed-owner";

const DAY = 24 * 60 * 60 * 1000;

describe("AgentMaintenanceService (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let service: AgentMaintenanceService;
  let owner: SeededOwner;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    service = app.get(AgentMaintenanceService);
    owner = await seedOwnerWithStores(prisma, 1);
  });

  afterAll(async () => {
    await cleanupOwner(prisma, owner.owner.id);
    await app.close();
  });

  it("30일 지난 실행 기록만 지운다", async () => {
    // 공용 개발 DB의 실제 기록을 지우지 않게 아주 과거를 "지금"으로 둔다
    const now = new Date("2000-03-01T00:00:00Z");
    const run = (createdAt: Date) =>
      prisma.agentRun.create({
        data: {
          threadId: "thread-purge",
          ownerId: owner.owner.id,
          storeId: owner.stores[0].id,
          status: AgentRunStatus.ANSWERED,
          message: "지금 품절인 메뉴 뭐야?",
          steps: [],
          model: "test",
          createdAt,
        },
      });
    const [old, recent] = await Promise.all([
      run(new Date(now.getTime() - 31 * DAY)),
      run(new Date(now.getTime() - 29 * DAY)),
    ]);

    expect(await service.purgeExpiredRuns(now)).toBe(1);

    const left = await prisma.agentRun.findMany({
      where: { id: { in: [old.id, recent.id] } },
      select: { id: true },
    });
    expect(left).toEqual([{ id: recent.id }]);
  });
});
