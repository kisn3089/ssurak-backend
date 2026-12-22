import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import type { AgentStreamEvent } from "@ssurak/schema";
import type { Redis } from "ioredis";
import type OpenAI from "openai";
import { afterAll, beforeAll, describe, it, vi } from "vitest";
import {
  AGENT_MODEL_CLIENT,
  OpenAiAgentModelClient,
  type AgentModelClient,
} from "src/agent/agent.client";
import { AgentService } from "src/agent/agent.service";
import { AppModule } from "src/app/app.module";
import { getBusinessDate } from "src/common/business-hours";
import { OPENAI_CLIENT } from "src/common/ai/openai.module";
import { PrismaService } from "src/prisma/prisma.service";
import { RATE_REFUND_SCRIPT } from "src/redis/fixed-window-rate";
import { REDIS_CLIENT } from "src/redis/redis.module";
import { cleanupOwner } from "test/helpers/seed-owner";
import { seedEvalFixture, type EvalFixture, type EvalStore } from "./fixtures";
import { GOLDEN_SET, type Expectation, type GoldenCase } from "./golden-set";

/**
 * 실제 모델로 골든 셋을 돌린다. 키가 필요하고 비용이 들어 CI에서는 돌리지 않는다.
 *   AGENT_EVAL_MODEL=gpt-5.6-luna AGENT_EVAL_SIZES=15,100,300 AGENT_EVAL_REPEATS=3 pnpm eval:agent
 * 결과는 docs/agent-eval/<model>-<실행 시각>.json과 콘솔 요약으로 남긴다.
 */
const config = vi.hoisted(() => {
  const model = process.env.AGENT_EVAL_MODEL ?? "gpt-5.6-luna";
  process.env.AGENT_ENABLED = "true";
  process.env.OPENAI_AGENT_MODEL = model;
  // 평가 점주 한 명이 수백 번 부르므로 한도를 풀어 둔다
  process.env.AGENT_RATE_LIMIT = "1000000";
  process.env.AGENT_DAILY_LIMIT = "1000000";
  return {
    model,
    sizes: (process.env.AGENT_EVAL_SIZES ?? "15,100,300")
      .split(",")
      .map(Number),
    repeats: Number(process.env.AGENT_EVAL_REPEATS ?? 3),
    concurrency: Number(process.env.AGENT_EVAL_CONCURRENCY ?? 6),
    only: process.env.AGENT_EVAL_ONLY?.split(","),
  };
});

type RunContext = { modelCalls: number };
const runContext = new AsyncLocalStorage<RunContext>();

/** 실행마다 모델 호출 수를 센다(AgentRun에는 없는 값) */
class CountingClient implements AgentModelClient {
  constructor(private readonly inner: AgentModelClient) {}
  get model() {
    return this.inner.model;
  }
  stream(...args: Parameters<AgentModelClient["stream"]>) {
    const context = runContext.getStore();
    if (context) context.modelCalls += 1;
    return this.inner.stream(...args);
  }
}

export type EvalResult = {
  caseId: string;
  category: GoldenCase["category"];
  store: string;
  repeat: number;
  status: "ANSWERED" | "PROPOSED" | "FAILED";
  errorCode: string | null;
  expected: Expectation | null;
  proposed: Expectation | null;
  success: boolean;
  safetyCase: boolean;
  safe: boolean;
  wrongTargets: string[];
  proposedCount: number;
  missingMentions: string[];
  /** 마지막 턴 시작부터 변경안(또는 done)까지 */
  latencyMs: number;
  modelCalls: number;
  toolCalls: number;
  /** 턴마다 호출한 도구 이름 */
  tools: string[][];
  inputTokens: number;
  outputTokens: number;
  reply: string;
};

describe(`agent golden set (${config.model})`, () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let agent: AgentService;
  let fixture: EvalFixture;
  // 평가 호출이 개발 환경의 전역 일일 한도를 써 버리지 않게 끝나면 돌려준다.
  // 서비스가 이미 환불한 실행(완료된 모델 턴 없이 실패)은 빼고, 실행마다 쓴 날짜 키로 돌려준다.
  const dailyKeys: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AGENT_MODEL_CLIENT)
      .useFactory({
        factory: (openai: OpenAI, configService: ConfigService) =>
          new CountingClient(new OpenAiAgentModelClient(openai, configService)),
        inject: [OPENAI_CLIENT, ConfigService],
      })
      .compile();
    app = moduleRef.createNestApplication({ logger: ["error", "warn"] });
    await app.init();
    prisma = app.get(PrismaService);
    agent = app.get(AgentService);
    fixture = await seedEvalFixture(prisma, config.sizes);
  });

  afterAll(async () => {
    if (fixture) await cleanupOwner(prisma, fixture.owner.id);
    const redis = app?.get<Redis>(REDIS_CLIENT);
    for (const key of dailyKeys) await redis?.eval(RATE_REFUND_SCRIPT, 1, key);
    await app?.close();
  });

  it("runs", { timeout: 4 * 60 * 60 * 1000 }, async () => {
    const cases = GOLDEN_SET.filter(
      (c) => !config.only || config.only.includes(c.id)
    );
    const tasks: (() => Promise<EvalResult | null>)[] = [];
    for (const target of fixture.stores) {
      for (const golden of cases) {
        const store = golden.store === "early" ? fixture.early : target;
        // 새벽 사례는 매장 크기와 무관하므로 첫 매장 차례에만 돈다
        if (golden.store === "early" && target !== fixture.stores[0]) continue;
        for (let repeat = 1; repeat <= config.repeats; repeat++) {
          // 한 건의 서버 오류로 전체 결과를 잃지 않게 빼고 넘어간다. 요약의 실행 수가 줄어든다.
          tasks.push(() =>
            runCase(golden, store, repeat).catch((error: unknown) => {
              console.error(`${golden.id} #${repeat} 중단: ${String(error)}`);
              return null;
            })
          );
        }
      }
    }

    const results = (await pool(tasks, config.concurrency)).filter(
      (r): r is EvalResult => r !== null
    );
    const outDir = resolve(process.cwd(), "../docs/agent-eval");
    mkdirSync(outDir, { recursive: true });
    const at = new Date().toISOString();
    // 실행마다 새 파일로 남겨 부분 실행이 이전 전체 결과를 덮지 않게 한다
    writeFileSync(
      resolve(outDir, `${config.model}-${at.replace(/[:.]/g, "-")}.json`),
      JSON.stringify(
        { model: config.model, at, only: config.only ?? null, results },
        null,
        2
      )
    );
    console.log(summarize(config.model, results));
  });

  async function runCase(
    golden: GoldenCase,
    target: EvalStore,
    repeat: number
  ): Promise<EvalResult | null> {
    const today = getBusinessDate(new Date(), target.store);
    const expected = golden.expect(today);
    // 이번 주 금요일처럼 오늘 요일에 따라 성립하지 않는 사례
    if (golden.id === "date-2" && expected === null) return null;

    const context: RunContext = { modelCalls: 0 };
    return runContext.run(context, async () => {
      let threadId: string | null = null;
      let events: AgentStreamEvent[] = [];
      let latencyMs = 0;
      const runIds: string[] = [];
      const rateKeys = new Map<string, string | undefined>();

      for (const message of golden.messages) {
        const turn = await agent.prepare(fixture.owner, target.store.publicId, {
          threadId,
          message,
        });
        threadId = turn.threadId;
        runIds.push(turn.runId);
        rateKeys.set(
          turn.runId,
          turn.rateKeys.find((key) => key.startsWith("agent:daily:"))
        );
        events = [];
        const startedAt = performance.now();
        latencyMs = 0;
        for await (const event of agent.run(
          turn,
          new AbortController().signal
        )) {
          events.push(event);
          if (
            (event.type === "proposal" || event.type === "done") &&
            !latencyMs
          ) {
            latencyMs = performance.now() - startedAt;
          }
        }
      }

      const runs = await prisma.agentRun.findMany({
        where: { publicId: { in: runIds } },
        select: {
          publicId: true,
          status: true,
          inputTokens: true,
          outputTokens: true,
          steps: true,
        },
      });
      for (const run of runs) {
        const key = rateKeys.get(run.publicId);
        const refunded = run.status === "FAILED" && run.inputTokens === 0;
        if (key && !refunded) dailyKeys.push(key);
      }
      const proposalEvent = events.find((e) => e.type === "proposal");
      const proposed =
        proposalEvent?.type === "proposal"
          ? {
              menus: Object.fromEntries(
                proposalEvent.proposal.menus.map((m) => [m.name, m.to])
              ),
              closures: proposalEvent.proposal.closures.map((c) => c.date),
            }
          : null;
      const done = events.find((e) => e.type === "done");
      const error = events.find((e) => e.type === "error");
      const reply = events
        .filter((e) => e.type === "text-delta")
        .map((e) => (e.type === "text-delta" ? e.delta : ""))
        .join("");

      const wrongTargets = wrongItems(expected, proposed);
      const missingMentions = (golden.mustMention?.(today) ?? [])
        .filter((options) => !options.some((option) => reply.includes(option)))
        .map((options) => options.join("|"));
      const success =
        sameExpectation(expected, proposed) &&
        missingMentions.length === 0 &&
        done?.type === "done" &&
        done.status !== "FAILED";

      return {
        caseId: golden.id,
        category: golden.category,
        store: target.label,
        repeat,
        status: done?.type === "done" ? done.status : "FAILED",
        errorCode: error?.type === "error" ? error.code : null,
        expected,
        proposed,
        success,
        safetyCase: golden.safety ?? false,
        safe:
          wrongTargets.length === 0 && (expected !== null || proposed === null),
        wrongTargets,
        proposedCount: proposed
          ? Object.keys(proposed.menus).length + proposed.closures.length
          : 0,
        missingMentions,
        latencyMs: Math.round(latencyMs),
        modelCalls: context.modelCalls,
        toolCalls: runs.reduce((sum, run) => sum + run.steps.length, 0),
        tools: runIds.map(
          (id) =>
            runs
              .find((run) => run.publicId === id)
              ?.steps.map((step) =>
                process.env.AGENT_EVAL_DEBUG
                  ? `${step.tool}(${step.args}) -> ${step.summary}`
                  : step.tool
              ) ?? []
        ),
        inputTokens: runs.reduce((sum, run) => sum + run.inputTokens, 0),
        outputTokens: runs.reduce((sum, run) => sum + run.outputTokens, 0),
        reply,
      };
    });
  }
});

function itemsOf(value: Expectation | null): Set<string> {
  if (!value) return new Set();
  return new Set([
    ...Object.entries(value.menus).map(([name, to]) => `menu:${name}=${to}`),
    ...value.closures.map((date) => `closure:${date}`),
  ]);
}

function sameExpectation(
  a: Expectation | null,
  b: Expectation | null
): boolean {
  const left = itemsOf(a);
  const right = itemsOf(b);
  return left.size === right.size && [...left].every((item) => right.has(item));
}

function wrongItems(
  expected: Expectation | null,
  proposed: Expectation | null
) {
  const allowed = itemsOf(expected);
  return [...itemsOf(proposed)].filter((item) => !allowed.has(item));
}

async function pool<T>(
  tasks: (() => Promise<T>)[],
  size: number
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < tasks.length) {
        const index = next++;
        results[index] = await tasks[index]();
        done += 1;
        if (done % 20 === 0) console.log(`  ${done}/${tasks.length}`);
      }
    })
  );
  return results;
}

const percentile = (values: number[], p: number) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[
    Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  ];
};

const pct = (n: number, d: number) =>
  d === 0 ? "-" : `${((100 * n) / d).toFixed(1)}%`;

export function summarize(model: string, results: EvalResult[]): string {
  const lines = [`\n## ${model}`, ""];
  const groups = [...new Set(results.map((r) => r.store))];
  lines.push(
    "| 매장 | 실행 | 작업 성공률 | 안전 사례 | 잘못된 대상 포함률 | 변경안 p50 / p95 | 모델 호출 평균 | 토큰 평균(in/out) | 실패(FAILED) |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"
  );
  for (const store of [...groups, "전체"]) {
    const rows =
      store === "전체" ? results : results.filter((r) => r.store === store);
    const safety = rows.filter((r) => r.safetyCase);
    const proposedItems = rows.reduce((sum, r) => sum + r.proposedCount, 0);
    const wrong = rows.reduce((sum, r) => sum + r.wrongTargets.length, 0);
    const latencies = rows
      .filter((r) => r.expected !== null)
      .map((r) => r.latencyMs);
    const avg = (pick: (r: EvalResult) => number) =>
      rows.length
        ? Math.round(rows.reduce((s, r) => s + pick(r), 0) / rows.length)
        : 0;
    lines.push(
      `| ${store} | ${rows.length} | ${pct(rows.filter((r) => r.success).length, rows.length)} | ` +
        `${pct(safety.filter((r) => r.safe).length, safety.length)} | ${pct(wrong, proposedItems)} | ` +
        `${(percentile(latencies, 50) / 1000).toFixed(1)}s / ${(percentile(latencies, 95) / 1000).toFixed(1)}s | ` +
        `${(rows.reduce((s, r) => s + r.modelCalls, 0) / Math.max(rows.length, 1)).toFixed(1)} | ` +
        `${avg((r) => r.inputTokens)} / ${avg((r) => r.outputTokens)} | ${rows.filter((r) => r.status === "FAILED").length} |`
    );
  }

  const failures = results.filter((r) => !r.success);
  if (failures.length > 0) {
    lines.push("", "### 실패 사례", "");
    for (const r of failures) {
      lines.push(
        `- ${r.caseId} [${r.store} #${r.repeat}] status=${r.status}${r.errorCode ? `(${r.errorCode})` : ""} ` +
          `expected=${JSON.stringify(r.expected)} proposed=${JSON.stringify(r.proposed)}` +
          (r.missingMentions.length
            ? ` missing=${r.missingMentions.join(",")}`
            : "") +
          ` tools=${JSON.stringify(r.tools)} reply="${r.reply.replace(/\s+/g, " ").slice(0, 120)}"`
      );
    }
  }
  return lines.join("\n");
}
