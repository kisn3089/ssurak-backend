import { applyDecorators } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";
import { PublicOrderWithItemsDto } from "src/dto/response/order.dto";
import { createApiErrors } from "src/decorators/api-errors.decorator";

export const OrderErrors = createApiErrors({
  404: "주문을 찾을 수 없음",
});

const meta = {
  create: {
    summary: "주문 생성",
    ok: { status: 201, description: "주문 생성 성공" },
  },
  getList: {
    summary: "주문 목록 조회",
    ok: { status: 200, description: "주문 목록 반환" },
  },
  getUnique: {
    summary: "특정 주문 조회",
    ok: { status: 200, description: "주문 정보 반환" },
  },
  delete: {
    summary: "주문 취소",
    ok: { status: 200, description: "주문 취소 성공" },
  },
};

export const DocsCustomerOrderCreate = () =>
  applyDecorators(
    ApiResponse({ ...meta.create.ok, type: PublicOrderWithItemsDto })
  );

export const DocsCustomerOrderGetList = () =>
  applyDecorators(
    ApiResponse({ ...meta.getList.ok, type: [PublicOrderWithItemsDto] })
  );

export const DocsCustomerOrderGetUnique = () =>
  applyDecorators(
    ApiResponse({ ...meta.getUnique.ok, type: PublicOrderWithItemsDto })
  );

export const DocsCustomerOrderDelete = () =>
  applyDecorators(
    ApiResponse({ ...meta.delete.ok, type: PublicOrderWithItemsDto })
  );
