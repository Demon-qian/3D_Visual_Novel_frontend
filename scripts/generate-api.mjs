import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const specArgIndex = args.indexOf('--spec');
const specPath =
  specArgIndex >= 0 && args[specArgIndex + 1]
    ? path.resolve(rootDir, args[specArgIndex + 1])
    : path.join(rootDir, 'openapi.json');
const outputPath = path.join(rootDir, 'src', 'api', 'schema.d.ts');

const BANNER =
  '// 本文件由 scripts/generate-api.mjs 根据 openapi.json 自动生成，请勿手改。\n\n';

async function generate() {
  const ast = await openapiTS(pathToFileURL(specPath));
  const generated = `${BANNER}${astToString(ast)}`.replace(/\r\n/g, '\n');
  return generated.endsWith('\n') ? generated : `${generated}\n`;
}

async function main() {
  const generated = await generate();

  if (checkOnly) {
    if (!existsSync(outputPath)) {
      throw new Error(`缺少生成文件：${outputPath}，请先运行 npm run api:generate`);
    }
    const current = (await readFile(outputPath, 'utf8')).replace(/\r\n/g, '\n');
    if (current !== generated) {
      throw new Error(
        `API 类型与 openapi.json 不一致：${outputPath}，请运行 npm run api:generate 并提交结果`,
      );
    }
    console.log(`API types check passed: ${outputPath}`);
    return;
  }

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, generated, 'utf8');
  console.log(`API types generated: ${outputPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
