import { applyDecorators, type CanActivate, type Type } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { COOKIE_TABLE } from "@ssurak/db/constants";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { SessionAuth } from "src/utils/guards/table-session-auth.guard";

type Guard = Type<CanActivate>;

/**
 * 가드를 기존 가드 목록의 "앞"에 붙인다.
 * UseGuards는 데코레이터가 평가되는 순서(소스상 아래 → 위)대로 뒤에 덧붙이므로,
 * 같은 메서드에 ZodValidation 등이 함께 있으면 선언 위치에 따라 인증보다 검증이 먼저 돌 수 있다.
 * 인증 가드는 위치와 무관하게 항상 먼저 실행되도록 prepend 한다.
 */
const PrependGuards =
  (...guards: Guard[]): ClassDecorator & MethodDecorator =>
  (target: object, _key?: string | symbol, descriptor?: PropertyDescriptor) => {
    const metadataTarget: object = descriptor?.value ?? target;
    const existing: unknown[] =
      Reflect.getMetadata(GUARDS_METADATA, metadataTarget) ?? [];
    Reflect.defineMetadata(
      GUARDS_METADATA,
      [...guards, ...existing],
      metadataTarget
    );
  };

/**
 * 리소스 접근 권한 가드(StoreAccessGuard, OrderAccessGuard 등).
 * 같은 메서드의 Validate보다 항상 먼저 실행된다(선언 위치 무관).
 */
export const Authorize = (...guards: Guard[]) => PrependGuards(...guards);

/**
 * 점주·관리자 JWT 인증.
 * 가드 적용과 Swagger bearer 보안 스킴, 401 응답 문서를 한 번에 선언한다.
 * 추가 가드(StoreAccessGuard 등)는 JwtAuthGuard 다음 순서로 실행된다.
 */
export const JwtAuth = (...guards: Guard[]) =>
  applyDecorators(
    PrependGuards(JwtAuthGuard, ...guards),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: "인증되지 않은 요청" })
  );

/**
 * 고객 테이블 세션(쿠키) 인증.
 * 가드 적용과 Swagger 쿠키 보안 스킴, 401 응답 문서를 한 번에 선언한다.
 */
export const TableSessionAuth = () =>
  applyDecorators(
    PrependGuards(SessionAuth),
    ApiCookieAuth(COOKIE_TABLE.SESSION_TOKEN),
    ApiUnauthorizedResponse({ description: "세션 인증 실패" })
  );
