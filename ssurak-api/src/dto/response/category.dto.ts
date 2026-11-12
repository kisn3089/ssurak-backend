import { createZodDto } from "nestjs-zod";
import {
  publicCategorySchema,
  publicCategoryWithMenusSchema,
} from "@ssurak/schema";

export class PublicCategoryDto extends createZodDto(publicCategorySchema) {}

export class PublicCategoryWithMenusDto extends createZodDto(
  publicCategoryWithMenusSchema
) {}
