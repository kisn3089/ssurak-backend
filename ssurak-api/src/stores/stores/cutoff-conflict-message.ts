import { MINUTES_PER_DAY } from "@ssurak/schema";

/** 0=일 ~ 6=토. StoreBusinessHour.dayOfWeek와 같은 순서다. */
const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

/** 자정 기준 분을 "HH:mm"으로. 하루를 넘기면 "다음 날 HH:mm"이다. (1560 → "다음 날 02:00") */
export function formatMinute(minute: number): string {
  const nextDay = minute >= MINUTES_PER_DAY;
  const inDay = minute % MINUTES_PER_DAY;
  const clock = `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(inDay % 60).padStart(2, "0")}`;
  return nextDay ? `다음 날 ${clock}` : clock;
}

type ConflictingHours = {
  openMinute: number | null;
  closeMinute: number | null;
} & ({ dayOfWeek: number } | { date: string });

/**
 * 영업일 경계를 옮기려다 저장된 영업시간과 부딪혔을 때의 메시지.
 *
 * 경계 변경은 정보 페이지에서 일어나고 영업시간은 다른 페이지에 있다. 그래서 "벗어났습니다"만으로는
 * 어느 영업시간이 문제인지, 경계를 어느 쪽으로 옮겨야 하는지 알 수 없다 — 둘 다 문장에 담는다.
 */
export function cutoffConflictMessage(
  cutoff: number,
  conflicting: ConflictingHours
): string {
  const { openMinute, closeMinute } = conflicting;
  const subject =
    "dayOfWeek" in conflicting
      ? `${DAY_NAMES[conflicting.dayOfWeek] ?? ""}요일 영업시간`
      : `${conflicting.date} 휴무일의 특별 영업시간`;
  const hours =
    openMinute !== null && closeMinute !== null
      ? `(${formatMinute(openMinute)}~${formatMinute(closeMinute)})`
      : "";

  const fix =
    openMinute !== null && openMinute < cutoff
      ? `경계를 ${formatMinute(openMinute)} 이전으로 설정해 주세요.`
      : closeMinute !== null && closeMinute > cutoff + MINUTES_PER_DAY
        ? `경계를 ${formatMinute(closeMinute - MINUTES_PER_DAY)} 이후로 설정해 주세요.`
        : "경계를 다른 시각으로 설정해 주세요.";

  return `${subject}${hours}이 새 영업일 경계(${formatMinute(cutoff)})를 벗어납니다. 영업시간을 먼저 조정하거나 ${fix}`;
}
