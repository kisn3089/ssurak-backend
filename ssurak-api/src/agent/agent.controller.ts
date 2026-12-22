import { Controller, HttpCode, Param, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Owner } from "@ssurak/db";
import { storeIdAndRunIdParamsSchema } from "@ssurak/schema";
import { Client } from "src/decorators/client.decorator";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { AgentErrors } from "src/docs/agent.docs";
import { AgentApplyResultDto } from "src/dto/response/agent.dto";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { AgentApplyService } from "./agent-apply.service";

@ApiTags("Agent")
@Controller("stores/:storeId")
@JwtAuth(StoreAccessGuard)
export class AgentController {
  constructor(private readonly agentApplyService: AgentApplyService) {}

  /**
   * 운영 도우미 변경안 적용
   *
   * 본문이 없다. 서버에 저장된 변경안만 적용한다. 항목마다 기존 메뉴 수정·휴무 등록 API를 호출하므로 일부만 성공할 수 있다.
   * 이미 적용한 변경안은 저장된 결과를 돌려주며, 적용 중이거나 중단됐으면 `complete: false`다.
   */
  @Post("runs/:runId/apply")
  @HttpCode(200)
  @Validate({ params: storeIdAndRunIdParamsSchema })
  @AgentErrors(404, 409, 503)
  async apply(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Param("runId") runId: string
  ): Promise<AgentApplyResultDto> {
    const result = await this.agentApplyService.apply(client, storeId, runId);

    return AgentApplyResultDto.schema.parse(result);
  }
}
