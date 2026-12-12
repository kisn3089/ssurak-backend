import {
  Body,
  Controller,
  Param,
  Post,
  Get,
  Patch,
  Delete,
  Query,
  HttpCode,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { TableService } from "./table.service";
import {
  DocsTableCreate,
  DocsTableGetList,
  DocsTableGetUnique,
  DocsTableUpdate,
} from "src/docs/table.docs";
import {
  createTablePayloadSchema,
  storeIdAndTableIdParamsSchema,
  storeIdParamsSchema,
  type TableListQuery,
  tableListQuerySchema,
  updateTablePayloadSchema,
} from "@ssurak/schema";
import type { PublicTable } from "@ssurak/db";
import {
  CreateTablePayloadDto,
  UpdateTablePayloadDto,
} from "src/dto/request/table.dto";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { TableErrors } from "src/docs/table.docs";

@ApiTags("Table")
@Controller(":storeId/tables")
@JwtAuth(StoreAccessGuard)
export class TableController {
  constructor(private readonly tableService: TableService) {}

  /** 테이블 생성 */
  @Post()
  @Validate({
    params: storeIdParamsSchema,
    body: createTablePayloadSchema,
  })
  @DocsTableCreate()
  async create(
    @Param("storeId") storeId: string,
    @Body() createTablePayload: CreateTablePayloadDto
  ): Promise<PublicTable> {
    return await this.tableService.createTable(storeId, createTablePayload);
  }

  /** 테이블 목록 조회 */
  @Get()
  @Validate({ params: storeIdParamsSchema, query: tableListQuerySchema })
  @DocsTableGetList()
  async list(
    @Param("storeId") storeId: string,
    @Query() query?: TableListQuery
  ): Promise<PublicTable[]> {
    return await this.tableService.getTableList(storeId, query);
  }

  /** 특정 테이블 조회 */
  @Get(":tableId")
  @Validate({ params: storeIdAndTableIdParamsSchema })
  @DocsTableGetUnique()
  @TableErrors(404)
  async unique(
    @Param("storeId") storeId: string,
    @Param("tableId") tableId: string
  ): Promise<PublicTable> {
    return await this.tableService.getTableUnique({ storeId, tableId });
  }

  /** 테이블 정보 수정 */
  @Patch(":tableId")
  @Validate({
    params: storeIdAndTableIdParamsSchema,
    body: updateTablePayloadSchema,
  })
  @DocsTableUpdate()
  @TableErrors(404)
  async partialUpdate(
    @Param("storeId") storeId: string,
    @Param("tableId") tableId: string,
    @Body() updateTablePayload: UpdateTablePayloadDto
  ): Promise<PublicTable> {
    return await this.tableService.partialUpdateTable(
      { storeId, tableId },
      updateTablePayload
    );
  }

  /** 테이블 삭제 */
  @Delete(":tableId")
  @HttpCode(204)
  @Validate({ params: storeIdAndTableIdParamsSchema })
  @TableErrors(404)
  async delete(
    @Param("storeId") storeId: string,
    @Param("tableId") tableId: string
  ): Promise<void> {
    await this.tableService.deleteTable({ storeId, tableId });
  }
}
