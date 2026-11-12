import { HttpStatus, RequestMethod } from "@nestjs/common";
import { HTTP_CODE_METADATA, METHOD_METADATA } from "@nestjs/common/constants";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";

/** @nestjs/swagger의 DECORATORS.API_RESPONSE. 패키지 exports에 constants가 없어 값을 옮겨 둔다. */
const API_RESPONSE_METADATA = "swagger/apiResponse";

type Handler = (...args: unknown[]) => unknown;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isHandler = (value: unknown): value is Handler =>
  typeof value === "function";

/**
 * scripts/swagger-metadata.ts가 생성한 src/metadata.ts(플러그인 메타데이터)를 컨트롤러에 적용한다.
 *
 * SwaggerModule.loadPluginMetadata를 쓰지 않는 이유: 플러그인 메타데이터는 ApiResponse를
 * overrideExisting: false로 적용하는데, 이 옵션은 상태 코드 단위가 아니라 "메서드에 응답이 하나라도
 * 선언돼 있으면" 통째로 건너뛴다. 그러면 404·409 같은 에러 응답을 선언한 라우트는 반환 타입에서
 * 추론한 성공 응답을 잃는다. 여기서는 상태 코드 단위로 병합한다.
 *
 * - summary: 명시적인 ApiOperation이 있으면 그것을 유지한다.
 * - 성공 응답: 같은 상태 코드에 type/schema가 이미 선언돼 있으면 유지하고, 없으면 반환 타입을 넣는다.
 *   (description만 선언돼 있으면 description은 유지하고 type만 더한다)
 */
export async function applySwaggerPluginMetadata(load: () => Promise<unknown>) {
  const loaded = await load();
  const swagger = isRecord(loaded) ? loaded["@nestjs/swagger"] : undefined;
  const controllers = isRecord(swagger) ? swagger.controllers : undefined;
  if (!Array.isArray(controllers)) {
    throw new Error(
      "src/metadata.ts 형식이 올바르지 않다. pnpm docs:generate로 다시 생성한다."
    );
  }

  for (const entry of controllers) {
    if (!Array.isArray(entry)) {
      continue;
    }
    const [modulePromise, byClass] = entry;
    const module: unknown = await modulePromise;
    if (!isRecord(module) || !isRecord(byClass)) {
      continue;
    }

    for (const [className, byMethod] of Object.entries(byClass)) {
      const controller = module[className];
      if (typeof controller !== "function" || !isRecord(byMethod)) {
        continue;
      }
      const prototype: unknown = controller.prototype;
      if (!isRecord(prototype)) {
        continue;
      }

      for (const [methodName, meta] of Object.entries(byMethod)) {
        const descriptor = Object.getOwnPropertyDescriptor(
          prototype,
          methodName
        );
        const handler: unknown = descriptor?.value;
        if (!descriptor || !isHandler(handler) || !isRecord(meta)) {
          continue;
        }
        applySummary(prototype, methodName, descriptor, meta.summary);
        applySuccessResponse(
          prototype,
          methodName,
          descriptor,
          handler,
          meta.type
        );
      }
    }
  }
}

function applySummary(
  prototype: object,
  methodName: string,
  descriptor: PropertyDescriptor,
  summary: unknown
) {
  if (typeof summary !== "string" || summary === "") {
    return;
  }
  ApiOperation({ summary }, { overrideExisting: false })(
    prototype,
    methodName,
    descriptor
  );
}

function applySuccessResponse(
  prototype: object,
  methodName: string,
  descriptor: PropertyDescriptor,
  handler: Handler,
  type: unknown
) {
  const status = successStatusOf(handler);
  const declared: unknown = Reflect.getMetadata(API_RESPONSE_METADATA, handler);
  const responses = isRecord(declared) ? declared : {};

  // 플러그인은 void 반환에는 type을 내보내지 않고, z.infer·Prisma 같은 타입 별칭 반환값은 Object로 내보낸다.
  // 이때는 스키마 없이 성공 상태 코드만 보장한다. 응답이 하나도 없을 때 @nestjs/swagger가 하는 것과 같다.
  const isArray = Array.isArray(type);
  const model: unknown = isArray ? type[0] : type;
  if (typeof model !== "function" || model === Object) {
    const hasSuccess = Object.keys(responses).some((code) =>
      /^[23]/.test(code)
    );
    if (!hasSuccess) {
      ApiResponse({ status })(prototype, methodName, descriptor);
    }
    return;
  }

  const existing = responses[status];
  if (isRecord(existing) && (existing.type || existing.schema)) {
    return;
  }

  ApiResponse({ status, type: model, isArray })(
    prototype,
    methodName,
    descriptor
  );
}

/** @nestjs/swagger가 응답을 선언하지 않은 라우트에 쓰는 규칙과 같다: @HttpCode > POST 201 > 200 */
function successStatusOf(handler: Handler): number {
  const httpCode: unknown = Reflect.getMetadata(HTTP_CODE_METADATA, handler);
  if (typeof httpCode === "number") {
    return httpCode;
  }
  return Reflect.getMetadata(METHOD_METADATA, handler) === RequestMethod.POST
    ? HttpStatus.CREATED
    : HttpStatus.OK;
}
