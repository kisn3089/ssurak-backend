import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createId } from "@paralleldrive/cuid2";
import {
  AgentRunStatus,
  type AgentProposal,
  type AgentRunStep,
  type Owner,
} from "@ssurak/db";
import type { AgentMessagePayload, AgentStreamEvent } from "@ssurak/schema";
import { Redis } from "ioredis";
import type { ResponseInputItem } from "openai/resources/responses/responses";
import {
  exceptionContentsIs,
  type ExceptionContentKeys,
} from "src/common/constants/exceptionContents";
import { PrismaService } from "src/prisma/prisma.service";
import { RATE_REFUND_SCRIPT, rateCountOf } from "src/redis/fixed-window-rate";
import { REDIS_CLIENT } from "src/redis/redis.provider";
import { BusinessHoursService } from "src/stores/business-hours/business-hours.service";
import {
  AGENT_MODEL_CLIENT,
  AgentUpstreamError,
  type AgentFunctionCall,
  type AgentModelClient,
  type AgentModelTurn,
} from "./agent.client";
import {
  AGENT_INSTRUCTIONS,
  buildDateContext,
  buildInput,
  type HistoryRun,
} from "./agent.prompt";
import {
  AGENT_TOOLS,
  AgentToolbox,
  isReadTool,
  PROPOSE_TOOL,
  toolLabel,
  type ToolboxStore,
} from "./agent.tools";

/** 변경안 유효 시간. AGENT_PROPOSAL_EXPIRED 문구(10분)와 함께 바꾼다. */
export const PROPOSAL_TTL_MS = 10 * 60 * 1000;
export const MAX_MODEL_CALLS = 6;
export const MAX_TOOL_CALLS = 10;
const MAX_PROPOSAL_ATTEMPTS = 2;
const HISTORY_RUNS = 6;
const DAILY_KEY_TTL_SECONDS = 2 * 24 * 60 * 60;
const PROPOSED_TEXT = "변경안을 확인한 뒤 [적용]을 눌러 주세요.";

export type AgentTurn = {
  client: Owner;
  store: ToolboxStore;
  runId: string;
  threadId: string;
  message: string;
  history: HistoryRun[];
  rateKeys: string[];
};

/** 실행 한 번 동안 쌓이는 상태 */
type RunState = {
  steps: AgentRunStep[];
  reply: string;
  modelCalls: number;
  toolCalls: number;
  proposalAttempts: number;
  completedTurns: number;
  inputTokens: number;
  outputTokens: number;
};

type Outcome =
  | { status: "ANSWERED" }
  | { status: "PROPOSED"; proposal: AgentProposal }
  | { status: "FAILED"; code: ExceptionContentKeys };

const rateKeyOf = (ownerPublicId: string, ip: string) =>
  `agent:rate:${ownerPublicId}:${ip}`;
const dailyKeyOf = (now: Date) =>
  `agent:daily:${now.toISOString().slice(0, 10)}`;

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private readonly enabled: boolean;
  private readonly rateLimit: number;
  private readonly rateWindowHours: number;
  private readonly dailyLimit: number;
  private readonly runTimeoutMs: number;

  constructor(
    private readonly prismaService: PrismaService,
    private readonly businessHoursService: BusinessHoursService,
    @Inject(AGENT_MODEL_CLIENT) private readonly model: AgentModelClient,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    configService: ConfigService
  ) {
    this.enabled = configService.get<boolean>("AGENT_ENABLED", false);
    this.rateLimit = configService.getOrThrow<number>("AGENT_RATE_LIMIT");
    this.rateWindowHours = configService.getOrThrow<number>(
      "AGENT_RATE_WINDOW_HOURS"
    );
    this.dailyLimit = configService.getOrThrow<number>("AGENT_DAILY_LIMIT");
    this.runTimeoutMs = configService.getOrThrow<number>(
      "AGENT_RUN_TIMEOUT_MS"
    );
  }

  /** SSE 헤더를 보내기 전 단계. 여기서 던진 예외는 일반 JSON 오류 응답이 된다. */
  async prepare(
    client: Owner,
    storeId: string,
    payload: AgentMessagePayload,
    ip: string
  ): Promise<AgentTurn> {
    if (!this.enabled) {
      throw new HttpException(
        exceptionContentsIs("AGENT_DISABLED"),
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    const store = await this.prismaService.store.findFirstOrThrow({
      where: { publicId: storeId, ownerId: client.id },
      select: {
        id: true,
        publicId: true,
        timezone: true,
        businessDayCutoff: true,
      },
    });

    const threadId = payload.threadId ?? createId();
    // threadId는 클라이언트 값이라 항상 점주·매장과 함께 조회한다
    const history = await this.prismaService.agentRun.findMany({
      where: { ownerId: client.id, storeId: store.id, threadId },
      orderBy: { createdAt: "desc" },
      take: HISTORY_RUNS,
      select: { message: true, reply: true, status: true, proposal: true },
    });

    const rateKeys = await this.consumeRate(client.publicId, ip);

    return {
      client,
      store,
      runId: createId(),
      threadId,
      message: payload.message,
      history: history.reverse(),
      rateKeys,
    };
  }

  /**
   * 도구 루프. 모델 호출 최대 6회, 도구 호출 최대 10회, 전체 AGENT_RUN_TIMEOUT_MS.
   * 조회 도구는 바로 실행하고, propose_changes가 검증을 통과하면 변경안으로 끝낸다.
   */
  async *run(
    turn: AgentTurn,
    clientSignal: AbortSignal
  ): AsyncGenerator<AgentStreamEvent> {
    const startedAt = Date.now();
    const signal = AbortSignal.any([
      clientSignal,
      AbortSignal.timeout(this.runTimeoutMs),
    ]);
    const toolbox = new AgentToolbox(
      this.prismaService,
      this.businessHoursService,
      turn.client,
      turn.store,
      new Date()
    );
    const state: RunState = {
      steps: [],
      reply: "",
      modelCalls: 0,
      toolCalls: 0,
      proposalAttempts: 0,
      completedTurns: 0,
      inputTokens: 0,
      outputTokens: 0,
    };
    const input = buildInput(
      turn.history,
      buildDateContext(toolbox.today, turn.store.timezone),
      turn.message
    );

    yield { type: "run", runId: turn.runId, threadId: turn.threadId };

    let outcome: Outcome;
    let failureCode: string | undefined;
    try {
      outcome = yield* this.loop(input, toolbox, state, signal);
    } catch (error) {
      if (clientSignal.aborted) {
        // 화면이 닫혔다. 보낼 곳이 없으니 기록만 남긴다.
        await this.save(
          turn,
          state,
          { status: "FAILED", code: "AGENT_UPSTREAM_FAILED" },
          startedAt,
          "CLIENT_ABORTED"
        );
        return;
      }
      // 모델 실패·시간 초과가 아니면 도구 실행(DB) 등 서버 쪽 오류다. 점주에게는 같은 실패로 보이되 기록은 구분한다.
      const internal =
        !signal.aborted && !(error instanceof AgentUpstreamError);
      if (internal) {
        this.logger.error(
          `agent run ${turn.runId} internal error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`
        );
      } else {
        this.logger.warn(
          `agent run ${turn.runId} upstream failed: ${String(error)}`
        );
      }
      outcome = { status: "FAILED", code: "AGENT_UPSTREAM_FAILED" };
      failureCode = internal ? "INTERNAL_ERROR" : undefined;
      if (state.completedTurns === 0) await this.refundRate(turn.rateKeys);
    }

    const expiresAt = await this.save(
      turn,
      state,
      outcome,
      startedAt,
      failureCode
    );

    if (outcome.status === "PROPOSED" && expiresAt) {
      yield {
        type: "text-delta",
        delta: `${state.reply ? "\n\n" : ""}${PROPOSED_TEXT}`,
      };
      yield { type: "proposal", proposal: outcome.proposal, expiresAt };
    }
    if (outcome.status === "FAILED") {
      const { code, message } = exceptionContentsIs(outcome.code);
      yield { type: "error", code, message };
    }
    yield { type: "done", status: outcome.status };
  }

  private async *loop(
    input: ResponseInputItem[],
    toolbox: AgentToolbox,
    state: RunState,
    signal: AbortSignal
  ): AsyncGenerator<AgentStreamEvent, Outcome> {
    while (state.modelCalls < MAX_MODEL_CALLS) {
      state.modelCalls += 1;

      let completed: AgentModelTurn | null = null;
      for await (const event of this.model.stream(
        { instructions: AGENT_INSTRUCTIONS, input, tools: AGENT_TOOLS },
        signal
      )) {
        if (event.type === "text-delta") {
          if (!event.delta) continue;
          state.reply += event.delta;
          yield { type: "text-delta", delta: event.delta };
        } else {
          completed = event.turn;
        }
      }
      if (!completed)
        throw new AgentUpstreamError("model stream ended without completion");

      state.completedTurns += 1;
      state.inputTokens += completed.usage.input;
      state.outputTokens += completed.usage.output;
      input.push(...completed.output);

      if (completed.calls.length === 0) return { status: "ANSWERED" };

      for (const call of completed.calls) {
        if (state.toolCalls >= MAX_TOOL_CALLS) {
          return { status: "FAILED", code: "AGENT_LOOP_LIMIT" };
        }
        state.toolCalls += 1;

        const result = yield* this.callTool(call, toolbox, state);
        if (result.kind === "proposed") {
          return { status: "PROPOSED", proposal: result.proposal };
        }
        if (result.kind === "give-up") {
          return { status: "FAILED", code: "AGENT_PROPOSAL_INVALID" };
        }
        input.push({
          type: "function_call_output",
          call_id: call.callId,
          output: JSON.stringify(result.output),
        });
      }
    }
    return { status: "FAILED", code: "AGENT_LOOP_LIMIT" };
  }

  private async *callTool(
    call: AgentFunctionCall,
    toolbox: AgentToolbox,
    state: RunState
  ): AsyncGenerator<
    AgentStreamEvent,
    | { kind: "output"; output: unknown }
    | { kind: "proposed"; proposal: AgentProposal }
    | { kind: "give-up" }
  > {
    const startedAt = Date.now();
    yield {
      type: "tool-call",
      callId: call.callId,
      tool: call.name,
      label: toolLabel(call.name),
    };

    const record = (ok: boolean, summary: string) => {
      state.steps.push({
        tool: call.name,
        args: call.arguments,
        ok,
        summary,
        durationMs: Date.now() - startedAt,
      });
      return {
        type: "tool-result" as const,
        callId: call.callId,
        tool: call.name,
        ok,
        summary,
      };
    };

    if (isReadTool(call.name)) {
      const result = await toolbox.run(call.name, call.arguments);
      yield record(result.ok, result.summary);
      return { kind: "output", output: result.output };
    }

    if (call.name !== PROPOSE_TOOL) {
      yield record(false, "알 수 없는 도구");
      return {
        kind: "output",
        output: { error: `없는 도구입니다: ${call.name}` },
      };
    }

    state.proposalAttempts += 1;
    const result = await toolbox.propose(call.arguments);
    switch (result.kind) {
      case "ok":
        yield record(true, "변경안 확인");
        return { kind: "proposed", proposal: result.proposal };
      case "empty":
        yield record(true, "바꿀 항목 없음");
        return {
          kind: "output",
          output: {
            result:
              "변경할 항목이 없습니다. skipped의 이유를 점주에게 그대로 알려 주세요.",
            skipped: result.skipped,
          },
        };
      case "invalid":
        yield record(false, "변경안 오류");
        if (state.proposalAttempts >= MAX_PROPOSAL_ATTEMPTS) {
          return { kind: "give-up" };
        }
        return { kind: "output", output: { errors: result.errors } };
      default:
        return result satisfies never;
    }
  }

  /** 실행 결과를 한 행으로 남긴다. PROPOSED면 만료 시각을 돌려준다. */
  private async save(
    turn: AgentTurn,
    state: RunState,
    outcome: Outcome,
    startedAt: number,
    failureCode?: string
  ): Promise<Date | null> {
    const expiresAt =
      outcome.status === "PROPOSED"
        ? new Date(Date.now() + PROPOSAL_TTL_MS)
        : null;

    await this.prismaService.agentRun.create({
      data: {
        publicId: turn.runId,
        threadId: turn.threadId,
        ownerId: turn.client.id,
        storeId: turn.store.id,
        status: AgentRunStatus[outcome.status],
        message: turn.message,
        reply: state.reply || null,
        steps: state.steps,
        proposal: outcome.status === "PROPOSED" ? outcome.proposal : undefined,
        expiresAt,
        failureCode:
          failureCode ?? (outcome.status === "FAILED" ? outcome.code : null),
        model: this.model.model,
        inputTokens: state.inputTokens,
        outputTokens: state.outputTokens,
        latencyMs: Date.now() - startedAt,
      },
    });

    return expiresAt;
  }

  /**
   * 점주 + 접속 IP 기준 시간당 한도와 서비스 전체 하루 한도.
   * 데모 계정을 여러 방문자가 써도 서로의 한도를 먹지 않게 IP를 함께 키로 쓴다.
   */
  private async consumeRate(
    ownerPublicId: string,
    ip: string
  ): Promise<string[]> {
    const ownerKey = rateKeyOf(ownerPublicId, ip);
    const dailyKey = dailyKeyOf(new Date());

    let ownerUsed: number;
    let dailyUsed: number;
    try {
      ownerUsed = rateCountOf(
        await this.redis
          .multi()
          .incr(ownerKey)
          .expire(ownerKey, this.rateWindowHours * 60 * 60, "NX")
          .exec()
      );
      dailyUsed = rateCountOf(
        await this.redis
          .multi()
          .incr(dailyKey)
          .expire(dailyKey, DAILY_KEY_TTL_SECONDS, "NX")
          .exec()
      );
    } catch (error) {
      this.logger.error(`agent rate limit unavailable: ${String(error)}`);
      throw new HttpException(
        exceptionContentsIs("AGENT_DISABLED"),
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    if (ownerUsed > this.rateLimit || dailyUsed > this.dailyLimit) {
      await this.refundRate([ownerKey, dailyKey]);
      throw new HttpException(
        {
          ...exceptionContentsIs("AGENT_RATE_LIMITED"),
          details: { scope: ownerUsed > this.rateLimit ? "owner" : "daily" },
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    return [ownerKey, dailyKey];
  }

  /** 실패해도 삼킨다 — 환불 실패가 원래 오류를 덮으면 안 된다. */
  private async refundRate(keys: string[]): Promise<void> {
    for (const key of keys) {
      await this.redis
        .eval(RATE_REFUND_SCRIPT, 1, key)
        .catch((error: unknown) => {
          this.logger.warn(`agent rate refund failed: ${String(error)}`);
        });
    }
  }
}
