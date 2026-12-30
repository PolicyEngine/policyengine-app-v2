/**
 * Fixtures for PythonCodeBlock, the block of Python code that app v3's
 * household and economy reports both draw.
 */

import type { PythonCodeBlockProps } from '@/components/flagship/report/PythonCodeBlock';
import { spacing } from '@/designTokens';
import { TEST_COUNTRIES } from '../../../constants';

/** The .py version a block's code pins. */
export const CODE_BLOCK_POLICYENGINE_VERSION = '6.25.2';

/** A US block with two rows of code, pinned to a .py version. */
export const PYTHON_CODE_BLOCK_PROPS = {
  countryId: TEST_COUNTRIES.US,
  title: 'Baseline and reform simulations',
  lines: ['import policyengine as pe', 'print(pe.__version__)'],
  unavailableReason: null,
  policyengineVersion: CODE_BLOCK_POLICYENGINE_VERSION,
} satisfies PythonCodeBlockProps;

/** What the versions card says above the code about the .py version it pins. */
export const formulatedWithRow = (policyengineVersion: string) =>
  `Formulated with policyengine.py ${policyengineVersion}`;

/**
 * Any versions card row naming the country package's version, in either
 * wording it has had ("Resolved with policyengine-us 2.2.3"). The code's own
 * install row ("policyengine-us==2.2.3") doesn't match.
 */
export const countryPackageVersionRow = (countryId: string) =>
  new RegExp(`with policyengine-${countryId}\\b`);

/** The padding around the code, the same above its first row and below its last. */
export const CODE_PADDING = spacing.lg;

/** The most height the code shows before it scrolls: 400 px of rows and both paddings. */
export const CODE_MAX_HEIGHT = `calc(400px + 2 * ${CODE_PADDING})`;
