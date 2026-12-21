import { INestApplication } from "@nestjs/common";
import { accessTokenResponseSchema } from "@ssurak/schema";
import { AgentRunStatus, type AgentProposal, type Menu } from "@ssurak/db";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { getBusinessDate, shiftBusinessDate } from "src/common/business-hours";
import { PrismaService } from "src/prisma/prisma.service";
import { createTestApp } from "test/helpers/create-test-app";
import {
  cleanupOwner,
  seedOwnerWithStores,
  SeededOwner,
} from "test/helpers/seed-owner";

// AppModule의 ConfigModule.forRoot는 import 시점에 환경변수를 읽으므로 import보다 먼저 넣는다.
vi.hoisted(() => {
  process.env.AGENT_ENABLED = "true";
});

const TEN_MINUTES = 10 * 60 * 1000;

describe("Agent apply API (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: SeededOwner;
  let outsider: SeededOwner;
  let token: string;
  let outsiderToken: string;
  let storeId: string;
  let croffle: Menu;
  let tiramisu: Menu;
  let tomorrow: string;

  const api = () => request(app.getHttpServer());
  const signIn = async (seeded: SeededOwner) =>
    accessTokenResponseSchema.parse(
      (
        await api()
          .post("/auth/v1/owner/signin")
          .send({ email: seeded.email, password: seeded.password })
          .expect(201)
      ).body
    ).accessToken;
  const applyPath = (runId: string, store = storeId) =>
    `/agent/v1/stores/${store}/runs/${runId}/apply`;
  const apply = (runId: string, bearer = token, store = storeId) =>
    api()
      .post(applyPath(runId, store))
      .set("Authorization", `Bearer ${bearer}`);

  /** 메시지 API 없이 변경안을 직접 만든다. 기본은 크로플 품절 + 내일 휴무. */
  const createRun = async (
    overrides: {
      proposal?: AgentProposal;
      expiresAt?: Date;
      status?: AgentRunStatus;
    } = {}
  ) =>
    prisma.agentRun.create({
      data: {
        threadId: "thread-e2e",
        ownerId: owner.owner.id,
        storeId: owner.stores[0].id,
        status: overrides.status ?? AgentRunStatus.PROPOSED,
        message: "크로플 품절, 내일 휴무",
        steps: [],
        model: "test",
        expiresAt: overrides.expiresAt ?? new Date(Date.now() + TEN_MINUTES),
        proposal: overrides.proposal ?? {
          menus: [
            {
              menuId: croffle.publicId,
              name: croffle.name,
              categoryName: "디저트",
              from: true,
              to: false,
              activeOrderCount: 0,
            },
          ],
          closures: [{ date: tomorrow, reason: "재료 소진" }],
          skipped: [],
        },
      },
    });

  const isAvailable = async (menu: Menu) =>
    (await prisma.menu.findUniqueOrThrow({ where: { id: menu.id } }))
      .isAvailable;
  const closureCount = () =>
    prisma.storeClosure.count({ where: { storeId: owner.stores[0].id } });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    [owner, outsider] = await Promise.all([
      seedOwnerWithStores(prisma, 1),
      seedOwnerWithStores(prisma, 1),
    ]);
    storeId = owner.stores[0].publicId;
    const category = await prisma.category.create({
      data: { storeId: owner.stores[0].id, name: "디저트" },
    });
    [croffle, tiramisu] = await Promise.all(
      ["플레인 크로플", "티라미수"].map((name) =>
        prisma.menu.create({
          data: { categoryId: category.id, name, price: 5000 },
        })
      )
    );
    tomorrow = shiftBusinessDate(
      getBusinessDate(new Date(), owner.stores[0]),
      1
    );
    [token, outsiderToken] = await Promise.all([
      signIn(owner),
      signIn(outsider),
    ]);
  });

  afterEach(async () => {
    await prisma.agentRun.deleteMany({ where: { ownerId: owner.owner.id } });
    await prisma.storeClosure.deleteMany({
      where: { storeId: owner.stores[0].id },
    });
    await prisma.menu.updateMany({
      where: { id: { in: [croffle.id, tiramisu.id] } },
      data: { isAvailable: true, deletedAt: null },
    });
  });

  afterAll(async () => {
    await Promise.all([
      cleanupOwner(prisma, owner.owner.id),
      cleanupOwner(prisma, outsider.owner.id),
    ]);
    await app.close();
  });

  it("품절과 휴무를 함께 저장하고 APPLIED로 바꾼다", async () => {
    const run = await createRun();

    const response = await apply(run.publicId).expect(200);

    expect(response.body).toMatchObject({
      runId: run.publicId,
      status: "APPLIED",
    });
    expect(await isAvailable(croffle)).toBe(false);
    expect(await isAvailable(tiramisu)).toBe(true);
    expect(await closureCount()).toBe(1);
  });

  it("동시에 두 번 적용해도 한 번만 저장하고 같은 결과를 돌려준다", async () => {
    const run = await createRun();

    const [first, second] = await Promise.all([
      apply(run.publicId),
      apply(run.publicId),
    ]);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(first.body.appliedAt).toBe(second.body.appliedAt);
    expect(await closureCount()).toBe(1);
  });

  it("휴무 등록이 실패하면 품절 변경도 되돌린다", async () => {
    await prisma.storeClosure.create({
      data: { storeId: owner.stores[0].id, date: tomorrow },
    });
    const run = await createRun();

    const response = await apply(run.publicId).expect(409);

    expect(response.body.code).toBe("AGENT_PROPOSAL_STALE");
    expect(await isAvailable(croffle)).toBe(true);
    const after = await prisma.agentRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(after.status).toBe(AgentRunStatus.PROPOSED);
  });

  it("제안 이후 메뉴 상태가 바뀌었으면 STALE", async () => {
    const run = await createRun();
    await prisma.menu.update({
      where: { id: croffle.id },
      data: { isAvailable: false },
    });

    const response = await apply(run.publicId).expect(409);

    expect(response.body.code).toBe("AGENT_PROPOSAL_STALE");
    expect(await closureCount()).toBe(0);
  });

  it("삭제된 메뉴는 바꾸지 않고 STALE", async () => {
    const run = await createRun();
    await prisma.menu.update({
      where: { id: croffle.id },
      data: { deletedAt: new Date() },
    });

    const response = await apply(run.publicId).expect(409);

    expect(response.body.code).toBe("AGENT_PROPOSAL_STALE");
    expect(await isAvailable(croffle)).toBe(true);
  });

  it("지난 날짜의 휴무는 STALE", async () => {
    const run = await createRun({
      proposal: {
        menus: [],
        closures: [{ date: "2000-01-01", reason: null }],
        skipped: [],
      },
    });

    const response = await apply(run.publicId).expect(409);

    expect(response.body.code).toBe("AGENT_PROPOSAL_STALE");
  });

  it("판매 재개(to: true)도 적용한다", async () => {
    await prisma.menu.update({
      where: { id: tiramisu.id },
      data: { isAvailable: false },
    });
    const run = await createRun({
      proposal: {
        menus: [
          {
            menuId: tiramisu.publicId,
            name: tiramisu.name,
            categoryName: "디저트",
            from: false,
            to: true,
            activeOrderCount: 0,
          },
        ],
        closures: [],
        skipped: [],
      },
    });

    await apply(run.publicId).expect(200);

    expect(await isAvailable(tiramisu)).toBe(true);
  });

  it("다른 매장의 메뉴가 들어 있으면 바꾸지 않고 STALE", async () => {
    const category = await prisma.category.create({
      data: { storeId: outsider.stores[0].id, name: "디저트" },
    });
    const foreign = await prisma.menu.create({
      data: { categoryId: category.id, name: "남의 메뉴", price: 1000 },
    });
    const run = await createRun({
      proposal: {
        menus: [
          {
            menuId: foreign.publicId,
            name: foreign.name,
            categoryName: "디저트",
            from: true,
            to: false,
            activeOrderCount: 0,
          },
        ],
        closures: [],
        skipped: [],
      },
    });

    const response = await apply(run.publicId).expect(409);

    expect(response.body.code).toBe("AGENT_PROPOSAL_STALE");
    expect(await isAvailable(foreign)).toBe(true);
  });

  it("10분이 지난 변경안은 EXPIRED", async () => {
    const run = await createRun({ expiresAt: new Date(Date.now() - 1000) });

    const response = await apply(run.publicId).expect(409);

    expect(response.body.code).toBe("AGENT_PROPOSAL_EXPIRED");
    expect(await isAvailable(croffle)).toBe(true);
  });

  it("변경안이 없는 실행(ANSWERED)은 404", async () => {
    const run = await createRun({ status: AgentRunStatus.ANSWERED });

    const response = await apply(run.publicId).expect(404);

    expect(response.body.code).toBe("AGENT_PROPOSAL_NOT_FOUND");
  });

  it("다른 점주는 자기 매장 주소로도 이 변경안을 적용할 수 없다", async () => {
    const run = await createRun();

    await apply(run.publicId, outsiderToken).expect(403);
    await apply(
      run.publicId,
      outsiderToken,
      outsider.stores[0].publicId
    ).expect(404);

    expect(await isAvailable(croffle)).toBe(true);
  });
});
