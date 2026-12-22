import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import OpenAI from "openai";
import type {
  FunctionTool,
  ResponseInputItem,
  ResponseOutputItem,
} from "openai/resources/responses/responses";
import { OPENAI_CLIENT } from "src/common/ai/openai.module";

export const AGENT_MODEL_CLIENT = "AGENT_MODEL_CLIENT";

export type AgentFunctionCall = {
  callId: string;
  name: string;
  arguments: string;
};

/** 모델 응답 한 번의 결과. output은 다음 호출의 input에 그대로 이어 붙인다. */
export type AgentModelTurn = {
  output: ResponseInputItem[];
  calls: AgentFunctionCall[];
  usage: { input: number; output: number };
};

export type AgentModelEvent =
  | { type: "text-delta"; delta: string }
  | { type: "completed"; turn: AgentModelTurn };

export type AgentModelRequest = {
  instructions: string;
  input: ResponseInputItem[];
  tools: FunctionTool[];
};

/** 모델 호출을 이 인터페이스 뒤에 둔다. 테스트는 가짜를, 운영은 OpenAI 구현을 주입한다. */
export interface AgentModelClient {
  readonly model: string;
  stream(
    request: AgentModelRequest,
    signal: AbortSignal
  ): AsyncIterable<AgentModelEvent>;
}

/** 모델 호출이 실패했다(네트워크, 5xx, 응답 실패). 중단(abort)은 여기 포함하지 않는다. */
export class AgentUpstreamError extends Error {}

@Injectable()
export class OpenAiAgentModelClient implements AgentModelClient {
  readonly model: string;

  constructor(
    @Inject(OPENAI_CLIENT) private readonly openai: OpenAI,
    configService: ConfigService
  ) {
    this.model =
      // 기본값은 골든 셋 평가로 정했다(docs/AGENT_EVAL.md). 빈 값도 기본값으로 본다
      configService.get<string>("OPENAI_AGENT_MODEL") || "gpt-5.6-terra";
  }

  async *stream(
    request: AgentModelRequest,
    signal: AbortSignal
  ): AsyncIterable<AgentModelEvent> {
    try {
      const stream = await this.openai.responses.create(
        {
          model: this.model,
          instructions: request.instructions,
          input: request.input,
          tools: request.tools,
          stream: true,
          // 대화는 AgentRun에 저장한다. OpenAI 쪽에는 남기지 않는다.
          store: false,
          // store: false에서 추론 모델이 다음 호출로 추론 항목을 넘기려면 필요하다
          include: ["reasoning.encrypted_content"],
        },
        { signal }
      );

      for await (const event of stream) {
        if (event.type === "response.output_text.delta") {
          yield { type: "text-delta", delta: event.delta };
        } else if (event.type === "response.completed") {
          const { output, usage } = event.response;
          yield {
            type: "completed",
            turn: {
              output: output.flatMap(toInputItem),
              calls: output.flatMap((item) =>
                item.type === "function_call"
                  ? [
                      {
                        callId: item.call_id,
                        name: item.name,
                        arguments: item.arguments,
                      },
                    ]
                  : []
              ),
              usage: {
                input: usage?.input_tokens ?? 0,
                output: usage?.output_tokens ?? 0,
              },
            },
          };
        } else if (
          event.type === "response.failed" ||
          event.type === "response.incomplete" ||
          event.type === "error"
        ) {
          throw new AgentUpstreamError(`agent model stream ${event.type}`);
        }
      }
    } catch (error) {
      if (signal.aborted || error instanceof AgentUpstreamError) throw error;
      if (error instanceof OpenAI.APIError) {
        throw new AgentUpstreamError(
          `agent model request failed (status=${error.status}): ${error.message}`
        );
      }
      throw error;
    }
  }
}

/** 다음 호출에 넘길 항목만 남긴다: 답변, 도구 호출, 추론. */
function toInputItem(item: ResponseOutputItem): ResponseInputItem[] {
  if (
    item.type === "message" ||
    item.type === "function_call" ||
    item.type === "reasoning"
  ) {
    return [item];
  }
  return [];
}
