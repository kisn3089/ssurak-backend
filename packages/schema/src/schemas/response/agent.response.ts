import z from "zod";
import { isoDateTime } from "./common.response";

export const agentProposalSchema = z.object({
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
      reason: z.string().nullable().describe("휴무 사유"),
    })
  ),
  skipped: z
    .array(z.string())
    .describe("이미 원하는 상태라 변경안에서 뺀 항목의 표시 문구"),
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
