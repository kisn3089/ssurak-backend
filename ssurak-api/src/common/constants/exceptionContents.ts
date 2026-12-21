/** deprecated 추진 */
export type ExceptionContentKeys = keyof typeof EXCEPTION_CONTENTS;

const EXCEPTION_CONTENTS = {
  UNAUTHORIZED: {
    code: "UNAUTHORIZED",
    message: "로그인 정보가 없거나 만료되었습니다. 다시 로그인해 주세요.",
  },
  BADREQUEST: {
    code: "BADREQUEST",
    message: "요청 형식이 올바르지 않습니다. 입력한 내용을 확인해 주세요.",
  },
  FORBIDDEN: {
    code: "FORBIDDEN",
    message: "이 작업을 할 권한이 없습니다.",
  },
  NOT_FOUND: {
    code: "NOT_FOUND",
    message: "요청한 대상을 찾을 수 없습니다.",
  },
  REFRESH_FAILED: {
    code: "REFRESH_FAILED",
    message: "로그인이 만료되었습니다. 다시 로그인해 주세요.",
  },
  SIGNIN_FAILED: {
    code: "SIGNIN_FAILED",
    message: "이메일 또는 비밀번호가 올바르지 않습니다.",
  },
  /** ---Auth--- */
  INVALID_ROLE: {
    code: "INVALID_ROLE",
    message: "유효하지 않은 사용자 역할입니다.",
  },
  /** ---Reorder--- */
  REORDER_IN_PROGRESS: {
    code: "REORDER_IN_PROGRESS",
    message: "다른 정렬 변경이 처리 중입니다. 잠시 후 다시 시도해 주세요.",
  },
  /** ---Category--- */
  CATEGORY_HAS_MENUS: {
    code: "CATEGORY_HAS_MENUS",
    message:
      "메뉴가 남아 있는 카테고리는 삭제할 수 없습니다. 메뉴를 옮기거나 삭제해 주세요.",
  },
  CATEGORY_ORDER_MISMATCH: {
    code: "CATEGORY_ORDER_MISMATCH",
    message:
      "매장의 현재 카테고리 목록과 일치하지 않습니다. 목록을 새로고침한 뒤 다시 시도해 주세요.",
  },
  /** ---Menu--- */
  MENU_ORDER_MISMATCH: {
    code: "MENU_ORDER_MISMATCH",
    message:
      "카테고리의 현재 메뉴 목록과 일치하지 않습니다. 목록을 새로고침한 뒤 다시 시도해 주세요.",
  },
  MENU_NOT_AVAILABLE: {
    code: "MENU_NOT_AVAILABLE",
    message: "요청한 메뉴는 비활성화 상태입니다.",
  },
  /** ---Store Business Hours--- */
  STORE_CLOSED: {
    code: "STORE_CLOSED",
    message: "지금은 주문을 받지 않는 시간입니다.",
  },
  BUSINESS_HOURS_OUT_OF_RANGE: {
    code: "BUSINESS_HOURS_OUT_OF_RANGE",
    message:
      "영업 시간이 영업일 경계를 벗어났습니다. 영업일 시작 시각 이후부터 24시간 안으로 설정해 주세요.",
  },
  INVALID_TIMEZONE: {
    code: "INVALID_TIMEZONE",
    message: "지원하지 않는 타임존입니다.",
  },
  CLOSURE_ALREADY_EXISTS: {
    code: "CLOSURE_ALREADY_EXISTS",
    message: "이미 등록된 날짜입니다. 기존 휴무일을 수정해 주세요.",
  },
  /** ---Agent--- */
  AGENT_DISABLED: {
    code: "AGENT_DISABLED",
    message: "운영 도우미를 지금 사용할 수 없습니다.",
  },
  AGENT_RATE_LIMITED: {
    code: "AGENT_RATE_LIMITED",
    message:
      "운영 도우미 요청이 많아 잠시 쉬어 갑니다. 잠시 후 다시 시도해 주세요.",
  },
  AGENT_UPSTREAM_FAILED: {
    code: "AGENT_UPSTREAM_FAILED",
    message:
      "운영 도우미가 제시간에 답하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  },
  AGENT_LOOP_LIMIT: {
    code: "AGENT_LOOP_LIMIT",
    message:
      "요청을 처리하지 못했습니다. 대상을 조금 더 구체적으로 말씀해 주세요.",
  },
  AGENT_PROPOSAL_INVALID: {
    code: "AGENT_PROPOSAL_INVALID",
    message:
      "변경안을 만들지 못했습니다. 대상을 조금 더 구체적으로 말씀해 주세요.",
  },
  AGENT_PROPOSAL_NOT_FOUND: {
    code: "AGENT_PROPOSAL_NOT_FOUND",
    message: "적용할 변경안을 찾을 수 없습니다.",
  },
  AGENT_PROPOSAL_EXPIRED: {
    code: "AGENT_PROPOSAL_EXPIRED",
    message: "변경안의 유효 시간(10분)이 지났습니다. 다시 요청해 주세요.",
  },
  AGENT_PROPOSAL_STALE: {
    code: "AGENT_PROPOSAL_STALE",
    message:
      "변경안을 만든 뒤 메뉴나 휴무가 바뀌어 적용하지 않았습니다. 다시 요청해 주세요.",
  },
  /** ---Table--- */
  TABLE_INACTIVE: {
    code: "TABLE_INACTIVE",
    message: "요청한 테이블은 비활성화 상태입니다.",
  },
  /** ---Table Session--- */
  SESSION_INACTIVE: {
    code: "SESSION_INACTIVE",
    message: "요청한 세션은 비활성화 상태입니다.",
  },
  SESSION_EXPIRED: {
    code: "SESSION_EXPIRED",
    message: "세션이 만료되었습니다.",
  },
  INVALID_TABLE_SESSION: {
    code: "INVALID_TABLE_SESSION",
    message: "세션이 만료되었거나 검증되지 않았습니다. 다시 스캔해주세요.",
  },
  INVALID_PAYLOAD_TABLE_SESSION: {
    code: "INVALID_PAYLOAD_TABLE_SESSION",
    message: "테이블 세션을 변경하는 요청 내용이 올바르지 않습니다.",
  },
  TABLE_SESSION_NOT_ACTIVE: {
    code: "TABLE_SESSION_NOT_ACTIVE",
    message: "세션이 활성화 상태가 아닙니다.",
  },
  TABLE_SESSION_ALREADY_ACTIVE: {
    code: "TABLE_SESSION_ALREADY_ACTIVE",
    message: "이미 세션이 활성화 상태입니다.",
  },
  /** ----Order ----- */
  ORDER_IS_EMPTY: {
    code: "ORDER_IS_EMPTY",
    message: "주문이 비어 있습니다.",
  },
  TOTAL_PRICE_MISMATCH: {
    code: "TOTAL_PRICE_MISMATCH",
    message: "총 금액이 일치하지 않습니다.",
  },
  MENU_MISMATCH: {
    code: "MENU_MISMATCH",
    message: "요청한 메뉴가 존재하지 않습니다.",
  },
  ORDER_ALREADY_CANCELLED: {
    code: "ORDER_ALREADY_CANCELLED",
    message: "취소된 주문은 변경할 수 없습니다.",
  },
  ORDER_NUMBER_CONFLICT: {
    code: "ORDER_NUMBER_CONFLICT",
    message:
      "주문이 몰려 주문번호를 발급하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  },
  ORDER_STATUS_INVALID_TRANSITION: {
    code: "ORDER_STATUS_INVALID_TRANSITION",
    message:
      "주문 상태를 이전 단계로 되돌리거나 같은 상태로 변경할 수 없습니다.",
  },
  /** ---Menu Option--- */
  MENU_OPTIONS_INVALID: {
    code: "MENU_OPTIONS_INVALID",
    message: "잘못된 옵션 값입니다.",
  },
  MENU_OPTIONS_REQUIRED: {
    code: "MENU_OPTIONS_REQUIRED",
    message: "필수 옵션을 선택해 주세요.",
  },
  MENU_OPTION_SELECT_COUNT_INVALID: {
    code: "MENU_OPTION_SELECT_COUNT_INVALID",
    message: "선택 개수가 올바르지 않습니다.",
  },
  MENU_OPTION_CHOICE_SOLD_OUT: {
    code: "MENU_OPTION_CHOICE_SOLD_OUT",
    message: "품절된 옵션입니다.",
  },
  MENU_OPTION_QUANTITY_INVALID: {
    code: "MENU_OPTION_QUANTITY_INVALID",
    message: "옵션 수량이 올바르지 않습니다.",
  },
  MENU_OPTION_GROUP_DISABLED: {
    code: "MENU_OPTION_GROUP_DISABLED",
    message: "현재 선택할 수 없는 옵션입니다.",
  },
  MENU_OPTION_TRIGGER_UNSATISFIED: {
    code: "MENU_OPTION_TRIGGER_UNSATISFIED",
    message: "선행 옵션 선택이 필요한 옵션입니다.",
  },
  MENU_OPTION_PRICE_UNDERFLOW: {
    code: "MENU_OPTION_PRICE_UNDERFLOW",
    message: "할인 옵션 합계가 메뉴 가격을 초과합니다.",
  },
  MENU_OPTION_TRIGGER_INVALID: {
    code: "MENU_OPTION_TRIGGER_INVALID",
    message: "트리거가 참조하는 옵션이나 선택지를 찾을 수 없습니다.",
  },
  MENU_OPTION_TRIGGER_CYCLE: {
    code: "MENU_OPTION_TRIGGER_CYCLE",
    message: "옵션이 서로를 조건으로 참조할 수 없습니다.",
  },
  MENU_OPTION_CONSTRAINT_VIOLATION: {
    code: "MENU_OPTION_CONSTRAINT_VIOLATION",
    message: "옵션 설정이 서로 맞지 않습니다.",
  },
  MENU_OPTION_LAST_CHOICE: {
    code: "MENU_OPTION_LAST_CHOICE",
    message: "옵션의 마지막 선택지는 삭제할 수 없습니다. 옵션을 삭제해 주세요.",
  },
  MENU_OPTION_ORDER_MISMATCH: {
    code: "MENU_OPTION_ORDER_MISMATCH",
    message: "옵션 목록이 변경되었습니다. 새로고침 후 다시 시도해 주세요.",
  },
  OPTION_CHOICE_ORDER_MISMATCH: {
    code: "OPTION_CHOICE_ORDER_MISMATCH",
    message: "선택지 목록이 변경되었습니다. 새로고침 후 다시 시도해 주세요.",
  },
  /** ---Cart--- */
  CART_ITEM_NOT_FOUND: {
    code: "CART_ITEM_NOT_FOUND",
    message: "장바구니에서 해당 항목을 찾을 수 없습니다.",
  },
  CART_JSON_PARSE_ERROR: {
    code: "CART_JSON_PARSE_ERROR",
    message: "올바른 장바구니 데이터 구조가 아닙니다.",
  },
  CART_LOCK_FAILED: {
    code: "CART_LOCK_FAILED",
    message: "장바구니 잠금에 실패했습니다. 잠시 후 다시 시도해 주세요.",
  },
  CART_IS_EMPTY: {
    code: "CART_IS_EMPTY",
    message: "장바구니가 비어 있습니다.",
  },
  /** ---ZOD--- */
  ZOD_PARAMS_FAILED: {
    code: "ZOD_PARAMS_FAILED",
    message: "요청 주소의 값이 올바르지 않습니다. 주소를 다시 확인해 주세요.",
  },
  ZOD_PAYLOAD_FAILED: {
    code: "ZOD_PAYLOAD_FAILED",
    message: "입력한 내용이 올바르지 않습니다. 다시 확인해 주세요.",
  },
  ZOD_QUERY_FAILED: {
    code: "ZOD_QUERY_FAILED",
    message: "조회 조건이 올바르지 않습니다. 다시 확인해 주세요.",
  },
} as const;

export function exceptionContentsIs(key: ExceptionContentKeys) {
  return EXCEPTION_CONTENTS[key];
}
