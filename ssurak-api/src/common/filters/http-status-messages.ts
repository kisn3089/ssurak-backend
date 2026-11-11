import { STATUS_CODES } from "node:http";

/**
 * 상태 코드별 기본 한국어 메시지.
 *
 * 서비스 코드가 의미 있는 메시지를 담아 던진 예외에는 쓰이지 않는다.
 * Nest·Express가 스스로 만든 예외("Not Found", "Cannot GET /x", JSON 파싱 실패 등)처럼
 * 영어 기본 문구만 있는 경우에 대신 내보낸다.
 */
const STATUS_MESSAGES: Record<number, string> = {
  400: "요청 형식이 올바르지 않습니다. 입력한 내용을 확인해 주세요.",
  401: "로그인 정보가 없거나 만료되었습니다. 다시 로그인해 주세요.",
  403: "이 작업을 할 권한이 없습니다.",
  404: "요청한 대상을 찾을 수 없습니다.",
  405: "지원하지 않는 요청 방식입니다.",
  408: "요청 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.",
  409: "다른 요청과 충돌했습니다. 새로고침한 뒤 다시 시도해 주세요.",
  413: "요청 크기가 너무 큽니다. 크기를 줄여 다시 시도해 주세요.",
  415: "지원하지 않는 요청 형식입니다.",
  419: "로그인이 만료되었습니다. 다시 로그인해 주세요.",
  422: "요청을 처리할 수 없습니다. 입력한 내용을 확인해 주세요.",
  429: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
  500: "일시적인 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
  501: "아직 지원하지 않는 기능입니다.",
  502: "서버 연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.",
  503: "서비스를 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.",
  504: "서버 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.",
};

export const ROUTE_NOT_FOUND_MESSAGE =
  "요청한 주소를 찾을 수 없습니다. 주소를 다시 확인해 주세요.";

export function defaultStatusMessage(status: number): string {
  return (
    STATUS_MESSAGES[status] ??
    (status >= 500 ? STATUS_MESSAGES[500] : STATUS_MESSAGES[400])
  );
}

/** "Not Found" 같은 HTTP 상태 이름. 419는 표준이 아니라 따로 둔다. */
export function httpStatusName(status: number): string {
  if (status === 419) return "Authentication Timeout";
  return STATUS_CODES[status] ?? "Error";
}

/** "Not Found" → "NOT_FOUND". 서비스가 code를 주지 않은 예외의 기본 code. */
export function httpStatusCode(status: number): string {
  if (status === 419) return "AUTHENTICATION_TIMEOUT";
  const name = STATUS_CODES[status];
  return name
    ? name.toUpperCase().replace(/[^A-Z0-9]+/g, "_")
    : "HTTP_EXCEPTION";
}

const ROUTE_NOT_FOUND_PATTERN =
  /^Cannot (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) /;

export function isRouteNotFoundMessage(message: string): boolean {
  return ROUTE_NOT_FOUND_PATTERN.test(message);
}

/**
 * Nest가 메시지 없이 만든 예외는 상태 이름("Not Found", "Unauthorized")을 메시지로 채운다.
 * 이 경우와 라우트 미존재 문구는 사용자에게 의미가 없어 한국어 기본 문구로 바꾼다.
 */
export function isFrameworkDefaultMessage(
  message: string,
  status: number
): boolean {
  return (
    message === STATUS_CODES[status] ||
    message === httpStatusName(status) ||
    isRouteNotFoundMessage(message)
  );
}
