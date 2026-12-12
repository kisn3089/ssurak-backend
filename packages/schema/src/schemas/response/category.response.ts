import z from "zod";
import type {
  CategoryResponse,
  CategoryWithMenusForOwnerResponse,
} from "../../types/category/category.interface";
import { isoDateTime } from "./common.response";
import { publicMenuSchema } from "./menu.response";

/**
 * 점주 카테고리 관리 응답. `id`·`storeId`는 스키마에 없으므로 parse 시 제거된다.
 * 메뉴는 실리지 않는다 — 메뉴까지 필요하면 `GET /stores/{storeId}/menus`를 쓴다.
 */
export const publicCategorySchema = z.object({
  publicId: z.string().describe("카테고리 고유 ID"),
  name: z.string().describe("카테고리 이름"),
  sortOrder: z.number().describe("카테고리 표시 순서"),
  createdAt: isoDateTime().describe("생성일"),
  updatedAt: isoDateTime().describe("수정일"),
}) satisfies z.ZodType<CategoryResponse, z.ZodTypeDef, unknown>;

/**
 * 점주 메뉴 목록(`GET /stores/{storeId}/menus`). 카테고리별로 묶어 내려준다.
 * 카테고리·메뉴 모두 표시 순서 오름차순이고, 삭제된 메뉴는 빠진다. 옵션은 별도 API로 조회한다.
 */
export const publicCategoryWithMenusSchema = publicCategorySchema.extend({
  id: z
    .bigint()
    .describe(
      "카테고리 내부 ID. 메뉴 응답의 categoryId가 이 값을 가리키므로, 메뉴의 소속 카테고리(publicId)를 찾을 때 쓴다"
    ),
  menus: z
    .array(publicMenuSchema)
    .describe(
      "카테고리에 속한 메뉴 목록 (표시 순서 오름차순, 삭제된 메뉴 제외)"
    ),
}) satisfies z.ZodType<
  CategoryWithMenusForOwnerResponse,
  z.ZodTypeDef,
  unknown
>;
