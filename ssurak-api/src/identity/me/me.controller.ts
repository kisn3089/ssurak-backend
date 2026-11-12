import { Controller, Get, HttpException, HttpStatus } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Client } from "src/decorators/client.decorator";
import type { TokenPayload, User } from "@ssurak/db";
import { DocsMeFind } from "src/docs/me.docs";
import { PublicOwnerDto } from "src/dto/response/owner.dto";
import { PublicAdminDto } from "src/dto/response/admin.dto";
import { Jwt } from "src/decorators/jwt.decorator";
import { exceptionContentsIs } from "src/common/constants/exceptionContents";
import { JwtAuth } from "src/decorators/auth.decorator";

@ApiTags("Me")
@Controller("me")
@JwtAuth()
export class MeController {
  constructor() {}

  /** 현재 로그인한 사용자 정보 조회 */
  @Get()
  @DocsMeFind()
  findMe(
    @Client() user: User,
    @Jwt() jwt: TokenPayload
  ): PublicOwnerDto | PublicAdminDto {
    switch (jwt.role) {
      case "owner":
        return PublicOwnerDto.schema.parse(user);
      case "admin":
        return PublicAdminDto.schema.parse(user);
      default:
        throw new HttpException(
          exceptionContentsIs("INVALID_ROLE"),
          HttpStatus.BAD_REQUEST
        );
    }
  }
}
