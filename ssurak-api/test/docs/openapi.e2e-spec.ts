import { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createOpenApiDocument } from "src/swagger";
import { createTestApp } from "test/helpers/create-test-app";

type Parameter = { name: string; in: string; description?: string };
type Operation = {
  operationId: string;
  summary?: string;
  parameters?: Parameter[];
  responses: Record<string, unknown>;
  security?: unknown[];
};
type OpenApiDocument = {
  paths: Record<string, Record<string, Operation>>;
  components?: unknown;
};

/**
 * 데코레이터·플러그인 메타데이터로 생성되는 Swagger 문서의 불변식.
 * 선언을 줄이면서 문서가 조용히 빠지는 회귀(JSDoc 앞 주석으로 summary 유실, params 스키마 누락 등)를 잡는다.
 */
describe("OpenAPI 문서 (e2e)", () => {
  let app: INestApplication;
  let operations: Array<{ path: string; method: string; op: Operation }>;
  let serialized: string;

  beforeAll(async () => {
    app = await createTestApp();
    // 서빙되는 /docs-json과 같은 JSON 형태로 검사한다.
    serialized = JSON.stringify(await createOpenApiDocument(app));
    const document: OpenApiDocument = JSON.parse(serialized);
    operations = Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item).map(([method, op]) => ({ path, method, op }))
    );
  });

  afterAll(async () => {
    await app.close();
  });

  const describeOp = ({ method, path }: { method: string; path: string }) =>
    `${method.toUpperCase()} ${path}`;

  it("모든 오퍼레이션에 summary가 있다 (컨트롤러 메서드 JSDoc 첫 줄)", () => {
    const missing = operations.filter(({ op }) => !op.summary).map(describeOp);

    expect(missing).toEqual([]);
  });

  it("경로의 {param}은 모두 설명과 함께 path 파라미터로 선언된다 (Validate params 스키마)", () => {
    const problems = operations.flatMap((entry) => {
      const declared = new Map(
        (entry.op.parameters ?? [])
          .filter((p) => p.in === "path")
          .map((p) => [p.name, p])
      );
      const templated = [...entry.path.matchAll(/{(\w+)}/g)].map((m) => m[1]);
      return [
        ...templated
          .filter((name) => !declared.get(name)?.description)
          .map((name) => `${describeOp(entry)}: {${name}} 설명 없음`),
        ...[...declared.keys()]
          .filter((name) => !templated.includes(name))
          .map((name) => `${describeOp(entry)}: 경로에 없는 ${name}`),
      ];
    });

    expect(problems).toEqual([]);
  });

  it("보안 스킴이 있는 오퍼레이션은 401을 문서화한다 (JwtAuth/TableSessionAuth)", () => {
    const missing = operations
      .filter(({ op }) => op.security?.length && !op.responses["401"])
      .map(describeOp);

    expect(missing).toEqual([]);
  });

  it("모든 오퍼레이션에 성공(2xx/3xx) 응답이 있다", () => {
    const missing = operations
      .filter(
        ({ op }) => !Object.keys(op.responses).some((s) => /^[23]/.test(s))
      )
      .map(describeOp);

    expect(missing).toEqual([]);
  });

  it("bigint 필드는 실제 JSON과 같이 string(bigint)로 문서화한다 (int64가 남지 않는다)", () => {
    expect(serialized).not.toContain('"format":"int64"');
    expect(serialized).toContain('"format":"bigint"');
  });
});
