import { Module } from "@nestjs/common";
import { PassportModule } from "@nestjs/passport";
import { JwtModule } from "@nestjs/jwt";
import { OpenAiModule } from "src/common/ai/openai.module";
import { StoreModule } from "src/stores/stores.module";
import { AgentController } from "./agent.controller";
import { AgentApplyService } from "./agent-apply.service";
import { AgentMaintenanceService } from "./agent-maintenance.service";
import { AGENT_MODEL_CLIENT, OpenAiAgentModelClient } from "./agent.client";
import { AgentService } from "./agent.service";

@Module({
  imports: [PassportModule, JwtModule, StoreModule, OpenAiModule],
  controllers: [AgentController],
  providers: [
    AgentService,
    AgentApplyService,
    AgentMaintenanceService,
    { provide: AGENT_MODEL_CLIENT, useClass: OpenAiAgentModelClient },
  ],
})
export class AgentModule {}
