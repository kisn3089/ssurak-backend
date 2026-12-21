import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Owner } from "@ssurak/db";
import {
  agentMessagePayloadSchema,
  agentStreamEventSchema,
  storeIdAndRunIdParamsSchema,
  storeIdParamsSchema,
} from "@ssurak/schema";
import type { Request, Response } from "express";
import { exceptionContentsIs } from "src/common/constants/exceptionContents";
import { Client } from "src/decorators/client.decorator";
import { JwtAuth } from "src/decorators/auth.decorator";
import { Validate } from "src/decorators/validate.decorator";
import { AgentErrors, DocsAgentMessages } from "src/docs/agent.docs";
import { AgentMessagePayloadDto } from "src/dto/request/agent.dto";
import { AgentApplyResultDto } from "src/dto/response/agent.dto";
import { StoreAccessGuard } from "src/utils/guards/store-access.guard";
import { AgentApplyService } from "./agent-apply.service";
import { AgentService } from "./agent.service";
import { openSse } from "./sse";

@ApiTags("Agent")
@Controller("stores/:storeId")
@JwtAuth(StoreAccessGuard)
export class AgentController {
  private readonly logger = new Logger(AgentController.name);

  constructor(
    private readonly agentService: AgentService,
    private readonly agentApplyService: AgentApplyService
  ) {}

  /**
   * 운영 도우미에게 메시지 보내기
   *
   * 응답은 text/event-stream이다. `@Sse()`는 GET만 지원해 `@Res()`로 직접 쓴다.
   * prepare의 예외(404·429·503)는 헤더를 보내기 전이라 일반 JSON 오류가 되고, 그 뒤의 오류는 error 이벤트다.
   */
  @Post("messages")
  @HttpCode(200)
  @Validate({ params: storeIdParamsSchema, body: agentMessagePayloadSchema })
  @DocsAgentMessages()
  @AgentErrors(404, 429, 503)
  async messages(
    @Client() client: Owner,
    @Param("storeId") storeId: string,
    @Body() payload: AgentMessagePayloadDto,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const turn = await this.agentService.prepare(
      client,
      storeId,
      payload,
      clientIp(req)
    );
    const sse = openSse(res, agentStreamEventSchema);
    try {
      for await (const event of this.agentService.run(turn, sse.signal)) {
        sse.send(event);
      }
    } catch (error) {
      this.logger.error(
        error instanceof Error ? (error.stack ?? error.message) : String(error)
      );
      const { code, message } = exceptionContentsIs("AGENT_UPSTREAM_FAILED");
      sse.send({ type: "error", code, message });
      sse.send({ type: "done", status: "FAILED" });
    } finally {
      sse.close();
    }
  }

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

/**
 * 운영은 Cloudflare Tunnel 뒤라 req.ip가 모두 cloudflared 컨테이너 주소다.
 * API 포트는 외부에 열려 있지 않아 CF-Connecting-IP를 직접 위조해 들어올 수 없다.
 * shortcut: 터널 밖에 API를 공개하면 이 헤더를 믿으면 안 된다. 그때 trust proxy로 바꾼다.
 */
function clientIp(req: Request): string {
  const header = req.headers["cf-connecting-ip"];
  if (typeof header === "string" && header) return header;
  return req.ip ?? "unknown";
}
