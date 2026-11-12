import { applyDecorators } from "@nestjs/common";
import { PublicCategoryWithMenusDto } from "src/dto/response/category.dto";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { PublicMenuDto } from "src/dto/response/menu.dto";
import { MENU_RETENTION_DAYS } from "src/stores/menu/menu-retention.const";
import { createApiErrors } from "src/decorators/api-errors.decorator";

export const MenuErrors = createApiErrors({
  404: "메뉴를 찾을 수 없음",
  409: "요청한 목록이 카테고리의 현재 메뉴 집합과 불일치(stale 목록), 또는 같은 매장의 다른 정렬 변경이 처리 중(REORDER_IN_PROGRESS)",
});

const meta = {
  getList: {
    summary: "메뉴 목록 조회",
    ok: {
      status: 200,
      description:
        "카테고리별로 묶은 메뉴 목록. 카테고리·메뉴 모두 표시 순서 오름차순, 삭제된 메뉴 제외",
    },
  },
  reorder: {
    summary: "카테고리 내 메뉴 순서 전체 교체",
    ok: { status: 200, description: "재정렬된 메뉴 목록 반환" },
  },
  getDeletedList: {
    summary: `복구 가능한 삭제 메뉴 목록 (최근 ${MENU_RETENTION_DAYS}일)`,
    ok: { status: 200, description: "삭제 시각 내림차순 메뉴 목록 반환" },
  },
  restore: {
    summary: `메뉴 복구 (삭제 후 ${MENU_RETENTION_DAYS}일 이내)`,
    ok: { status: 200, description: "복구된 메뉴 반환" },
    expired: {
      status: 404,
      description: `삭제된 메뉴가 없거나, 삭제 후 ${MENU_RETENTION_DAYS}일이 지나 복구할 수 없음`,
    },
  },
};

export const DocsMenuGetList = () =>
  applyDecorators(
    // 핸들러가 Prisma 결과를 parse 없이 반환해 반환 타입에서 추론할 수 없으므로 명시한다.
    ApiResponse({ ...meta.getList.ok, type: [PublicCategoryWithMenusDto] })
  );

export const DocsMenuReorder = () =>
  applyDecorators(
    ApiOperation({
      summary: meta.reorder.summary,
      description:
        "한 카테고리의 살아 있는 메뉴 전체를 원하는 순서로 나열해 보낸다. 부분 목록은 " +
        "409로 거절되며, 같은 배열을 여러 번 보내도 결과가 같다(멱등). " +
        "카테고리 간 이동은 메뉴 수정의 categoryId로 처리한다.",
    })
  );

export const DocsMenuGetDeletedList = () =>
  applyDecorators(ApiOperation({ summary: meta.getDeletedList.summary }));

export const DocsMenuRestore = () =>
  applyDecorators(
    ApiOperation({ summary: meta.restore.summary }),
    ApiResponse({ ...meta.restore.ok, type: PublicMenuDto }),
    ApiResponse(meta.restore.expired)
  );
