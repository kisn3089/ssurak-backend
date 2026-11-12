import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PublicCategoryWithMenusDto } from "src/dto/response/category.dto";
import { PrismaService } from "src/prisma/prisma.service";
import { createTestApp } from "test/helpers/create-test-app";
import {
  cleanupStoreDomain,
  seedStoreDomain,
  SeededStoreDomain,
} from "test/helpers/seed-store";

type MenuBody = { publicId: string; sortOrder: number; categoryId: unknown };
type CategoryBody = { id: unknown; sortOrder: number; menus: MenuBody[] };

/**
 * 점주 메뉴 목록 응답이 Swagger에 선언한 스키마(PublicCategoryWithMenusDto)와 같은 모양인지 검사한다.
 * 핸들러가 Prisma 결과를 parse 없이 반환하므로, 쿼리가 바뀌면 문서와 실제 응답이 조용히 어긋날 수 있다.
 */
describe("GET /stores/v1/:storeId/menus (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let domain: SeededStoreDomain;
  let categories: Array<CategoryBody & Record<string, unknown>>;

  const categoryShape = PublicCategoryWithMenusDto.schema.shape;
  const menuShape = categoryShape.menus.element.shape;
  const keysOf = (value: object) => Object.keys(value).sort();

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    domain = await seedStoreDomain(prisma);

    // 삭제된 메뉴는 목록에서 빠져야 한다.
    await prisma.menu.update({
      where: { id: domain.simpleMenu.id },
      data: { deletedAt: new Date() },
    });

    const signIn = await request(app.getHttpServer())
      .post("/auth/v1/owner/signin")
      .send({ email: domain.owner.email, password: "e2e-password-1234!" })
      .expect(201);
    const response = await request(app.getHttpServer())
      .get(`/stores/v1/${domain.store.publicId}/menus`)
      .set("Authorization", `Bearer ${signIn.body.accessToken}`)
      .expect(200);
    categories = response.body;
  });

  afterAll(async () => {
    await cleanupStoreDomain(prisma, domain);
    await app.close();
  });

  it("카테고리 배열이고, 카테고리 필드는 선언된 스키마와 같다", () => {
    expect(categories.length).toBeGreaterThan(0);
    for (const category of categories) {
      expect(keysOf(category)).toEqual(keysOf(categoryShape));
    }
  });

  it("각 카테고리의 메뉴 필드는 선언된 메뉴 스키마와 같다", () => {
    const menus = categories.flatMap((category) => category.menus);

    expect(menus.length).toBeGreaterThan(0);
    for (const menu of menus) {
      expect(keysOf(menu)).toEqual(keysOf(menuShape));
    }
  });

  it("카테고리와 메뉴는 표시 순서 오름차순이다", () => {
    const ascending = (values: number[]) =>
      values.every((value, index) => index === 0 || values[index - 1] <= value);

    expect(ascending(categories.map((category) => category.sortOrder))).toBe(
      true
    );
    for (const category of categories) {
      expect(ascending(category.menus.map((menu) => menu.sortOrder))).toBe(
        true
      );
    }
  });

  it("삭제된 메뉴는 빠진다", () => {
    const publicIds = categories.flatMap((category) =>
      category.menus.map((menu) => menu.publicId)
    );

    expect(publicIds).not.toContain(domain.simpleMenu.publicId);
  });

  it("bigint인 카테고리 id와 메뉴 categoryId는 숫자 문자열로 내려가고, 메뉴는 소속 카테고리 id를 가리킨다", () => {
    for (const category of categories) {
      expect(category.id).toMatch(/^\d+$/);
      for (const menu of category.menus) {
        expect(menu.categoryId).toBe(category.id);
      }
    }
  });
});
