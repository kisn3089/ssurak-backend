import { writeFileSync } from "node:fs";
import {
  renderSwaggerMetadata,
  SWAGGER_METADATA_PATH,
} from "./swagger-metadata";

void renderSwaggerMetadata().then((source) =>
  writeFileSync(SWAGGER_METADATA_PATH, source)
);
