import z from "zod";
import { commonSchema } from "./common.schema";
import { storeIdParamsSchema } from "./store.schema";

export const storeIdAndRunIdParamsSchema = storeIdParamsSchema.merge(
  z.object({ runId: commonSchema.cuid2("AgentRun") }).strict()
);

export const AGENT_MESSAGE_MAX = 500;

export const agentMessagePayloadSchema = z
  .object({
    threadId: z
      .string()
      .regex(/^[a-z0-9]{24,32}$/, "대화 ID 형식이 올바르지 않습니다.")
      .nullable()
      .describe("이어서 할 대화 ID. 새 대화면 null"),
    message: z
      .string({ required_error: "메시지를 입력해 주세요." })
      .trim()
      .min(1, "메시지를 입력해 주세요.")
      .max(
        AGENT_MESSAGE_MAX,
        `메시지는 ${AGENT_MESSAGE_MAX}자 이하로 입력해 주세요.`
      ),
  })
  .strict();

export type AgentMessagePayload = z.infer<typeof agentMessagePayloadSchema>;
