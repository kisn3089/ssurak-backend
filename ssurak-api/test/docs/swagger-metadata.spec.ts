import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  renderSwaggerMetadata,
  SWAGGER_METADATA_PATH,
} from "../../scripts/swagger-metadata";

describe("src/metadata.ts (Swagger 플러그인 메타데이터)", () => {
  it("컨트롤러 JSDoc·반환 타입과 일치한다 — 다르면 `pnpm docs:generate`로 다시 생성한다", async () => {
    const committed = readFileSync(SWAGGER_METADATA_PATH, "utf8");

    expect(committed).toBe(await renderSwaggerMetadata());
  }, 30_000);
});
