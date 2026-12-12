/**
 * 받침 유무에 맞춰 조사를 붙인다. ("매장" → "매장을", "테이블" → "테이블을", "메뉴" → "메뉴를")
 *
 * 오류 메시지는 모델 이름을 끼워 넣어 만들기 때문에 조사를 고정하면
 * "메뉴을 찾을 수 없습니다"처럼 어색한 문장이 나간다.
 * 마지막 글자가 한글이 아니면(숫자·영문) 받침을 판단할 수 없어 "을(를)" 꼴로 둘 다 적는다.
 */
const PARTICLES = {
  을: ["을", "를"],
  이: ["이", "가"],
  은: ["은", "는"],
} as const;

type Particle = keyof typeof PARTICLES;

const HANGUL_SYLLABLE_START = 0xac00;
const HANGUL_SYLLABLE_END = 0xd7a3;
const FINAL_CONSONANT_COUNT = 28;

/** 단어에 붙일 조사만 돌려준다. 단어를 따옴표로 감쌀 때(`'라지'는`) 쓴다. */
export function particleFor(word: string, particle: Particle): string {
  const [withFinal, withoutFinal] = PARTICLES[particle];
  const trimmed = word.trimEnd();
  const lastCode = trimmed.codePointAt(trimmed.length - 1);

  if (
    lastCode === undefined ||
    lastCode < HANGUL_SYLLABLE_START ||
    lastCode > HANGUL_SYLLABLE_END
  ) {
    return `${withFinal}(${withoutFinal})`;
  }

  const hasFinalConsonant =
    (lastCode - HANGUL_SYLLABLE_START) % FINAL_CONSONANT_COUNT !== 0;
  return hasFinalConsonant ? withFinal : withoutFinal;
}

export function withParticle(word: string, particle: Particle): string {
  return `${word}${particleFor(word, particle)}`;
}

/** `'사이즈' 옵션은`처럼 이름을 따옴표로 감싸고 조사를 붙인다. */
export function quoted(word: string, particle?: Particle): string {
  return particle ? `'${word}'${particleFor(word, particle)}` : `'${word}'`;
}
