import { applyDecorators } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";

const meta = {
  create: {
    summary: "새 관리자 생성",
    ok: { status: 201, description: "관리자 생성 성공" },
  },
  getList: {
    summary: "관리자 목록 조회",
    ok: { status: 200, description: "관리자 목록 반환" },
  },
  getUnique: {
    summary: "특정 관리자 조회",
    ok: { status: 200, description: "관리자 정보 반환" },
  },
  update: {
    summary: "관리자 정보 수정",
    ok: { status: 200, description: "관리자 정보 수정 성공" },
  },
  delete: {
    summary: "관리자 삭제",
    ok: { status: 204, description: "관리자 삭제 성공" },
  },
  badRequest: { status: 400, description: "잘못된 요청" },
  notFound: { status: 404, description: "관리자를 찾을 수 없음" },
};

export const DocsAdminCreate = () =>
  applyDecorators(ApiResponse(meta.badRequest));

export const DocsAdminGetList = () => applyDecorators();

export const DocsAdminGetUnique = () =>
  applyDecorators(ApiResponse(meta.notFound));

export const DocsAdminUpdate = () =>
  applyDecorators(ApiResponse(meta.badRequest), ApiResponse(meta.notFound));

export const DocsAdminDelete = () =>
  applyDecorators(ApiResponse(meta.notFound));
