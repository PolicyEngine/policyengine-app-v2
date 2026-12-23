import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

/** The article folder, which the app and the website both compile. */
const ARTICLE_FOLDER = resolve(__dirname, '../../../../components/article');

/** Each import or export in a source file that names a module by the `@/` path. */
function aliasImports(source: string): string[] {
  return [...source.matchAll(/(?:from|import\()\s*['"](@\/[^'"]+)['"]/g)].map((match) => match[1]);
}

describe('the article folder', () => {
  test("given the website compiles it too, where `@/` means the website's own folder, then none of its files imports by `@/`", () => {
    const sourceFiles = readdirSync(ARTICLE_FOLDER).filter((name) => /\.tsx?$/.test(name));

    const importsByAlias = sourceFiles.flatMap((name) =>
      aliasImports(readFileSync(resolve(ARTICLE_FOLDER, name), 'utf8')).map(
        (modulePath) => `${name} imports ${modulePath}`
      )
    );

    expect(sourceFiles).toContain('useDisplayCategory.ts');
    expect(importsByAlias).toEqual([]);
  });
});
