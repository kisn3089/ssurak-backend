import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  HttpException,
} from "@nestjs/common";
import { Exception } from "@ssurak/schema";
import { Prisma } from "@ssurak/db";
import { Request, Response } from "express";
import {
  defaultStatusMessage,
  httpStatusCode,
  httpStatusName,
  isFrameworkDefaultMessage,
  isRouteNotFoundMessage,
  ROUTE_NOT_FOUND_MESSAGE,
} from "./http-status-messages";
import {
  foreignKeyConstraintMessage,
  foreignKeyParent,
  recordNotFoundMessage,
  toModelName,
  uniqueConstraintMessage,
} from "./prisma-constraint-messages";

type HttpExceptionBody = {
  message?: string | string[];
  error?: string;
  code?: string;
  details?: unknown;
};

/**
 * body-parser(express.json)가 던지는 오류. HttpException이 아니지만 status와 type을 가진다.
 * 잘못된 JSON이나 너무 큰 본문이 여기에 해당한다.
 */
type BodyParserError = { status: number; type: string };

const BODY_PARSER_MESSAGES: Record<string, string> = {
  "entity.parse.failed":
    "요청 본문의 JSON 형식이 올바르지 않습니다. 입력한 내용을 확인해 주세요.",
  "entity.too.large":
    "요청 본문이 너무 큽니다. 크기를 줄여 다시 시도해 주세요.",
};

type Context = { path: string; timestamp: string; method?: string };

/**
 * 모든 오류 응답을 `Exception` 형태로 통일한다.
 *
 * 응답의 `message`는 **사용자에게 그대로 보여줄 수 있는 한국어 문장**이어야 한다.
 * 프론트는 이 문장을 그대로 노출하고, 동작을 바꿔야 할 때만 `code`로 분기한다.
 * 그래서 이 필터는 DB 식별자·영어 기본 문구처럼 사용자에게 의미 없는 메시지가 새지 않도록
 * Prisma 제약 위반과 프레임워크 기본 예외를 의미 있는 문장으로 바꿔 내보낸다.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const httpContext = host.switchToHttp();
    const response = httpContext.getResponse<Response>();
    const request = httpContext.getRequest<Request>();

    const context: Context = {
      path: request.url,
      timestamp: new Date().toISOString(),
      method: request.method,
    };

    const body = this.toException(exception, context);
    return response.status(body.status).json(body);
  }

  /**
   * HTTP 응답 없이 예외를 API 오류 본문으로 바꾼다. 에이전트가 기존 API를 서비스로 호출했을 때
   * 콘솔이 받는 것과 같은 code·message를 얻는 데 쓴다.
   */
  describe(exception: unknown, path: string, method: string): Exception {
    return this.toException(exception, {
      path,
      method,
      timestamp: new Date().toISOString(),
    });
  }

  private toException(exception: unknown, context: Context): Exception {
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.fromPrismaException(exception, context);
    }

    if (exception instanceof HttpException) {
      return this.fromHttpException(exception, context);
    }

    if (this.isBodyParserError(exception)) {
      return this.build(exception.status, context, {
        message:
          BODY_PARSER_MESSAGES[exception.type] ??
          defaultStatusMessage(exception.status),
      });
    }

    console.error("Unknown exception caught:", exception);
    return this.build(HttpStatus.INTERNAL_SERVER_ERROR, context, {
      code: "INTERNAL_SERVER_ERROR",
    });
  }

  private fromPrismaException(
    exception: Prisma.PrismaClientKnownRequestError,
    context: Context
  ): Exception {
    switch (exception.code) {
      // Unique constraint violation
      case "P2002":
        return this.build(HttpStatus.CONFLICT, context, {
          code: "UNIQUE_CONSTRAINT_VIOLATION",
          message: uniqueConstraintMessage(exception.meta?.target),
        });

      // Record not found
      case "P2025": {
        const resource = toModelName(exception.meta?.modelName);
        return this.build(HttpStatus.NOT_FOUND, context, {
          code: "RESOURCE_NOT_FOUND",
          message: recordNotFoundMessage(resource),
          details: { resource, prismaCode: exception.code },
        });
      }

      // Foreign key constraint failed
      case "P2003": {
        const fieldName = exception.meta?.field_name;
        return this.build(HttpStatus.BAD_REQUEST, context, {
          code: "FOREIGN_KEY_CONSTRAINT_VIOLATION",
          message: foreignKeyConstraintMessage(fieldName, context.method),
          details: { resource: foreignKeyParent(fieldName) },
        });
      }

      default:
        return this.build(HttpStatus.BAD_REQUEST, context, {
          code: "PRISMA_ERROR",
          message:
            "데이터를 처리하는 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
          details: { prismaCode: exception.code },
        });
    }
  }

  private fromHttpException(
    exception: HttpException,
    context: Context
  ): Exception {
    const status = exception.getStatus();
    const res = exception.getResponse();

    if (typeof res === "string") {
      return this.build(status, context, {
        message: this.userFacingMessage(res, status),
      });
    }

    if (!this.isHttpExceptionBody(res)) {
      return this.build(status, context, {});
    }

    return this.build(status, context, {
      error: res.error,
      code: res.code,
      message: this.userFacingMessage(this.firstMessage(res.message), status),
      details: res.details,
    });
  }

  /** class-validator 형식(string[])이 섞여 와도 프론트가 다루는 message는 항상 한 문장이다. */
  private firstMessage(message: string | string[] | undefined) {
    return Array.isArray(message) ? message[0] : message;
  }

  private userFacingMessage(
    message: string | undefined,
    status: number
  ): string {
    if (!message) return defaultStatusMessage(status);
    if (isRouteNotFoundMessage(message)) return ROUTE_NOT_FOUND_MESSAGE;
    if (isFrameworkDefaultMessage(message, status)) {
      return defaultStatusMessage(status);
    }
    return message;
  }

  private build(
    status: number,
    context: Context,
    fields: Partial<Pick<Exception, "error" | "code" | "details">> & {
      message?: string;
    }
  ): Exception {
    return {
      status,
      error: fields.error ?? httpStatusName(status),
      message: fields.message ?? defaultStatusMessage(status),
      code: fields.code ?? httpStatusCode(status),
      path: context.path,
      timestamp: context.timestamp,
      ...(fields.details !== undefined && { details: fields.details }),
    };
  }

  private isHttpExceptionBody(res: object): res is HttpExceptionBody {
    return "message" in res;
  }

  private isBodyParserError(exception: unknown): exception is BodyParserError {
    return (
      typeof exception === "object" &&
      exception !== null &&
      "status" in exception &&
      typeof exception.status === "number" &&
      "type" in exception &&
      typeof exception.type === "string" &&
      exception.type.startsWith("entity.")
    );
  }
}
