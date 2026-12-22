import { describe, expect, it } from "vitest";
import { searchTerm } from "src/agent/agent.tools";

describe("searchTerm", () => {
  it("모델이 '전체' 대신 넣는 와일드카드는 조건 없음(null)으로 본다", () => {
    for (const value of [
      null,
      "",
      " ",
      ".",
      ".*",
      ">",
      "%",
      "null",
      ": null",
    ]) {
      expect(searchTerm(value)).toBeNull();
    }
  });

  it("앞뒤 와일드카드만 걷어 내고 메뉴 이름의 기호는 남긴다", () => {
    expect(searchTerm("크로플")).toBe("크로플");
    expect(searchTerm(".*초코.*")).toBe("초코");
    expect(searchTerm(" 플레인 크로플 ")).toBe("플레인 크로플");
    expect(searchTerm("아메리카노(ICE)")).toBe("아메리카노(ICE)");
    expect(searchTerm("A,B 세트")).toBe("A,B 세트");
  });
});
