import { Request } from "express";
import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import { PrivateRequestUser } from "@ssurak/db";
import { MODEL_LABEL, ModelName } from "@ssurak/schema";
import { PrismaService } from "src/prisma/prisma.service";
import { exceptionContentsIs } from "src/common/constants/exceptionContents";
import { withParticle } from "src/utils/helper/korean-particle";

type RequestWithClient = Request<Record<string, string>> & {
  user: PrivateRequestUser;
};

export type AccessResult = "GRANTED" | "FORBIDDEN" | "NOT_FOUND";

@Injectable()
export abstract class AccessGuard implements CanActivate {
  constructor(protected prisma: PrismaService) {}

  /**
   * 이 가드가 지키는 리소스. 거절 메시지에 "매장을 찾을 수 없습니다"처럼 들어가고,
   * `details.resource`로 내려가 프론트가 어떤 리소스에서 막혔는지 구분할 수 있다.
   * 역할만 보는 가드처럼 대상 리소스가 없으면 null이다.
   */
  protected abstract readonly resource: ModelName | null;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithClient>();

    if (!request.user) {
      throw new HttpException(
        exceptionContentsIs("UNAUTHORIZED"),
        HttpStatus.UNAUTHORIZED
      );
    }

    const result = await this.proofCanAccess(request.user, request.params);

    if (result === "NOT_FOUND") {
      throw new HttpException(
        {
          code: exceptionContentsIs("NOT_FOUND").code,
          message: this.notFoundMessage(),
          details: { resource: this.resource },
        },
        HttpStatus.NOT_FOUND
      );
    }
    if (result === "FORBIDDEN") {
      throw new HttpException(
        {
          code: exceptionContentsIs("FORBIDDEN").code,
          message: this.forbiddenMessage(),
          details: { resource: this.resource },
        },
        HttpStatus.FORBIDDEN
      );
    }
    return true;
  }

  protected notFoundMessage(): string {
    if (!this.resource) return exceptionContentsIs("NOT_FOUND").message;
    return `${withParticle(MODEL_LABEL[this.resource], "을")} 찾을 수 없습니다. 이미 삭제되었거나 주소가 잘못되었을 수 있습니다.`;
  }

  protected forbiddenMessage(): string {
    if (!this.resource) return exceptionContentsIs("FORBIDDEN").message;
    return `이 ${MODEL_LABEL[this.resource]}에 접근할 권한이 없습니다. 다른 계정으로 로그인했는지 확인해 주세요.`;
  }

  protected abstract proofCanAccess(
    user: PrivateRequestUser,
    params: Record<string, string>
  ): Promise<AccessResult> | AccessResult;

  /**
   * 리소스 존재 여부와 소유 여부를 구분해 접근 결과로 변환한다.
   * - 리소스 없음 → NOT_FOUND
   * - 소유자 불일치 → FORBIDDEN
   * - 소유자 일치 → GRANTED
   */
  protected resolveAccess<T>(
    resource: T | null,
    isOwner: (resource: T) => boolean
  ): AccessResult {
    if (!resource) {
      return "NOT_FOUND";
    }
    return isOwner(resource) ? "GRANTED" : "FORBIDDEN";
  }
}
