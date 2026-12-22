import { INestApplication } from "@nestjs/common";
import { AgentRunStatus, type Menu, type Store } from "@ssurak/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AgentMaintenanceService } from "src/agent/agent-maintenance.service";
import { PrismaService } from "src/prisma/prisma.service";
import { menuSeeds, suffixed } from "../../../db/prisma/data/menus";
import { demoClosureSeeds } from "../../../db/prisma/data/businessHours";
import { demoStoreSeed } from "../../../db/prisma/data/stores";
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

  // 개발 DB에 시드된 데모 매장이 있으면 그 매장을 실제로 초기화한다(매일 04:00 크론과 같은 결과)
  it("데모 매장의 품절과 휴무를 시드대로 되돌리고, 다른 매장은 건드리지 않는다", async () => {
    // CI DB에는 시드가 없으므로 데모 매장과 시드 메뉴 하나를 없을 때만 만든다
    const seed = menuSeeds[0]!;
    const demo: Store =
      (await prisma.store.findUnique({
        where: { publicId: demoStoreSeed.publicId },
      })) ??
      (await prisma.store.create({
        data: { ...demoStoreSeed, ownerId: owner.owner.id },
      }));
    const demoMenu: Menu =
      (await prisma.menu.findUnique({
        where: { publicId: suffixed(seed.publicId, 0) },
      })) ??
      (await prisma.menu.create({
        data: {
          publicId: suffixed(seed.publicId, 0),
          name: seed.name,
          price: seed.price,
          isAvailable: seed.isAvailable,
          category: {
            create: { storeId: demo.id, name: `e2e-${seed.category}` },
          },
        },
      }));
    const otherCategory = await prisma.category.create({
      data: { storeId: owner.stores[0].id, name: "디저트" },
    });
    const otherMenu = await prisma.menu.create({
      data: {
        categoryId: otherCategory.id,
        name: "크로플",
        price: 5000,
        isAvailable: false,
      },
    });

    await prisma.menu.update({
      where: { id: demoMenu.id },
      data: { isAvailable: !seed.isAvailable },
    });
    const year = new Date().toLocaleString("en-CA", {
      timeZone: demoStoreSeed.timezone,
      year: "numeric",
    });
    // 방문자가 만든 휴무: 시드에 없는 날짜, 다른 해의 시드 월·일, 사유를 바꾼 올해 시드 휴무
    const visitorClosure = await prisma.storeClosure.create({
      data: { storeId: demo.id, date: "2099-01-02", reason: "방문자 휴무" },
    });
    const otherYearClosure = await prisma.storeClosure.create({
      data: { storeId: demo.id, date: "2099-12-25", reason: "방문자 휴무" },
    });
    await prisma.storeClosure.upsert({
      where: { storeId_date: { storeId: demo.id, date: `${year}-12-31` } },
      update: { reason: "방문자 휴무", openMinute: null, closeMinute: null },
      create: {
        storeId: demo.id,
        date: `${year}-12-31`,
        reason: "방문자 휴무",
      },
    });
    const otherClosure = await prisma.storeClosure.create({
      data: { storeId: owner.stores[0].id, date: "2099-01-02" },
    });

    expect(await service.resetDemoStore()).toBe(true);

    expect(
      (await prisma.menu.findUniqueOrThrow({ where: { id: demoMenu.id } }))
        .isAvailable
    ).toBe(seed.isAvailable);
    expect(
      (await prisma.menu.findUniqueOrThrow({ where: { id: otherMenu.id } }))
        .isAvailable
    ).toBe(false);
    const demoClosures = await prisma.storeClosure.findMany({
      where: { storeId: demo.id },
      select: { date: true, reason: true, openMinute: true, closeMinute: true },
      orderBy: { date: "asc" },
    });
    expect(demoClosures).toEqual(
      demoClosureSeeds.map((closure) => ({
        date: `${year}-${closure.monthDay}`,
        reason: closure.reason,
        openMinute: closure.openMinute ?? null,
        closeMinute: closure.closeMinute ?? null,
      }))
    );
    expect(
      await prisma.storeClosure.count({
        where: { id: { in: [visitorClosure.id, otherYearClosure.id] } },
      })
    ).toBe(0);
    expect(
      await prisma.storeClosure.count({ where: { id: otherClosure.id } })
    ).toBe(1);
  });
});
