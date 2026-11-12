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

  return cleanupOpenApiDoc(SwaggerModule.createDocument(app, config));
}

export async function setupSwagger(app: INestApplication) {
  SwaggerModule.setup("docs", app, await createOpenApiDocument(app), {
    swaggerOptions: {
      withCredentials: true,
    },
  });
}
