import { applyDecorators } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { createApiErrors } from "src/decorators/api-errors.decorator";

export const OwnerErrors = createApiErrors({
  403: "admin 토큰이 아님",
  404: "매장 소유자를 찾을 수 없음",
  409: "이미 사용 중인 이메일",
});

const meta = {
  create: {
    summary: "새 매장 소유자 생성",
    ok: { status: 201, description: "매장 소유자 생성 성공" },
  },
};

export const DocsOwnerCreate = () =>
  applyDecorators(
    ApiOperation({
      summary: meta.create.summary,
      description: "admin 토큰으로만 호출할 수 있다 — 공개 가입 경로는 없다.",
    })
  );
