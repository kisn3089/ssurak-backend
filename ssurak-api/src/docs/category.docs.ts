import { applyDecorators } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { PublicCategoryDto } from "src/dto/response/category.dto";
import { createApiErrors } from "src/decorators/api-errors.decorator";

export const CategoryErrors = createApiErrors({
  404: "카테고리를 찾을 수 없음",
  409: "매장 내 중복된 카테고리 이름",
});

const meta = {
  getList: {
    summary: "카테고리 목록 조회",
    ok: { status: 200, description: "카테고리 목록 반환 (표시 순서 오름차순)" },
  },
  reorder: {
    summary: "카테고리 순서 전체 교체",
    ok: { status: 200, description: "재정렬된 카테고리 목록 반환" },
  },
};

export const DocsCategoryGetList = () =>
  applyDecorators(
    ApiResponse({ ...meta.getList.ok, type: [PublicCategoryDto] })
  );

export const DocsCategoryReorder = () =>
  applyDecorators(
    ApiOperation({
      summary: meta.reorder.summary,
      description:
        "매장 카테고리 전체를 원하는 순서로 나열해 보낸다. 부분 목록은 409로 거절되며, " +
        "같은 배열을 여러 번 보내도 결과가 같다(멱등).",
    })
  );
