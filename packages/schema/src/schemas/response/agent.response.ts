import z from "zod";
import { isoDateTime } from "./common.response";

export const agentProposalSchema = z
  .object({
    menus: z.array(
      z.object({
        menuId: z.string().describe("메뉴 고유 ID"),
        name: z.string().describe("메뉴 이름"),
        categoryName: z.string().describe("카테고리 이름"),
        from: z.boolean().describe("제안 시점의 판매 여부"),
        to: z.boolean().describe("적용 후 판매 여부"),
        activeOrderCount: z
          .number()
          .int()
          .describe("제안 시점에 이 메뉴가 들어 있던 진행 중 주문 수"),
      })
    ),
    closures: z.array(
      z.object({
        date: z.string().describe("휴무 영업일 (YYYY-MM-DD)"),
        reason: z.string().max(100).nullable().describe("휴무 사유"),
      })
    ),
    skipped: z
      .array(z.string())
      .describe("이미 원하는 상태라 변경안에서 뺀 항목의 표시 문구"),
  })
  // 적용 API는 메뉴마다 "현재 값이 from"인 행 수를 센다. 같은 메뉴가 두 번 있거나
  // from === to면 적용이 영원히 STALE이 되므로 저장 전에 막는다.
  .superRefine((proposal, ctx) => {
    const menuIds = proposal.menus.map((menu) => menu.menuId);
    if (new Set(menuIds).size !== menuIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "duplicate menuId",
      });
    }
    if (proposal.menus.some((menu) => menu.from === menu.to)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "from equals to" });
    }
    const dates = proposal.closures.map((closure) => closure.date);
    if (new Set(dates).size !== dates.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate date" });
    }
  });

export type AgentProposalResponse = z.infer<typeof agentProposalSchema>;

export const agentApplyItemResultSchema = z.object({
  kind: z.enum(["menu", "closure"]),
  target: z.string().describe("메뉴 고유 ID 또는 휴무 날짜"),
  label: z.string().describe("메뉴 이름 또는 날짜"),
  ok: z.boolean(),
  code: z.string().nullable().describe("실패했을 때 기존 API의 오류 코드"),
  message: z.string().nullable().describe("실패했을 때 기존 API의 오류 문장"),
});

/**
 * 변경안 적용 결과. 항목마다 기존 메뉴 수정·휴무 등록 API를 호출하므로 일부만 성공할 수 있다.
 * 이미 적용된 변경안을 다시 적용하면 새로 적용하지 않고 저장된 결과를 돌려준다.
 */
export const agentApplyResultSchema = z.object({
  runId: z.string().describe("변경안 고유 ID"),
  status: z.literal("APPLIED"),
  appliedAt: isoDateTime().describe("적용 시각"),
  results: z
    .array(agentApplyItemResultSchema)
    .nullable()
    .describe("항목별 결과. 처리한 항목부터 차례로 저장된다"),
  complete: z
    .boolean()
    .describe(
      "모든 항목을 처리했는지. false면 다른 요청이 적용 중이거나 적용이 중단된 것으로, 메뉴·휴무를 다시 조회해 확인한다"
    ),
});

export type AgentApplyResult = z.infer<typeof agentApplyResultSchema>;

export const AGENT_RUN_END_STATUSES = [
  "ANSWERED",
  "PROPOSED",
  "FAILED",
] as const;

/**
 * POST /agent/v1/stores/:storeId/messages 의 SSE 이벤트. `data:` 한 줄에 JSON 하나.
 * 순서: run → (tool-call → tool-result | text-delta)* → proposal? → done.
 * 스트림을 연 뒤의 오류는 error 뒤에 done.
 * 도구 인자와 원본 결과는 보내지 않는다 — 화면에는 label·summary만 보인다.
 */
export const agentStreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("run"),
    runId: z.string(),
    threadId: z.string(),
  }),
  z.object({
    type: z.literal("tool-call"),
    callId: z.string(),
    tool: z.string(),
    label: z.string(),
  }),
  z.object({
    type: z.literal("tool-result"),
    callId: z.string(),
    tool: z.string(),
    ok: z.boolean(),
    summary: z.string(),
  }),
  z.object({ type: z.literal("text-delta"), delta: z.string().min(1) }),
  z.object({
    type: z.literal("proposal"),
    proposal: agentProposalSchema,
    expiresAt: isoDateTime(),
  }),
  z.object({ type: z.literal("error"), code: z.string(), message: z.string() }),
  z.object({ type: z.literal("done"), status: z.enum(AGENT_RUN_END_STATUSES) }),
]);

export type AgentStreamEvent = z.input<typeof agentStreamEventSchema>;
