import { createApiErrors } from "src/decorators/api-errors.decorator";

export const AdminErrors = createApiErrors({
  404: "관리자를 찾을 수 없음",
});
