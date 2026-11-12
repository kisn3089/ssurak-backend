import { applyDecorators } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";
import { TableWithStoreContextDto } from "src/dto/response/table.dto";
import { createApiErrors } from "src/decorators/api-errors.decorator";

export const TableSessionErrors = createApiErrors({
  404: "세션을 찾을 수 없음",
});

const meta = {
  findOrCreate: {
    summary: "활성화된 세션 조회 또는 생성 후 매장 페이지로 리다이렉트",
    ok: {
      status: 302,
      description: "세션 쿠키 발급 후 `/stores/{storePublicId}`로 리다이렉트",
      headers: {
        Location: {
          description: "리다이렉트 대상 매장 페이지 경로",
          schema: { type: "string", example: "/stores/abc123" },
        },
        "Set-Cookie": {
          description: "세션 토큰 쿠키",
          schema: { type: "string" },
        },
      },
    },
  },
  getStoreContext: {
    summary: "세션의 매장 컨텍스트 조회",
    ok: { status: 200, description: "테이블, 매장, 메뉴 정보 반환" },
  },
};

export const DocsSessionFindOrCreate = () =>
  applyDecorators(ApiResponse(meta.findOrCreate.ok));

export const DocsSessionGetStoreContext = () =>
  applyDecorators(
    ApiResponse({ ...meta.getStoreContext.ok, type: TableWithStoreContextDto })
  );
