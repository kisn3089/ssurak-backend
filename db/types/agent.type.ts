/** 변경안의 메뉴 한 건. from은 제안 시점 값(표시용)이다. */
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

/** 변경안 항목 하나를 기존 API로 적용한 결과. 실패하면 그 API의 오류 code·message를 담는다. */
export type AgentApplyResult = {
  kind: "menu" | "closure";
  /** 메뉴 publicId 또는 휴무 날짜 */
  target: string;
  /** 화면 표시용: 메뉴 이름 또는 날짜 */
  label: string;
  ok: boolean;
  code: string | null;
  message: string | null;
};

export type AgentApplyResults = AgentApplyResult[];
