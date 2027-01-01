import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import PythonCodeBlock from '@/components/flagship/report/PythonCodeBlock';
import {
  CODE_BLOCK_POLICYENGINE_VERSION,
  CODE_MAX_HEIGHT,
  CODE_PADDING,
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
  });

  test('given code then it scrolls inside its own padding, so a row cut off at the bottom reaches the border', () => {
    // When
    render(<PythonCodeBlock {...PYTHON_CODE_BLOCK_PROPS} />);

    // Then
    const code = screen.getByText(PYTHON_CODE_BLOCK_PROPS.lines[0], { exact: false });
    // The code scrolls, and its padding is inside what scrolls: the same
    // above its first row and below its last, with none around it. Its
    // height still leaves 400 px for rows between the paddings.
    expect(code.style.overflow).toBe('auto');
    expect(code.style.padding).toBe(CODE_PADDING);
    expect(code.style.maxHeight).toBe(CODE_MAX_HEIGHT);
    expect(code.parentElement?.className ?? '').not.toMatch(/tw:p-/);
  });

  test('given a household calculation then the card names its model and no data release', () => {
    // When
    render(
      <PythonCodeBlock
        {...PYTHON_CODE_BLOCK_PROPS}
        modelVersion="1.400.2"
        policyengineBundle={{
          data_version: '2024.1.0',
          dataset: 'test_dataset',
          dataset_revision: 'abc',
          bundle_id: 'b3',
        }}
      />
    );

    // Then
    expect(screen.getByText('policyengine-us 1.400.2, Bundle b3.')).toBeInTheDocument();
    expect(screen.queryByText(/data release/i)).not.toBeInTheDocument();
  });

  test('given a dataset with a recorded release then the card names the release', () => {
    // When
    render(
      <PythonCodeBlock
        {...PYTHON_CODE_BLOCK_PROPS}
        datasetName="test_dataset"
        policyengineBundle={{ data_version: '2024.1.0' }}
      />
    );

    // Then
    expect(screen.getByText(/Data 2024\.1\.0, Dataset test_dataset\./)).toBeInTheDocument();
    expect(screen.queryByText(/Data release not recorded/)).not.toBeInTheDocument();
  });

  test('given a dataset without a recorded release then the card says so', () => {
    // When
    render(<PythonCodeBlock {...PYTHON_CODE_BLOCK_PROPS} datasetName="test_dataset" />);

    // Then
    expect(
      screen.getByText(/Dataset test_dataset\. Data release not recorded\./)
    ).toBeInTheDocument();
  });
});
