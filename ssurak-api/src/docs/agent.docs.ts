import { applyDecorators } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiProduces } from "@nestjs/swagger";
import { createApiErrors } from "src/decorators/api-errors.decorator";

export const AgentErrors = createApiErrors({
  404: "매장 또는 변경안을 찾을 수 없음",
  409: "변경안 유효 시간(10분)이 지남. 항목별 실패는 200 응답의 results에 담긴다",
  429: "운영 도우미 호출 한도 초과",
  503: "운영 도우미가 꺼져 있음",
});

export const DocsAgentMessages = () =>
  applyDecorators(
    ApiOperation({
      summary: "운영 도우미에게 메시지 보내기",
      description:
        "응답은 text/event-stream이다. `data:` 한 줄에 JSON 이벤트 하나이며 type으로 구분한다. " +
        "순서: run → (tool-call → tool-result | text-delta)* → proposal? → done. 스트림을 연 뒤의 오류는 error 이벤트 뒤에 done.",
    }),
    ApiProduces("text/event-stream"),
    ApiOkResponse({ description: "SSE 이벤트 스트림" })
  );
