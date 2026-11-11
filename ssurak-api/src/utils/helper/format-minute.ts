import { MINUTES_PER_DAY } from "@ssurak/schema";

/** 0=일 ~ 6=토. StoreBusinessHour.dayOfWeek·JS Date#getDay()와 같은 순서다. */
const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

/** 자정 기준 분을 "HH:mm"으로. 하루를 넘기면 "다음 날 HH:mm"이다. (1560 → "다음 날 02:00") */
export function formatMinute(minute: number): string {
  const nextDay = minute >= MINUTES_PER_DAY;
  const inDay = minute % MINUTES_PER_DAY;
  const clock = `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(inDay % 60).padStart(2, "0")}`;
  return nextDay ? `다음 날 ${clock}` : clock;
}

/** 3 → "수요일" */
export function dayOfWeekLabel(dayOfWeek: number): string {
  return `${DAY_NAMES[dayOfWeek] ?? ""}요일`;
}
