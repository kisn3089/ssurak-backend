import { describe, expect, it } from "vitest";
import { cutoffConflictMessage } from "src/stores/stores/cutoff-conflict-message";
import { formatMinute } from "src/utils/helper/format-minute";

describe("formatMinute", () => {
  it("하루 안의 분은 HH:mm, 하루를 넘기면 '다음 날'을 붙인다", () => {
    expect(formatMinute(300)).toBe("05:00");
    expect(formatMinute(1560)).toBe("다음 날 02:00");
  });
});

describe("cutoffConflictMessage", () => {
  it("오픈이 새 경계보다 이르면 어느 요일인지와 경계를 당길 시각을 알려준다", () => {
    expect(
      cutoffConflictMessage(600, {
        dayOfWeek: 2,
        openMinute: 540,
        closeMinute: 1320,
      })
    ).toBe(
      "화요일 영업시간(09:00~22:00)이 새 영업일 경계(10:00)를 벗어납니다. 영업시간을 먼저 조정하거나 경계를 09:00 이전으로 설정해 주세요."
    );
  });

  it("마감이 새 경계 + 24시간을 넘으면 경계를 미룰 시각을 알려준다", () => {
    expect(
      cutoffConflictMessage(120, {
        dayOfWeek: 5,
        openMinute: 1080,
        closeMinute: 1620,
      })
    ).toBe(
      "금요일 영업시간(18:00~다음 날 03:00)이 새 영업일 경계(02:00)를 벗어납니다. 영업시간을 먼저 조정하거나 경계를 03:00 이후로 설정해 주세요."
    );
  });

  it("휴무일의 특별 영업시간과 부딪히면 날짜로 알려준다", () => {
    expect(
      cutoffConflictMessage(600, {
        date: "2026-12-24",
        openMinute: 480,
        closeMinute: 1200,
      })
    ).toBe(
      "2026-12-24 휴무일의 특별 영업시간(08:00~20:00)이 새 영업일 경계(10:00)를 벗어납니다. 영업시간을 먼저 조정하거나 경계를 08:00 이전으로 설정해 주세요."
    );
  });
});
