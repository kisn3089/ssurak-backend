import z from "zod";

/**
 * 운영 에이전트 도구의 인자 스키마 (docs/AGENT_ARCHITECTURE.md 5장).
 *
 * OpenAI strict 모드라 모든 필드가 required여야 하고(선택 인자는 `.nullable()`),
 * `.min()`/`.max()`는 강제되지 않는다. 값 검증은 서버가 기존 API의 스키마로 한다.
 * 매장·점주 id는 인자로 받지 않는다 — 서버가 JWT와 URL로 정한다.
 */
export const searchMenusArgsSchema = z.object({
  query: z
    .string()
    .nullable()
    .describe(
      "메뉴 이름에 포함된 단어. 띄어쓰기 없이 핵심 단어만. 전체면 null(.* 같은 와일드카드 금지)"
    ),
  categoryName: z
    .string()
    .nullable()
    .describe("카테고리 이름에 포함된 단어. 전체면 null(.* 같은 와일드카드 금지)"),
  isAvailable: z
    .boolean()
    .nullable()
    .describe("true면 판매 중, false면 품절만. 상관없으면 null"),
});

export const getActiveOrdersArgsSchema = z.object({
  menuIds: z
    .array(z.string())
    .nullable()
    .describe(
      "search_menus로 얻은 메뉴 id. null이면 진행 중 주문이 있는 모든 메뉴"
    ),
});

export const listClosuresArgsSchema = z.object({
  from: z.string().nullable().describe("시작 영업일 YYYY-MM-DD. null이면 오늘"),
  to: z
    .string()
    .nullable()
    .describe("끝 영업일 YYYY-MM-DD. null이면 시작일부터 90일"),
});

export const getBusinessHoursArgsSchema = z.object({});

/**
 * 쓰기 도구. 호출해도 바로 저장하지 않고 변경안에 담기며, 점주가 [적용]을 누르면
 * 서버가 기존 메뉴 수정·휴무 등록 API로 실행한다. 값 검증도 그 API의 스키마가 한다.
 */
export const setMenuAvailabilityArgsSchema = z.object({
  menuIds: z
    .array(z.string())
    .describe("search_menus 결과에 나온 메뉴 id. 한 번에 최대 50개"),
  isAvailable: z.boolean().describe("false면 품절, true면 판매 재개"),
});

export const createClosureArgsSchema = z.object({
  date: z.string().describe("종일 휴무할 영업일 YYYY-MM-DD"),
  reason: z.string().nullable().describe("휴무 사유. 없으면 null"),
});
