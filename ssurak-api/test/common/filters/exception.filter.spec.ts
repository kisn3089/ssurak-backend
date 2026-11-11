import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { HttpArgumentsHost } from "@nestjs/common/interfaces";
import { Prisma } from "@ssurak/db";
import { describe, expect, it } from "vitest";
import { mockDeep } from "vitest-mock-extended";
import { GlobalExceptionFilter } from "src/common/filters/exception.filter";

type CapturedResponse = { status?: number; body?: Record<string, unknown> };

/** ArgumentsHost mock — 응답으로 내려간 status/body를 캡처한다 */
function catchWith(
  exception: unknown,
  url = "/test-path",
  method = "GET"
): CapturedResponse {
  const captured: CapturedResponse = {};
  const response = {
    status(code: number) {
      captured.status = code;
      return this;
    },
    json(body: Record<string, unknown>) {
      captured.body = body;
      return this;
    },
  };
  const httpHost = mockDeep<HttpArgumentsHost>();
  httpHost.getResponse.mockReturnValue(response);
  httpHost.getRequest.mockReturnValue({ url, method });

  const host = mockDeep<ArgumentsHost>();
  host.switchToHttp.mockReturnValue(httpHost);

  new GlobalExceptionFilter().catch(exception, host);
  return captured;
}

const prismaError = (
  code: string,
  meta?: Record<string, unknown>
): Prisma.PrismaClientKnownRequestError =>
  new Prisma.PrismaClientKnownRequestError("prisma error", {
    code,
    clientVersion: "6.0.0",
    meta,
  });

describe("GlobalExceptionFilter — Prisma 에러 매핑", () => {
  it("P2002(unique 위반)는 409 UNIQUE_CONSTRAINT_VIOLATION + 한국어 필드명", () => {
    const { status, body } = catchWith(
      prismaError("P2002", { target: "owner_email_key" })
    );

    expect(status).toBe(HttpStatus.CONFLICT);
    expect(body?.code).toBe("UNIQUE_CONSTRAINT_VIOLATION");
    expect(body?.message).toContain("이메일");
  });

  it("P2002는 인덱스 이름 대신 무엇이 중복됐는지 문장으로 알려준다", () => {
    const { body } = catchWith(
      prismaError("P2002", { target: "table_store_id_table_number_key" })
    );

    expect(body?.message).toBe(
      "이미 있는 테이블 번호입니다. 다른 번호를 입력해 주세요."
    );
    expect(JSON.stringify(body)).not.toContain("table_store_id");
  });

  it("P2002의 알 수 없는 인덱스는 DB 식별자를 노출하지 않는 기본 문구를 쓴다", () => {
    const { body } = catchWith(
      prismaError("P2002", { target: "something_new_key" })
    );

    expect(body?.message).toBe(
      "이미 등록된 값과 중복됩니다. 입력한 내용을 확인해 주세요."
    );
    expect(JSON.stringify(body)).not.toContain("something_new_key");
  });

  it("P2025(레코드 없음)는 404 RESOURCE_NOT_FOUND", () => {
    const { status, body } = catchWith(
      prismaError("P2025", { modelName: "Store" })
    );

    expect(status).toBe(HttpStatus.NOT_FOUND);
    expect(body?.code).toBe("RESOURCE_NOT_FOUND");
    expect(body?.message).toBe(
      "매장을 찾을 수 없습니다. 이미 삭제되었거나 다른 곳에서 변경되었을 수 있습니다."
    );
    expect(body?.details).toEqual({ resource: "Store", prismaCode: "P2025" });
  });

  it("P2025의 message에 요청 URL의 다른 리소스 ID나 Prisma 원문이 섞이지 않는다", () => {
    // 중첩 경로에서 URL의 첫 cuid(storeId)를 대상 ID로 오인하던 문제를 막는다.
    const { body } = catchWith(
      prismaError("P2025", {
        modelName: "Table",
        cause: "No record was found for an update.",
      }),
      "/stores/v1/k8xq2m4vabcdefghijklmnop/tables/z9y8x7w6vabcdefghijklmnop"
    );

    expect(body?.message).toBe(
      "테이블을 찾을 수 없습니다. 이미 삭제되었거나 다른 곳에서 변경되었을 수 있습니다."
    );
    expect(body?.message).not.toContain("k8xq2m4v");
    expect(body?.message).not.toContain("No record");
  });

  it("P2003(FK 위반)는 400 FOREIGN_KEY_CONSTRAINT_VIOLATION", () => {
    const { status, body } = catchWith(
      prismaError("P2003", { field_name: "store_id" })
    );

    expect(status).toBe(HttpStatus.BAD_REQUEST);
    expect(body?.code).toBe("FOREIGN_KEY_CONSTRAINT_VIOLATION");
    expect(JSON.stringify(body)).not.toContain("store_id");
  });

  it("P2003을 삭제 중에 만나면 무엇이 남아 있어 못 지우는지 알려준다", () => {
    const { body } = catchWith(
      prismaError("P2003", { field_name: "order_table_id_fkey (index)" }),
      "/stores/v1/s/tables/t",
      "DELETE"
    );

    expect(body?.message).toBe(
      "주문 내역이 남아 있는 테이블은 삭제할 수 없습니다. 삭제 대신 테이블을 비활성화해 주세요."
    );
    expect(body?.details).toEqual({ resource: "Table" });
  });

  it("P2003을 생성·수정 중에 만나면 가리킨 대상이 없다고 알려준다", () => {
    const { body } = catchWith(
      prismaError("P2003", { field_name: "menu_category_id_fkey (index)" }),
      "/stores/v1/s/menus",
      "POST"
    );

    expect(body?.message).toBe(
      "연결하려는 카테고리를 찾을 수 없습니다. 새로고침한 뒤 다시 시도해 주세요."
    );
  });

  it("그 외 Prisma known 에러는 400 PRISMA_ERROR로 뭉뚱그린다", () => {
    const { status, body } = catchWith(prismaError("P2034"));

    expect(status).toBe(HttpStatus.BAD_REQUEST);
    expect(body?.code).toBe("PRISMA_ERROR");
    expect(body?.details).toEqual({ prismaCode: "P2034" });
  });
});

describe("GlobalExceptionFilter — HttpException 매핑", () => {
  it("code/details가 있는 커스텀 예외는 그대로 내려간다", () => {
    const { status, body } = catchWith(
      new HttpException(
        { code: "MENU_MISMATCH", message: "메뉴 없음", details: { x: 1 } },
        HttpStatus.BAD_REQUEST
      )
    );

    expect(status).toBe(HttpStatus.BAD_REQUEST);
    expect(body?.code).toBe("MENU_MISMATCH");
    expect(body?.details).toEqual({ x: 1 });
  });

  it("code가 없는 기본 예외는 상태 코드에서 code를 유도한다", () => {
    const { body } = catchWith(new NotFoundException());
    expect(body?.code).toBe("NOT_FOUND");
    expect(body?.error).toBe("Not Found");
  });

  it("Nest가 만든 영어 기본 문구는 한국어 기본 문구로 바꾼다", () => {
    expect(catchWith(new NotFoundException()).body?.message).toBe(
      "요청한 대상을 찾을 수 없습니다."
    );
    expect(catchWith(new UnauthorizedException()).body?.message).toBe(
      "로그인 정보가 없거나 만료되었습니다. 다시 로그인해 주세요."
    );
  });

  it("없는 라우트(Cannot GET ...)는 주소를 확인하라는 문구로 바꾼다", () => {
    const { status, body } = catchWith(
      new NotFoundException("Cannot GET /nowhere")
    );

    expect(status).toBe(HttpStatus.NOT_FOUND);
    expect(body?.message).toBe(
      "요청한 주소를 찾을 수 없습니다. 주소를 다시 확인해 주세요."
    );
  });

  it("서비스가 담아 던진 한국어 메시지는 그대로 둔다", () => {
    const { body } = catchWith(
      new NotFoundException("메뉴 초안을 찾을 수 없습니다.")
    );
    expect(body?.message).toBe("메뉴 초안을 찾을 수 없습니다.");
  });

  it("message가 배열(class-validator 형식)이면 첫 문장만 내려준다", () => {
    const { body } = catchWith(
      new BadRequestException({ message: ["첫 번째 사유", "두 번째 사유"] })
    );
    expect(body?.message).toBe("첫 번째 사유");
  });

  it("path와 timestamp가 응답에 포함된다", () => {
    const { body } = catchWith(new NotFoundException(), "/stores/v1/abc");
    expect(body?.path).toBe("/stores/v1/abc");
    expect(typeof body?.timestamp).toBe("string");
  });
});

describe("GlobalExceptionFilter — 알 수 없는 예외", () => {
  it("HttpException이 아닌 예외는 500 INTERNAL_SERVER_ERROR로 감춘다", () => {
    const { status, body } = catchWith(new Error("DB 비밀번호는 hunter2"));

    expect(status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(body?.code).toBe("INTERNAL_SERVER_ERROR");
    expect(body?.message).toBe(
      "일시적인 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
    );
    // 내부 메시지가 응답으로 새면 안 된다
    expect(JSON.stringify(body)).not.toContain("hunter2");
  });
});

describe("GlobalExceptionFilter — body-parser 오류", () => {
  it("잘못된 JSON 본문은 500이 아니라 400과 한국어 문구로 내려간다", () => {
    const parseError = Object.assign(new SyntaxError("Unexpected token }"), {
      status: 400,
      type: "entity.parse.failed",
    });

    const { status, body } = catchWith(parseError);

    expect(status).toBe(HttpStatus.BAD_REQUEST);
    expect(body?.code).toBe("BAD_REQUEST");
    expect(body?.message).toBe(
      "요청 본문의 JSON 형식이 올바르지 않습니다. 입력한 내용을 확인해 주세요."
    );
    expect(JSON.stringify(body)).not.toContain("Unexpected token");
  });

  it("너무 큰 본문은 413과 한국어 문구로 내려간다", () => {
    const tooLarge = Object.assign(new Error("request entity too large"), {
      status: 413,
      type: "entity.too.large",
    });

    const { status, body } = catchWith(tooLarge);

    expect(status).toBe(HttpStatus.PAYLOAD_TOO_LARGE);
    expect(body?.code).toBe("PAYLOAD_TOO_LARGE");
    expect(body?.message).toBe(
      "요청 본문이 너무 큽니다. 크기를 줄여 다시 시도해 주세요."
    );
  });
});
