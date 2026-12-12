import { applyDecorators } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";
import { PublicOrderItemDto } from "src/dto/response/order-item";
import { createApiErrors } from "src/decorators/api-errors.decorator";

export const OrderItemErrors = createApiErrors({
  404: "주문 항목을 찾을 수 없음",
});

const meta = {
  create: {
    summary: "주문 항목 생성",
    ok: { status: 201, description: "주문 항목 생성 성공" },
  },
  getList: {
    summary: "주문 항목 목록 조회",
    ok: { status: 200, description: "주문 항목 목록 반환" },
  },
  getUnique: {
    summary: "특정 주문 항목 조회",
    ok: { status: 200, description: "주문 항목 정보 반환" },
  },
  update: {
    summary: "주문 항목 수정",
    ok: { status: 200, description: "주문 항목 수정 성공" },
  },
};

export const DocsOrderItemCreate = () =>
  applyDecorators(ApiResponse({ ...meta.create.ok, type: PublicOrderItemDto }));

export const DocsOrderItemGetList = () =>
  applyDecorators(
    ApiResponse({ ...meta.getList.ok, type: [PublicOrderItemDto] })
  );

export const DocsOrderItemGetUnique = () =>
  applyDecorators(
    ApiResponse({ ...meta.getUnique.ok, type: PublicOrderItemDto })
  );

export const DocsOrderItemUpdate = () =>
  applyDecorators(ApiResponse({ ...meta.update.ok, type: PublicOrderItemDto }));
