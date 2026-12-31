import { useState } from 'react';
import { act, render, screen, userEvent, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ParameterValueRows, {
  namedMembers,
  ParameterValueRowsSkeleton,
  type ParameterValueRow,
} from '@/components/flagship/reform/ParameterValueRows';
import { FOREVER } from '@/constants';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { bullets, shownText } from '@/tests/fixtures/components/flagship/bulletedLists';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  parameterWithUnit,
  SINGLE_VALUE_KINDS,
} from '@/tests/fixtures/components/flagship/parameterValueRowsFixtures';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const VALUE_PATH = 'gov.test.value';

/** A row for a value in dollars, any of it replaced. */
const moneyRow = (replaced: Partial<ParameterValueRow> = {}): ParameterValueRow => ({
  path: VALUE_PATH,
  name: 'Maximum credit',
  label: 'New value for Maximum credit',
  param: parameterWithUnit(replaced.path ?? VALUE_PATH, 'currency-USD'),
  value: 2500,
  baseline: 2000,
  ...replaced,
});

const headings = () => screen.getAllByRole('columnheader').map((heading) => heading.textContent);
const rowOf = (element: HTMLElement) => element.closest('[role="row"]') as HTMLElement;

describe('ParameterValueRows', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('given an indexed value', () => {
    const drawIndexed = (indexedTo: string[]) =>
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[{ key: VALUE_PATH, rows: [moneyRow({ indexedTo, effective: '2026 onward' })] }]}
        />
      );

    test('then "Indexed to" stands before "Effective" and names the index', () => {
      // When
      drawIndexed(['CPI-U']);

      // Then
      expect(headings()).toEqual([
        'Parameter',
        'Current law',
        'New value',
        'Indexed to',
        'Effective',
      ]);
      const cells = within(rowOf(screen.getByRole('rowheader'))).getAllByRole('cell');
      expect(cells.slice(2).map((valueCell) => valueCell.textContent)).toEqual([
        'CPI-U',
        '2026 onward',
      ]);
    });

    test('given a date beside it then Current law keeps room for a whole date from 800px', () => {
      // When
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          layout="page"
          blocks={[
            {
              key: VALUE_PATH,
              rows: [
                moneyRow({ indexedTo: ['CPI-U'], effective: '2026 onward' }),
                moneyRow({
                  path: 'gov.example.start',
                  name: 'Start date',
                  param: parameterWithUnit('gov.example.start', 'date'),
                  baseline: 20260930,
                  value: 20271231,
                  effective: '2026 onward',
                }),
              ],
            },
          ]}
        />
      );

      // Then
      const { style } = rowOf(screen.getAllByRole('rowheader')[0]);
      expect(style.getPropertyValue('--rows-wide')).toContain('minmax(0, 1fr) 150px 150px');
    });

    test.each(['page', 'card'] as const)(
      'given a %s narrower than 800px then "Indexed to" stands over "Effective", and no column loses room to it',
      (layout) => {
        // Given
        const templatesWith = (indexedTo: string[]) => {
          const { unmount } = render(
            <ParameterValueRows
              label="Values"
              firstHeading="Parameter"
              layout={layout}
              blocks={[
                { key: VALUE_PATH, rows: [moneyRow({ indexedTo, effective: '2026 onward' })] },
              ]}
            />
          );
          const { style } = rowOf(screen.getByRole('rowheader'));
          const [narrow, medium, wide] = ['--rows-narrow', '--rows-medium', '--rows-wide'].map(
            (template) => style.getPropertyValue(template)
          );
          const together = screen.getByText('2026 onward').closest('[role="presentation"]');
          const shared = together && [together.className, together.textContent];
          unmount();
          return { narrow, medium, wide, shared };
        };

        // When
        const indexed = templatesWith(['CPI-U']);
        const held = templatesWith([]);

        // Then
        expect(indexed.narrow).toBe(held.narrow);
        expect(indexed.medium).toBe(held.medium);
        expect(indexed.wide).not.toBe(held.wide);
        // One cell of the row below 800px, two from there.
        expect(indexed.shared).toEqual([
          expect.stringContaining('tw:@min-[800px]:contents'),
          'CPI-U2026 onward',
        ]);
        expect(held.shared).toBeNull();
      }
    );

    test('given several indexes then the cell lists each in a row of its own', () => {
      // When
      drawIndexed(['CPI-U', 'Average wage index']);

      // Then
      const indexes = screen.getAllByRole('listitem').map((item) => item.textContent);
      expect(indexes).toEqual(['CPI-U', 'Average wage index']);
    });

    test('given a row that links its indexing then the link stands under "Indexed to", with or without a date', () => {
      // Given
      const indexing = <button type="button">None</button>;
      const drawLinked = (effective?: string) =>
        render(
          <ParameterValueRows
            label="Values"
            firstHeading="Parameter"
            blocks={[{ key: VALUE_PATH, rows: [moneyRow({ indexing, effective })] }]}
          />
        );
      const cellsAfterValue = () =>
        within(rowOf(screen.getByRole('rowheader')))
          .getAllByRole('cell')
          .slice(2)
          .map((valueCell) => valueCell.textContent);

      // When
      const { unmount } = drawLinked('2026 onward');

      // Then
      expect(headings().slice(3)).toEqual(['Indexed to', 'Effective']);
      expect(cellsAfterValue()).toEqual(['None', '2026 onward']);

      // When
      unmount();
      drawLinked();

      // Then
      expect(headings().slice(3)).toEqual(['Indexed to']);
      expect(cellsAfterValue()).toEqual(['None']);
    });

    test('given its start stands in the same row then the link lines up with the middle of the boxes', () => {
      // When
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Applies from"
          blocks={[
            {
              key: VALUE_PATH,
              rows: [
                moneyRow({
                  control: <button type="button">2026</button>,
                  indexing: <button type="button">None</button>,
                }),
              ],
            },
          ]}
        />
      );

      // Then
      expect(rowOf(screen.getByRole('button', { name: 'None' }))).toHaveClass('tw:items-center');
    });

    test('given no row is indexed then there is no "Indexed to" column', () => {
      // When
      drawIndexed([]);

      // Then
      expect(headings()).toEqual(['Parameter', 'Current law', 'New value', 'Effective']);
    });
  });

  describe('given each kind of single value', () => {
    test.each(SINGLE_VALUE_KINDS)(
      'given $kind then its row holds its name, current law and its input',
      ({ unit, baseline, value, currentLaw, input }) => {
        // When
        render(
          <ParameterValueRows
            label="Values"
            firstHeading="Parameter"
            blocks={[
              {
                key: VALUE_PATH,
                rows: [moneyRow({ param: parameterWithUnit(VALUE_PATH, unit), baseline, value })],
              },
            ]}
          />
        );

        // Then
        expect(headings()).toEqual(['Parameter', 'Current law', 'New value']);
        const row = rowOf(screen.getByRole('rowheader', { name: 'Maximum credit' }));
        const [currentLawCell, newValueCell] = within(row).getAllByRole('cell');
        expect(currentLawCell).toHaveTextContent(currentLaw);
        expect(
          within(newValueCell).getByRole(input, { name: /^New value for Maximum credit/ })
        ).toBeInTheDocument();
      }
    );

    test('given a value the app cannot set then its row says so beside its current law', () => {
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[{ key: VALUE_PATH, rows: [moneyRow({ baseline: { odd: 1 }, value: 1 })] }]}
        />
      );

      expect(screen.getByText("Can't be changed here")).toBeInTheDocument();
      expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    });

    test('given a list whose metadata is not there then its row says so in place of a checklist', () => {
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[
            {
              key: VALUE_PATH,
              rows: [moneyRow({ param: undefined, baseline: ['ssi'], value: ['ssi'] })],
            },
          ]}
        />
      );

      expect(screen.getByText("Can't be changed here")).toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    test('given a later year of an indexed value then it is text beside current law, not a box', () => {
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Year"
          blocks={[
            {
              key: VALUE_PATH,
              rows: [
                moneyRow({ key: '2026', name: '2026' }),
                moneyRow({
                  key: '2027',
                  name: '2027',
                  label: 'Maximum credit, 2027',
                  value: 2575,
                  baseline: 2050,
                  readOnly: true,
                }),
              ],
            },
          ]}
        />
      );

      expect(screen.getAllByRole('spinbutton')).toHaveLength(1);
      const laterYear = rowOf(screen.getByRole('rowheader', { name: '2027' }));
      expect(within(laterYear).getByText('$2,050')).toBeInTheDocument();
      expect(within(laterYear).getByText('2,575')).toBeInTheDocument();
    });

    test('given a new value is typed then its row gives it back', async () => {
      // Given
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[{ key: VALUE_PATH, rows: [moneyRow({ onChange })] }]}
        />
      );

      // When
      await user.type(
        screen.getByRole('spinbutton', { name: 'New value for Maximum credit' }),
        '3'
      );

      // Then
      expect(onChange).toHaveBeenLastCalledWith(3);
    });
  });

  describe('given its headings', () => {
    test("given model assumptions then the values before any change stand under their own heading, never current law's", () => {
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Assumption"
          baselineHeading="Default value"
          blocks={[{ key: VALUE_PATH, rows: [moneyRow()] }]}
        />
      );

      expect(headings()).toEqual(['Assumption', 'Default value', 'New value']);
      expect(screen.queryByText('Current law')).not.toBeInTheDocument();
    });

    test('given a row that says when its change applies then Effective heads it, as plain text', () => {
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[
            {
              key: VALUE_PATH,
              rows: [
                moneyRow({ effective: '2026 onward', effectiveTitle: '2026 onward, by hand' }),
              ],
            },
          ]}
        />
      );

      expect(headings()).toEqual(['Parameter', 'Current law', 'New value', 'Effective']);
      const effective = screen.getByText('2026 onward');
      expect(effective).toHaveAttribute('title', '2026 onward, by hand');
      expect(effective).not.toHaveStyle({ borderRadius: '9999px' });
    });

    test('given rows named by their year then nothing repeats when they apply', () => {
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Year"
          blocks={[
            {
              key: VALUE_PATH,
              rows: ['2026', '2027'].map((year) => moneyRow({ key: year, name: year })),
            },
          ]}
        />
      );

      expect(headings()).toEqual(['Year', 'Current law', 'New value']);
      expect(screen.getAllByRole('rowheader').map((name) => name.textContent)).toEqual([
        '2026',
        '2027',
      ]);
    });

    test("given what sets a value's start then a narrow card places it right under its own heading, before the others", () => {
      // When
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Applies from"
          blocks={[
            {
              key: VALUE_PATH,
              rows: [
                moneyRow({
                  key: 'start',
                  name: undefined,
                  control: <button type="button">2026</button>,
                }),
                moneyRow({ key: '2027', name: '2027' }),
              ],
            },
          ]}
        />
      );

      // Then: the headings and the first row share the table's one grid there
      const [start, laterYear] = screen.getAllByRole('rowheader');
      expect(screen.getByRole('table').className).toContain('tw:@max-[600px]:grid');
      expect(rowOf(start).className).toContain('tw:@max-[600px]:contents');
      expect(rowOf(laterYear).className).not.toContain('tw:@max-[600px]:contents');
      // First its heading, then it, then the other headings and their boxes
      expect(screen.getByRole('columnheader', { name: 'Applies from' }).className).toContain(
        'tw:@max-[600px]:-order-2'
      );
      expect(start.className).toContain('tw:@max-[600px]:-order-1');
      expect(screen.getByRole('columnheader', { name: 'New value' }).className).not.toContain(
        'order'
      );
    });

    test.each(['page', 'card'] as const)(
      'given a date in a %s then New value keeps room for a whole date on a phone, on a tablet and in the panel',
      (layout) => {
        // When
        render(
          <ParameterValueRows
            label="Values"
            firstHeading="Parameter"
            layout={layout}
            blocks={[
              {
                key: VALUE_PATH,
                rows: [
                  moneyRow({
                    param: parameterWithUnit(VALUE_PATH, 'date'),
                    baseline: 19541006,
                    value: 19541106,
                    effective: '2026 onward',
                  }),
                ],
              },
            ]}
          />
        );

        // Then
        const { style } = rowOf(screen.getByRole('rowheader', { name: 'Maximum credit' }));
        expect(style.getPropertyValue('--rows-narrow')).toContain('136px');
        expect(style.getPropertyValue('--rows-medium')).toContain('140px 150px');
      }
    );

    test('given a list of parameters with a date and one without then, on a phone, their values take the same shares, and Effective gives way to them where it is narrow', () => {
      // When: a report's panel lists its parameters over its model assumptions
      render(
        <>
          {(['date', 'currency-USD'] as const).map((unit) => (
            <ParameterValueRows
              key={unit}
              label={unit}
              firstHeading="Parameter"
              layout="page"
              blocks={[
                {
                  key: VALUE_PATH,
                  rows: [
                    moneyRow({
                      param: parameterWithUnit(VALUE_PATH, unit),
                      baseline: 19541006,
                      value: 19541106,
                      effective: '2026 onward',
                    }),
                  ],
                },
              ]}
            />
          ))}
        </>
      );

      // Then: a date gives way sooner, as it needs more room than an amount
      const [dates, amounts] = screen
        .getAllByRole('rowheader')
        .map((name) => rowOf(name).style.getPropertyValue('--rows-narrow'));
      expect(amounts).toBe('minmax(0, 1fr) minmax(0, 1.25fr) clamp(56px, 100cqw - 270px, 86px)');
      expect(dates).toBe('minmax(0, 1fr) minmax(136px, 1.25fr) clamp(56px, 100cqw - 304px, 86px)');
    });

    test('given any width then every heading and cell shows: the rows only arrange them anew', () => {
      // When
      const { container } = render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[
            {
              key: VALUE_PATH,
              onToggle: vi.fn(),
              onRemove: vi.fn(),
              rows: [moneyRow({ effective: '2026 onward' })],
            },
          ]}
        />
      );

      // Then: no class hides anything
      expect(container.querySelector('[class*="hidden"]')).toBeNull();
      // The rows follow their own container's width, and the headings are arranged as they are.
      expect(container.querySelector('[class~="tw:@container"]')).not.toBeNull();
      const headingRow = rowOf(screen.getByRole('columnheader', { name: 'Parameter' }));
      const valueRow = rowOf(screen.getByRole('rowheader', { name: /Maximum credit/ }));
      // The report's panel is 520px wide: too narrow for a name beside its values.
      for (const row of [headingRow, valueRow]) {
        expect(row.className).toContain('tw:[grid-template-columns:var(--rows-narrow)]');
        expect(row.className).toContain(
          'tw:@min-[600px]:[grid-template-columns:var(--rows-medium)]'
        );
      }
      for (const template of ['--rows-narrow', '--rows-medium', '--rows-wide']) {
        expect(headingRow.style.getPropertyValue(template)).not.toBe('');
        expect(headingRow.style.getPropertyValue(template)).toBe(
          valueRow.style.getPropertyValue(template)
        );
      }
    });
  });

  describe('given a changed value', () => {
    /** The box around a value's input, which a change tints. */
    const boxOf = (name: string) =>
      screen.getByLabelText(name).closest(`[data-path="${VALUE_PATH}"]`) as HTMLElement;

    test('then its input is tinted, and an unchanged one is not', () => {
      const { rerender } = render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[{ key: VALUE_PATH, rows: [moneyRow()] }]}
        />
      );
      expect(boxOf('New value for Maximum credit').style.boxShadow).not.toBe('');

      rerender(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[{ key: VALUE_PATH, rows: [moneyRow({ value: 2000 })] }]}
        />
      );
      expect(boxOf('New value for Maximum credit').style.boxShadow).toBe('');
    });

    test('given a yes/no value stored as 1 and set to true then it is no change', () => {
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[
            {
              key: VALUE_PATH,
              rows: [
                moneyRow({
                  param: parameterWithUnit(VALUE_PATH, 'bool'),
                  baseline: 1,
                  value: true,
                }),
              ],
            },
          ]}
        />
      );

      expect(boxOf('New value for Maximum credit').style.boxShadow).toBe('');
    });
  });

  describe('given a schedule', () => {
    const threshold = `${VALUE_PATH}[0].threshold`;
    const amount = `${VALUE_PATH}[0].amount`;

    test("then a bracket's name stands over a row for its threshold and a row for its amount", () => {
      // When
      render(
        <ParameterValueRows
          label="Child Tax Credit amount"
          firstHeading="Parameter"
          blocks={[
            {
              key: VALUE_PATH,
              heading: { name: 'Child Tax Credit amount', summary: '1 value changed' },
              rows: [],
              onRemove: vi.fn(),
            },
            {
              key: threshold,
              heading: { name: 'Bracket 1' },
              indented: true,
              rows: [
                moneyRow({
                  path: threshold,
                  name: 'Threshold (age)',
                  label: 'Bracket 1, threshold (age)',
                  param: parameterWithUnit(threshold, 'year'),
                  baseline: 0,
                  value: 0,
                }),
                moneyRow({
                  path: amount,
                  name: 'Amount',
                  label: 'Bracket 1, amount',
                  baseline: 2200,
                  value: 3200,
                  effective: '2026 onward',
                }),
              ],
            },
          ]}
        />
      );

      // Then
      expect(screen.getAllByRole('rowheader').map((name) => name.textContent)).toEqual([
        'Child Tax Credit amount',
        'Bracket 1',
        'Threshold (age)',
        'Amount',
      ]);
      const bracket = screen.getByRole('rowgroup', { name: 'Bracket 1' });
      const thresholdRow = rowOf(within(bracket).getByRole('rowheader', { name: /Threshold/ }));
      const amountRow = rowOf(within(bracket).getByRole('rowheader', { name: 'Amount' }));
      expect(thresholdRow).not.toBe(amountRow);
      // Its names sit in from the schedule's; its boxes keep the table's columns.
      const scheduleRow = rowOf(screen.getByRole('rowheader', { name: 'Child Tax Credit amount' }));
      expect(thresholdRow.style.paddingLeft).toBe(scheduleRow.style.paddingLeft);
      expect(within(bracket).getByRole('rowheader', { name: 'Amount' }).style.paddingLeft).toBe(
        '20px'
      );
      expect(within(thresholdRow).getByText('0')).toBeInTheDocument();
      expect(within(thresholdRow).getByRole('spinbutton')).toHaveValue(0);
      expect(within(amountRow).getByText('$2,200')).toBeInTheDocument();
      expect(within(amountRow).getByRole('spinbutton')).toHaveValue(3200);
      expect(within(amountRow).getByText('2026 onward')).toBeInTheDocument();
    });

    test("then its filter finds a bracket by its name, which stands over the bracket's rows", async () => {
      // Given: seven brackets of two values each
      const user = userEvent.setup();
      render(
        <ParameterValueRows
          label="Child Tax Credit amount"
          firstHeading="Value"
          filterable
          blocks={Array.from({ length: 7 }, (_, index) => ({
            key: `bracket ${index}`,
            heading: { name: `Bracket ${index + 1}` },
            rows: ['threshold', 'amount'].map((field) =>
              moneyRow({
                path: `${VALUE_PATH}[${index}].${field}`,
                name: field,
                label: `Bracket ${index + 1}, ${field}`,
              })
            ),
          }))}
        />
      );

      // When
      await user.type(screen.getByLabelText('Filter the values'), 'bracket 7');

      // Then
      expect(screen.getAllByRole('rowheader').map((name) => name.textContent)).toEqual([
        'Bracket 7',
        'threshold',
        'amount',
      ]);
    });
  });

  describe('given its buttons', () => {
    test('given a row that opens and can be removed then its arrow, its name and its × do both', async () => {
      // Given
      const user = userEvent.setup();
      const onToggle = vi.fn();
      const onRemove = vi.fn();
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[{ key: VALUE_PATH, onToggle, onRemove, rows: [moneyRow()] }]}
        />
      );

      // When
      await user.click(screen.getByRole('button', { name: 'Open Maximum credit' }));
      await user.click(screen.getByRole('button', { name: 'Show Maximum credit details' }));
      await user.click(screen.getByText('$2,000'));

      // Then
      expect(onToggle).toHaveBeenCalledTimes(3);

      // When: its input keeps its own job
      await user.click(screen.getByRole('spinbutton'));
      await user.click(screen.getByRole('button', { name: 'Remove Maximum credit' }));

      // Then
      expect(onToggle).toHaveBeenCalledTimes(3);
      expect(onRemove).toHaveBeenCalledOnce();
    });

    test('given an open row then its details show under it', () => {
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Parameter"
          blocks={[
            {
              key: VALUE_PATH,
              onToggle: vi.fn(),
              open: true,
              details: <p>Its details</p>,
              rows: [moneyRow()],
            },
          ]}
        />
      );

      expect(screen.getByRole('button', { name: 'Close Maximum credit' })).toHaveAttribute(
        'aria-expanded',
        'true'
      );
      expect(screen.getByText('Its details')).toBeInTheDocument();
    });
  });

  describe('given a group of more than 12 values', () => {
    const CODES = [
      'WY',
      'AK',
      'AL',
      'AZ',
      'CA',
      'CO',
      'CT',
      'DE',
      'FL',
      'GA',
      'HI',
      'ID',
      'MT',
      'PR',
    ];
    const statePath = (code: string) => `gov.usda.snap.emergency_allotment.in_effect.${code}`;
    const membersOf = (codes: string[]) =>
      namedMembers(codes.map((code) => ({ path: statePath(code), label: code })));

    /** A yes/no value for each state, Montana's changed to true. */
    function renderStates(codes: string[] = CODES, stored: Partial<Record<string, unknown>> = {}) {
      return render(
        <ParameterValueRows
          label="In effect"
          firstHeading="Value"
          filterable
          blocks={[
            {
              key: 'states',
              rows: membersOf(codes).map(({ path, label }) => {
                const baseline = stored[label] ?? false;
                return {
                  path,
                  name: label,
                  label: `${label}, 2026`,
                  param: parameterWithUnit(path, 'bool', label),
                  baseline,
                  value: path === statePath('MT') ? true : baseline,
                };
              }),
            },
          ]}
        />
      );
    }
    const names = () => screen.queryAllByRole('rowheader').map((name) => name.textContent);

    test('given a value per state then each reads by name, in order, territories last', () => {
      renderStates();

      expect(names()).toHaveLength(CODES.length);
      expect(names().slice(0, 2)).toEqual(['Alabama', 'Alaska']);
      expect(names().at(-1)).toBe('Puerto Rico');
    });

    test("given values for the territories and the Armed Forces then each reads by the model's name", () => {
      renderStates([...CODES.slice(0, 11), 'VI', 'AA', 'AE', 'AP']);

      expect(names().slice(-4)).toEqual([
        'Armed Forces Africa/Canada/Europe/Middle East',
        'Armed Forces Americas (Except Canada)',
        'Armed Forces Pacific',
        'Virgin Islands',
      ]);
    });

    test('given a filter then only matching values show', async () => {
      const user = userEvent.setup();
      renderStates();

      await user.type(screen.getByLabelText('Filter the values'), 'mont');

      expect(names()).toEqual(['Montana']);
    });

    test('given a filter nothing matches then it says so', async () => {
      const user = userEvent.setup();
      renderStates();

      await user.type(screen.getByLabelText('Filter the values'), 'narnia');

      expect(screen.getByText('No value matches.')).toBeInTheDocument();
    });

    test('given Changed only then the changed value shows with its current law', async () => {
      const user = userEvent.setup();
      renderStates();

      await user.click(screen.getByLabelText('Changed only (1)'));

      expect(names()).toEqual(['Montana']);
      const row = rowOf(screen.getByRole('rowheader', { name: 'Montana' }));
      expect(within(row).getAllByRole('cell')[0]).toHaveTextContent('False');
      expect(within(row).getByRole('switch', { name: 'Montana, 2026' })).toBeChecked();
    });

    test('given a yes/no value stored as 0 then it is a switch too, unchanged until switched', () => {
      renderStates(CODES, { 'Puerto Rico': 0 });

      expect(screen.getByRole('switch', { name: 'Puerto Rico, 2026' })).not.toBeChecked();
      expect(screen.getByLabelText('Changed only (1)')).toBeInTheDocument();
    });

    test('given parts of a state then each reads as the state and its part', () => {
      renderStates([...CODES, 'NY_NYC', 'NY_NAS']);

      expect(names()).toEqual(expect.arrayContaining(['New York (NYC)', 'New York (NAS)']));
    });

    test('given 12 values or fewer then nothing filters them, and each keeps its own label and place', () => {
      renderStates(['WY', 'AK', 'AL']);

      expect(names()).toEqual(['WY', 'AK', 'AL']);
      expect(screen.queryByLabelText('Filter the values')).not.toBeInTheDocument();
    });
  });

  describe('given several values whose past ones a chart shows', () => {
    test('then a name chooses the value it shows', async () => {
      // Given
      const user = userEvent.setup();
      const onFocus = vi.fn();
      const [single, joint] = [`${VALUE_PATH}.SINGLE`, `${VALUE_PATH}.JOINT`];
      render(
        <ParameterValueRows
          label="Values"
          firstHeading="Value"
          focusedPath={single}
          onFocus={onFocus}
          blocks={[
            {
              key: 'members',
              rows: [
                moneyRow({ path: single, name: 'Single', label: 'Single, 2026' }),
                moneyRow({ path: joint, name: 'Joint', label: 'Joint, 2026' }),
              ],
            },
          ]}
        />
      );
      expect(screen.getByRole('button', { name: 'Single' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      // When
      await user.click(screen.getByRole('button', { name: 'Joint' }));

      // Then
      expect(onFocus).toHaveBeenLastCalledWith(joint);
    });
  });

  // --- Lists of names ---------------------------------------------------

  const SNAP_PATH = 'gov.usda.snap.categorical_eligibility';
  const SNAP_PROGRAMS = ['ssi', 'is_tanf_non_cash_eligible', 'tanf'];
  const PARAMETERS = {
    [SNAP_PATH]: {
      parameter: SNAP_PATH,
      label: 'Categorical eligibility',
      type: 'parameter',
      unit: null,
      values: { '2009-01-01': SNAP_PROGRAMS, '2028-01-01': ['ssi', 'tanf'] },
    },
  } as unknown as ParameterMetadataCollection;

  const LABELS: Record<string, string> = {
    ssi: 'SSI',
    is_tanf_non_cash_eligible: 'Eligibility for TANF non-cash benefit',
    tanf: 'TANF',
  };

  /** The programs' labels, any of them replaced. */
  const seedLabels = (replaced: Record<string, string> = {}) =>
    seedMetadata({
      countryId: 'us',
      parameters: PARAMETERS,
      variables: Object.fromEntries(
        Object.entries({ ...LABELS, ...replaced }).map(([name, label]) => [name, { label }])
      ),
      regions: [],
      firstYear: 2025,
      lastYear: 2035,
    });

  /** Current law on 1 January of a year. */
  const lawIn = (year: number) => (year >= 2028 ? ['ssi', 'tanf'] : SNAP_PROGRAMS);

  /** A lone list's one value, whose year the test can move, as "Applies from" does. */
  function ListHarness() {
    const [year, setYear] = useState(2026);
    return (
      <ParameterValueRows
        label="Categorical eligibility"
        firstHeading="Applies from"
        blocks={[
          {
            key: SNAP_PATH,
            rows: [
              {
                path: SNAP_PATH,
                control: (
                  <button type="button" onClick={() => setYear(2028)}>
                    Move to 2028
                  </button>
                ),
                label: 'New value for Categorical eligibility',
                param: PARAMETERS[SNAP_PATH],
                value: lawIn(year),
                baseline: lawIn(year),
                list: { dates: { from: `${year}-01-01`, to: FOREVER } },
                onChange: vi.fn(),
              },
            ],
          },
        ]}
      />
    );
  }

  /**
   * jsdom lays nothing out: the container holding current law's list and the
   * checklist reports this width, as a browser would measure it.
   */
  let measuredPairWidth = 0;
  const pairWidthIs = (width: number) => {
    measuredPairWidth = width;
    if (vi.isMockFunction(HTMLElement.prototype.getBoundingClientRect)) {
      return;
    }
    const measured = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      const pairWidth = measuredPairWidth;
      return this.hasAttribute('data-list-pair')
        ? ({
            width: pairWidth,
            height: 0,
            top: 0,
            left: 0,
            right: pairWidth,
            bottom: 0,
          } as DOMRect)
        : measured.call(this);
    });
  };
  const currentLawList = () => screen.getByRole('list', { name: 'Current law' });
  const checklistBox = () => screen.getByRole('group', { name: /Categorical eligibility/ });
  const pairOf = (list: HTMLElement) => list.closest('[data-list-pair]') as HTMLElement;

  describe('given a list of names', () => {
    test('then its start, current law and its checklist each stand under a heading, and current law lists its options by label, with no code', () => {
      // Given
      seedLabels();

      // When
      render(<ListHarness />);

      // Then
      for (const heading of ['Applies from', 'Current law', 'New value']) {
        expect(screen.getByText(heading)).toBeInTheDocument();
      }
      const options = within(currentLawList()).getAllByRole('listitem');
      expect(options.map((item) => item.textContent)).toEqual([
        'SSI',
        'Eligibility for TANF non-cash benefit',
        'TANF',
      ]);
      // Each option's hover text is its code, as on the checklist.
      expect(options.map((item) => item.title)).toEqual(SNAP_PROGRAMS);
      // It's the one list: no caption under the checklist repeats it.
      expect(screen.getAllByRole('list', { hidden: true })).toEqual([currentLawList()]);
      expect(screen.queryByText(/is_tanf_non_cash_eligible/)).not.toBeInTheDocument();
    });

    test("then current law's options sit level with the checklist's: one order, one width, one row height", () => {
      seedLabels();

      render(<ListHarness />);

      const currentLaw = currentLawList();
      const checklist = checklistBox();
      // Current law's options lead the checklist, in the same order.
      expect(
        within(checklist)
          .getAllByRole('checkbox')
          .map((box) => box.closest('label')?.textContent)
      ).toEqual(
        within(currentLaw)
          .getAllByRole('listitem')
          .map((item) => item.textContent)
      );
      // The same width, frame and row layout, so a label wraps alike in both,
      // and the checklist shows every row rather than scrolling on its own.
      expect(currentLaw.style.width).not.toBe('');
      expect(currentLaw.style.width).toBe(checklist.style.width);
      expect(currentLaw.style.padding).toBe(checklist.style.padding);
      expect(currentLaw.style.gap).toBe(checklist.style.gap);
      expect(currentLaw.style.borderWidth || currentLaw.style.border).toMatch(/1px/);
      expect(checklist.style.maxHeight).toBe('');
      const firstItem = within(currentLaw).getAllByRole('listitem')[0];
      const firstRow = within(checklist).getAllByRole('checkbox')[0].closest('label')!;
      expect(firstItem.style.display).toBe(firstRow.style.display);
      expect(firstItem.style.gap).toBe(firstRow.style.gap);
      expect(firstItem.style.alignItems).toBe(firstRow.style.alignItems);
    });

    test("given a phone's narrow row then current law's list and the checklist shrink to fit it", () => {
      seedLabels();

      render(<ListHarness />);

      // Each box is 320 px at most 100% of its field; a field may shrink below
      // its box's width, so on a phone the box fits the row.
      for (const box of [currentLawList(), checklistBox()]) {
        expect(box.style.maxWidth).toBe('100%');
        expect(box.closest('[data-list-field]')).toHaveClass('tw:min-w-0');
      }
    });

    test('given a row too narrow for both side by side then they stack, and each scrolls as a checklist does on its own', () => {
      seedLabels();
      pairWidthIs(500);

      render(<ListHarness />);

      // Their container measures itself: narrower than two boxes and a gap,
      // the two stack, and each long list scrolls past 240 px.
      const pair = pairOf(currentLawList());
      expect(pair).toContainElement(checklistBox());
      expect((pair.firstElementChild as HTMLElement).style.flexDirection).toBe('column');
      // Stacked, each field takes the container's width, so on a phone its box fits.
      expect((pair.firstElementChild as HTMLElement).style.alignItems).toBe('stretch');
      for (const box of [currentLawList(), checklistBox()]) {
        expect(box.style.maxHeight).toBe('240px');
        expect(box.style.overflowY).toBe('auto');
      }
    });

    test("given stacked boxes then the checklist's wrapper, which tints a changed value, is as wide as its box, not the row", () => {
      seedLabels();
      pairWidthIs(500);

      render(<ListHarness />);

      const wrapper = checklistBox().closest('[data-path]') as HTMLElement;
      expect(wrapper.style.width).toBe(checklistBox().style.width);
      expect(wrapper).toHaveClass('tw:max-w-full');
    });

    test('given stacked boxes that scroll then each is wider by a scrollbar, so its longest option still fits', () => {
      // Short options: side by side, each box is 320 px.
      seedLabels({ is_tanf_non_cash_eligible: 'TANF non-cash' });
      pairWidthIs(500);

      render(<ListHarness />);

      expect(currentLawList().style.width).toBe('336px');
      expect(checklistBox().style.width).toBe('336px');
    });

    test('given a row too narrow for the dates and both lists then the dates stay on the left: the lists ask for the room of one box, not two', () => {
      seedLabels({ is_tanf_non_cash_eligible: 'TANF non-cash' });
      pairWidthIs(500);

      render(<ListHarness />);

      // The row wraps, so the dates stand above the lists only once the lists'
      // own basis doesn't fit beside them. That is one stacked box, whether
      // the two are stacked or not, and the lists grow into the rest.
      const pair = pairOf(currentLawList());
      expect(pair.style.flexBasis).toBe('336px');
      expect(pair.style.flexGrow).toBe('1');
      // On a phone they shrink to the row.
      expect(pair.style.flexShrink).toBe('1');
      expect(pair.style.minWidth).toMatch(/^0(px)?$/);
    });

    test('given the row widens just past side by side after stacking then the boxes stay stacked until it is well past a scrollbar wider', () => {
      seedLabels();
      // The page's scrollbar comes and goes as the boxes stack: going back
      // side by side waits for more than its width, or the two would flip.
      const resized: (() => void)[] = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resized.push(callback);
          }
          observe() {}
          unobserve() {}
          disconnect() {}
        }
      );
      pairWidthIs(1200);
      render(<ListHarness />);
      const pair = pairOf(currentLawList());
      // Side by side needs two boxes and the gap.
      const needed = 2 * parseFloat(currentLawList().style.width) + 16;
      const direction = () => (pair.firstElementChild as HTMLElement).style.flexDirection;
      const resizeTo = (width: number) => {
        pairWidthIs(width);
        act(() => resized.forEach((callback) => callback()));
      };

      resizeTo(needed - 10);
      expect(direction()).toBe('column');
      resizeTo(needed + 15);
      expect(direction()).toBe('column');
      // A page scrollbar narrows the row by nearly its own width, and at 17 px
      // or more it outgrows the 16 px a stacked box gains.
      resizeTo(needed + 30);
      expect(direction()).toBe('column');
      resizeTo(needed + 45);
      expect(direction()).toBe('row');
      resizeTo(needed + 1);
      expect(direction()).toBe('row');
    });

    test('given a row wide enough for both side by side then each shows every row, level with the other', () => {
      seedLabels();
      pairWidthIs(1200);

      render(<ListHarness />);

      const pair = pairOf(currentLawList());
      expect((pair.firstElementChild as HTMLElement).style.flexDirection).toBe('row');
      for (const box of [currentLawList(), checklistBox()]) {
        expect(box.style.maxHeight).toBe('');
      }
    });

    test("given an option too long for a 320 px box then current law's list and the checklist widen alike, to hold it on one row of text", () => {
      seedLabels({ tanf: 'Temporary Assistance for Needy Families cash assistance program' });

      render(<ListHarness />);

      const width = parseFloat(currentLawList().style.width);
      expect(width).toBeGreaterThan(400);
      expect(checklistBox().style.width).toBe(currentLawList().style.width);
      // Beside the dates, the lists ask for the room of one such box, once stacked.
      expect(pairOf(currentLawList()).style.flexBasis).toBe(`${width + 16}px`);
    });

    test('given short options then both boxes keep the 320 px width', () => {
      seedLabels({ is_tanf_non_cash_eligible: 'TANF non-cash' });

      render(<ListHarness />);

      expect(currentLawList().style.width).toBe('320px');
      expect(checklistBox().style.width).toBe('320px');
    });

    test("given current law's list scrolls once stacked then the keyboard can reach it to scroll it", () => {
      seedLabels();
      pairWidthIs(500);

      render(<ListHarness />);

      // Its entries can't take focus, so the list itself must, or a keyboard
      // reader in Safari can't scroll past the first rows. The checklist's
      // boxes already take focus and scroll into view.
      expect(currentLawList()).toHaveAttribute('tabindex', '0');
    });

    test("given current law's list beside the checklist, where it doesn't scroll, then it takes no focus", () => {
      seedLabels();
      pairWidthIs(1200);

      render(<ListHarness />);

      expect(currentLawList()).not.toHaveAttribute('tabindex');
    });

    test("given the year moves then the checklist starts again on that year's names", async () => {
      const user = userEvent.setup();
      seedLabels();
      render(<ListHarness />);
      expect(screen.getAllByRole('checkbox')).toHaveLength(3);

      await user.click(screen.getByRole('button', { name: 'Move to 2028' }));

      // 2028's current law lists two programs; 2026's third isn't kept from the old year.
      expect(screen.getAllByRole('checkbox').map((box) => box.closest('label')?.title)).toEqual([
        'ssi',
        expect.stringMatching(/^tanf/),
      ]);
    });
  });

  describe('given a group of lists', () => {
    const region = (name: string) => `gov.test.region.${name}`;
    const REGIONS = ['NORTH', 'SOUTH'];
    const nameOf = (code: string) => `Programs by region (${code})`;
    const onChange = vi.fn();

    /** The group as "New value" shows it, its first list without TANF non-cash. */
    const renderLists = (
      lawOf: (path: string) => unknown = () => SNAP_PROGRAMS,
      southern: unknown = lawOf(region('SOUTH'))
    ) =>
      render(
        <ParameterValueRows
          label="Programs by region"
          firstHeading="Value"
          above={<button type="button">2026</button>}
          blocks={REGIONS.map((code) => ({
            key: region(code),
            rows: [
              {
                path: region(code),
                name: nameOf(code),
                label: `New value for ${nameOf(code)}`,
                param: { ...PARAMETERS[SNAP_PATH], parameter: region(code), label: nameOf(code) },
                value: code === 'NORTH' ? ['ssi', 'tanf'] : southern,
                baseline: lawOf(region(code)),
                effective: code === 'NORTH' ? '2026 onward' : '',
                onChange: (value: unknown) => onChange(region(code), value),
              },
            ],
          }))}
        />
      );
    const section = (code: string) => screen.getByRole('rowgroup', { name: nameOf(code) });

    test('then each list has current law beside its checklist under its name, as a single list has', () => {
      seedLabels();

      renderLists();

      for (const code of REGIONS) {
        const list = within(section(code));
        expect(list.getByText(nameOf(code))).toBeInTheDocument();
        // The two boxes' headings, then their options.
        expect(list.getByText('Current law')).toBeInTheDocument();
        expect(list.getByText('New value')).toBeInTheDocument();
        expect(shownText(list.getByRole('list', { name: 'Current law' }))).toBe(
          bullets('SSI', 'Eligibility for TANF non-cash benefit', 'TANF')
        );
        expect(list.getAllByRole('checkbox')).toHaveLength(3);
      }
      expect(
        within(section('NORTH'))
          .getAllByRole('checkbox')
          .map((box) => box.getAttribute('aria-checked'))
      ).toEqual(['true', 'false', 'true']);
      // The year they apply from shows once, above them all.
      expect(screen.getAllByRole('button', { name: '2026' })).toHaveLength(1);
      expect(
        screen.getByRole('button', { name: '2026' }).compareDocumentPosition(section('NORTH')) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    test("then every list's boxes share one width, wide enough for the longest option of any", () => {
      seedLabels({
        tanf: 'Temporary Assistance for Needy Families cash assistance program',
      });

      renderLists((path) => (path === region('SOUTH') ? ['ssi'] : SNAP_PROGRAMS));

      const widths = REGIONS.flatMap((code) => [
        within(section(code)).getByRole('list', { name: 'Current law' }).style.width,
        within(section(code)).getByRole('group', { name: /^New value for/ }).style.width,
      ]);
      expect(new Set(widths).size).toBe(1);
      expect(parseFloat(widths[0])).toBeGreaterThan(400);
    });

    test("then unticking an option changes that list's value alone", async () => {
      const user = userEvent.setup();
      onChange.mockClear();
      seedLabels();
      renderLists();

      await user.click(within(section('SOUTH')).getByRole('checkbox', { name: 'TANF' }));

      expect(onChange).toHaveBeenCalledExactlyOnceWith(region('SOUTH'), [
        'ssi',
        'is_tanf_non_cash_eligible',
      ]);
    });

    test('then an unchanged list keeps the room its date takes once changed, so its boxes stay where they are', () => {
      seedLabels();

      renderLists();

      const [changedDate, unchangedDate] = REGIONS.map(
        (code) =>
          within(section(code)).getByText('Effective').closest('[data-list-field]') as HTMLElement
      );
      expect(changedDate).toHaveTextContent('2026 onward');
      expect(unchangedDate).toHaveTextContent(/^Effective$/);
      expect(unchangedDate.className).toBe(changedDate.className);
      // As wide with no date as with one, however long the date is.
      expect(unchangedDate).toHaveClass('tw:w-[90px]');
    });

    test("then a list whose current law the app doesn't know says so, not that it has no options", () => {
      seedLabels();

      renderLists((path) => (path === region('SOUTH') ? undefined : SNAP_PROGRAMS), ['tanf']);

      const [currentLaw] = within(section('SOUTH')).getAllByRole('cell');
      expect(currentLaw).toHaveTextContent(/^Current law—$/);
      expect(within(section('SOUTH')).getAllByRole('checkbox').length).toBeGreaterThan(0);
    });

    test('then a list current law leaves empty keeps its place, under its name', () => {
      seedLabels();

      renderLists((path) => (path === region('SOUTH') ? [] : SNAP_PROGRAMS));

      expect(within(section('SOUTH')).getByText('Current law')).toBeInTheDocument();
      expect(within(section('SOUTH')).getAllByText('None').length).toBeGreaterThan(0);
    });
  });
});

describe('ParameterValueRowsSkeleton', () => {
  test("given values still loading then their placeholders stand under the rows' own headings, none hidden", () => {
    // When
    const { container } = render(<ParameterValueRowsSkeleton firstHeading="Parameter" rows={3} />);

    // Then
    expect(headings()).toEqual(['Parameter', 'Current law', 'New value', 'Effective']);
    // The headings' row, then the placeholders'.
    expect(screen.getAllByRole('row')).toHaveLength(4);
    expect(container.querySelector('[class*="hidden"]')).toBeNull();
  });
});
