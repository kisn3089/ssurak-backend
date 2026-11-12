import { applyDecorators } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";
import { PublicTableDto } from "src/dto/response/table.dto";
import { createApiErrors } from "src/decorators/api-errors.decorator";

export const TableErrors = createApiErrors({
  404: "테이블을 찾을 수 없음",
});

const meta = {
  create: {
    summary: "테이블 생성",
    ok: { status: 201, description: "테이블 생성 성공" },
  },
  getList: {
    summary: "테이블 목록 조회",
    ok: { status: 200, description: "테이블 목록 반환" },
  },
  getUnique: {
    summary: "특정 테이블 조회",
    ok: { status: 200, description: "테이블 정보 반환" },
  },
  update: {
    summary: "테이블 정보 수정",
    ok: { status: 200, description: "테이블 수정 성공" },
  },
};

export const DocsTableCreate = () =>
  applyDecorators(ApiResponse({ ...meta.create.ok, type: PublicTableDto }));

export const DocsTableGetList = () =>
  applyDecorators(ApiResponse({ ...meta.getList.ok, type: [PublicTableDto] }));

export const DocsTableGetUnique = () =>
  applyDecorators(ApiResponse({ ...meta.getUnique.ok, type: PublicTableDto }));

export const DocsTableUpdate = () =>
  applyDecorators(ApiResponse({ ...meta.update.ok, type: PublicTableDto }));
