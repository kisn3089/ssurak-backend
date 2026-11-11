import { ExecutionContext, HttpStatus } from "@nestjs/common";
import { HttpArgumentsHost } from "@nestjs/common/interfaces";
import { PrivateRequestUser } from "@ssurak/db";
import { describe, expect, it } from "vitest";
import { mockDeep } from "vitest-mock-extended";
import { PrismaService } from "src/prisma/prisma.service";
import { AccessGuard, AccessResult } from "src/utils/guards/access.guard";
import { AdminRoleGuard } from "src/utils/guards/admin-role.guard";
import { expectHttpExceptionAsync } from "test/helpers/expect-http-exception";

const contextWith = (user: unknown): ExecutionContext => {
  const httpHost = mockDeep<HttpArgumentsHost>();
  httpHost.getRequest.mockReturnValue({ user, params: {} });

  const context = mockDeep<ExecutionContext>();
  context.switchToHttp.mockReturnValue(httpHost);
  return context;
};

const owner = mockDeep<PrivateRequestUser>({
  jwt: { role: "owner" },
});

/** 결과를 고정해 메시지만 검증하는 가드 */
class FixedResultGuard extends AccessGuard {
  protected readonly resource = "Menu";

  constructor(private readonly result: AccessResult) {
    super(mockDeep<PrismaService>());
  }

  protected proofCanAccess(): AccessResult {
    return this.result;
  }
}

describe("AccessGuard — 거절 메시지", () => {
  it("리소스가 없으면 어떤 리소스인지 이름으로 알려준다", async () => {
    const response = await expectHttpExceptionAsync(
      () => new FixedResultGuard("NOT_FOUND").canActivate(contextWith(owner)),
      {
        code: "NOT_FOUND",
        status: HttpStatus.NOT_FOUND,
        details: { resource: "Menu" },
      }
    );

    expect(response.message).toBe(
      "메뉴를 찾을 수 없습니다. 이미 삭제되었거나 주소가 잘못되었을 수 있습니다."
    );
  });

  it("소유자가 아니면 어떤 리소스에 대한 권한이 없는지 알려준다", async () => {
    const response = await expectHttpExceptionAsync(
      () => new FixedResultGuard("FORBIDDEN").canActivate(contextWith(owner)),
      {
        code: "FORBIDDEN",
        status: HttpStatus.FORBIDDEN,
        details: { resource: "Menu" },
      }
    );

    expect(response.message).toBe(
      "이 메뉴에 접근할 권한이 없습니다. 다른 계정으로 로그인했는지 확인해 주세요."
    );
  });

  it("로그인 사용자가 없으면 401 UNAUTHORIZED와 재로그인 안내", async () => {
    const response = await expectHttpExceptionAsync(
      () => new FixedResultGuard("GRANTED").canActivate(contextWith(undefined)),
      { code: "UNAUTHORIZED", status: HttpStatus.UNAUTHORIZED }
    );

    expect(response.message).toBe(
      "로그인 정보가 없거나 만료되었습니다. 다시 로그인해 주세요."
    );
  });

  it("역할만 보는 AdminRoleGuard는 관리자 전용 작업이라고 알려준다", async () => {
    const guard = new AdminRoleGuard(mockDeep<PrismaService>());

    const response = await expectHttpExceptionAsync(
      () => guard.canActivate(contextWith(owner)),
      {
        code: "FORBIDDEN",
        status: HttpStatus.FORBIDDEN,
        details: { resource: null },
      }
    );

    expect(response.message).toBe("관리자만 할 수 있는 작업입니다.");
  });
});
