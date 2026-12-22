import { createApiErrors } from "src/decorators/api-errors.decorator";

export const AgentErrors = createApiErrors({
  404: "매장 또는 변경안을 찾을 수 없음",
  409: "변경안이 만료되었거나 그 사이 메뉴·휴무가 바뀜",
  503: "운영 도우미가 꺼져 있음",
});
