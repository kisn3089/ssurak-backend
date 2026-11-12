import { Controller, Param, Get, Body, Patch } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import {
  DocsSessionGetList,
  DocsSessionGetUnique,
  DocsSessionUpdate,
} from "src/docs/tableSession.docs";
import {
  updateSessionPayloadSchema,
  storeIdParamsSchema,
  storeIdAndSessionIdSchema,
  updateCustomerSessionPayloadSchema,
} from "@ssurak/schema";
import type { z } from "zod";
import { SessionService } from "./session.service";
import { PublicSessionWithTableDto } from "src/dto/response/session.dto";
import { PublicTableSessionDto } from "src/dto/response/table.dto";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";

export type UpdateTableSessionDto = z.infer<typeof updateSessionPayloadSchema>;
export type UpdateCustomerTableSessionDto = z.infer<
  typeof updateCustomerSessionPayloadSchema
>;

@ApiTags("Table Session")
@Controller()
@JwtAuth(StoreAccessGuard)
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  /** 세션 목록 조회 (매장 소유자) */
  @Get(":storeId/sessions")
  @Validate({ params: storeIdParamsSchema })
  @DocsSessionGetList()
  async list(
    @Param("storeId") storeId: string
  ): Promise<PublicSessionWithTableDto[]> {
    const sessions = await this.sessionService.getSessionList(storeId);
    return PublicSessionWithTableDto.schema.array().parse(sessions);
  }

  /** 특정 세션 조회 (매장 소유자) */
  @Get(":storeId/sessions/:sessionId")
  @Validate({ params: storeIdAndSessionIdSchema })
  @DocsSessionGetUnique()
  async unique(
    @Param("storeId") storeId: string,
    @Param("sessionId") sessionId: string
  ): Promise<PublicSessionWithTableDto> {
    return PublicSessionWithTableDto.schema.parse(
      await this.sessionService.getSessionUniqueByOwner({ sessionId, storeId })
    );
  }

  /** 세션 수정 (만료 연장 등) */
  @Patch(":storeId/sessions/:sessionId")
  @Validate({
    params: storeIdAndSessionIdSchema,
    body: updateSessionPayloadSchema,
  })
  @DocsSessionUpdate()
  async partialUpdate(
    @Param("storeId") storeId: string,
    @Param("sessionId") sessionId: string,
    @Body() updateSessionPayload: UpdateTableSessionDto
  ): Promise<PublicTableSessionDto> {
    return PublicTableSessionDto.schema.parse(
      await this.sessionService.getSessionAndPartialUpdate(
        { storeId, sessionId },
        updateSessionPayload
      )
    );
  }
}
