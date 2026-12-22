/**
 * 고정 창 호출 한도(INCR + EXPIRE NX)의 공용 조각. 메뉴 초안과 운영 에이전트가 함께 쓴다.
 */

/**
 * MULTI의 응답은 명령마다 `[error, value]`다.
 *
 * EXPIRE 쪽 실패까지 들여다보는 이유: 그냥 넘기면 TTL 없는 카운터가 남아 그 점주는
 * 상한을 채운 뒤 영영 인식을 못 하게 된다. 조용히 새는 것보다 503으로 드러나는 편이 낫다.
 */
export const rateCountOf = (
  replies: [Error | null, unknown][] | null
): number => {
  if (!replies || replies.length !== 2) {
    throw new TypeError(
      `unexpected rate limit reply: ${JSON.stringify(replies)}`
    );
  }

  for (const [error] of replies) {
    if (error) throw error;
  }

  const used = replies[0][1];
  if (typeof used !== "number") {
    throw new TypeError(`unexpected rate limit counter: ${typeof used}`);
  }

  return used;
};

/**
 * 예약분 되돌리기.
 *
 * 맨 DECR을 쓰면 이미 만료된 키를 -1로 되살려 TTL 없는 카운터가 남는다. 그러면 그
 * 점주는 다음 창에서 6번을 쓰게 되고, 그 키는 영영 초기화되지 않는다.
 * 0 이하로 내려가면 지워서 "창이 없는 상태"로 되돌린다 — 빈 창과 같은 뜻이다.
 * DECR은 TTL을 건드리지 않으므로 남은 창 길이는 그대로 유지된다.
 */
export const RATE_REFUND_SCRIPT = `
local used = redis.call('DECR', KEYS[1])
if used <= 0 then redis.call('DEL', KEYS[1]) end
return used
`;
