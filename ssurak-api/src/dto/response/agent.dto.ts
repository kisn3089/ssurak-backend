import { createZodDto } from "nestjs-zod";
import { agentApplyResultSchema } from "@ssurak/schema";

export class AgentApplyResultDto extends createZodDto(agentApplyResultSchema) {}
