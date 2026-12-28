// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, test } from 'vitest';

const RULE = 'no-restricted-syntax';
const MESSAGE =
  'An inline colour overrides the hover class on this element: set the colour with a class (E4 · 5)';

/** `app/`, whose ESLint configuration holds the rule. */
const APP_FOLDER = fileURLToPath(new URL('../../../../', import.meta.url));

/** Long enough to load ESLint, its plugins and the TypeScript parser on a busy computer. */
const CONFIGURATION_LOAD_TIMEOUT_MS = 60_000;

const eslint = new ESLint({ cwd: APP_FOLDER });

/** The messages the rule gives for one JSX expression in a component's file. */
async function hoverColourMessages(jsx: string) {
  const [result] = await eslint.lintText(`export const example = ${jsx};\n`, {
    filePath: 'src/components/HoverColourExample.tsx',
  });
  // A line that doesn't parse has a message with no rule, and would hide a missing one.
  expect(result.messages.filter(({ fatal }) => fatal)).toEqual([]);
  return result.messages.filter(({ ruleId }) => ruleId === RULE).map(({ message }) => message);
}

describe('ESLint rule against an inline colour over a hover class', () => {
  // The first file linted loads the configuration, which can take longer than a test may.
  beforeAll(async () => {
    await hoverColourMessages('<div />');
  }, CONFIGURATION_LOAD_TIMEOUT_MS);

  test.each([
    ['background', "'white'"],
    ['backgroundColor', 'colors.gray[50]'],
  ])(
    'given an inline %s with a hover background class then ESLint refuses it',
    async (property, value) => {
      expect(
        await hoverColourMessages(
          `<div className="tw:flex tw:hover:bg-gray-100" style={{ ${property}: ${value} }} />`
        )
      ).toEqual([MESSAGE]);
    }
  );

  test('given an inline text colour with a hover text class then ESLint refuses it', async () => {
    expect(
      await hoverColourMessages(
        '<span className="tw:hover:text-gray-900" style={{ margin: 0, color: colors.text.tertiary }} />'
      )
    ).toEqual([MESSAGE]);
  });

  test.each(['border', 'borderColor'])(
    'given an inline %s with a hover border class then ESLint refuses it',
    async (property) => {
      expect(
        await hoverColourMessages(
          `<div className="tw:border tw:hover:border-primary-500" style={{ ${property}: line }} />`
        )
      ).toEqual([MESSAGE]);
    }
  );

  test('given a hover class in a template, in a condition or for enabled elements then ESLint refuses the inline colour', async () => {
    for (const className of [
      `{\`\${base} tw:hover:bg-gray-100\`}`,
      "{open ? undefined : 'tw:hover:bg-gray-100'}",
      "{cn('tw:flex', open && 'tw:hover:bg-gray-100')}",
      '"tw:enabled:hover:bg-gray-100"',
      '"tw:hover:enabled:bg-gray-100"',
    ]) {
      expect(
        await hoverColourMessages(
          `<div className=${className} style={{ ...(open && { background: line }) }} />`
        )
      ).toEqual([MESSAGE]);
    }
  });

  test('given a ghost Button with an inline colour then ESLint refuses it', async () => {
    for (const variant of ['"ghost"', '"outline"', "{open ? 'ghost' : 'default'}"]) {
      expect(
        await hoverColourMessages(
          `<Button variant=${variant} style={{ color: colors.text.tertiary }}>Dismiss</Button>`
        )
      ).toEqual([MESSAGE]);
    }
  });

  test('given a Button with an inline background then ESLint refuses it, except for the link variant', async () => {
    const button = (variant: string) =>
      hoverColourMessages(`<Button ${variant} style={{ background: 'white' }}>Save</Button>`);

    expect(await button('')).toEqual([MESSAGE]);
    expect(await button('variant="ghost"')).toEqual([MESSAGE]);
    expect(await button('variant="secondary"')).toEqual([MESSAGE]);
    expect(await button('variant="link"')).toEqual([]);
  });

  test('given colours set only by classes then ESLint allows them', async () => {
    expect(
      await hoverColourMessages(
        '<div className="tw:bg-white tw:text-gray-700 tw:hover:bg-gray-100" style={{ margin: 0 }} />'
      )
    ).toEqual([]);
    expect(
      await hoverColourMessages(
        '<Button variant="ghost" className="tw:text-gray-400" style={{ flexShrink: 0 }}>Dismiss</Button>'
      )
    ).toEqual([]);
  });

  test('given an inline colour on an element with no hover class then ESLint allows it', async () => {
    expect(
      await hoverColourMessages(
        '<div className="tw:flex tw:group-hover:text-gray-900" style={{ color: colors.text.tertiary }} />'
      )
    ).toEqual([]);
  });

  test('given an inline colour that the hover class does not set then ESLint allows it', async () => {
    expect(
      await hoverColourMessages(
        '<div className="tw:hover:bg-gray-100" style={{ color: colors.text.tertiary }} />'
      )
    ).toEqual([]);
    expect(
      await hoverColourMessages('<Button style={{ color: colors.text.tertiary }}>Save</Button>')
    ).toEqual([]);
  });

  test('given the colour and the hover class on different elements then ESLint allows them', async () => {
    expect(
      await hoverColourMessages(
        '<div className="tw:hover:bg-gray-100"><span style={{ background: line }} /></div>'
      )
    ).toEqual([]);
    expect(
      await hoverColourMessages(
        '<Row icon={<Icon className="tw:hover:bg-gray-100" />} style={{ background: line }} />'
      )
    ).toEqual([]);
  });
});
