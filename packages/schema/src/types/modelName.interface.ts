/**
 * DB 모델 이름. 백엔드 Prisma 스키마의 모델과 1:1로 대응한다.
 * 스키마에 모델이 추가되면 여기에도 함께 추가해야 한다.
 */
export type ModelName =
  | "Admin"
  | "Owner"
  | "Store"
  | "StoreBusinessHour"
  | "StoreClosure"
  | "Category"
  | "Table"
  | "Menu"
  | "MenuOptionGroup"
  | "MenuOptionChoice"
  | "Order"
  | "OrderItem"
  | "TableSession"
  | "AgentRun";

/** 사용자에게 보여줄 모델 이름. 오류 메시지에서 "매장을 찾을 수 없습니다"처럼 쓰인다. */
export const MODEL_LABEL: Record<ModelName, string> = {
  Admin: "관리자 계정",
  Owner: "점주 계정",
  Store: "매장",
  StoreBusinessHour: "영업시간",
  StoreClosure: "휴무일",
  Category: "카테고리",
  Table: "테이블",
  Menu: "메뉴",
  MenuOptionGroup: "옵션",
  MenuOptionChoice: "선택지",
  Order: "주문",
  OrderItem: "주문 항목",
  TableSession: "테이블 이용 세션",
  AgentRun: "변경안",
};

/** 요청 식별자(cuid2) 검증 메시지용 이름. DB 모델이 아닌 QRCode·CartItem도 포함한다. */
export const IDENTIFIER_LABEL: Record<
  ModelName | "QRCode" | "CartItem",
  string
> = {
  ...MODEL_LABEL,
  QRCode: "QR 코드",
  CartItem: "장바구니 항목",
};

export function isModelName(value: unknown): value is ModelName {
  return typeof value === "string" && Object.hasOwn(MODEL_LABEL, value);
}
