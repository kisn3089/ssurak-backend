import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { OwnerService } from "./owner.service";
import {
  DocsOwnerCreate,
  DocsOwnerDelete,
  DocsOwnerGetList,
  DocsOwnerGetUnique,
  DocsOwnerUpdate,
} from "src/docs/owner.docs";
import {
  createOwnerPayloadSchema,
  ownerIdParamsSchema,
  updateOwnerPayloadSchema,
} from "@ssurak/schema";
import type { Owner } from "@ssurak/db";
import { PublicOwnerDto } from "src/dto/response/owner.dto";
import { Client } from "src/decorators/client.decorator";
import {
  CreateOwnerPayloadDto,
  UpdateOwnerPayloadDto,
} from "src/dto/request/owner.dto";
import { OwnerAccessGuard } from "src/utils/guards/owner-access.guard";
import { AdminRoleGuard } from "src/utils/guards/admin-role.guard";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { Authorize } from "src/decorators/auth.decorator";

@ApiTags("Owner")
@Controller("owners")
@JwtAuth()
export class OwnerController {
  constructor(private readonly ownerService: OwnerService) {}

  // 점주 계정은 admin이 발급한다 — 공개 가입 경로는 없다.
  @Post()
  @Authorize(AdminRoleGuard)
  @Validate({ body: createOwnerPayloadSchema })
  @DocsOwnerCreate()
  async create(
    @Body() createOwnerPayload: CreateOwnerPayloadDto
  ): Promise<PublicOwnerDto> {
    return PublicOwnerDto.schema.parse(
      await this.ownerService.createOwner(createOwnerPayload)
    );
  }

  /** 매장 소유자 목록 조회 */
  @Get()
  @DocsOwnerGetList()
  async list(@Client() owner: Owner): Promise<PublicOwnerDto[]> {
    const owners = await this.ownerService.getOwnerList(owner.id);
    return PublicOwnerDto.schema.array().parse(owners);
  }

  /** 특정 매장 소유자 조회 */
  @Get(":ownerId")
  @Authorize(OwnerAccessGuard)
  @Validate({ params: ownerIdParamsSchema })
  @DocsOwnerGetUnique()
  async unique(@Param("ownerId") ownerId: string): Promise<PublicOwnerDto> {
    return PublicOwnerDto.schema.parse(
      await this.ownerService.getOwnerUniqueById(ownerId)
    );
  }

  /** 매장 소유자 정보 수정 */
  @Patch(":ownerId")
  @Authorize(OwnerAccessGuard)
  @Validate({
    params: ownerIdParamsSchema,
    body: updateOwnerPayloadSchema,
  })
  @DocsOwnerUpdate()
  async partialUpdate(
    @Param("ownerId") ownerId: string,
    @Body() updateOwnerPayloadDto: UpdateOwnerPayloadDto
  ): Promise<PublicOwnerDto> {
    return PublicOwnerDto.schema.parse(
      await this.ownerService.partialUpdateOwner(ownerId, updateOwnerPayloadDto)
    );
  }

  /** 매장 소유자 삭제 */
  @Delete(":ownerId")
  @HttpCode(204)
  @Authorize(OwnerAccessGuard)
  @Validate({ params: ownerIdParamsSchema })
  @DocsOwnerDelete()
  async delete(@Param("ownerId") ownerId: string): Promise<void> {
    await this.ownerService.deleteOwner(ownerId);
  }
}
