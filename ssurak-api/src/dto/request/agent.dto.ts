import { createZodDto } from "nestjs-zod";
import { agentMessagePayloadSchema } from "@ssurak/schema";

export class AgentMessagePayloadDto extends createZodDto(
  agentMessagePayloadSchema
) {}
