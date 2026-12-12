import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { adminSeeds } from "./data/admins";
import { demoOwnerSeed, testOwnerSeed } from "./data/owners";
import { demoStoreSeed, testStoreSeed } from "./data/stores";
import { categorySeeds } from "./data/categories";
import { menuSeeds, suffixed, toOptionGroupSeedInput } from "./data/menus";
import { demoTableSeeds, testTableSeeds } from "./data/tables";
import { tableSessionSeeds } from "./data/sessions";
import { orderSeeds, orderItemSeeds, orderSeqOf } from "./data/orders";
import {
  demoBusinessHourSeeds,
  demoClosureSeeds,
  testBusinessHourSeeds,
} from "./data/businessHours";

const prisma = new PrismaClient();

// 관리자/점주 공통 비밀번호
const COMMON_PASSWORD = "qwer1234!";

// 주문 스냅샷 URL 조립용. API의 CDN_BASE_URL과 같은 값을 쓰되,
// 시드가 env 없이도 돌아가도록 폴백을 둔다(값이 틀려도 이미지만 안 보인다).
const SEED_CDN_BASE_URL = (
  process.env.CDN_BASE_URL ?? "https://cdn.example.invalid"
).replace(/\/$/, "");

/**
 * CDN에서 thumbnail·hero가 모두 200인 키만 돌려준다.
 * 메뉴 이미지는 키 아래 두 파일을 같이 쓰므로 하나라도 없으면 깨진 것으로 본다.
 */
async function findAvailableImageKeys(keys: string[]): Promise<Set<string>> {
  const unique = [...new Set(keys)];
  const results = await Promise.all(
    unique.map(async (key) => {
      const ok = await Promise.all(
        ["thumbnail.webp", "hero.webp"].map((file) =>
          fetch(`${SEED_CDN_BASE_URL}/${key}/${file}`, { method: "HEAD" })
            .then((res) => res.ok)
            .catch(() => false)
        )
      );
      return [key, ok.every(Boolean)] as const;
    })
  );

  const missing = results.filter(([, ok]) => !ok).map(([key]) => key);
  if (missing.length > 0) {
    console.warn(
      `⚠️  ${SEED_CDN_BASE_URL} 에 없는 시드 이미지 ${missing.length}개는 메뉴에 붙이지 않습니다.\n` +
        "   dev 버킷에서 이 환경 버킷으로 복사한 뒤, 해당 메뉴의 imageKey를 채우세요:\n" +
        missing.map((key) => `   - ${key}`).join("\n")
    );
  }
  return new Set(results.filter(([, ok]) => ok).map(([key]) => key));
}

async function encryptPassword(value: string): Promise<string> {
  return await bcrypt.hash(value, 10);
}

/**
 * 영업일 키 "YYYY-MM-DD".
 * API의 getBusinessDate와 같은 규칙이지만, 시드는 @ssurak/db만 의존하므로
 * ssurak-api의 유틸을 import하지 않고 같은 계산을 여기서 한다.
 */
function businessDateOf(
  at: Date,
  timezone: string,
  cutoffMinute: number
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);

  const valueOf = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  const minuteOfDay = valueOf("hour") * 60 + valueOf("minute");
  const shifted = new Date(
    Date.UTC(
      valueOf("year"),
      valueOf("month") - 1,
      valueOf("day") + (minuteOfDay >= cutoffMinute ? 0 : -1)
    )
  );

  return shifted.toISOString().slice(0, 10);
}

async function main() {
  console.log("🌱 Starting database seeding...");
  // ==================== Admin 데이터 ====================
  console.log("📝 Creating admins...");
  const adminPassword = await encryptPassword(COMMON_PASSWORD);
  for (const admin of adminSeeds) {
    await prisma.admin.upsert({
      where: { email: admin.email },
      update: {}, // 이미 있으면 변경하지 않음
      create: {
        email: admin.email,
        password: adminPassword,
        name: admin.name,
        role: admin.role,
        isActive: true,
      },
    });
  }
  console.log(
    "✅ Admins created:",
    adminSeeds.map((a) => a.email)
  );

  // ==================== Owner 데이터 ====================
  console.log("📝 Creating owners...");
  const demoOwner = await prisma.owner.upsert({
    where: { email: demoOwnerSeed.email },
    update: {},
    create: {
      email: demoOwnerSeed.email,
      password: await encryptPassword(demoOwnerSeed.password),
      name: demoOwnerSeed.name,
      phone: demoOwnerSeed.phone,
      businessNumber: demoOwnerSeed.businessNumber,
    },
  });
  const ownerTest = await prisma.owner.upsert({
    where: { email: testOwnerSeed.email },
    update: {},
    create: {
      email: testOwnerSeed.email,
      password: await encryptPassword(testOwnerSeed.password),
      name: testOwnerSeed.name,
      phone: testOwnerSeed.phone,
      businessNumber: testOwnerSeed.businessNumber,
    },
  });
  console.log("✅ Owners created:", {
    demoOwner: demoOwner.email,
    ownerTest: ownerTest.email,
  });

  // ==================== Store 데이터 ====================
  console.log("📝 Creating stores...");
  const demoStore = await prisma.store.upsert({
    where: { publicId: demoStoreSeed.publicId },
    update: {},
    create: { ...demoStoreSeed, ownerId: demoOwner.id },
  });
  const testStore = await prisma.store.upsert({
    where: { publicId: testStoreSeed.publicId },
    update: {},
    create: { ...testStoreSeed, ownerId: ownerTest.id },
  });
  console.log("✅ Stores created:", {
    demoStore: demoStore.name,
    testStore: testStore.name,
  });

  // ==================== 영업시간·휴무일 데이터 ====================
  console.log("📝 Creating business hours...");
  for (const [store, hourSeeds] of [
    [demoStore, demoBusinessHourSeeds],
    [testStore, testBusinessHourSeeds],
  ] as const) {
    for (const hour of hourSeeds) {
      await prisma.storeBusinessHour.upsert({
        where: {
          storeId_dayOfWeek: { storeId: store.id, dayOfWeek: hour.dayOfWeek },
        },
        update: {},
        create: {
          storeId: store.id,
          dayOfWeek: hour.dayOfWeek,
          isClosed: hour.isClosed,
          openMinute: hour.openMinute,
          closeMinute: hour.closeMinute,
          breakStartMinute: hour.breakStartMinute ?? null,
          breakEndMinute: hour.breakEndMinute ?? null,
        },
      });
    }
  }

  // 휴무일은 시드 실행 연도에 붙인다 — 해가 바뀌면 다음 실행이 새 연도로 하나 더 만든다.
  const seedYear = new Date().getFullYear();
  for (const closure of demoClosureSeeds) {
    const date = `${seedYear}-${closure.monthDay}`;
    await prisma.storeClosure.upsert({
      where: { storeId_date: { storeId: demoStore.id, date } },
      update: {},
      create: {
        storeId: demoStore.id,
        date,
        reason: closure.reason,
        openMinute: closure.openMinute ?? null,
        closeMinute: closure.closeMinute ?? null,
      },
    });
  }
  console.log("✅ Business hours created");

  // ==================== Category 데이터 ====================
  console.log("📝 Creating categories...");
  for (const store of [demoStore, testStore]) {
    for (const def of categorySeeds) {
      await prisma.category.upsert({
        where: { storeId_name: { storeId: store.id, name: def.name } },
        update: { sortOrder: def.sortOrder },
        create: {
          storeId: store.id,
          name: def.name,
          sortOrder: def.sortOrder,
        },
      });
    }
  }
  console.log("✅ Categories created");

  // ==================== Menu 데이터 ====================
  console.log("📝 Creating menus...");
  // 카테고리를 매장별로 조회해 이름→id 맵 구성
  const categoryMapByStore = new Map<bigint, Map<string, bigint>>();
  for (const store of [demoStore, testStore]) {
    const cats = await prisma.category.findMany({
      where: { storeId: store.id },
    });
    categoryMapByStore.set(store.id, new Map(cats.map((c) => [c.name, c.id])));
  }

  // createMany는 중첩 쓰기를 못 하므로 메뉴마다 upsert한다.
  // update 쪽에서 옵션을 통째로 갈아끼우므로 재시드하면 옵션 정의도 함께 갱신된다.
  //
  // imageKey만은 update에서 제외한다. 픽스처의 키는 특정 환경 버킷의 객체 주소라
  // 재시드가 콘솔에서 교체한 이미지를 하드코딩 값으로 되돌려버리고, 그 키의 객체가
  // 그 환경 버킷에 없으면 API는 200을 주는데 브라우저에서만 이미지가 깨진다.
  // 최초 생성 시에만 샘플 이미지를 붙이고, 이후 운영 중 교체분은 그대로 둔다.
  //
  // 픽스처 키가 이 환경 버킷에 실제로 있는지 CDN에 물어보고, 없는 키는 붙이지 않는다.
  // 깨진 이미지 대신 "이미지 없음"으로 두고, 빠진 키를 로그로 남겨 버킷에 복사하게 한다.
  const availableImageKeys = await findAvailableImageKeys(
    menuSeeds.flatMap((m) => (m.imageKey ? [m.imageKey] : []))
  );
  for (const [index, store] of [demoStore, testStore].entries()) {
    for (const { category, options, imageKey, ...menu } of menuSeeds) {
      const publicId = suffixed(menu.publicId, index);
      const categoryId = categoryMapByStore.get(store.id)!.get(category)!;
      const optionCreate = toOptionGroupSeedInput(options, index);

      await prisma.menu.upsert({
        where: { publicId },
        update: {
          ...menu,
          publicId,
          categoryId,
          options: { deleteMany: {}, create: optionCreate },
        },
        create: {
          ...menu,
          imageKey:
            imageKey && availableImageKeys.has(imageKey) ? imageKey : null,
          publicId,
          categoryId,
          options: { create: optionCreate },
        },
      });
    }
  }
  console.log("✅ Menus created");

  // ==================== Table 데이터 ====================
  console.log("📝 Creating tables...");
  // demoStore / testStore는 서로 다른 더미 값의 테이블을 갖는다.
  await prisma.table.createMany({
    data: demoTableSeeds.map((t) => ({ ...t, storeId: demoStore.id })),
    skipDuplicates: true,
  });
  await prisma.table.createMany({
    data: testTableSeeds.map((t) => ({ ...t, storeId: testStore.id })),
    skipDuplicates: true,
  });
  console.log("✅ Tables created");

  // session·order 시나리오는 testStore(owner@test.com)에만 적용한다.
  // testStore 테이블/메뉴를 자연키(테이블 번호·메뉴명)로 조회할 수 있게 맵 구성
  const testTables = await prisma.table.findMany({
    where: { storeId: testStore.id },
  });
  const tableByNumber = new Map(testTables.map((t) => [t.tableNumber, t]));

  const createdTestMenus = await prisma.menu.findMany({
    where: { category: { storeId: testStore.id } },
  });
  const menuByName = new Map(createdTestMenus.map((m) => [m.name, m]));

  // ==================== TableSession 데이터 ====================
  console.log("📝 Creating table sessions...");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2시간 후

  const sessionByPublicId = new Map<string, { id: bigint }>();
  for (const session of tableSessionSeeds) {
    const table = tableByNumber.get(session.tableNumber)!;
    const created = await prisma.tableSession.upsert({
      where: { publicId: session.publicId },
      update: {},
      create: {
        publicId: session.publicId,
        tableId: table.id,
        status: session.status,
        sessionToken: session.sessionToken,
        activatedAt: now,
        expiresAt,
        paidAmount: 0,
      },
    });
    sessionByPublicId.set(session.publicId, created);
  }
  console.log("✅ Table sessions created");

  // ==================== Order 데이터 ====================
  console.log("📝 Creating orders...");
  const offsetToDate = (offsetMin?: number) =>
    offsetMin != null
      ? new Date(now.getTime() - offsetMin * 60 * 1000)
      : undefined;

  // 시드 주문은 모두 "지금"의 영업일에 속한다. cutoff를 반영해 계산한다.
  const seedBusinessDate = businessDateOf(
    now,
    testStoreSeed.timezone,
    testStoreSeed.businessDayCutoff
  );

  const orderByPublicId = new Map<string, { id: bigint }>();
  for (const [index, order] of orderSeeds.entries()) {
    const table = tableByNumber.get(order.tableNumber)!;
    const session = sessionByPublicId.get(order.sessionPublicId)!;
    const orderSeq = orderSeqOf(index);
    const created = await prisma.order.upsert({
      where: { publicId: order.publicId },
      update: {},
      create: {
        publicId: order.publicId,
        storeId: testStore.id,
        tableId: table.id,
        tableSessionId: session.id,
        status: order.status,
        businessDate: seedBusinessDate,
        orderSeq,
        orderNumber: `${testStoreSeed.orderNumberPrefix}-${String(orderSeq).padStart(4, "0")}`,
        memo: order.memo ?? null,
        cancelledReason: order.cancelledReason,
        acceptedAt: offsetToDate(order.acceptedOffsetMin),
        completedAt: offsetToDate(order.completedOffsetMin),
      },
    });
    orderByPublicId.set(order.publicId, created);
  }

  // ==================== OrderItem 데이터 ====================
  console.log("📝 Creating order items...");
  await prisma.orderItem.createMany({
    data: orderItemSeeds.map((item) => {
      const order = orderByPublicId.get(item.orderPublicId)!;
      const menu = menuByName.get(item.menuName)!;
      return {
        publicId: item.publicId,
        orderId: order.id,
        // 주문 시점 스냅샷이라 key가 아니라 절대 URL을 박는다.
        menuImageUrl: menu.imageKey
          ? `${SEED_CDN_BASE_URL}/${menu.imageKey}/thumbnail.webp`
          : null,
        menuId: menu.id,
        menuName: item.menuName,
        basePrice: item.basePrice,
        optionsPrice: item.optionsPrice,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        optionsSnapshot: item.optionsSnapshot,
      };
    }),
    skipDuplicates: true,
  });
  console.log("✅ Orders and order items created");

  console.log("\n🎉 Seeding completed successfully!");
  console.log("\n📋 Test Accounts:");
  console.log("┌─────────────────────────────────────────────────────┐");
  console.log("│ Admin Accounts                                       │");
  console.log("├─────────────────────────────────────────────────────┤");
  console.log("│ Super Admin: super@test.com / qwer1234!       │");
  console.log("│ Support:     support@test.com / qwer1234!     │");
  console.log("│ Viewer:      viewer@test.com / qwer1234!      │");
  console.log("├─────────────────────────────────────────────────────┤");
  console.log("│ Owner Accounts                                       │");
  console.log("├─────────────────────────────────────────────────────┤");
  console.log("│ Demo:      demo@ssurak.com / demo1234!         │");
  console.log("│ OwnerTest: owner@test.com / qwer1234!          │");
  console.log("└─────────────────────────────────────────────────────┘");
}

main()
  .catch((e) => {
    console.error("❌ Seeding failed:");
    console.error(e);
    // compose가 service_completed_successfully 로 이 프로세스를 게이트로 쓰므로
    // 실패를 exit code로 반드시 드러내야 한다.
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
