import { describe, expect, it } from "vitest";
import {
  particleFor,
  quoted,
  withParticle,
} from "src/utils/helper/korean-particle";

describe("withParticle", () => {
  it("받침이 있으면 을/이/은을 붙인다", () => {
    expect(withParticle("매장", "을")).toBe("매장을");
    expect(withParticle("주문 항목", "이")).toBe("주문 항목이");
    expect(withParticle("영업시간", "은")).toBe("영업시간은");
  });

  it("받침이 없으면 를/가/는을 붙인다", () => {
    expect(withParticle("메뉴", "을")).toBe("메뉴를");
    expect(withParticle("카테고리", "이")).toBe("카테고리가");
    expect(withParticle("테이블 이용 기록", "은")).toBe("테이블 이용 기록은");
  });

  it("마지막 글자가 한글이 아니면 두 조사를 함께 적는다", () => {
    expect(withParticle("QR", "을")).toBe("QR을(를)");
    expect(particleFor("세트2", "은")).toBe("은(는)");
  });
});

describe("quoted", () => {
  it("따옴표 밖에 조사를 붙인다", () => {
    expect(quoted("라지", "은")).toBe("'라지'는");
    expect(quoted("사이즈", "을")).toBe("'사이즈'를");
    expect(quoted("토핑")).toBe("'토핑'");
  });
});
