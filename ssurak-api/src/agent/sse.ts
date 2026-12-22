import type { Response } from "express";
import type { z } from "zod";

/** Cloudflare Tunnel이 유휴 연결을 끊지 않도록 보내는 주석 간격 */
const SSE_HEARTBEAT_MS = 15_000;

export type SseStream<T> = {
  /** 클라이언트가 연결을 끊으면 abort된다. 모델 호출까지 넘겨 함께 끊는다. */
  signal: AbortSignal;
  send(event: T): void;
  close(): void;
};

/**
 * POST 요청에 Server-Sent Events 응답을 연다(`@Sse()`는 GET만 지원).
 * 이벤트마다 schema.parse를 거친 JSON 한 줄(`data: …`)을 쓴다.
 * 헤더를 보낸 뒤에는 HTTP 상태로 오류를 알릴 수 없으므로 호출한 쪽이 error 이벤트를 보내야 한다.
 */
export function openSse<S extends z.ZodTypeAny>(
  res: Response,
  schema: S
): SseStream<z.input<S>> {
  const controller = new AbortController();
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  // no-transform: 중간 프록시의 압축이 이벤트를 모아 두지 않게 한다
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const heartbeat = setInterval(
    () => res.write(": ping\n\n"),
    SSE_HEARTBEAT_MS
  );
  // req의 'close'는 본문을 다 읽은 직후에도 발생하므로 연결 종료는 응답의 'close'로 본다
  res.on("close", () => {
    clearInterval(heartbeat);
    if (!res.writableEnded) controller.abort(new Error("client disconnected"));
  });
  // prepare가 도는 사이 이미 끊겼으면 'close'는 지나갔다
  if (res.destroyed) controller.abort(new Error("client disconnected"));

  return {
    signal: controller.signal,
    send(event) {
      if (res.writableEnded || controller.signal.aborted) return;
      res.write(`data: ${JSON.stringify(schema.parse(event))}\n\n`);
    },
    close() {
      clearInterval(heartbeat);
      if (!res.writableEnded) res.end();
    },
  };
}
