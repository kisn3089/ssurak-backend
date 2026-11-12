import { applyDecorators, UseGuards } from "@nestjs/common";
import { ApiBadRequestResponse, ApiParam, ApiQuery } from "@nestjs/swagger";
import { zodV3ToOpenAPI } from "nestjs-zod";
import type { ZodSchema } from "zod";
import {
  ZodValidation,
  type Schemas,
} from "src/utils/guards/zod-validation.guard";

type Location = "path" | "query";

/**
 * 요청 검증 가드(ZodValidation)를 적용하고, 같은 스키마로 Swagger path/query 파라미터 문서를 만든다.
 * 파라미터 설명은 zod 스키마의 `.describe()`에서 가져온다. body 문서는 핸들러의 `@Body()` DTO 타입에서 추론된다.
 * 검증 실패 시 가드가 던지는 400도 함께 문서화한다(exception으로 다른 상태를 지정한 경우 제외).
 * 라우트에서 400 설명을 따로 선언하면(createApiErrors) 두 설명이 빈 줄로 이어 붙는다.
 */
export const Validate = (schemas: Schemas) =>
  applyDecorators(
    UseGuards(ZodValidation(schemas)),
    ...toParameterDecorators(schemas.params, "path"),
    ...toParameterDecorators(schemas.query, "query"),
    ...(schemas.exception
      ? []
      : [ApiBadRequestResponse({ description: "잘못된 요청" })])
  );

function toParameterDecorators(
  schema: ZodSchema | undefined,
  location: Location
) {
  if (!schema) {
    return [];
  }

  const { properties = {}, required = [] } = zodV3ToOpenAPI(schema);

  return Object.entries(properties).map(([name, property]) => {
    // 원시 타입 필드는 인라인 스키마로 변환되지만, 타입상 $ref가 섞여 있어 이름만 선언하고 넘긴다.
    if ("$ref" in property) {
      return location === "path"
        ? ApiParam({ name })
        : ApiQuery({ name, required: required.includes(name) });
    }

    const { description, ...propertySchema } = property;
    return location === "path"
      ? ApiParam({ name, description, schema: propertySchema })
      : ApiQuery({
          name,
          description,
          required: required.includes(name),
          schema: propertySchema,
        });
  });
}
