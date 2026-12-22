import {
  CanActivate,
  ExecutionContext,
  Injectable,
  mixin,
  Type,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import {
  ExceptionContentKeys,
  exceptionContentsIs,
} from "src/common/constants/exceptionContents";
import { ZodError, ZodSchema } from "zod";
import { koreanZodErrorMap } from "./zod-korean-error-map";

export interface Schemas {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
  /**
   * 검증 실패 시 기본 400(ZOD_*_FAILED) 대신 던질 예외.
   * 지정하면 zod details를 응답에 포함하지 않는다 — 로그인처럼
   * 실패 사유를 노출하면 안 되는 엔드포인트에서 사용한다.
   */
  exception?: {
    content: ExceptionContentKeys;
    status: HttpStatus;
  };
}

export function ZodValidation(schemas: Schemas): Type<CanActivate> {
  @Injectable()
  class ZodValidationGuardMixin implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
      const request = context.switchToHttp().getRequest();
      const { body, params, query } = request;

      if (schemas?.params && params) {
        const parsedParams = this.tryParseSchema(
          schemas.params,
          params,
          "ZOD_PARAMS_FAILED"
        );
        request.params = parsedParams;
      }

      if (schemas?.query && query) {
        const queryResult = this.tryParseSchema(
          schemas.query,
          query,
          "ZOD_QUERY_FAILED"
        );
        /** express request의 query는 read-only이기 때문에 재정의를 통해 변경한다. */
        Object.defineProperty(request, "query", {
          value: queryResult,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      }

      if (schemas?.body && body) {
        const parsedPayload = this.tryParseSchema(
          schemas.body,
          body,
          "ZOD_PAYLOAD_FAILED"
        );
        request.body = parsedPayload;
      }
      return true;
    }

    private tryParseSchema<T>(
      schema: ZodSchema<T>,
      data: unknown,
      exceptionError: ExceptionContentKeys
    ) {
      return parseWithSchema(schema, data, exceptionError, schemas.exception);
    }
  }

  return mixin(ZodValidationGuardMixin);
}

/**
 * 요청 검증 가드와 같은 규칙으로 파싱한다. 실패하면 가드가 던지는 것과 같은 400 예외를 던진다.
 * 컨트롤러를 거치지 않고 서비스를 호출하는 경로(에이전트 변경안 적용)도 같은 검증을 받게 하려고 뺐다.
 */
export function parseWithSchema<T>(
  schema: ZodSchema<T>,
  data: unknown,
  exceptionError: ExceptionContentKeys,
  override?: Schemas["exception"]
): T {
  try {
    return schema.parse(data, { errorMap: koreanZodErrorMap });
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      if (override) {
        throw new HttpException(
          exceptionContentsIs(override.content),
          override.status
        );
      }
      // 스키마에 적은 한국어 사유를 message로 올린다 — "요청 본문이 올바르지 않습니다"만으로는
      // 무엇을 고쳐야 할지 알 수 없다. 사유가 여러 개면 첫 번째를 보여주고 전체는 details에 둔다.
      const { code, message } = exceptionContentsIs(exceptionError);
      throw new HttpException(
        {
          code,
          message: error.errors[0]?.message ?? message,
          details: error.errors,
        },
        HttpStatus.BAD_REQUEST
      );
    }
    console.warn("zod-validator exception: ", error);
    throw new Error(`zod-validator exception ${JSON.stringify(error)}`);
  }
}
