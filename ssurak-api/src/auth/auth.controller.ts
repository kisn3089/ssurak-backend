import { Controller, HttpStatus, Post, Res, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthService } from "./services/auth.service";
import {
  DocsAdminSignIn,
  DocsOwnerSignIn,
  DocsRefreshToken,
} from "src/docs/auth.docs";
import { LocalSignInGuard } from "./guards/local-sign-in.guard";
import {
  type Admin,
  type Owner,
  type TokenPayload,
  type User,
} from "@ssurak/db";
import type { Response } from "express";
import { JwtRefreshAuthGuard } from "./guards/jwt-refresh-auth.guard";
import { ZodValidation } from "src/utils/guards/zod-validation.guard";
import { signInPayloadSchema } from "@ssurak/schema";
import { AccessTokenDto } from "src/dto/response/access-token.dto";
import { Client } from "src/decorators/client.decorator";
import { Jwt } from "src/decorators/jwt.decorator";
import { AuthErrors } from "src/docs/auth.docs";

@ApiTags("Auth")
@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** 로그인을 수행하여 토큰을 발급 */
  @Post("owner/signin")
  @UseGuards(
    ZodValidation({
      body: signInPayloadSchema,
      exception: { content: "SIGNIN_FAILED", status: HttpStatus.UNAUTHORIZED },
    }),
    LocalSignInGuard
  )
  @DocsOwnerSignIn()
  @AuthErrors(401)
  async ownerSignIn(
    @Client() owner: Owner,
    @Res({ passthrough: true }) response: Response
  ): Promise<AccessTokenDto> {
    return AccessTokenDto.schema.parse(
      await this.authService.createToken(owner, response, "owner")
    );
  }

  /** 로그인을 수행하여 토큰을 발급 */
  @Post("admin/signin")
  @UseGuards(
    ZodValidation({
      body: signInPayloadSchema,
      exception: { content: "SIGNIN_FAILED", status: HttpStatus.UNAUTHORIZED },
    }),
    LocalSignInGuard
  )
  @DocsAdminSignIn()
  @AuthErrors(401)
  async adminSignIn(
    @Client() admin: Admin,
    @Res({ passthrough: true }) response: Response
  ): Promise<AccessTokenDto> {
    return AccessTokenDto.schema.parse(
      await this.authService.createToken(admin, response, "admin")
    );
  }

  /** 쿠키의 리프레시 토큰으로 액세스 토큰 재발급 */
  @Post("refresh")
  @UseGuards(JwtRefreshAuthGuard)
  @DocsRefreshToken()
  @AuthErrors(401)
  async createTokenByRefreshToken(
    @Client() user: User,
    @Jwt() jwt: TokenPayload,
    @Res({ passthrough: true }) response: Response
  ): Promise<AccessTokenDto> {
    return AccessTokenDto.schema.parse(
      await this.authService.createToken(user, response, jwt.role)
    );
  }
}
