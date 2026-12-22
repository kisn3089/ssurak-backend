import { describe, expect, it } from "vitest";
import { mockDeep } from "vitest-mock-extended";
import { ConfigService } from "@nestjs/config";
import type { Owner } from "@ssurak/db";
import { AgentApplyService } from "src/agent/agent-apply.service";
import { PrismaService } from "src/prisma/prisma.service";
import { BusinessHoursService } from "src/stores/business-hours/business-hours.service";
import { MenuService } from "src/stores/menu/menu.service";
import { expectHttpExceptionAsync } from "test/helpers/expect-http-exception";

const owner: Owner = {
  id: 7n,
  publicId: "owner-public-id",
  email: "owner@ssurak.dev",
  password: "hashed",
  name: "점주",
  phone: "01000000000",
  businessNumber: null,
  isActive: true,
  lastLoginAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("AgentApplyService", () => {
  it("AGENT_ENABLED가 꺼져 있으면 DB를 건드리지 않고 503", async () => {
    const prisma = mockDeep<PrismaService>();
    const config = new ConfigService({ AGENT_ENABLED: false });
    const service = new AgentApplyService(
      prisma,
      mockDeep<MenuService>(),
      mockDeep<BusinessHoursService>(),
      config
    );

    await expectHttpExceptionAsync(
      () => service.apply(owner, "store-public-id", "run-public-id"),
      { status: 503, code: "AGENT_DISABLED" }
    );
    expect(prisma.store.findFirstOrThrow).not.toHaveBeenCalled();
    expect(prisma.agentRun.updateMany).not.toHaveBeenCalled();
  });
});
