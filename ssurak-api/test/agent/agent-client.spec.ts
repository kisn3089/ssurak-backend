import { ConfigService } from "@nestjs/config";
import OpenAI from "openai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenAiAgentModelClient } from "src/agent/agent.client";

const modelOf = () =>
  new OpenAiAgentModelClient(
    new OpenAI({ apiKey: "test" }),
    new ConfigService()
  ).model;

describe("OpenAiAgentModelClient 모델", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("OPENAI_AGENT_MODEL이 비어 있으면 기본 모델을 쓴다", () => {
    vi.stubEnv("OPENAI_AGENT_MODEL", "");
    expect(modelOf()).toBe("gpt-5.6-terra");
  });

  it("값이 있으면 그 모델을 쓴다", () => {
    vi.stubEnv("OPENAI_AGENT_MODEL", "gpt-5.6-luna");
    expect(modelOf()).toBe("gpt-5.6-luna");
  });
});
