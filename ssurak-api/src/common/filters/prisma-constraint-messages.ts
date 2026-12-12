import { isModelName, MODEL_LABEL, ModelName } from "@ssurak/schema";
import { withParticle } from "src/utils/helper/korean-particle";

/**
 * Prisma 제약 위반을 사용자가 이해할 수 있는 문장으로 바꾸는 표.
 *
 * MySQL에서 Prisma는 P2002의 `meta.target`에 유니크 인덱스 이름을, P2003의
 * `meta.field_name`에 FK 제약 이름(예: `order_table_id_fkey (index)`)을 담는다.
 * 이 이름은 DB 내부 식별자라 그대로 내보내면 "이미 사용 중인 table_store_id_table_number_key"처럼
 * 의미 없는 문장이 된다 — 제약마다 "무엇이 왜 막혔는지"를 여기서 정한다.
 *
 * 이름은 `db/prisma/migrations`의 `UNIQUE INDEX` / `CONSTRAINT` 정의와 일치해야 한다.
 */

/** publicId·qrCode·sessionToken처럼 서버가 만드는 값의 충돌. 사용자가 고칠 수 없으니 재시도만 안내한다. */
const GENERATED_ID_CONFLICT =
  "일시적인 오류로 식별자를 만들지 못했습니다. 다시 시도해 주세요.";

const ACTIVE_SESSION_CONFLICT =
  "이 테이블에는 이미 이용 중인 세션이 있습니다. 새로고침한 뒤 다시 시도해 주세요.";

const UNIQUE_CONSTRAINT_MESSAGES: Record<string, string> = {
  admin_email_key: "이미 가입된 이메일입니다. 다른 이메일을 입력해 주세요.",
  owner_email_key: "이미 가입된 이메일입니다. 다른 이메일을 입력해 주세요.",
  owner_business_number_key:
    "이미 등록된 사업자 등록번호입니다. 번호를 다시 확인해 주세요.",
  category_store_id_name_key:
    "이미 있는 카테고리 이름입니다. 다른 이름을 입력해 주세요.",
  table_store_id_table_number_key:
    "이미 있는 테이블 번호입니다. 다른 번호를 입력해 주세요.",
  table_store_id_table_num_key:
    "이미 있는 테이블 번호입니다. 다른 번호를 입력해 주세요.",
  menu_option_group_menu_id_name_key:
    "이 메뉴에 같은 이름의 옵션이 이미 있습니다. 다른 이름을 입력해 주세요.",
  menu_option_choice_option_group_id_name_key:
    "이 옵션에 같은 이름의 선택지가 이미 있습니다. 다른 이름을 입력해 주세요.",
  store_business_hour_store_id_day_of_week_key:
    "같은 요일의 영업시간이 이미 저장되어 있습니다. 새로고침한 뒤 다시 시도해 주세요.",
  store_closure_store_id_date_key:
    "이미 휴무일이 등록된 날짜입니다. 기존 휴무일을 수정해 주세요.",
  order_idempotency_key_key:
    "이미 접수된 주문입니다. 주문 내역을 확인해 주세요.",
  order_store_id_business_date_order_seq_key:
    "주문이 몰려 주문번호를 발급하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  table_session_store_id_table_id_status_key: ACTIVE_SESSION_CONFLICT,
  table_session_store_id_table_num_status_key: ACTIVE_SESSION_CONFLICT,
  table_qr_code_key: GENERATED_ID_CONFLICT,
  table_session_session_token_key: GENERATED_ID_CONFLICT,
};

const UNIQUE_CONSTRAINT_FALLBACK =
  "이미 등록된 값과 중복됩니다. 입력한 내용을 확인해 주세요.";

export function uniqueConstraintMessage(target: unknown): string {
  const constraint = Array.isArray(target) ? target.join("_") : String(target);

  const matched = UNIQUE_CONSTRAINT_MESSAGES[constraint];
  if (matched) return matched;
  if (constraint.endsWith("_public_id_key")) return GENERATED_ID_CONFLICT;
  return UNIQUE_CONSTRAINT_FALLBACK;
}

/**
 * FK 제약마다 (참조되는 쪽, 참조하는 쪽)을 둔다.
 * 같은 제약이라도 삭제 중에 걸리면 "자식이 남아 있어 부모를 못 지운다",
 * 생성·수정 중에 걸리면 "가리키는 부모가 없다"는 뜻이라 요청 메서드로 갈라 문장을 만든다.
 */
type ForeignKeyRelation = {
  parent: ModelName;
  /** 참조하는 쪽을 사람이 읽는 말로. 모델 이름보다 "주문 내역"처럼 맥락에 맞는 말을 쓴다. */
  childLabel: string;
};

const FOREIGN_KEY_RELATIONS: Record<string, ForeignKeyRelation> = {
  store_owner_id_fkey: { parent: "Owner", childLabel: "매장" },
  category_store_id_fkey: { parent: "Store", childLabel: "카테고리" },
  table_store_id_fkey: { parent: "Store", childLabel: "테이블" },
  menu_store_id_fkey: { parent: "Store", childLabel: "메뉴" },
  menu_category_id_fkey: { parent: "Category", childLabel: "메뉴" },
  menu_option_group_menu_id_fkey: { parent: "Menu", childLabel: "옵션" },
  menu_option_choice_option_group_id_fkey: {
    parent: "MenuOptionGroup",
    childLabel: "선택지",
  },
  store_business_hour_store_id_fkey: {
    parent: "Store",
    childLabel: "영업시간",
  },
  store_closure_store_id_fkey: { parent: "Store", childLabel: "휴무일" },
  order_store_id_fkey: { parent: "Store", childLabel: "주문 내역" },
  order_table_id_fkey: { parent: "Table", childLabel: "주문 내역" },
  order_table_session_id_fkey: {
    parent: "TableSession",
    childLabel: "주문 내역",
  },
  order_item_order_id_fkey: { parent: "Order", childLabel: "주문 항목" },
  order_item_menu_id_fkey: { parent: "Menu", childLabel: "주문 내역" },
  table_session_store_id_fkey: {
    parent: "Store",
    childLabel: "테이블 이용 기록",
  },
  table_session_table_id_fkey: {
    parent: "Table",
    childLabel: "테이블 이용 기록",
  },
};

/** 삭제 대신 비활성화를 안내할 수 있는 모델. 기록을 남겨야 해서 지울 수 없는 경우다. */
const DEACTIVATE_INSTEAD: Partial<Record<ModelName, string>> = {
  Table: "삭제 대신 테이블을 비활성화해 주세요.",
};

function findForeignKeyRelation(
  fieldName: unknown
): ForeignKeyRelation | undefined {
  if (typeof fieldName !== "string") return undefined;
  const constraint = Object.keys(FOREIGN_KEY_RELATIONS).find((name) =>
    fieldName.includes(name)
  );
  return constraint ? FOREIGN_KEY_RELATIONS[constraint] : undefined;
}

export function foreignKeyConstraintMessage(
  fieldName: unknown,
  method: string | undefined
): string {
  const relation = findForeignKeyRelation(fieldName);
  const isDelete = method?.toUpperCase() === "DELETE";

  if (!relation) {
    return isDelete
      ? "연결된 데이터가 남아 있어 삭제할 수 없습니다."
      : "연결하려는 데이터를 찾을 수 없습니다. 새로고침한 뒤 다시 시도해 주세요.";
  }

  const parentLabel = MODEL_LABEL[relation.parent];

  if (isDelete) {
    const guide = DEACTIVATE_INSTEAD[relation.parent];
    const sentence = `${withParticle(relation.childLabel, "이")} 남아 있는 ${withParticle(parentLabel, "은")} 삭제할 수 없습니다.`;
    return guide ? `${sentence} ${guide}` : sentence;
  }

  return `연결하려는 ${withParticle(parentLabel, "을")} 찾을 수 없습니다. 새로고침한 뒤 다시 시도해 주세요.`;
}

export function foreignKeyParent(fieldName: unknown): ModelName | undefined {
  return findForeignKeyRelation(fieldName)?.parent;
}

/** P2025의 `meta.modelName`. 알 수 없는 모델이면 undefined. */
export function toModelName(value: unknown): ModelName | undefined {
  return isModelName(value) ? value : undefined;
}

export function recordNotFoundMessage(
  modelName: ModelName | undefined
): string {
  const label = modelName ? MODEL_LABEL[modelName] : "요청한 데이터";
  return `${withParticle(label, "을")} 찾을 수 없습니다. 이미 삭제되었거나 다른 곳에서 변경되었을 수 있습니다.`;
}
