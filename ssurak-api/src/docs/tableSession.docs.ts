import { applyDecorators } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  PublicTableSessionDto,
  TableWithStoreContextDto,
} from "src/dto/response/table.dto";
import { PublicSessionWithTableDto } from "src/dto/response/session.dto";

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
  getList: {
    summary: "세션 목록 조회 (매장 소유자)",
    ok: { status: 200, description: "세션 목록 반환" },
  },
  getUnique: {
    summary: "특정 세션 조회 (매장 소유자)",
    ok: { status: 200, description: "세션 정보 반환" },
  },
  getAliveSession: {
    summary: "활성 세션 조회 (고객)",
    ok: { status: 200, description: "활성 세션 정보 반환" },
  },
  getStoreContext: {
    summary: "세션의 매장 컨텍스트 조회",
    ok: { status: 200, description: "테이블, 매장, 메뉴 정보 반환" },
  },
  update: {
    summary: "세션 수정 (만료 연장 등)",
    ok: { status: 200, description: "세션 수정 성공" },
  },
  notFound: { status: 404, description: "세션을 찾을 수 없음" },
};

export const DocsSessionGetList = () =>
  applyDecorators(
    ApiOperation({ summary: meta.getList.summary }),
    ApiResponse({ ...meta.getList.ok, type: [PublicSessionWithTableDto] })
  );

export const DocsSessionGetUnique = () =>
  applyDecorators(
    ApiOperation({ summary: meta.getUnique.summary }),
    ApiResponse({ ...meta.getUnique.ok, type: PublicSessionWithTableDto }),
    ApiResponse(meta.notFound)
  );

export const DocsSessionUpdate = () =>
  applyDecorators(
    ApiOperation({ summary: meta.update.summary }),
    ApiResponse({ ...meta.update.ok, type: PublicTableSessionDto })
  );

export const DocsSessionFindOrCreate = () =>
  applyDecorators(
    ApiOperation({ summary: meta.findOrCreate.summary }),
    ApiResponse(meta.findOrCreate.ok)
  );

export const DocsSessionGetAlive = () =>
  applyDecorators(
    ApiOperation({ summary: meta.getAliveSession.summary }),
    ApiResponse({ ...meta.getAliveSession.ok, type: PublicTableSessionDto })
  );

export const DocsSessionUpdateByCustomer = () =>
  applyDecorators(
    ApiOperation({ summary: meta.update.summary }),
    ApiResponse({ ...meta.update.ok, type: PublicTableSessionDto })
  );

export const DocsSessionGetStoreContext = () =>
  applyDecorators(
    ApiOperation({ summary: meta.getStoreContext.summary }),
    ApiResponse({ ...meta.getStoreContext.ok, type: TableWithStoreContextDto })
  );
