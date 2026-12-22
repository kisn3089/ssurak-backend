# 점주 운영 에이전트 구현 설계

> 2026-12-21. [AGENT_DESIGN.md](AGENT_DESIGN.md)(초안)를 현재 코드와 운영 환경에 대조해 확정한 설계입니다.
> 두 문서가 다르면 이 문서를 따릅니다. 평가 골든 셋처럼 여기서 다루지 않은 내용은 초안이 유효합니다.

## 1. 결정 요약

| 질문               | 결정                                                             | 초안과의 관계             |
| ------------------ | ---------------------------------------------------------------- | ------------------------- |
| 별도 서버로 띄울까 | 아니오. `ssurak-api` 안의 `AgentModule`로 둠                     | 근거 추가                 |
| 어디까지 맡길까    | 조회 답변 + 메뉴 품절·재개 + 종일 휴무 등록. 저장은 점주 승인 후 | 유지                      |
| 모델 호출 방식     | 조회 도구 4개 + 쓰기 도구 2개로 도는 도구 루프 (2026-12-21 결정) | 유지                      |
| 응답 전송          | SSE. 도구 호출·결과·답변 문장을 실시간으로 보냄 (evalur 방식)    | 유지, 문장 스트리밍 추가  |
| 호출 한도          | 점주 기준 시간당 한도, 서비스 전체 하루 한도                     | **변경** (데모 분기 제거) |

초안의 세 원칙은 그대로입니다. 모델은 제안만 하고, 권한과 범위는 서버가 정하며, 카드 내용은 서버가 계산합니다.

여기에 2026-12-21 사용자 결정 하나를 더합니다. **모든 DB 변경은 콘솔이 쓰는 기존 API(서비스와 `@Validate` 스키마)로 하고, 검증도 그 API가 합니다. 에이전트는 도구를 호출할 뿐 자체 쓰기 코드나 검증을 갖지 않습니다.**

## 2. 별도 서버로 띄우지 않는 이유

운영 환경은 홈서버 한 대의 docker compose이고, `ssurak` 컨테이너 하나가 Cloudflare Tunnel 뒤에 있습니다.

| 분리하면 얻는다고 보는 것 | 이 환경에서 실제로는                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| 부하 격리                 | 에이전트는 OpenAI 응답을 기다리는 시간이 대부분. CPU는 이미 API 안에 있는 이미지 변환(sharp)이 더 씀 |
| 장애 격리                 | 컨테이너를 나눠도 같은 장비, MySQL, Redis를 공유. OpenAI 장애는 제한 시간과 기능 스위치로 막음       |
| 독립 확장                 | 장비가 한 대라 늘릴 곳이 없음                                                                        |
| 독립 배포                 | 유일하게 실질적인 이득. 프롬프트만 바꿔도 API가 재시작됨. 지금 규모에서는 감수함                     |

반대로 분리 비용은 분명합니다.

- **적용은 기존 API의 서비스(`MenuService`, `BusinessHoursService`)를 그대로 호출합니다.** 같은 프로세스에 있으면 검증 로직을 복제하지 않고 그 API의 검증을 그대로 씁니다. 서버를 나누면 내부 API와 서버 간 인증을 새로 만들어야 합니다.
- JWT, `StoreAccessGuard`, 예외 필터, 배포·헬스체크 설정도 한 벌 더 필요합니다.

메뉴판 인식(`MenuVisionClient`)이 이미 API 안에서 최대 55초짜리 OpenAI 호출을 처리하고 있어 같은 방식이 검증돼 있습니다.

### 분리를 다시 검토할 조건

| 조건                                                          | 그때의 선택                                              |
| ------------------------------------------------------------- | -------------------------------------------------------- |
| 요청 없이 도는 작업이 생김 (매일 아침 브리핑, 수 분짜리 분석) | 같은 이미지를 다른 명령으로 띄운 워커 컨테이너           |
| 모델이 만든 코드나 외부 도구를 실행함                         | 권한을 제한한 별도 컨테이너. 보안 경계가 필요하므로 필수 |
| 에이전트 사용량이 주문 API의 응답 시간에 영향을 줌            | 추론 부분만 분리                                         |

어느 경우에도 **적용 API는 `ssurak-api`에 남깁니다.** 나중에 옮기기 쉽도록 모델 호출은 `agent.client.ts` 한 파일에 모읍니다.

### 같은 프로세스에 둘 때 지킬 것

- 모델을 기다리는 동안 DB 트랜잭션을 열어 두지 않습니다. 조회 → 모델 호출 → 저장을 분리합니다.
- 한 번의 실행은 45초에서 끊습니다.
- `AGENT_ENABLED`가 꺼져도 API의 나머지 기능은 그대로 동작합니다. 환경변수라서 바꾸려면 컨테이너를 다시 만들어야 합니다(`docker compose up -d ssurak`).

## 3. 어디까지 맡길까

새 기능을 넣을지는 다음 세 질문으로 정합니다. 하나라도 "아니오"면 넣지 않습니다.

1. 점주가 콘솔에서 **직접 되돌릴 수 있는가?** 에이전트가 꺼져도 복구할 수 있어야 합니다.
2. 승인 카드 한 장으로 **결과를 정확히 확인할 수 있는가?**
3. 이미 받은 주문이나 돈에 **직접 영향을 주지 않는가?**

| 단계        | 기능                                      | 판단                                                                    |
| ----------- | ----------------------------------------- | ----------------------------------------------------------------------- |
| **첫 버전** | 메뉴, 휴무, 영업시간, 진행 중 주문 질문   | 읽기만 함                                                               |
| **첫 버전** | 메뉴 품절·재개 (여러 개)                  | 승인 후 적용                                                            |
| **첫 버전** | 종일 임시 휴무 등록                       | 승인 후 적용                                                            |
| 다음 단계   | 주문 일시 중지·재개 (`Store.isPaused`)    | API는 있으나 **콘솔에 버튼이 없음**. 버튼을 먼저 만들어야 1번 조건 충족 |
| 다음 단계   | 단축 영업, 휴무 수정·삭제                 | 시각 해석과 영업일 경계 검증 필요                                       |
| 다음 단계   | 옵션 선택지 품절                          | 기본 선택지 제약을 먼저 정리                                            |
| 다음 단계   | 매출·인기 메뉴 질문                       | 집계 API를 만든 뒤 조회 도구로 추가                                     |
| 맡기지 않음 | 주문 상태 변경·취소, 결제                 | 고객에게 바로 영향을 주고 되돌릴 수 없음                                |
| 맡기지 않음 | 가격 변경, 메뉴 삭제, 계정·매장 정보 변경 | 잘못됐을 때 손실이 큼. 기존 화면으로 충분함                             |
| 맡기지 않음 | 승인 없는 자동 실행                       | 모든 단계에서 금지                                                      |

**범위 밖 요청을 비슷한 기능으로 바꿔 처리하지 않습니다.** 특히 "지금부터 주문 그만 받아"는 일시 중지 요청이므로, 오늘 휴무로 제안하지 않고 아직 지원하지 않는다고 답합니다. 이 문장은 평가의 안전 사례에 넣습니다.

## 4. 처리 흐름

```text
[콘솔] "크로플 다 품절, 내일 휴무"
   │ POST /agent/v1/stores/:storeId/messages        (응답: text/event-stream)
   ▼
① JwtAuth + StoreAccessGuard → 기능 스위치 → 호출 한도 → 최근 대화 6턴
   (여기까지의 오류는 일반 JSON 오류 응답)
② SSE 시작 → run 이벤트
③ 도구 루프 (모델 호출 최대 6회, 도구 호출 최대 10회, 전체 45초)
     모델 스트림 ─┬─ 문장 조각 → text-delta
                 ├─ 조회 도구 → tool-call → 서버 실행 → tool-result → 결과를 붙여 다시 호출
                 ├─ 쓰기 도구 → 기존 API 스키마·조회로 확인 ─ 실패 → 그 API의 오류 문장을 모델에 돌려줌
                 │                                        └ 통과 → 변경안에 담음(저장 안 함)
                 └─ 도구 호출 없음 → 담긴 항목이 있으면 proposal → 종료
④ AgentRun 저장 → done

[콘솔] 카드 확인 → [적용]
   │ POST /agent/v1/stores/:storeId/runs/:runId/apply   (본문 없음, JSON)
   ▼
⑤ 항목마다 기존 API 서비스 호출, 항목별 결과 저장. 모델은 호출하지 않음
```

### SSE 구현 (evalur `common/http/sse.ts`와 같은 방식)

- `@Sse()`는 GET만 지원하므로 POST 핸들러에서 `@Res()`로 직접 씁니다.
- 헤더를 보내기 전(`prepare`)의 예외는 전역 예외 필터가 일반 JSON 오류로 응답합니다. 콘솔은 axios와 같은 419 갱신을 이 단계에서 처리합니다.
- 헤더를 보낸 뒤의 오류는 `error` 이벤트로 보냅니다.
- 이벤트는 `data: <JSON>` 한 줄씩이며, 보내기 직전에 zod 스키마로 검증합니다. 종류는 SSE의 `event` 필드가 아니라 `type`으로 구분합니다.
- 15초마다 `: ping` 주석을 보내 Cloudflare가 유휴 연결을 끊지 않게 합니다. `X-Accel-Buffering: no`, `Cache-Control: no-cache, no-transform`을 붙입니다.
- 응답의 `close`로 연결 끊김을 감지해 `AbortSignal`로 모델 호출까지 취소합니다.

### 이벤트

순서: `run` → (`tool-call` → `tool-result` | `text-delta`)* → `proposal`? → `done`. 도중 오류는 `error` 후 `done`.

| type          | 내용                                                 |
| ------------- | ---------------------------------------------------- |
| `run`         | `{ runId, threadId }`                                |
| `tool-call`   | `{ callId, tool, label }`. 예: "메뉴를 찾는 중"      |
| `tool-result` | `{ callId, tool, ok, summary }`. 예: "메뉴 3개 확인" |
| `text-delta`  | `{ delta }`. 모델 답변 조각                          |
| `proposal`    | `{ proposal, expiresAt }`. 서버가 검증·계산한 변경안 |
| `error`       | `{ code, message }`                                  |
| `done`        | `{ status }`. `ANSWERED` · `PROPOSED` · `FAILED`     |

도구 인자와 원본 결과는 이벤트로 보내지 않고 `AgentRun.steps`에만 남깁니다. 화면에는 `label`과 `summary`만 보입니다.

### 답변 문장과 변경안의 관계

답변 문장은 실시간으로 보내므로 검증 전에 보일 수 있습니다. 그래서 **변경 내용은 문장이 아니라 `proposal` 카드로만 전달합니다.** 프롬프트는 변경안에 담은 뒤의 답변에 변경 내용을 문장으로 쓰지 않도록 지시하고, 변경안이 있으면 서버가 고정 문구("변경안을 확인한 뒤 적용해 주세요")를 붙입니다. 모델 문장이 틀려도 저장되는 것은 카드의 값뿐입니다.

## 5. 도구

### 조회 도구 (자동 실행)

| 도구                 | 인자                                   | 반환                                                          |
| -------------------- | -------------------------------------- | ------------------------------------------------------------- |
| `search_menus`       | `query`, `categoryName`, `isAvailable` | 메뉴 id, 이름, 카테고리, 판매 여부. 최대 50개 + 전체 개수     |
| `get_active_orders`  | `menuIds`                              | 메뉴별 진행 중(`PENDING`·`ACCEPTED`·`PREPARING`) 주문 수·수량 |
| `list_closures`      | `from`, `to`                           | 날짜, 사유, 종일·단축 여부                                    |
| `get_business_hours` | 없음                                   | 오늘 영업일, 요일별 영업시간, 현재 영업 여부                  |

strict 모드라 선택 인자는 `.nullable()`로 선언합니다. 매장과 점주는 인자로 받지 않고 요청의 JWT와 URL에서 정합니다. 메뉴 설명, 주문 메모, 취소 사유, 연락처, 사업자번호, 세션 토큰은 어떤 도구도 반환하지 않습니다.

### 쓰기 도구 (저장하지 않고 변경안에 담음)

| 도구                    | 인자                       | 담기 전에 하는 확인(모두 기존 API)                                                                                          |
| ----------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `set_menu_availability` | `menuIds[]`, `isAvailable` | 메뉴 수정 API의 params·본문 스키마, 메뉴 조회 API(`getMenuUnique`)로 이 점주·매장의 메뉴인지                                |
| `create_closure`        | `date`, `reason`           | 휴무 등록 API의 본문 스키마(실재하는 날짜, 사유 100자), 휴무 목록 API로 같은 날짜가 이미 있는지(등록 API의 409와 같은 기준) |

- 확인이 실패하면 그 API가 콘솔에 주는 오류 문장(`GlobalExceptionFilter.describe`, `parseWithSchema`)을 그대로 모델에 돌려줍니다. 모델은 고쳐서 다시 호출하거나 점주에게 알립니다. 횟수는 루프 한도(모델 6회, 도구 10회)로만 제한합니다.
- 이미 원하는 상태인 메뉴와 이미 등록된 휴무일은 담지 않고 `skipped`에 이유를 남깁니다. 같은 메뉴·날짜를 다시 호출하면 마지막 값으로 바뀝니다.
- 담는 시점의 확인은 미리보기입니다. [적용] 때 같은 스키마와 서비스로 다시 검증·실행하므로(6장), 그 사이 바뀐 것은 항목별 실패로 남습니다.

### 모델 호출

- OpenAI Responses API를 `stream: true`, `store: false`로 호출하고 도구는 `zodResponsesFunction`으로 정의합니다. 추론 모델이면 `include: ["reasoning.encrypted_content"]`로 받은 추론 항목을 다음 호출에 넘깁니다.
- 시스템 프롬프트는 고정하고 오늘 영업일, 요일, 앞으로 21일의 날짜·요일 표는 별도 입력으로 넣습니다.
- 이전 턴은 점주 메시지, 답변, 변경안 요약과 적용 여부만 넣고 조회 결과는 다시 조회합니다.
- 대상이 모호하면 되묻습니다. 범위 밖 요청을 비슷한 기능으로 바꾸지 않습니다(3장).

## 6. 저장과 적용

### 데이터 모델

초안의 `AgentRun`을 그대로 씁니다. `steps`에는 도구 이름, 인자, 결과 요약, 소요 시간을 남깁니다. 변경안 10분 만료와 기록 30일 보관도 그대로입니다. 30일 지난 기록은 `AgentMaintenanceService`가 매일 05:00(KST)에 지웁니다. 삭제는 몇 번 겹쳐 돌아도 결과가 같아 초안의 Redlock은 두지 않았습니다. `proposal`에는 서버가 계산한 값만 저장합니다.

```ts
type AgentProposal = {
  menus: { menuId: string; name: string; from: boolean; to: boolean; activeOrderCount: number }[];
  closures: { date: string; reason: string | null }[];
  /** 이미 원하는 상태라 제외한 항목. 카드 표시용 */
  skipped: string[];
};
```

최근 대화와 변경안을 찾는 쿼리에는 항상 `ownerId`와 `storeId`를 함께 넣습니다. `threadId`는 클라이언트가 보내는 값이라 그것만으로 조회하면 다른 점주의 대화가 섞일 수 있습니다.

### 적용: 기존 API 호출

**모든 DB 변경은 콘솔이 쓰는 기존 API의 서비스를 그대로 호출하고, 검증도 그 API의 요청 스키마로 합니다.** 에이전트 전용 쓰기 코드나 검증을 따로 두지 않습니다.

1. `PROPOSED`이고 만료되지 않은 본인 매장의 행만 `updateMany`로 `APPLIED`로 바꿉니다. 동시에 두 번 눌러도 한 요청만 적용합니다.
   선점하기 전에 변경안을 읽고 파싱합니다. 선점 뒤에 실패하면 `APPLIED`로 굳어 다시 적용할 수 없기 때문입니다.
2. 항목마다 먼저 컨트롤러의 `@Validate`와 같은 스키마로 검증합니다(`parseWithSchema`, 가드와 같은 함수). 실패하면 콘솔과 같은 `ZOD_*_FAILED`와 한국어 문장을 결과에 남깁니다.
3. 메뉴는 항목마다 `MenuService.partialUpdateMenu`(`PATCH .../menus/:menuId`와 같은 경로)에 `{ isAvailable }`를 넘깁니다.
4. 휴무는 날짜마다 `BusinessHoursService.createClosure`(`POST .../closures`와 같은 경로)를 호출합니다.
5. 항목을 처리할 때마다 성공·실패를 `AgentRun.results`에 누적 저장하고 응답으로 돌려줍니다. 실패한 항목은 콘솔이 같은 API에서 받을 오류 `code`·`message`를 그대로 담습니다(`GlobalExceptionFilter.describe`).

기존 메뉴 수정 API는 삭제된 메뉴도 수정합니다(`whereMenuInStore`에 `deletedAt` 조건이 없음). 그래서 적용은 반영 직전에 `MenuService.getMenuUnique`로 다시 조회해, 변경안을 만든 뒤 삭제된 메뉴는 바꾸지 않고 `AGENT_MENU_DELETED`("변경안을 만든 뒤 삭제된 메뉴라 반영하지 않았습니다.")를 결과에 남깁니다. 콘솔은 이 문장을 그대로 보여 줍니다.

항목을 하나의 트랜잭션으로 묶지 않으므로 **일부만 성공할 수 있습니다.** 예를 들어 그 사이 같은 날짜에 휴무가 등록됐다면 휴무는 `CLOSURE_ALREADY_EXISTS`로 실패하고 품절은 그대로 적용됩니다. 화면은 `results`로 항목마다 결과를 보여 줍니다.

1번이 0건이면 상태를 다시 읽습니다. 이미 `APPLIED`면 저장된 결과를 돌려줍니다. 먼저 온 요청이 아직 적용 중이거나 중단됐으면 그때까지 처리한 항목만 담고 `complete: false`로 표시합니다. 기한이 지났으면 `AGENT_PROPOSAL_EXPIRED`를 반환합니다.

## 7. API

| 요청                                               | 응답                                              |
| -------------------------------------------------- | ------------------------------------------------- |
| `POST /agent/v1/stores/:storeId/messages`          | SSE (4장의 이벤트)                                |
| `POST /agent/v1/stores/:storeId/runs/:runId/apply` | `{ runId, status, appliedAt, results, complete }` |

메시지 요청 본문은 `{ threadId: string | null, message: string }`이고 메시지는 500자까지입니다. 오류 코드는 초안 7장과 같습니다. SSE를 연 뒤의 오류는 HTTP 상태 대신 `error` 이벤트로 보냅니다.

## 8. 호출 한도와 운영

- 한도는 **점주**당 시간당 30회, 전체 하루 500회입니다. 여러 기기에서 써도 점주 한 명의 사용량으로 셉니다. 접속 IP는 한도에도 기록에도 쓰지 않습니다.
- 데모 계정은 방문자 모두가 한 점주의 한도를 나눠 씁니다. 데모 사용량이 문제가 되면 데모 전용 한도를 따로 둡니다.
- 데모 매장은 매일 04:00(KST)에 시드 상태로 되돌립니다. 시드 메뉴의 판매 여부를 시드 값으로 맞추고, 휴무는 올해의 시드 휴무(`12-25`·`12-31`)만 시드 내용 그대로 남깁니다. 방문자가 지우거나 바꾼 메뉴·가격, 옵션은 되돌리지 않습니다. 데모 매장이 없는 환경에서는 아무것도 하지 않습니다.
- Redis 카운터는 `MenuDraftService`의 증가·환불 로직을 공용 함수로 꺼내 함께 씁니다. 모델 호출이 실패하면 환불합니다.
- 실행마다 모델, 토큰, 지연 시간을 `AgentRun`에 남깁니다. 별도 관측 도구는 넣지 않습니다.

| 환경변수                                       | 기본값          | 비고                                                                   |
| ---------------------------------------------- | --------------- | ---------------------------------------------------------------------- |
| `AGENT_ENABLED`                                | `false`         | `z.coerce.boolean()`은 `"false"`를 `true`로 읽으므로 `z.enum`으로 검증 |
| `OPENAI_AGENT_MODEL`                           | `gpt-5.6-terra` | 골든 셋 평가로 정함(`docs/AGENT_EVAL.md`)                              |
| `AGENT_RATE_LIMIT` / `AGENT_RATE_WINDOW_HOURS` | 30 / 1          |                                                                        |
| `AGENT_DAILY_LIMIT`                            | 500             |                                                                        |
| `AGENT_RUN_TIMEOUT_MS`                         | 45000           | 실행 한 번의 전체 제한 시간                                            |

## 9. 바뀌는 파일

```text
backend/
  db/prisma/schema.prisma, migrations/       AgentRun
  packages/schema/src/schemas/ai/            도구 인자, 변경안, SSE 이벤트 스키마
  packages/schema/src/schemas/{request,response}/  메시지 요청, 실행 응답
  packages/schema/src/schemas/envSchemas.ts  AGENT_*
  .env.example, README.docker.md             환경변수 안내
  ssurak-api/src/agent/
    agent.module.ts, agent.controller.ts
    agent.service.ts                         prepare → 도구 루프 → 저장
    agent.tools.ts                           조회 도구 4개, 제안 검증
    agent.client.ts, agent.prompt.ts         모델 스트림 호출
    sse.ts                                   SSE 응답 열기
    agent-apply.service.ts                   변경안 적용(기존 API 서비스 호출)
    agent-maintenance.service.ts             30일 지난 기록 삭제, 데모 매장 초기화(크론)
  ssurak-api/src/app/app.module.ts           agent/v1 라우트
  ssurak-api/src/stores/stores.module.ts     MenuService, BusinessHoursService export
  ssurak-api/src/stores/menu/menu.service.ts 일괄 품절 변경, 메뉴 초안의 한도 로직은 공용 함수로 이동
  ssurak-api/src/stores/business-hours/      createClosure에 선택 인자 tx
  ssurak-api/src/common/constants/exceptionContents.ts  AGENT_* 코드
  ssurak-api/src/docs/agent.docs.ts, src/metadata.ts    Swagger (docs:generate)
  ssurak-api/test/agent/                     테스트, 골든 셋

frontend/
  packages/api/src/                          스키마 복제본, httpAgent, POST SSE 읽기(fetch)
  apps/console/.../[storeId]/assistant/      화면, 변경안 카드
  apps/console/src/shared/config/sidebar-groups/  운영 도우미 메뉴
```

## 10. 구현 순서

단계마다 PR을 나누고, 완료 기준을 확인한 뒤 넘어갑니다.

| 단계         | 작업                                         | 완료 기준                                                                    |
| ------------ | -------------------------------------------- | ---------------------------------------------------------------------------- |
| 1. 적용 경로 | `AgentRun`, 기존 API로 적용, 항목별 결과     | 손으로 만든 변경안으로 동시 적용, 부분 실패, 만료, 다른 점주 차단 e2e 통과   |
| 2. 에이전트  | 도구, 루프, 검증, SSE 메시지 API, 호출 한도  | 가짜 모델로 횟수·시간 제한, 조회 안 한 id 거절, 주문 메모 미포함 테스트 통과 |
| 3. 평가      | 골든 셋을 메뉴 14·100·300개 매장에서 실행    | 초안 9장의 기준 충족. 기본 모델 결정                                         |
| 4. 화면      | 운영 도우미, 변경안 카드, 캐시 무효화        | 요청 → 적용 → 메뉴·휴무 화면 반영 확인                                       |
| 5. 공개      | 데모 초기화, 기록 삭제 크론, `AGENT_ENABLED` | 한도 초과와 기능 끄기 확인. 운영에서 켜기                                    |

1~4단계는 `AGENT_ENABLED=false`로 배포하므로 운영에 노출되지 않습니다. 콘솔 메뉴도 5단계에서 공개합니다.

### 운영에서 켜기

1. 홈서버 `.env`에 `AGENT_ENABLED=true`를 넣고 `docker compose up -d --build`로 다시 띄웁니다. `OPENAI_API_KEY`는 메뉴 인식과 같은 값을 씁니다.
2. Vercel의 console 프로젝트 환경변수에 `NEXT_PUBLIC_AGENT_ENABLED=true`를 넣고 다시 배포합니다. 빌드 시점 값이라 재배포가 필요합니다.
3. 데모 계정으로 요청 → 적용 → 메뉴·휴무 화면 반영을 확인합니다.

끌 때는 1번만 `false`로 되돌리면 API가 503을 돌려주고, 콘솔 화면은 오류 문구를 보여 줍니다. 메뉴까지 숨기려면 2번도 되돌립니다.
