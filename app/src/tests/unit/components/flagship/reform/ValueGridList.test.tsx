import { useState } from 'react';
import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ValueGrid from '@/components/flagship/reform/ValueGrid';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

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

const seedLabels = () =>
  seedMetadata({
    countryId: 'us',
    parameters: PARAMETERS,
    variables: {
      ssi: { label: 'SSI' },
      is_tanf_non_cash_eligible: { label: 'Eligibility for TANF non-cash benefit' },
      tanf: { label: 'TANF' },
    },
    regions: [],
    firstYear: 2025,
    lastYear: 2035,
  });

/** Current law on 1 January of a year. */
const lawIn = (year: number) => (year >= 2028 ? ['ssi', 'tanf'] : SNAP_PROGRAMS);

/** A lone list's one value, whose year the test can move, as "Applies from" does. */
function InlineHarness() {
  const [year, setYear] = useState(2026);
  return (
    <>
      <button type="button" onClick={() => setYear(2028)}>
        Move to 2028
      </button>
      <ValueGrid
        members={[{ path: SNAP_PATH, label: 'Categorical eligibility' }]}
        years={[year]}
        openEnded
        inline
        parameters={PARAMETERS}
        valueAt={(_path, at) => lawIn(at)}
        baselineAt={(_path, at) => lawIn(at)}
        onChange={vi.fn()}
        focusedPath={SNAP_PATH}
        onFocus={vi.fn()}
      />
    </>
  );
}

describe('ValueGrid with a list of names', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given one value on a line then current law lists its options a line each, by label, with no code', () => {
    seedLabels();

    render(<InlineHarness />);

    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    expect(
      within(currentLaw)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['SSI', 'Eligibility for TANF non-cash benefit', 'TANF']);
    // Each line's hover text is its code, as on the checklist.
    expect(
      within(currentLaw)
        .getAllByRole('listitem')
        .map((item) => item.title)
    ).toEqual(SNAP_PROGRAMS);
    expect(screen.queryByText(/SSI, Eligibility/)).not.toBeInTheDocument();
    expect(screen.queryByText(/is_tanf_non_cash_eligible/)).not.toBeInTheDocument();
  });

  test("given one value on a line then current law's options sit level with the checklist's: one order, one width, one row height", () => {
    seedLabels();

    render(<InlineHarness />);

    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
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

    render(<InlineHarness />);

    // Each box is 320 px at most 100% of its field; a field may shrink below
    // its box's width, so on a phone the box fits the row.
    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
    expect(currentLaw.style.maxWidth).toBe('100%');
    expect(checklist.style.maxWidth).toBe('100%');
    const fieldOf = (box: HTMLElement) => box.closest('[data-list-field]') as HTMLElement | null;
    expect(fieldOf(currentLaw)?.style.minWidth).toMatch(/^0(px)?$/);
    expect(fieldOf(checklist)?.style.minWidth).toMatch(/^0(px)?$/);
  });

  test('given a row too narrow for both side by side then each scrolls as a checklist does on its own', () => {
    seedLabels();

    render(<InlineHarness />);

    // The two sit in a container of their own, which is side by side from
    // two boxes and a gap wide: there every row shows, level; below, stacked,
    // each long list scrolls past 240 px.
    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
    const pair = currentLaw.closest('[data-list-pair]') as HTMLElement | null;
    expect(pair).toHaveClass('tw:@container');
    // Its width before it grows is the width the classes below are written for.
    expect(pair?.style.flexBasis).toBe('656px');
    expect(pair).toContainElement(checklist);
    for (const box of [currentLaw, checklist]) {
      expect(box).toHaveClass(
        'tw:max-h-60',
        'tw:overflow-y-auto',
        'tw:@min-[656px]:max-h-none',
        'tw:@min-[656px]:overflow-visible'
      );
    }
  });

  test("given current law's list scrolls once stacked then the keyboard can reach it to scroll it", () => {
    seedLabels();

    render(<InlineHarness />);

    // Its entries can't take focus, so the list itself must, or a keyboard
    // reader in Safari can't scroll past the first rows. The checklist's
    // boxes already take focus and scroll into view.
    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    expect(currentLaw).toHaveAttribute('tabindex', '0');
  });

  test("given the year moves then the checklist starts again on that year's names", async () => {
    const user = userEvent.setup();
    seedLabels();
    render(<InlineHarness />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: 'Move to 2028' }));

    // 2028's current law lists two programs; 2026's third isn't kept from the old year.
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('label')?.title)).toEqual([
      'ssi',
      expect.stringMatching(/^tanf/),
    ]);
  });

  test('given a table of years then current law reads by label, in its cells and hover text', () => {
    seedLabels();

    render(
      <ValueGrid
        members={[{ path: SNAP_PATH, label: 'Categorical eligibility' }]}
        years={[2026, 2027]}
        openEnded
        parameters={PARAMETERS}
        valueAt={(_path, at) => (at === 2026 ? ['ssi', 'tanf'] : lawIn(at))}
        baselineAt={(_path, at) => lawIn(at)}
        onChange={vi.fn()}
        focusedPath={SNAP_PATH}
        onFocus={vi.fn()}
      />
    );

    expect(
      screen.getAllByText('SSI, Eligibility for TANF non-cash benefit, TANF').length
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/is_tanf_non_cash_eligible/)).not.toBeInTheDocument();
    for (const element of document.querySelectorAll('[title]')) {
      expect(element.getAttribute('title')).not.toMatch(/ssi, is_tanf_non_cash_eligible/);
    }
  });
});
