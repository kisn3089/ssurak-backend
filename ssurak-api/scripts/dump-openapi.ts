import { writeFileSync } from "node:fs";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "src/app/app.module";
import { createOpenApiDocument } from "src/swagger";

/**
 * 서버를 listen 하지 않고 OpenAPI 문서를 JSON으로 덤프한다.
 * init()을 호출하지 않으므로 onModuleInit(Prisma $connect 등)·크론 등록이 돌지 않는다.
 * preview 모드는 RouterModule prefix를 등록하지 않아 실제 경로와 달라지므로 쓰지 않는다.
 * 사용: vite-node scripts/dump-openapi.ts -- <출력 경로>
 */
async function dump() {
  const out = process.argv.at(-1);
  if (!out || !out.endsWith(".json")) {
    throw new Error("출력 경로(.json)를 인자로 넘겨야 한다.");
  }

  const app = await NestFactory.create(AppModule, { logger: ["error"] });
  const document = await createOpenApiDocument(app);
  writeFileSync(out, `${JSON.stringify(document, null, 2)}\n`);
}

// Redis 클라이언트 등 열린 핸들이 이벤트 루프를 붙잡으므로 명시적으로 종료한다.
dump().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  }
);
