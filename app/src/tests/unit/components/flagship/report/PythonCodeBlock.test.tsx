import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import PythonCodeBlock from '@/components/flagship/report/PythonCodeBlock';
import {
  CODE_BLOCK_POLICYENGINE_VERSION,
  CODE_PADDING,
  countryPackageVersionRow,
  formulatedWithRow,
  PYTHON_CODE_BLOCK_PROPS,
} from '@/tests/fixtures/components/flagship/report/pythonCodeBlockMocks';

describe('PythonCodeBlock', () => {
  test('given a .py version then the versions card says the code was formulated with it', () => {
    // When
    render(<PythonCodeBlock {...PYTHON_CODE_BLOCK_PROPS} />);

    // Then
    expect(
      screen.getByText(formulatedWithRow(CODE_BLOCK_POLICYENGINE_VERSION))
    ).toBeInTheDocument();
    expect(screen.queryByText(/Resolved with/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(countryPackageVersionRow(PYTHON_CODE_BLOCK_PROPS.countryId))
    ).not.toBeInTheDocument();
  });

  test('given code then it scrolls inside its own padding, so a row cut off at the bottom reaches the border', () => {
    // When
    const { container } = render(<PythonCodeBlock {...PYTHON_CODE_BLOCK_PROPS} />);

    // Then
    const code = container.querySelector('code');
    expect(code).not.toBeNull();
    // The code scrolls, and its padding is inside what scrolls: the same
    // above its first row and below its last, with none around it.
    expect(code?.style.overflow).toBe('auto');
    expect(code?.style.padding).toBe(CODE_PADDING);
    expect(code?.parentElement?.className ?? '').not.toMatch(/tw:p-/);
  });
});
