# AGENTS.md

ssurak **백엔드 전용** 레포입니다. 프론트엔드(order, console)는 별도 레포에서 개발되어 Vercel에 배포됩니다 — 이 레포에 프론트 코드는 없습니다.

## 워크스페이스 구조 (pnpm workspaces)

| 경로               | 패키지명             | 역할                                                                     |
| ------------------ | -------------------- | ------------------------------------------------------------------------ |
| `db/`              | `@ssurak/db`         | Prisma 스키마·마이그레이션·시드, PrismaClient/타입/상수 re-export (SSOT) |
| `packages/schema/` | `@ssurak/schema`     | zod 스키마 (request 검증 + response 직렬화 계약)                         |
| `ssurak-api/`      | `@ssurak/ssurak-api` | NestJS 11 API 서버 (포트 8080)                                           |

## 기술 스택

- **런타임**: Node.js 22, pnpm 9 (`packageManager` 필드 준수 — npm/yarn 금지)
- **언어**: TypeScript 6.0.3, `strict: true`, module `nodenext`, target `es2024`
- **프레임워크**: NestJS 11 (Express), Prisma 6 (MySQL), Redis(ioredis), Socket.IO
- **검증/직렬화**: zod 3 + nestjs-zod (`class-validator`/`class-transformer` 사용 안 함)
- **이미지**: sharp + heic-convert, S3/CloudFront
- **AI**: openai (메뉴판 사진 → 메뉴 초안 추출. Responses API structured output)
- **테스트**: vitest (jest 아님)
- **린트**: ESLint 9 FlatConfig + Prettier

## 실행 방식 (중요)

| 모드          | 명령                      | 동작                                                  |
| ------------- | ------------------------- | ----------------------------------------------------- |
| 개발          | `pnpm dev` (ssurak-api)   | nodemon + **vite-node**로 TS 소스 직접 실행           |
| 타입체크+번들 | `pnpm build` (ssurak-api) | `nest build`(SWC 타입체크) → `vite build`(SSR 번들)   |
| 운영          | `pnpm start:prod`         | `node --enable-source-maps dist/main.mjs` (순수 node) |

- `vite build`가 `@ssurak/db`·`@ssurak/schema`(TS 원본 워크스페이스 패키지)를 단일 ESM 번들 `dist/main.mjs`에 인라인한다. 순수 `node`로 dist를 실행할 수 있는 이유가 이것.
- **`@prisma/client`는 ssurak-api의 직접 의존성으로 유지해야 한다.** 제거하면 vite가 externalize하지 못해 번들에 `.prisma/client/default`가 남아 ESM 크래시가 난다.
- 데코레이터 메타데이터(`emitDecoratorMetadata`)는 unplugin-swc가 처리한다 (esbuild 미지원).

## 자주 쓰는 명령

```bash
pnpm install                                  # 루트에서 전체 설치
pnpm api:dev                                  # API dev 서버 (루트에서)
pnpm --filter @ssurak/db prisma:generate      # Prisma Client 생성 (스키마 변경 후 필수)
pnpm --filter @ssurak/db prisma:migrate       # 마이그레이션 생성/적용 (dev)
pnpm --filter @ssurak/db prisma:seed          # 시드 (upsert 기반, 멱등)
pnpm --filter @ssurak/ssurak-api test         # vitest 단위 테스트
pnpm --filter @ssurak/ssurak-api build        # 타입체크 + 배포 번들
docker compose -f docker-compose.dev.yml up -d  # dev 인프라 (mysql/redis/api/studio)
```

Docker 상세(스테이지 구조, 환경변수 배치 규칙, 트러블슈팅)는 [README.docker.md](README.docker.md) 참고.

## 코딩 규칙

1. **타입 단언(`as`) 금지** — `as`, `as unknown as`, `as never`, `as any` 모두 금지. 제네릭 기본값, 유니온/교차 타입, 타입 가드(`in`/`typeof`), `satisfies` 등 올바른 타입 설계로 해결한다.
   - 테스트 mock 반환값도 예외 아님: 부분 객체를 `as`로 우겨넣지 말고, `{ ...fixture, 덮어쓸필드 }`처럼 완전한 타입의 fixture를 스프레드해 넘긴다.
   - mock 호출 인자를 검증할 때는 결과를 `as`로 캐스팅해 필드를 파내지 말고 `expect.objectContaining`/`toMatchObject`로 매칭한다.
2. **요청 검증**은 `@Validate({ params, query, body })` (ZodValidation 가드 + path/query 파라미터·400 문서 생성), DTO는 `packages/schema`의 zod 스키마에서 `createZodDto`로 파생한다. 파라미터 설명은 스키마의 `.describe()`에 쓴다.
   - 인증은 `@JwtAuth(...guards)` / `@TableSessionAuth()`, 리소스 접근 권한 가드는 `@Authorize(...)`. 셋 다 가드를 앞에 붙여(prepend) 선언 위치와 무관하게 `Validate`보다 먼저 실행된다.
3. **응답 직렬화**는 컨트롤러 반환 지점에서 명시적 parse: `PublicXxxDto.schema.parse(entity)`. `ClassSerializerInterceptor`/`@Exclude` 패턴은 사용하지 않는다.
4. **DB 타입은 `@ssurak/db`에서만 import** — 단, 외부(API 응답)로 나가는 계약은 `@ssurak/schema`의 response 스키마가 담당한다.
5. 환경변수는 루트 `.env`가 SSOT — 앱은 `ConfigModule`(`envFilePath: ../.env`), Prisma CLI는 `dotenv -e ../.env`로 같은 파일을 읽는다. compose에서의 배치 규칙은 README.docker.md 참고.
6. 커밋 메시지: `<scope>/<prefix>: 설명` (scope: `ssurak-api`, `db`, `schema`; prefix: feat/fix/refactor/chore/docs/test). 커밋 제목은 한글 허용, 구체적으로.
7. 주석은 코드로 드러나지 않는 제약·이유만, 한국어 또는 영어.
8. **Swagger 문서**는 선언을 최소화한다.
   - summary = 컨트롤러 메서드 JSDoc 첫 줄, 성공 응답 = 반환 타입(DTO 클래스). JSDoc·반환 타입을 바꾸면 `pnpm --filter @ssurak/ssurak-api docs:generate`로 `src/metadata.ts`를 다시 만든다 (커밋 대상, `test/docs/swagger-metadata.spec.ts`가 최신 여부 검사).
   - JSDoc 앞에 `//` 주석을 두면 summary를 읽지 못한다 — 메모는 JSDoc 뒤에 둔다.
   - body는 `@Body()` DTO 타입에서 추론되므로 `ApiBody`를 쓰지 않는다. 에러 응답은 도메인 카탈로그(`src/docs/*.docs.ts`의 `createApiErrors`)로 `@MenuErrors(404)`처럼 상태 코드만 적는다.
   - 긴 설명(`ApiOperation({ description })`)·정보가 있는 성공 응답 설명·반환 타입이 DTO가 아닌 경우만 `src/docs`의 `Docs*` 함수에 명시한다.
   - 문서 변경 확인: `pnpm --filter @ssurak/ssurak-api docs:dump -- <out.json>`로 DB 없이 OpenAPI JSON을 뽑아 비교한다.

## 에이전트 기능 리뷰

`ssurak-api/src/agent`, `AgentRun`, 에이전트 스키마를 바꾼 브랜치는 PR 전에 `.claude/agents/agent-reviewer.md` 리뷰어를 실행해 `VERDICT: PASS`를 받은 뒤 `pr.sh review`로 넘어간다. 설계 기준은 `docs/AGENT_ARCHITECTURE.md`다.

## AWS 작업 도구

S3/CloudFront, ECR/ECS, IAM, CloudWatch 등 AWS 관련 요청은 설치된 경우 `aws-core` 플러그인(Agent Toolkit for AWS)을 참고한다.

- 설계·구현 절차는 `aws-core`의 스킬(`aws-storage`, `aws-containers`, `aws-iam`, `aws-observability`, `aws-investigation` 등)을 먼저 확인한다.
- 공식 문서 확인과 실제 리소스 조회는 `aws-mcp` MCP 서버를 사용한다. MCP는 `ssurak-mcp-readonly` 프로필 전용이며 기본 리전은 `ap-northeast-2`다.
- 리소스 생성·변경·삭제, 다른 프로필로 전환, 시크릿 값 조회는 사용자가 명시적으로 요청하고 승인한 경우에만 한다.

## AWS 작업 도구

S3/CloudFront, ECR/ECS, IAM, CloudWatch 등 AWS 관련 요청은 설치된 경우 `aws-core` 플러그인(Agent Toolkit for AWS)을 참고한다.

- 설계·구현 절차는 `aws-core`의 스킬(`aws-storage`, `aws-containers`, `aws-iam`, `aws-observability`, `aws-investigation` 등)을 먼저 확인한다.
- 공식 문서 확인과 실제 리소스 조회는 `aws-mcp` MCP 서버를 사용한다. MCP는 `ssurak-mcp-readonly` 프로필 전용이며 기본 리전은 `ap-northeast-2`다.
- 리소스 생성·변경·삭제, 다른 프로필로 전환, 시크릿 값 조회는 사용자가 명시적으로 요청하고 승인한 경우에만 한다.

## 함정 (known pitfalls)

- MySQL 컨테이너는 볼륨이 빈 최초 1회에만 유저/DB 생성 + `db/init/` 스크립트를 실행한다. `.env`의 DB 계정 값을 바꾸면 `docker compose -f docker-compose.dev.yml down -v` 후 재기동해야 한다.
- compose 프로젝트명은 `name: ssurak` / `ssurak-dev`로 고정되어 있다. 지우면 디렉토리명(`backend`) 기반으로 다른 레포와 볼륨을 공유하는 사고가 난다.
- dev 컨테이너의 `node_modules`는 익명 볼륨이라 호스트의 `pnpm install`이 보이지 않는다. 의존성을 추가했으면 `docker compose -f docker-compose.dev.yml up -d --build --renew-anon-volumes ssurak`으로 이미지 재빌드 + 볼륨 재생성을 해야 한다 (컨테이너 안에서 `pnpm install`을 돌리면 modules purge 확인 프롬프트에 걸린다).
- `prisma migrate deploy`와 seed는 멱등이므로 매 `up`마다 실행돼도 안전하다 (운영 compose의 migrate 서비스).
- prod 이미지의 migrate는 `db/studio.Dockerfile`의 `migrate` 타깃을 쓴다 (production 이미지에는 prisma CLI가 없음).
