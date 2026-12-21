import z from "zod";

export const envSchemas = z
  .object({
    REDIS_PORT: z.coerce.number().int().positive().default(6379),
    OPENAI_MENU_VISION_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(55_000),
    MENU_DRAFT_RATE_LIMIT: z.coerce.number().int().positive().default(5),
    MENU_DRAFT_RATE_WINDOW_HOURS: z.coerce.number().int().positive().default(2),
    // z.coerce.boolean()은 "false"도 true로 읽는다
    AGENT_ENABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    AGENT_RATE_LIMIT: z.coerce.number().int().positive().default(30),
    AGENT_RATE_WINDOW_HOURS: z.coerce.number().int().positive().default(1),
    AGENT_DAILY_LIMIT: z.coerce.number().int().positive().default(500),
    AGENT_RUN_TIMEOUT_MS: z.coerce.number().int().positive().default(45_000),
  })
  .passthrough();
