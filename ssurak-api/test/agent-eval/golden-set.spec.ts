import { describe, expect, it } from "vitest";
import { GOLDEN_SET, seededClosureDate } from "./golden-set";

describe("seededClosureDate", () => {
  it("요일·날짜와 무관하게 어느 사례의 정답 휴무와도 겹치지 않는다", () => {
    // 2026-12-22(화)는 다음 주 월요일이, 12-25는 12월 31일이 6일 뒤와 겹치던 날이다
    for (let day = 0; day < 14; day++) {
      const today = new Date(Date.UTC(2026, 11, 18 + day))
        .toISOString()
        .slice(0, 10);
      const answers = GOLDEN_SET.flatMap(
        (golden) => golden.expect(today)?.closures ?? []
      );
      expect(answers).not.toContain(seededClosureDate(today));
    }
  });
});
