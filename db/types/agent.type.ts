/** 변경안의 메뉴 한 건. from은 제안 시점 값이며, 적용할 때 이 값이 그대로여야 저장된다. */
export type AgentProposalMenu = {
  menuId: string;
  name: string;
  categoryName: string;
  from: boolean;
  to: boolean;
  /** 제안 시점에 이 메뉴가 들어 있던 진행 중 주문 수 */
  activeOrderCount: number;
};

export type AgentProposalClosure = {
  date: string;
  reason: string | null;
};

/** AgentRun.proposal. 서버가 검증·계산한 값만 담는다. */
export type AgentProposal = {
  menus: AgentProposalMenu[];
  closures: AgentProposalClosure[];
  /** 이미 원하는 상태라 제외한 항목의 표시 문구 */
  skipped: string[];
};

export type AgentRunStep = {
  tool: string;
  args: unknown;
  ok: boolean;
  summary: string;
  durationMs: number;
};

export type AgentRunSteps = AgentRunStep[];
