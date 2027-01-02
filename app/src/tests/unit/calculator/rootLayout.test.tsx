// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import calculatorConfig from '../../../../../calculator-app/next.config';
import RootLayout from '../../../../../calculator-app/src/app/layout';

/** The files the calculator serves as they are (calculator-app/public links to this folder). */
const STATIC_FILES = join(__dirname, '../../../../public');

/** The folders whose code runs in the calculator. */
const SOURCES = ['app/src', 'calculator-app/src', 'packages'];
const REPOSITORY = join(__dirname, '../../../../..');

/** What loads visitor counts: a component may do it in the browser only, where no page's HTML shows it. */
const LOADS_COUNTS =
  /googletagmanager|google-analytics\.com|@vercel\/(analytics|speed-insights)|_vercel\/(insights|speed-insights)/;

describe('the page shell of the calculator', () => {
  test('given any page then its shell holds the page and loads no script', () => {
    // When
    const html = renderToStaticMarkup(
      <RootLayout>
        <p>The page</p>
      </RootLayout>
    );

    // Then
    expect(html).toContain('<p>The page</p>');
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/googletagmanager|_vercel/);
  });

  test('given the code of any page then none of it loads visitor counts', () => {
    // Given
    const files = SOURCES.flatMap((folder) =>
      readdirSync(join(REPOSITORY, folder), { recursive: true, encoding: 'utf8' })
        .filter((file) => /\.(tsx?|jsx?|mjs)$/.test(file))
        .filter((file) => !/(^|\/)(node_modules|dist|tests?|__tests__)\//.test(file))
        .map((file) => join(folder, file))
    );

    // When
    const counted = files.filter((file) =>
      LOADS_COUNTS.test(readFileSync(join(REPOSITORY, file), 'utf8'))
    );

    // Then
    expect(files).toContain('calculator-app/src/app/layout.tsx');
    expect(counted).toEqual([]);
  });

  test("given a link from any page then the linked site learns the calculator's name only", async () => {
    // When
    const headers = await calculatorConfig.headers?.();

    // Then
    expect(headers).toEqual([
      {
        source: '/:path*',
        headers: [{ key: 'Referrer-Policy', value: 'strict-origin' }],
      },
    ]);
  });

  test('given a page served as a file then it loads no visitor counts', () => {
    // Given
    const pages = readdirSync(STATIC_FILES, { recursive: true, encoding: 'utf8' }).filter((file) =>
      file.endsWith('.html')
    );

    // When
    const counted = pages.filter((page) =>
      /googletagmanager|gtag\(|_vercel\/(insights|speed-insights)/.test(
        readFileSync(join(STATIC_FILES, page), 'utf8')
      )
    );

    // Then
    expect(pages.length).toBeGreaterThan(0);
    expect(counted).toEqual([]);
  });
});
