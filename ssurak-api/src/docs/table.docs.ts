import { applyDecorators } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";
import { PublicTableDto } from "src/dto/response/table.dto";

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
  delete: {
    summary: "테이블 삭제",
    ok: { status: 204, description: "테이블 삭제 성공" },
  },
  badRequest: { status: 400, description: "잘못된 요청" },
  notFound: { status: 404, description: "테이블을 찾을 수 없음" },
};

export const DocsTableCreate = () =>
  applyDecorators(
    ApiResponse({ ...meta.create.ok, type: PublicTableDto }),
    ApiResponse(meta.badRequest)
  );

export const DocsTableGetList = () =>
  applyDecorators(ApiResponse({ ...meta.getList.ok, type: [PublicTableDto] }));

export const DocsTableGetUnique = () =>
  applyDecorators(
    ApiResponse({ ...meta.getUnique.ok, type: PublicTableDto }),
    ApiResponse(meta.notFound)
  );

export const DocsTableUpdate = () =>
  applyDecorators(
    ApiResponse({ ...meta.update.ok, type: PublicTableDto }),
    ApiResponse(meta.badRequest),
    ApiResponse(meta.notFound)
  );

export const DocsTableDelete = () =>
  applyDecorators(ApiResponse(meta.notFound));
