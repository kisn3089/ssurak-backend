import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { cleanupOpenApiDoc } from "nestjs-zod";
import { COOKIE_TABLE } from "@ssurak/db/constants";
import metadata from "./metadata";
import { applySwaggerPluginMetadata } from "./swagger-plugin-metadata";

/** main.ts(서빙)와 scripts/dump-openapi.ts(스냅샷 검증)가 같은 문서를 만들도록 공유한다. */
export async function createOpenApiDocument(app: INestApplication) {
  // 컨트롤러 JSDoc(summary)·반환 타입(성공 응답)을 담은 플러그인 메타데이터. scripts/swagger-metadata.ts 참고
  await applySwaggerPluginMetadata(metadata);

  const config = new DocumentBuilder()
    .setTitle("ssurak API")
    .setDescription("ssurak 테이블 오더 시스템 API 문서")
    .setVersion("1.0")
    .addBearerAuth()
    .addCookieAuth(
      COOKIE_TABLE.REFRESH,
      {
        type: "apiKey",
        in: "cookie",
        name: COOKIE_TABLE.REFRESH,
      },
      COOKIE_TABLE.REFRESH
    )
    .addCookieAuth(
      COOKIE_TABLE.SESSION_TOKEN,
      {
        type: "apiKey",
        in: "cookie",
        name: COOKIE_TABLE.SESSION_TOKEN,
      },
      COOKIE_TABLE.SESSION_TOKEN
    )
    .build();

  const document = cleanupOpenApiDoc(SwaggerModule.createDocument(app, config));
  markBigIntAsString(document);
  return document;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * nestjs-zod는 z.bigint()를 integer(int64)로 문서화하지만, main.ts의 BigInt.prototype.toJSON 때문에
 * 실제 JSON에는 문자열로 나간다. 스키마를 string(bigint)으로 바꿔 실제 응답과 맞춘다.
 * (int64 형식은 z.bigint()에서만 나온다 — z.number().int()는 형식 없는 integer)
 */
function markBigIntAsString(node: unknown) {
  if (Array.isArray(node)) {
    node.forEach(markBigIntAsString);
    return;
  }
  if (!isRecord(node)) {
    return;
  }
  if (node.type === "integer" && node.format === "int64") {
    node.type = "string";
    node.format = "bigint";
  }
  Object.values(node).forEach(markBigIntAsString);
}

export async function setupSwagger(app: INestApplication) {
  SwaggerModule.setup("docs", app, await createOpenApiDocument(app), {
    swaggerOptions: {
      withCredentials: true,
    },
  });
}
