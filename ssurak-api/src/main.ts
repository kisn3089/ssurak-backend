import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import cookieParser from "cookie-parser";
import { AppModule } from "./app/app.module";
import { RedisIoAdapter } from "./realtime/redis-io.adapter";
import { PRIVATE_HOST_ORIGIN } from "./realtime/realtime.constants";
import { setupSwagger } from "./swagger";

// BigInt serialization for JSON responses
BigInt.prototype.toJSON = function (this: bigint) {
  return this.toString();
};

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const isDev = configService.get("NODE_ENV") !== "production";
  app.enableCors({
    origin: isDev
      ? (
          origin: string | undefined,
          callback: (err: Error | null, allow?: boolean) => void
        ) => {
          // 개발 환경: localhost 및 사설 IP(모바일 테스트)에서 오는 요청 허용
          if (!origin || PRIVATE_HOST_ORIGIN.test(origin)) {
            callback(null, true);
          } else {
            callback(new Error("CORS blocked"));
          }
        }
      : [
          configService.getOrThrow<string>("ORDER_APP_URL"),
          configService.getOrThrow<string>("CONSOLE_APP_URL"),
        ],
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    credentials: true,
  });

  app.use(cookieParser());

  const ioAdapter = new RedisIoAdapter(app);
  ioAdapter.connectToRedis();
  app.useWebSocketAdapter(ioAdapter);

  await setupSwagger(app);

  // SIGTERM/SIGINT에 onModuleDestroy를 태워 Prisma 커넥션을 실제로 닫는다.
  // 이게 없으면 컨테이너가 죽어도 훅이 안 돌아 세션 정리가 TCP 단절 타이밍에 맡겨진다.
  app.enableShutdownHooks();

  const port = configService.get<number>("PORT", 8080);

  await app.listen(port, "0.0.0.0");
  console.log(`Application is running on: http://localhost:${port}`);
  console.log(`Swagger docs: http://localhost:${port}/docs`);
}
void bootstrap();
