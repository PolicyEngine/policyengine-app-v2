import { useState } from 'react';
import { readFileSync } from 'node:fs';
import { render, screen, userEvent } from '@test-utils';
import { getContrast } from 'polished';
import { describe, expect, test, vi } from 'vitest';
import ValueInput, { ValueDisplay } from '@/components/flagship/reform/ValueInput';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';

const param = (unit: string) =>
  ({
    parameter: 'gov.test',
    label: 'Test',
    type: 'parameter',
    unit,
    values: {},
  }) as ParameterMetadata;

function Harness({
  unit,
  initial,
  onCommit,
}: {
  unit: string;
  /** A number, "Infinity" for no limit, or null for a formula, as metadata sends it. */
  initial: number | string | null;
  onCommit: (v: any) => void;
}) {
  const [value, setValue] = useState<any>(initial);
  return (
    <ValueInput
      param={param(unit)}
      value={value}
      onChange={(next) => {
        setValue(next);
        onCommit(next);
      }}
    />
  );
}

describe('ValueInput', () => {
  test('given a value whose unit is a date then it is set with a calendar, as the country writes dates, and stored as eight digits (audit 13, visual review)', async () => {
    // Given: 1 April 2021, as metadata sends it
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="date" initial={20210401} onCommit={onCommit} />, 'uk');

    // Then: no number box
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();

    // When: 6 April 2022 picked
    await user.click(screen.getByRole('button', { name: 'Date: 1 Apr 2021' }));
    await user.selectOptions(screen.getByLabelText('Year'), '2022');
    await user.selectOptions(screen.getByLabelText('Month'), '3');
    await user.click(screen.getByRole('button', { name: '6 April 2022' }));

    // Then
    expect(onCommit).toHaveBeenLastCalledWith(20220406);
    expect(screen.getByRole('button', { name: 'Date: 6 Apr 2022' })).toBeInTheDocument();
  });

  test("given a first bracket's threshold of 0 where thresholds are dates then the box reads 0, not today's date", () => {
    // When: before every date, as metadata sends the first bracket's start
    render(<Harness unit="date" initial={0} onCommit={vi.fn()} />, 'uk');

    // Then
    expect(screen.getByRole('button', { name: 'Date: 0' })).toHaveTextContent('0');
  });

  test('given the last digit is deleted then the field empties instead of keeping it', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="currency-USD" initial={12} onCommit={onCommit} />);
    const box = screen.getByRole('spinbutton');

    await user.click(box);
    await user.type(box, '{End}{Backspace}{Backspace}');

    expect(box).toHaveValue(null);
    expect(onCommit).toHaveBeenLastCalledWith(1);
  });

  test('given a click inside the digits then typing replaces the whole number', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="currency-GBP" initial={346.366589511} onCommit={onCommit} />);
    const box = screen.getByRole('spinbutton') as HTMLInputElement;

    await user.click(box);
    expect(box.selectionStart ?? 0).toBe(0);
    await user.keyboard('338.58');

    expect(box).toHaveValue(338.58);
    expect(onCommit).toHaveBeenLastCalledWith(338.58);
  });

  test('given an uprated amount of money then the box shows it to the penny', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="currency-GBP" initial={346.366589511} onCommit={onCommit} />);
    const box = screen.getByRole('spinbutton');

    expect(box).toHaveValue(346.37);
    await user.click(box);
    expect(box).toHaveValue(346.37);
    await user.tab();

    // Looking at the value does not change it.
    expect(onCommit).not.toHaveBeenCalled();
  });

  test('given an empty field is left then it means 0', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="currency-USD" initial={12} onCommit={onCommit} />);
    const box = screen.getByRole('spinbutton');

    await user.clear(box);
    await user.tab();

    expect(onCommit).toHaveBeenLastCalledWith(0);
    expect(box).toHaveValue(0);
  });

  test('given a rate then it shows as a clean percentage and stores as a fraction', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="/1" initial={0.0765} onCommit={onCommit} />);
    const box = screen.getByRole('spinbutton');

    expect(box).toHaveValue(7.65);
    await user.clear(box);
    await user.type(box, '8');

    expect(onCommit).toHaveBeenLastCalledWith(0.08);
  });

  test('given a new value is finished then a check says it is kept', async () => {
    const user = userEvent.setup();
    render(<Harness unit="currency-USD" initial={12} onCommit={vi.fn()} />);
    const box = screen.getByRole('spinbutton');

    await user.clear(box);
    await user.type(box, '15');
    await user.tab();

    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  test('given Enter then the edit finishes and is confirmed', async () => {
    const user = userEvent.setup();
    render(<Harness unit="currency-USD" initial={12} onCommit={vi.fn()} />);
    const box = screen.getByRole('spinbutton');

    await user.clear(box);
    await user.type(box, '20{Enter}');

    expect(box).not.toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  test('given a visit without a change then nothing claims to be saved', async () => {
    const user = userEvent.setup();
    render(<Harness unit="currency-USD" initial={12} onCommit={vi.fn()} />);

    await user.click(screen.getByRole('spinbutton'));
    await user.tab();

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('given no limit then the box says so, and a visit without typing keeps it', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="currency-USD" initial="Infinity" onCommit={onCommit} />);
    const box = screen.getByRole('spinbutton');

    expect(box).toHaveValue(null);
    expect(box).toHaveAttribute('placeholder', 'No limit');
    await user.click(box);
    await user.tab();

    // An empty box means 0 elsewhere; here it is the limit left unset.
    expect(onCommit).not.toHaveBeenCalled();
  });

  test('given no limit then typing a number sets a limit', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="currency-USD" initial="Infinity" onCommit={onCommit} />);

    await user.type(screen.getByRole('spinbutton'), '150000');

    expect(onCommit).toHaveBeenLastCalledWith(150000);
  });
});

describe('ValueDisplay', () => {
  test('given no limit then it reads as no limit, not as the text Infinity', () => {
    render(<ValueDisplay param={param('currency-USD')} value="Infinity" />);

    expect(screen.getByText('No limit')).toBeInTheDocument();
  });

  test('given a negative amount then the sign leads the symbol, as formatValue writes it', () => {
    render(<ValueDisplay param={param('currency-GBP')} value={-5} />);

    expect(screen.getByText('−£5')).toBeInTheDocument();
    expect(screen.queryByText('£')).not.toBeInTheDocument();
  });

  test('given a positive amount then the symbol keeps its own column', () => {
    render(<ValueDisplay param={param('currency-GBP')} value={1250} />);

    expect(screen.getByText('£')).toBeInTheDocument();
    expect(screen.getByText('1,250')).toBeInTheDocument();
  });

  test('given an amount current law leaves to a formula then the empty box says so', () => {
    render(<Harness unit="currency-GBP" initial={null} onCommit={vi.fn()} />);

    const box = screen.getByRole('spinbutton');
    expect(box).toHaveValue(null);
    expect(box).toHaveAttribute('placeholder', 'Set by formula');
    // A box too narrow for the words ends them with "…", but never a number typed in it.
    expect(box).toHaveClass('tw:placeholder-shown:text-ellipsis');
    expect(box).not.toHaveClass('tw:text-ellipsis');
  });

  test('given a formula box is left empty then it stays a formula, not 0', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="currency-GBP" initial={null} onCommit={onCommit} />);

    await user.click(screen.getByRole('spinbutton'));
    await user.tab();

    expect(onCommit).not.toHaveBeenCalled();
  });

  test('given a number is typed into a formula box then it is set', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness unit="currency-GBP" initial={null} onCommit={onCommit} />);

    await user.type(screen.getByRole('spinbutton'), '429.8');

    expect(onCommit).toHaveBeenLastCalledWith(429.8);
  });

  test('given a formula value then the read-only display says so', () => {
    render(<ValueDisplay param={param('currency-GBP')} value={null} />);

    expect(screen.getByText('Set by formula')).toBeInTheDocument();
  });

  test('given an uprated amount then it shows pence, not the raw float', () => {
    render(<ValueDisplay param={param('currency-GBP')} value={346.366589511} />);

    expect(screen.getByText('346.37')).toBeInTheDocument();
  });
});

describe('YesNoInput', () => {
  test('given a yes/no value then it is a switch between False and True, with the name it is given', async () => {
    // Given
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ValueInput
        param={param('bool')}
        value={false}
        onChange={onChange}
        ariaLabel="New value for Reform in effect"
      />
    );
    const toggle = screen.getByRole('switch', { name: 'New value for Reform in effect' });
    expect(toggle).not.toBeChecked();
    expect(screen.getByText('False')).toBeInTheDocument();
    expect(screen.getByText('True')).toBeInTheDocument();

    // When
    await user.click(toggle);

    // Then
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  test('given a value that is true then its switch is on', () => {
    render(
      <ValueInput param={param('bool')} value onChange={vi.fn()} ariaLabel="Reform in effect" />
    );

    expect(screen.getByRole('switch', { name: 'Reform in effect' })).toBeChecked();
  });

  test.each([
    { stored: 1, checked: true },
    { stored: 0, checked: false },
  ])(
    'given a yes/no value stored as $stored then its switch reads it, and stores true or false',
    async ({ stored, checked }) => {
      // Given
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <ValueInput param={param('bool')} value={stored} onChange={onChange} ariaLabel="Pays" />
      );
      const toggle = screen.getByRole('switch', { name: 'Pays' });
      expect(toggle.getAttribute('aria-checked')).toBe(String(checked));

      // When
      await user.click(toggle);

      // Then
      expect(onChange).toHaveBeenCalledExactlyOnceWith(!checked);
    }
  );

  test('given a true/false value as text then it reads as its switch does', () => {
    render(<ValueDisplay param={param('currency-USD')} value />);

    expect(screen.getByText('True')).toBeInTheDocument();
  });

  test('given a true/false value whose unit is money then it is a switch, not a number box', () => {
    render(
      <ValueInput
        param={param('currency-USD')}
        value={false}
        onChange={vi.fn()}
        ariaLabel="Exempt"
      />
    );

    expect(screen.getByRole('switch', { name: 'Exempt' })).not.toBeChecked();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  });

  test('given a number then it is a number box with the name it is given', () => {
    render(
      <ValueInput
        param={param('currency-USD')}
        value={1750}
        onChange={vi.fn()}
        ariaLabel="Tip exclusion cap"
      />
    );

    expect(screen.getByRole('spinbutton', { name: 'Tip exclusion cap' })).toHaveValue(1750);
  });

  test.each([true, false])('both switch labels meet AA on white when set to %s', (value) => {
    const theme = readFileSync('src/app.css', 'utf8');
    render(<ValueInput param={param('bool')} value={value} onChange={vi.fn()} />);

    for (const word of ['True', 'False']) {
      const token = screen.getByText(word).className.match(/tw:text-(gray-\d+)/)?.[1];
      const color = theme.match(new RegExp(`--color-${token}:\\s*(#[a-f0-9]+)`, 'i'))?.[1];
      expect(getContrast(color!, 'white')).toBeGreaterThanOrEqual(4.5);
    }
  });
});
