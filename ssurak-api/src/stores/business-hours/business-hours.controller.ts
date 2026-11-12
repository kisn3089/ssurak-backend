import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Owner } from "@ssurak/db";
import {
  closureRangeQuerySchema,
  createClosurePayloadSchema,
  replaceBusinessHoursPayloadSchema,
  storeIdAndClosureIdParamsSchema,
  storeIdParamsSchema,
  updateClosurePayloadSchema,
} from "@ssurak/schema";
import { Client } from "src/decorators/client.decorator";
import {
  DocsBusinessHoursGet,
  DocsBusinessHoursReplace,
  DocsBusinessStatusGet,
  DocsClosureCreate,
  DocsClosureUpdate,
} from "src/docs/businessHour.docs";
import {
  ClosureRangeQueryDto,
  CreateClosurePayloadDto,
  ReplaceBusinessHoursPayloadDto,
  UpdateClosurePayloadDto,
} from "src/dto/request/businessHour.dto";
import {
  PublicBusinessHourDto,
  PublicClosureDto,
  StoreOpenStateDto,
} from "src/dto/response/businessHour.dto";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { BusinessHoursService } from "./business-hours.service";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { BusinessHourErrors } from "src/docs/businessHour.docs";

@ApiTags("Store Business Hours")
@Controller(":storeId")
@JwtAuth(StoreAccessGuard)
export class BusinessHoursController {
  constructor(private readonly businessHoursService: BusinessHoursService) {}

  @Get("business-hours")
  @Validate({ params: storeIdParamsSchema })
  @DocsBusinessHoursGet()
  @BusinessHourErrors(404)
  async listHours(
    @Client() client: Owner,
    @Param("storeId") storeId: string
  ): Promise<PublicBusinessHourDto[]> {
    const hours = await this.businessHoursService.getBusinessHours(
      client,
      storeId
    );

    return PublicBusinessHourDto.schema.array().parse(hours);
  }

  @Put("business-hours")
  @Validate({
    params: storeIdParamsSchema,
    body: replaceBusinessHoursPayloadSchema,
  })
  @DocsBusinessHoursReplace()
  @BusinessHourErrors(404)
  async replaceHours(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Body() replacePayload: ReplaceBusinessHoursPayloadDto
  ): Promise<PublicBusinessHourDto[]> {
    const replaced = await this.businessHoursService.replaceBusinessHours(
      client,
      storeId,
      replacePayload
    );

    return PublicBusinessHourDto.schema.array().parse(replaced);
  }

  @Get("business-status")
  @Validate({ params: storeIdParamsSchema })
  @DocsBusinessStatusGet()
  @BusinessHourErrors(404)
  async status(
    @Client() client: Owner,
    @Param("storeId") storeId: string
  ): Promise<StoreOpenStateDto> {
    const state = await this.businessHoursService.getOpenState(client, storeId);

    return StoreOpenStateDto.schema.parse(state);
  }

  /** 휴무일 목록 조회 */
  @Get("closures")
  @Validate({
    params: storeIdParamsSchema,
    query: closureRangeQuerySchema,
  })
  @BusinessHourErrors(404)
  async listClosures(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Query() range: ClosureRangeQueryDto
  ): Promise<PublicClosureDto[]> {
    const closures = await this.businessHoursService.getClosures(
      client,
      storeId,
      range
    );

    return PublicClosureDto.schema.array().parse(closures);
  }

  @Post("closures")
  @Validate({
    params: storeIdParamsSchema,
    body: createClosurePayloadSchema,
  })
  @DocsClosureCreate()
  @BusinessHourErrors(404, 409)
  async createClosure(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Body() createPayload: CreateClosurePayloadDto
  ): Promise<PublicClosureDto> {
    const created = await this.businessHoursService.createClosure(
      client,
      storeId,
      createPayload
    );

    return PublicClosureDto.schema.parse(created);
  }

  @Patch("closures/:closureId")
  @Validate({
    params: storeIdAndClosureIdParamsSchema,
    body: updateClosurePayloadSchema,
  })
  @DocsClosureUpdate()
  @BusinessHourErrors(404)
  async partialUpdateClosure(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("closureId") closureId: string,
    @Body() updatePayload: UpdateClosurePayloadDto
  ): Promise<PublicClosureDto> {
    const updated = await this.businessHoursService.partialUpdateClosure(
      client,
      storeId,
      closureId,
      updatePayload
    );

    return PublicClosureDto.schema.parse(updated);
  }

  /** 휴무일 삭제 */
  @Delete("closures/:closureId")
  @HttpCode(204)
  @Validate({ params: storeIdAndClosureIdParamsSchema })
  @BusinessHourErrors(404)
  async deleteClosure(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("closureId") closureId: string
  ): Promise<void> {
    await this.businessHoursService.deleteClosure(client, storeId, closureId);
  }
}
