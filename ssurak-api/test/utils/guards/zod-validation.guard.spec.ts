import { ExecutionContext, HttpStatus } from "@nestjs/common";
import { HttpArgumentsHost } from "@nestjs/common/interfaces";
import { describe, expect, it } from "vitest";
import { mockDeep } from "vitest-mock-extended";
import z from "zod";
import { ZodValidation } from "src/utils/guards/zod-validation.guard";
import { expectHttpException } from "test/helpers/expect-http-exception";

type MutableRequest = {
  body?: unknown;
  params?: unknown;
  query?: unknown;
};

const contextOf = (request: MutableRequest): ExecutionContext => {
  const httpHost = mockDeep<HttpArgumentsHost>();
  httpHost.getRequest.mockReturnValue(request);

  const context = mockDeep<ExecutionContext>();
  context.switchToHttp.mockReturnValue(httpHost);
  return context;
};

const runGuard = (
  schemas: Parameters<typeof ZodValidation>[0],
  request: MutableRequest
) => {
  const GuardClass = ZodValidation(schemas);
  return new GuardClass().canActivate(contextOf(request));
};

const bodySchema = z.object({ name: z.string() }).strict();

describe("ZodValidation guard", () => {
  it("유효한 body는 파싱 결과로 교체하고 통과시킨다", () => {
    const request: MutableRequest = { body: { name: "쑤락" } };

    expect(runGuard({ body: bodySchema }, request)).toBe(true);
    expect(request.body).toEqual({ name: "쑤락" });
  });

  it("잘못된 body는 400 ZOD_PAYLOAD_FAILED + zod details", () => {
    expectHttpException(
      () => runGuard({ body: bodySchema }, { body: { name: 1 } }),
      { code: "ZOD_PAYLOAD_FAILED", status: HttpStatus.BAD_REQUEST }
    );
  });

  it("스키마에 적은 한국어 사유가 응답 message로 올라온다", () => {
    const named = z
      .object({ name: z.string().min(1, "매장 이름은 필수입니다.") })
      .strict();

    const response = expectHttpException(
      () => runGuard({ body: named }, { body: { name: "" } }),
      { code: "ZOD_PAYLOAD_FAILED", status: HttpStatus.BAD_REQUEST }
    );
    expect(response.message).toBe("매장 이름은 필수입니다.");
  });

  it("메시지를 적지 않은 규칙은 Zod 영어 기본 문구 대신 한국어와 항목 경로를 쓴다", () => {
    const missing = expectHttpException(
      () => runGuard({ body: bodySchema }, { body: {} }),
      { code: "ZOD_PAYLOAD_FAILED", status: HttpStatus.BAD_REQUEST }
    );
    expect(missing.message).toBe("필수 항목이 비어 있습니다. (항목: name)");

    const wrongType = expectHttpException(
      () => runGuard({ body: bodySchema }, { body: { name: 1 } }),
      { code: "ZOD_PAYLOAD_FAILED", status: HttpStatus.BAD_REQUEST }
    );
    expect(wrongType.message).toBe(
      "문자열 형식으로 입력해 주세요. (항목: name)"
    );

    const unknownKey = expectHttpException(
      () => runGuard({ body: bodySchema }, { body: { name: "a", extra: 1 } }),
      { code: "ZOD_PAYLOAD_FAILED", status: HttpStatus.BAD_REQUEST }
    );
    expect(unknownKey.message).toBe(
      "허용되지 않은 항목이 포함되어 있습니다: extra"
    );
  });

  it("잘못된 params는 400 ZOD_PARAMS_FAILED", () => {
    const paramsSchema = z.object({ storeId: z.string().min(5) }).strict();

    expectHttpException(
      () => runGuard({ params: paramsSchema }, { params: { storeId: "x" } }),
      { code: "ZOD_PARAMS_FAILED", status: HttpStatus.BAD_REQUEST }
    );
  });

  it("query는 read-only여도 파싱 결과로 재정의된다", () => {
    const querySchema = z.object({ page: z.coerce.number() });
    const request: MutableRequest = {};
    Object.defineProperty(request, "query", {
      value: { page: "3" },
      writable: false,
      configurable: true,
    });

    expect(runGuard({ query: querySchema }, request)).toBe(true);
    expect(request.query).toEqual({ page: 3 });
  });

  it("exception 오버라이드 시 지정한 코드/상태로 던지고 details를 노출하지 않는다", () => {
    let caught: unknown;
    try {
      runGuard(
        {
          body: bodySchema,
          exception: {
            content: "SIGNIN_FAILED",
            status: HttpStatus.UNAUTHORIZED,
          },
        },
        { body: {} }
      );
    } catch (error) {
      caught = error;
    }

    const response = expectHttpException(
      () => {
        throw caught;
      },
      { code: "SIGNIN_FAILED", status: HttpStatus.UNAUTHORIZED }
    );
    expect(response).not.toHaveProperty("details");
  });

  it("스키마가 지정되지 않은 필드는 검증하지 않는다", () => {
    const request: MutableRequest = { body: { anything: true } };
    expect(runGuard({}, request)).toBe(true);
    expect(request.body).toEqual({ anything: true });
  });
});
