import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Put,
  Delete,
  HttpCode,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { MenuService } from "./menu.service";
import type { Owner } from "@ssurak/db";
import { MenuImageService } from "src/common/image/menu-image.service";
import { Client } from "src/decorators/client.decorator";
import {
  PublicMenuDto,
  PublicRestorableMenuDto,
} from "../../dto/response/menu.dto";
import {
  bulkCreateMenusPayloadSchema,
  createMenuPayloadSchema,
  reorderMenusPayloadSchema,
  storeIdAndMenuIdParamsSchema,
  storeIdParamsSchema,
  updateMenuPayloadSchema,
} from "@ssurak/schema";
import {
  DocsMenuGetDeletedList,
  DocsMenuGetList,
  DocsMenuReorder,
  DocsMenuRestore,
} from "src/docs/menu.docs";
import { DocsMenuBulkCreate } from "src/docs/menuDraft.docs";
import {
  BulkCreateMenusPayloadDto,
  CreateMenuPayloadDto,
  ReorderMenusPayloadDto,
  UpdateMenuPayloadDto,
} from "src/dto/request/menu.dto";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { CategoryService } from "./category.service";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { MenuDraftErrors } from "src/docs/menuDraft.docs";
import { MenuErrors } from "src/docs/menu.docs";

@ApiTags("Menu")
@Controller(":storeId/menus")
@JwtAuth(StoreAccessGuard)
export class MenuController {
  constructor(
    private readonly menuService: MenuService,
    private readonly categoryService: CategoryService,
    private readonly menuImageService: MenuImageService
  ) {}

  /** 메뉴 생성 */
  @Post()
  @Validate({
    params: storeIdParamsSchema,
    body: createMenuPayloadSchema,
  })
  async create(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Body() createMenuPayload: CreateMenuPayloadDto
  ): Promise<PublicMenuDto> {
    const created = await this.menuService.createMenu(
      client,
      storeId,
      createMenuPayload
    );

    return PublicMenuDto.schema.parse(this.menuImageService.toView(created));
  }

  @Post("bulk")
  @Validate({
    params: storeIdParamsSchema,
    body: bulkCreateMenusPayloadSchema,
  })
  @DocsMenuBulkCreate()
  @MenuDraftErrors(400, 404)
  async bulkCreate(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Body() bulkCreateMenusPayload: BulkCreateMenusPayloadDto
  ): Promise<PublicMenuDto[]> {
    const created = await this.menuService.bulkCreateMenus(
      client,
      storeId,
      bulkCreateMenusPayload
    );

    return this.menuImageService
      .toViewList(created)
      .map((menu) => PublicMenuDto.schema.parse(menu));
  }

  /** 메뉴 목록 조회 */
  @Get()
  @Validate({ params: storeIdParamsSchema })
  @DocsMenuGetList()
  async list(@Client() client: Owner, @Param("storeId") storeId: string) {
    const categories = await this.categoryService.getCategoryWithMenuList(
      client,
      storeId
    );

    return categories.map((category) => ({
      ...category,
      menus: this.menuImageService.toViewList(category.menus),
    }));
  }

  // 순서 리소스 전체 교체. `:menuId` 라우트보다 먼저 선언해야
  // "reorder"가 메뉴 ID로 잡히지 않는다.
  @Put("reorder")
  @Validate({
    params: storeIdParamsSchema,
    body: reorderMenusPayloadSchema,
  })
  @DocsMenuReorder()
  @MenuErrors(404, 409)
  async reorder(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Body() reorderMenusPayload: ReorderMenusPayloadDto
  ): Promise<PublicMenuDto[]> {
    const reordered = await this.menuService.reorderMenus(
      client,
      storeId,
      reorderMenusPayload
    );

    return this.menuImageService
      .toViewList(reordered)
      .map((menu) => PublicMenuDto.schema.parse(menu));
  }

  @Get("deleted")
  @Validate({ params: storeIdParamsSchema })
  @DocsMenuGetDeletedList()
  async deletedList(
    @Client() client: Owner,
    @Param("storeId") storeId: string
  ): Promise<PublicRestorableMenuDto[]> {
    const deleted = await this.menuService.getRestorableMenus(client, storeId);

    return this.menuImageService
      .toViewList(deleted)
      .map((menu) => PublicRestorableMenuDto.schema.parse(menu));
  }

  /** 특정 메뉴 조회 */
  @Get(":menuId")
  @Validate({ params: storeIdAndMenuIdParamsSchema })
  @MenuErrors(404)
  async unique(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("menuId") menuId: string
  ): Promise<PublicMenuDto> {
    const findMenu = await this.menuService.getMenuUnique(
      client,
      storeId,
      menuId
    );

    return PublicMenuDto.schema.parse(this.menuImageService.toView(findMenu));
  }

  /** 메뉴 수정 */
  @Patch(":menuId")
  @Validate({
    params: storeIdAndMenuIdParamsSchema,
    body: updateMenuPayloadSchema,
  })
  @MenuErrors(404)
  async partialUpdate(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("menuId") menuId: string,
    @Body() updateMenuPayload: UpdateMenuPayloadDto
  ): Promise<PublicMenuDto> {
    const updated = await this.menuService.partialUpdateMenu(
      client,
      storeId,
      menuId,
      updateMenuPayload
    );

    return PublicMenuDto.schema.parse(this.menuImageService.toView(updated));
  }

  @Patch(":menuId/restore")
  @Validate({ params: storeIdAndMenuIdParamsSchema })
  @DocsMenuRestore()
  async restore(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("menuId") menuId: string
  ): Promise<PublicMenuDto> {
    const restored = await this.menuService.restoreMenu(
      client,
      storeId,
      menuId
    );

    return PublicMenuDto.schema.parse(this.menuImageService.toView(restored));
  }

  /** 메뉴 삭제 (소프트 삭제) */
  @Delete(":menuId")
  @HttpCode(204)
  @Validate({ params: storeIdAndMenuIdParamsSchema })
  @MenuErrors(404)
  async delete(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("menuId") menuId: string
  ): Promise<void> {
    await this.menuService.softDeleteMenu(client, storeId, menuId);
  }
}
