import { z, ZodIssueCode, ZodErrorMap, ZodParsedType } from "zod";

/**
 * Zod 기본 메시지("Required", "Expected string, received number")를 한국어로 바꾸는 contextual error map.
 *
 * 스키마에 직접 적은 메시지(`.min(1, "매장 이름은 필수입니다.")`)는 schema-bound map이라
 * 이 map보다 우선한다 — 여기서는 메시지를 적지 않은 규칙에만 적용된다.
 * 그런 규칙은 어떤 항목인지 문장에 담을 수 없어서 경로를 괄호로 덧붙인다.
 */
const TYPE_LABEL: Partial<Record<ZodParsedType, string>> = {
  string: "문자열",
  number: "숫자",
  integer: "정수",
  boolean: "참/거짓 값",
  date: "날짜",
  array: "목록",
  object: "객체",
  null: "null",
  undefined: "빈 값",
};

const typeLabel = (type: ZodParsedType) => TYPE_LABEL[type] ?? type;

function withPath(message: string, path: (string | number)[]): string {
  return path.length > 0 ? `${message} (항목: ${path.join(".")})` : message;
}

function sizeMessage(
  issue: Extract<z.ZodIssueOptionalMessage, { code: "too_small" | "too_big" }>
): string {
  const isMin = issue.code === ZodIssueCode.too_small;
  const limit =
    "minimum" in issue ? Number(issue.minimum) : Number(issue.maximum);
  const bound = issue.exact ? "" : isMin ? " 이상" : " 이하";
  const exclusiveBound = issue.inclusive ? bound : isMin ? " 초과" : " 미만";

  switch (issue.type) {
    case "string":
      return `${limit}자${exclusiveBound}로 입력해 주세요.`;
    case "array":
    case "set":
      return `${limit}개${exclusiveBound}로 입력해 주세요.`;
    case "date":
      return `${new Date(limit).toISOString()}${exclusiveBound}의 날짜를 입력해 주세요.`;
    default:
      return `${limit}${exclusiveBound}의 값을 입력해 주세요.`;
  }
}

function baseMessage(issue: z.ZodIssueOptionalMessage): string {
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined) {
        return "필수 항목이 비어 있습니다.";
      }
      return `${typeLabel(issue.expected)} 형식으로 입력해 주세요.`;
    case ZodIssueCode.invalid_literal:
      return "허용되지 않은 값입니다.";
    case ZodIssueCode.unrecognized_keys:
      return `허용되지 않은 항목이 포함되어 있습니다: ${issue.keys.join(", ")}`;
    case ZodIssueCode.invalid_union:
    case ZodIssueCode.invalid_union_discriminator:
      return "허용되지 않은 형식의 값입니다.";
    case ZodIssueCode.invalid_enum_value:
      return `다음 중 하나를 선택해 주세요: ${issue.options.join(", ")}`;
    case ZodIssueCode.invalid_date:
      return "올바른 날짜를 입력해 주세요.";
    case ZodIssueCode.invalid_string:
      return "형식이 올바르지 않습니다.";
    case ZodIssueCode.too_small:
    case ZodIssueCode.too_big:
      return sizeMessage(issue);
    case ZodIssueCode.not_multiple_of:
      return `${String(issue.multipleOf)}의 배수로 입력해 주세요.`;
    case ZodIssueCode.not_finite:
      return "유한한 숫자를 입력해 주세요.";
    default:
      return "입력값이 올바르지 않습니다.";
  }
}

export const koreanZodErrorMap: ZodErrorMap = (issue) => ({
  message: withPath(baseMessage(issue), issue.path),
});
