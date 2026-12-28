import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const ARTICLE_FOLDER = join(__dirname, '../../../../components/article');

describe('the article components', () => {
  test('given the website compiles them too then none imports through the @/ alias, another folder there', () => {
    const files = readdirSync(ARTICLE_FOLDER);
    const throughAlias = files.filter((file) =>
      /from '@\//.test(readFileSync(join(ARTICLE_FOLDER, file), 'utf8'))
    );

    expect(files).toContain('ArticleLayout.tsx');
    expect(throughAlias).toEqual([]);
  });
});
