import { applyDecorators } from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";

type ErrorCatalog = Record<number, string>;

/**
 * 도메인별 에러 응답 설명을 한 곳에 모아 두고, 라우트에서는 상태 코드만 적게 한다.
 *
 * @example
 * export const MenuErrors = createApiErrors({ 404: "메뉴를 찾을 수 없음" });
 *
 * @MenuErrors(404)                          // 카탈로그 설명 사용
 * @MenuErrors({ 404: "삭제 후 3일이 지남" })  // 이 라우트만 설명을 바꿀 때
 *
 * 400(요청 검증 실패)은 Validate가, 401은 JwtAuth/TableSessionAuth가 문서화한다.
 */
export function createApiErrors<const Catalog extends ErrorCatalog>(
  catalog: Catalog
) {
  return (...errors: Array<Extract<keyof Catalog, number> | ErrorCatalog>) =>
    applyDecorators(
      ...errors.flatMap((error) =>
        typeof error === "number"
          ? [ApiResponse({ status: error, description: catalog[error] })]
          : Object.entries(error).map(([status, description]) =>
              ApiResponse({ status: Number(status), description })
            )
      )
    );
}
