import { createApiErrors } from "src/decorators/api-errors.decorator";

export const StoreErrors = createApiErrors({
  404: "매장을 찾을 수 없음",
  501: "구현 예정",
});
