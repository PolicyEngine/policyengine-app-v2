import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';
import { articleFigureVariables } from '@/components/article/articleStyles';

const UI_KIT_THEME = readFileSync(
  createRequire(import.meta.url).resolve('@policyengine/ui-kit/theme.css'),
  'utf8'
);

/** The value that the ui-kit's theme gives a CSS variable. */
function uiKitThemeValue(variableName: string): string | undefined {
  return UI_KIT_THEME.match(new RegExp(`^\\s*${variableName}:\\s*([^;]+);`, 'm'))?.[1];
}

describe('articleFigureVariables', () => {
  test.each(Object.entries(articleFigureVariables))(
    "given %s then its value is the ui-kit theme's",
    (variableName, articleValue) => {
      expect(articleValue.toLowerCase()).toBe(uiKitThemeValue(variableName)?.toLowerCase());
    }
  );
});
