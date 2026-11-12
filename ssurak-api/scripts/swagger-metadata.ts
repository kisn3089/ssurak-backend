import { join } from "node:path";
import * as ts from "typescript";
import { format, resolveConfig } from "prettier";
import { ReadonlyVisitor } from "@nestjs/swagger/plugin";

/**
 * @nestjs/swagger 플러그인을 readonly 모드로 돌려 src/metadata.ts 내용을 만든다.
 * 앱은 nest CLI가 아닌 vite(SWC)로 실행·번들되므로 TS transformer 플러그인을 쓸 수 없어,
 * 메타데이터를 미리 만들어 두고 SwaggerModule.loadPluginMetadata로 주입한다.
 *
 * - 컨트롤러 메서드 JSDoc 첫 문단 → ApiOperation summary
 * - 메서드 반환 타입 → 성공 응답 type (상태 코드는 런타임에 @HttpCode/HTTP 메서드로 결정)
 * - DTO는 nestjs-zod(createZodDto)가 문서화하므로 모델 방문은 끈다(dtoFileNameSuffix: []).
 *   켜 두면 zod DTO의 _OPENAPI_METADATA_FACTORY를 빈 메타데이터로 덮어쓴다.
 *
 * 컨트롤러의 JSDoc·반환 타입을 바꾸면 `pnpm docs:generate`로 다시 생성해야 한다.
 * (test/docs/swagger-metadata.spec.ts가 커밋된 파일이 최신인지 검사한다)
 *
 * @nestjs/cli의 PluginMetadataGenerator를 쓰지 않는 이유:
 * 생성 전에 프로젝트 전체를 타입체크하고 실패하면 종료하는데, 프로젝트가 생성 대상인 metadata.ts를
 * import하므로 파일이 낡으면 재생성할 수 없다. 또 CLI가 고정한 TypeScript 버전이 프로젝트와 달라
 * 타입이 맞지 않는다. 출력 형식은 CLI의 PluginMetadataPrinter와 같다.
 */
export const SWAGGER_METADATA_PATH = join(__dirname, "../src/metadata.ts");

const SRC_DIR = join(__dirname, "../src");
const TSCONFIG_PATH = join(__dirname, "../tsconfig.json");
const HEADER =
  "// 자동 생성 파일 — 직접 수정하지 말고 `pnpm docs:generate`로 다시 만든다. (scripts/swagger-metadata.ts)\n";

type MetadataEntries = ReturnType<ReadonlyVisitor["collect"]>["controllers"];

const f = ts.factory;

const property = (name: string, initializer: ts.Expression) =>
  f.createPropertyAssignment(f.createStringLiteral(name), initializer);

function toArrayLiteral(entries: MetadataEntries) {
  return f.createArrayLiteralExpression(
    entries.map(([importExpression, byClass]) =>
      f.createArrayLiteralExpression([
        importExpression,
        f.createObjectLiteralExpression(
          Object.entries(byClass).map(([className, byMethod]) =>
            property(
              className,
              f.createObjectLiteralExpression(
                Object.entries(byMethod).map(([method, meta]) =>
                  property(method, meta)
                ),
                true
              )
            )
          ),
          true
        ),
      ])
    ),
    true
  );
}

export async function renderSwaggerMetadata(): Promise<string> {
  const program = ReadonlyVisitor.createTsProgram(TSCONFIG_PATH);
  const visitor = new ReadonlyVisitor({
    pathToSource: SRC_DIR,
    introspectComments: true,
    controllerKeyOfComment: "summary",
    dtoFileNameSuffix: [],
    controllerFileNameSuffix: [".controller.ts"],
    // tsconfig가 nodenext라 생성 파일의 동적 import에 .js 확장자가 필요하다.
    esmCompatible: true,
  });

  for (const sourceFile of program.getSourceFiles()) {
    if (!sourceFile.isDeclarationFile) {
      visitor.visit(program, sourceFile);
    }
  }

  const { models, controllers } = visitor.collect();
  const typeImports = f.createVariableStatement(
    undefined,
    f.createVariableDeclarationList(
      [
        f.createVariableDeclaration(
          "t",
          undefined,
          undefined,
          f.createObjectLiteralExpression(
            Object.entries(visitor.typeImports).map(([path, expression]) =>
              f.createPropertyAssignment(
                f.createComputedPropertyName(f.createStringLiteral(path)),
                f.createIdentifier(expression)
              )
            ),
            true
          )
        ),
      ],
      ts.NodeFlags.Const
    )
  );
  const metadata = f.createObjectLiteralExpression(
    [
      property(
        visitor.key,
        f.createObjectLiteralExpression(
          [
            property("models", toArrayLiteral(models)),
            property("controllers", toArrayLiteral(controllers)),
          ],
          true
        )
      ),
    ],
    true
  );
  const exportDefault = f.createExportAssignment(
    undefined,
    undefined,
    f.createArrowFunction(
      [f.createToken(ts.SyntaxKind.AsyncKeyword)],
      undefined,
      [],
      undefined,
      f.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
      f.createBlock([typeImports, f.createReturnStatement(metadata)], true)
    )
  );

  // neverAsciiEscape: 한글 summary가 \uXXXX로 이스케이프되지 않게 해 생성 파일 diff를 읽을 수 있게 한다.
  // (공개 타입에 없는 printer 옵션이라 변수로 넘긴다)
  const printerOptions = {
    newLine: ts.NewLineKind.LineFeed,
    neverAsciiEscape: true,
  };
  const printer = ts.createPrinter(printerOptions);
  const file = ts.createSourceFile(
    "metadata.ts",
    "",
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.TS
  );

  const source = `${HEADER}${printer.printNode(ts.EmitHint.Unspecified, exportDefault, file)}\n`;
  // 저장소의 prettier 설정으로 포맷해 format:check를 통과하고 diff를 읽기 쉽게 한다.
  const prettierConfig = await resolveConfig(SWAGGER_METADATA_PATH);
  return format(source, { ...prettierConfig, filepath: SWAGGER_METADATA_PATH });
}
