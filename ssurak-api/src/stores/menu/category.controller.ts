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
import { CategoryService } from "./category.service";
import {
  createCategoryPayloadSchema,
  reorderCategoriesPayloadSchema,
  storeIdAndCategoryIdParamsSchema,
  storeIdParamsSchema,
  updateCategoryPayloadSchema,
} from "@ssurak/schema";
import { Client } from "src/decorators/client.decorator";
import type { Owner } from "@ssurak/db";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { PublicCategoryDto } from "src/dto/response/category.dto";
import {
  CreateCategoryPayloadDto,
  ReorderCategoriesPayloadDto,
  UpdateCategoryPayloadDto,
} from "src/dto/request/category.dto";
import {
  DocsCategoryCreate,
  DocsCategoryDelete,
  DocsCategoryGetList,
  DocsCategoryGetUnique,
  DocsCategoryReorder,
  DocsCategoryUpdate,
} from "src/docs/category.docs";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";

@ApiTags("Category")
@Controller(":storeId/categories")
@JwtAuth(StoreAccessGuard)
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  /** 카테고리 생성 */
  @Post()
  @Validate({
    params: storeIdParamsSchema,
    body: createCategoryPayloadSchema,
  })
  @DocsCategoryCreate()
  async create(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Body() createCategoryPayload: CreateCategoryPayloadDto
  ): Promise<PublicCategoryDto> {
    const created = await this.categoryService.createCategory(
      client,
      storeId,
      createCategoryPayload
    );

    return PublicCategoryDto.schema.parse(created);
  }

  /** 카테고리 목록 조회 */
  @Get()
  @Validate({ params: storeIdParamsSchema })
  @DocsCategoryGetList()
  async list(
    @Client() client: Owner,
    @Param("storeId") storeId: string
  ): Promise<PublicCategoryDto[]> {
    const categories = await this.categoryService.getCategoryList(
      client,
      storeId
    );

    return categories.map((category) =>
      PublicCategoryDto.schema.parse(category)
    );
  }

  @Put("reorder")
  @Validate({
    params: storeIdParamsSchema,
    body: reorderCategoriesPayloadSchema,
  })
  @DocsCategoryReorder()
  async reorder(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Body() reorderCategoriesPayload: ReorderCategoriesPayloadDto
  ): Promise<PublicCategoryDto[]> {
    const reordered = await this.categoryService.reorderCategories(
      client,
      storeId,
      reorderCategoriesPayload
    );

    return reordered.map((category) =>
      PublicCategoryDto.schema.parse(category)
    );
  }

  /** 특정 카테고리 조회 */
  @Get(":categoryId")
  @Validate({ params: storeIdAndCategoryIdParamsSchema })
  @DocsCategoryGetUnique()
  async unique(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("categoryId") categoryId: string
  ): Promise<PublicCategoryDto> {
    const category = await this.categoryService.getCategoryUnique(
      client,
      storeId,
      categoryId
    );

    return PublicCategoryDto.schema.parse(category);
  }

  /** 카테고리 수정 */
  @Patch(":categoryId")
  @Validate({
    params: storeIdAndCategoryIdParamsSchema,
    body: updateCategoryPayloadSchema,
  })
  @DocsCategoryUpdate()
  async partialUpdate(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("categoryId") categoryId: string,
    @Body() updateCategoryPayload: UpdateCategoryPayloadDto
  ): Promise<PublicCategoryDto> {
    const updated = await this.categoryService.partialUpdateCategory(
      client,
      storeId,
      categoryId,
      updateCategoryPayload
    );

    return PublicCategoryDto.schema.parse(updated);
  }

  /** 카테고리 삭제 */
  @Delete(":categoryId")
  @HttpCode(204)
  @Validate({ params: storeIdAndCategoryIdParamsSchema })
  @DocsCategoryDelete()
  async delete(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("categoryId") categoryId: string
  ): Promise<void> {
    await this.categoryService.deleteCategory(client, storeId, categoryId);
  }
}
