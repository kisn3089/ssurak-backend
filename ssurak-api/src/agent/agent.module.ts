import { Module } from "@nestjs/common";
import { PassportModule } from "@nestjs/passport";
import { JwtModule } from "@nestjs/jwt";
import { StoreModule } from "src/stores/stores.module";
import { AgentController } from "./agent.controller";
import { AgentApplyService } from "./agent-apply.service";

@Module({
  imports: [PassportModule, JwtModule, StoreModule],
  controllers: [AgentController],
  providers: [AgentApplyService],
})
export class AgentModule {}
