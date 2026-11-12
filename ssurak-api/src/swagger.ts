import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { cleanupOpenApiDoc } from "nestjs-zod";
import { COOKIE_TABLE } from "@ssurak/db/constants";

/** main.ts(서빙)와 scripts/dump-openapi.ts(스냅샷 검증)가 같은 문서를 만들도록 공유한다. */
export function createOpenApiDocument(app: INestApplication) {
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

export function setupSwagger(app: INestApplication) {
  SwaggerModule.setup("docs", app, createOpenApiDocument(app), {
    swaggerOptions: {
      withCredentials: true,
    },
  });
}
