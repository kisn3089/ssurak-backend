import z from "zod";
import { commonSchema } from "./common.schema";
import { storeIdParamsSchema } from "./store.schema";

export const storeIdAndRunIdParamsSchema = storeIdParamsSchema.merge(
  z.object({ runId: commonSchema.cuid2("AgentRun") }).strict()
);
