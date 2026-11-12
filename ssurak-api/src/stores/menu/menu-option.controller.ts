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
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Owner } from "@ssurak/db";
import {
  createMenuOptionPayloadSchema,
  createOptionChoicePayloadSchema,
  reorderMenuOptionsPayloadSchema,
  reorderOptionChoicesPayloadSchema,
  storeIdAndChoiceIdParamsSchema,
  storeIdAndMenuIdParamsSchema,
  storeIdAndOptionIdParamsSchema,
  updateMenuOptionPayloadSchema,
  updateOptionChoicePayloadSchema,
} from "@ssurak/schema";
import { Client } from "src/decorators/client.decorator";
import {
  DocsMenuOptionCreate,
  DocsMenuOptionDelete,
  DocsMenuOptionGetList,
  DocsMenuOptionGetUnique,
  DocsMenuOptionReorder,
  DocsMenuOptionUpdate,
  DocsOptionChoiceDelete,
  DocsOptionChoiceGetList,
  DocsOptionChoiceReorder,
  DocsOptionChoiceUpdate,
} from "src/docs/menuOption.docs";
import {
  CreateMenuOptionPayloadDto,
  CreateOptionChoicePayloadDto,
  ReorderMenuOptionsPayloadDto,
  ReorderOptionChoicesPayloadDto,
  UpdateMenuOptionPayloadDto,
  UpdateOptionChoicePayloadDto,
} from "src/dto/request/menuOption.dto";
import {
  PublicMenuOptionDto,
  PublicOptionChoiceDto,
} from "src/dto/response/menuOption.dto";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { MenuOptionChoiceService } from "./menu-option-choice.service";
import { MenuOptionService } from "./menu-option.service";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { MenuOptionErrors } from "src/docs/menuOption.docs";

/**
 * 메뉴 옵션·선택지 관리.
 *
 * 생성만 부모 아래에 중첩하고(어디에 붙일지 알아야 하므로), 개별 리소스는 publicId로
 * 직접 주소를 매긴다. 옵션은 메뉴 응답에 실리지 않으므로 조회도 여기서 한다 —
 * 옵션만 바뀌었을 때 메뉴 캐시까지 무효화하지 않기 위한 분리다.
 */
@ApiTags("Menu Option")
@Controller(":storeId")
@JwtAuth(StoreAccessGuard)
export class MenuOptionController {
  constructor(
    private readonly menuOptionService: MenuOptionService,
    private readonly menuOptionChoiceService: MenuOptionChoiceService
  ) {}

  @Get("menus/:menuId/options")
  @Validate({ params: storeIdAndMenuIdParamsSchema })
  @DocsMenuOptionGetList()
  @MenuOptionErrors(404)
  async optionList(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("menuId") menuId: string
  ): Promise<PublicMenuOptionDto[]> {
    const options = await this.menuOptionService.getOptionList(
      client,
      storeId,
      menuId
    );

    return options.map((option) => PublicMenuOptionDto.schema.parse(option));
  }

  @Post("menus/:menuId/options")
  @Validate({
    params: storeIdAndMenuIdParamsSchema,
    body: createMenuOptionPayloadSchema,
  })
  @DocsMenuOptionCreate()
  @MenuOptionErrors(400, 404, 409)
  async createOption(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("menuId") menuId: string,
    @Body() payload: CreateMenuOptionPayloadDto
  ): Promise<PublicMenuOptionDto> {
    const created = await this.menuOptionService.createOption(
      client,
      storeId,
      menuId,
      payload
    );

    return PublicMenuOptionDto.schema.parse(created);
  }

  @Put("menus/:menuId/options/reorder")
  @Validate({
    params: storeIdAndMenuIdParamsSchema,
    body: reorderMenuOptionsPayloadSchema,
  })
  @DocsMenuOptionReorder()
  @MenuOptionErrors(400, 404, {
    409: "요청한 목록이 현재 집합과 불일치(stale 목록), 또는 같은 매장의 다른 정렬 변경이 처리 중(REORDER_IN_PROGRESS)",
  })
  async reorderOptions(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("menuId") menuId: string,
    @Body() payload: ReorderMenuOptionsPayloadDto
  ): Promise<PublicMenuOptionDto[]> {
    const reordered = await this.menuOptionService.reorderOptions(
      client,
      storeId,
      menuId,
      payload
    );

    return reordered.map((option) => PublicMenuOptionDto.schema.parse(option));
  }

  @Get("options/:optionId")
  @Validate({ params: storeIdAndOptionIdParamsSchema })
  @DocsMenuOptionGetUnique()
  @MenuOptionErrors(404)
  async optionUnique(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("optionId") optionId: string
  ): Promise<PublicMenuOptionDto> {
    const option = await this.menuOptionService.getOption(
      client,
      storeId,
      optionId
    );

    return PublicMenuOptionDto.schema.parse(option);
  }

  @Patch("options/:optionId")
  @Validate({
    params: storeIdAndOptionIdParamsSchema,
    body: updateMenuOptionPayloadSchema,
  })
  @DocsMenuOptionUpdate()
  @MenuOptionErrors(400, 404, 409)
  async updateOption(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("optionId") optionId: string,
    @Body() payload: UpdateMenuOptionPayloadDto
  ): Promise<PublicMenuOptionDto> {
    const updated = await this.menuOptionService.updateOption(
      client,
      storeId,
      optionId,
      payload
    );

    return PublicMenuOptionDto.schema.parse(updated);
  }

  @Delete("options/:optionId")
  @HttpCode(204)
  @Validate({ params: storeIdAndOptionIdParamsSchema })
  @DocsMenuOptionDelete()
  @MenuOptionErrors(404)
  async deleteOption(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("optionId") optionId: string
  ): Promise<void> {
    await this.menuOptionService.deleteOption(client, storeId, optionId);
  }

  @Get("options/:optionId/choices")
  @Validate({ params: storeIdAndOptionIdParamsSchema })
  @DocsOptionChoiceGetList()
  @MenuOptionErrors(404)
  async choiceList(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("optionId") optionId: string
  ): Promise<PublicOptionChoiceDto[]> {
    const choices = await this.menuOptionChoiceService.getChoiceList(
      client,
      storeId,
      optionId
    );

    return choices.map((choice) => PublicOptionChoiceDto.schema.parse(choice));
  }

  // "reorder"가 선택지 ID로 잡히지 않도록 :choiceId 라우트보다 먼저 선언한다.
  @Put("options/:optionId/choices/reorder")
  @Validate({
    params: storeIdAndOptionIdParamsSchema,
    body: reorderOptionChoicesPayloadSchema,
  })
  @DocsOptionChoiceReorder()
  @MenuOptionErrors(400, 404, {
    409: "요청한 목록이 현재 집합과 불일치(stale 목록), 또는 같은 매장의 다른 정렬 변경이 처리 중(REORDER_IN_PROGRESS)",
  })
  async reorderChoices(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("optionId") optionId: string,
    @Body() payload: ReorderOptionChoicesPayloadDto
  ): Promise<PublicOptionChoiceDto[]> {
    const reordered = await this.menuOptionChoiceService.reorderChoices(
      client,
      storeId,
      optionId,
      payload
    );

    return reordered.map((choice) =>
      PublicOptionChoiceDto.schema.parse(choice)
    );
  }

  /** 옵션 선택지 추가 */
  @Post("options/:optionId/choices")
  @Validate({
    params: storeIdAndOptionIdParamsSchema,
    body: createOptionChoicePayloadSchema,
  })
  @MenuOptionErrors(400, 404, 409)
  async createChoice(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("optionId") optionId: string,
    @Body() payload: CreateOptionChoicePayloadDto
  ): Promise<PublicOptionChoiceDto> {
    const created = await this.menuOptionChoiceService.createChoice(
      client,
      storeId,
      optionId,
      payload
    );

    return PublicOptionChoiceDto.schema.parse(created);
  }

  /** 옵션 선택지 단건 조회 */
  @Get("choices/:choiceId")
  @Validate({ params: storeIdAndChoiceIdParamsSchema })
  @MenuOptionErrors(404)
  async choiceUnique(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("choiceId") choiceId: string
  ): Promise<PublicOptionChoiceDto> {
    const choice = await this.menuOptionChoiceService.getChoice(
      client,
      storeId,
      choiceId
    );

    return PublicOptionChoiceDto.schema.parse(choice);
  }

  @Patch("choices/:choiceId")
  @Validate({
    params: storeIdAndChoiceIdParamsSchema,
    body: updateOptionChoicePayloadSchema,
  })
  @DocsOptionChoiceUpdate()
  @MenuOptionErrors(400, 404, 409)
  async updateChoice(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("choiceId") choiceId: string,
    @Body() payload: UpdateOptionChoicePayloadDto
  ): Promise<PublicOptionChoiceDto> {
    const updated = await this.menuOptionChoiceService.updateChoice(
      client,
      storeId,
      choiceId,
      payload
    );

    return PublicOptionChoiceDto.schema.parse(updated);
  }

  @Delete("choices/:choiceId")
  @HttpCode(204)
  @Validate({ params: storeIdAndChoiceIdParamsSchema })
  @DocsOptionChoiceDelete()
  @MenuOptionErrors(400, 404, {
    409: "옵션의 마지막 선택지는 삭제할 수 없음(MENU_OPTION_LAST_CHOICE)",
  })
  async deleteChoice(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("choiceId") choiceId: string
  ): Promise<void> {
    await this.menuOptionChoiceService.deleteChoice(client, storeId, choiceId);
  }
}
