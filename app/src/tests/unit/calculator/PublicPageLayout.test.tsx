import * as fs from 'fs';
import * as path from 'path';
import { renderToString } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import PublicPageLayout from '../../../../../calculator-app/src/app/[countryId]/(public)/layout';

/** The address of the stylesheet with the typefaces that the website loads for every page. */
function websiteFontsStylesheet(): string {
  const websiteLayout = fs.readFileSync(
    path.resolve(__dirname, '../../../../../website/src/app/layout.tsx'),
    'utf8'
  );
  const address = websiteLayout.match(/href="(https:\/\/fonts\.googleapis\.com\/[^"]+)"/)?.[1];
  expect(address).toBeDefined();
  return address!;
}

describe('PublicPageLayout', () => {
  test("given a public page then it loads the website's typefaces, so its text has a post's type", async () => {
    const layout = await PublicPageLayout({
      children: <p>Text</p>,
      params: Promise.resolve({ countryId: 'us' }),
    });

    const html = renderToString(layout);

    expect(html).toContain(`href="${websiteFontsStylesheet().replaceAll('&', '&amp;')}"`);
    expect(html).toContain('rel="stylesheet"');
  });
});
