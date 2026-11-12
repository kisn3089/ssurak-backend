import {
  Body,
  Controller,
  Delete,
  Get,
  NotImplementedException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { StoresService } from "./stores.service";
import { Client } from "src/decorators/client.decorator";
import type { Owner, User } from "@ssurak/db";
import {
  createStorePayloadSchema,
  storeIdParamsSchema,
  updateStorePayloadSchema,
} from "@ssurak/schema";
import { PublicStoreDto } from "src/dto/response/store.dto";
import {
  CreateStorePayloadDto,
  UpdateStorePayloadDto,
} from "src/dto/request/store.dto";
import {
  DocsStoreCreate,
  DocsStoreDelete,
  DocsStoreGetList,
  DocsStoreGetUnique,
  DocsStoreUpdate,
} from "src/docs/store.docs";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { Authorize } from "src/decorators/auth.decorator";

@ApiTags("Store")
@Controller()
@JwtAuth()
export class StoresController {
  constructor(private readonly storeService: StoresService) {}

  /** 매장 생성 */
  @Post()
  @Validate({ body: createStorePayloadSchema })
  @DocsStoreCreate()
  async create(
    @Client() client: Owner,
    @Body() createStorePayload: CreateStorePayloadDto
  ): Promise<PublicStoreDto> {
    const created = await this.storeService.createStore(
      client,
      createStorePayload
    );

    return PublicStoreDto.schema.parse(created);
  }

  /** 매장 목록 조회 */
  @Get()
  @DocsStoreGetList()
  async list(@Client() user: User): Promise<PublicStoreDto[]> {
    const stores = await this.storeService.getStoreList(user);
    return PublicStoreDto.schema.array().parse(stores);
  }

  /** 특정 매장 조회 */
  @Get(":storeId")
  @Authorize(StoreAccessGuard)
  @Validate({ params: storeIdParamsSchema })
  @DocsStoreGetUnique()
  async unique(
    @Client() user: User,
    @Param("storeId") storeId: string
  ): Promise<PublicStoreDto> {
    return PublicStoreDto.schema.parse(
      await this.storeService.getStoreUnique(user, storeId)
    );
  }

  /** 매장 수정 */
  @Patch(":storeId")
  @Authorize(StoreAccessGuard)
  @Validate({
    params: storeIdParamsSchema,
    body: updateStorePayloadSchema,
  })
  @DocsStoreUpdate()
  async partialUpdate(
    @Client() user: User,
    @Param("storeId") storeId: string,
    @Body() updateStorePayload: UpdateStorePayloadDto
  ): Promise<PublicStoreDto> {
    const updated = await this.storeService.partialUpdateStore(
      user,
      storeId,
      updateStorePayload
    );

    return PublicStoreDto.schema.parse(updated);
  }

  /** 매장 삭제 */
  @Delete(":storeId")
  @Authorize(StoreAccessGuard)
  @Validate({ params: storeIdParamsSchema })
  @DocsStoreDelete()
  delete(): void {
    throw new NotImplementedException("아직 지원하지 않는 기능입니다.");
  }
}
