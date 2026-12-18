import { useState } from 'react';
import { act, render, screen, userEvent, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ValueGrid from '@/components/flagship/reform/ValueGrid';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { bullets, shownText } from '@/tests/fixtures/components/flagship/bulletedLists';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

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
      ? ({ width: pairWidth, height: 0, top: 0, left: 0, right: pairWidth, bottom: 0 } as DOMRect)
      : measured.call(this);
  });
};

describe('ValueGrid with a list of names', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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
    // It's the one list: no caption under the checklist repeats it.
    expect(screen.getAllByRole('list', { hidden: true })).toEqual([currentLaw]);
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

  test('given a row too narrow for both side by side then they stack, and each scrolls as a checklist does on its own', () => {
    seedLabels();
    pairWidthIs(500);

    render(<InlineHarness />);

    // Their container measures itself: narrower than two boxes and a gap,
    // the two stack, and each long list scrolls past 240 px.
    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
    const pair = currentLaw.closest('[data-list-pair]') as HTMLElement;
    expect(pair).toContainElement(checklist);
    expect((pair.firstElementChild as HTMLElement).style.flexDirection).toBe('column');
    // Stacked, each field takes the container's width, so on a phone its box fits.
    expect((pair.firstElementChild as HTMLElement).style.alignItems).toBe('stretch');
    for (const box of [currentLaw, checklist]) {
      expect(box.style.maxHeight).toBe('240px');
      expect(box.style.overflowY).toBe('auto');
    }
  });

  test("given stacked boxes then the checklist's wrapper, which tints a changed value, is as wide as its box, not the row", () => {
    seedLabels();
    pairWidthIs(500);

    render(<InlineHarness />);

    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
    // The wrapper that tints a changed value takes the box's width.
    const wrapper = checklist.closest('[data-path]') as HTMLElement;
    expect(wrapper.style.width).toBe(checklist.style.width);
    expect(wrapper.style.maxWidth).toBe('100%');
  });

  test('given stacked boxes that scroll then each is wider by a scrollbar, so its longest option still fits', () => {
    // Short options: side by side, each box is 320 px.
    seedLabels({ is_tanf_non_cash_eligible: 'TANF non-cash' });
    pairWidthIs(500);

    render(<InlineHarness />);

    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
    expect(currentLaw.style.width).toBe('336px');
    expect(checklist.style.width).toBe('336px');
  });

  test('given a row too narrow for the dates and both lists then the dates stay on the left: the lists ask for the room of one box, not two', () => {
    seedLabels({ is_tanf_non_cash_eligible: 'TANF non-cash' });
    pairWidthIs(500);

    render(<InlineHarness />);

    // The row wraps, so the dates stand above the lists only once the lists'
    // own basis doesn't fit beside them. That is one stacked box, whether
    // the two are stacked or not, and the lists grow into the rest.
    const pair = screen
      .getByRole('list', { name: 'Current law' })
      .closest('[data-list-pair]') as HTMLElement;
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
    render(<InlineHarness />);
    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const pair = currentLaw.closest('[data-list-pair]') as HTMLElement;
    // Side by side needs two boxes and the gap.
    const needed = 2 * parseFloat(currentLaw.style.width) + 16;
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

    render(<InlineHarness />);

    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
    const pair = currentLaw.closest('[data-list-pair]') as HTMLElement;
    expect((pair.firstElementChild as HTMLElement).style.flexDirection).toBe('row');
    for (const box of [currentLaw, checklist]) {
      expect(box.style.maxHeight).toBe('');
    }
  });

  test("given an option too long for a 320 px box then current law's list and the checklist widen alike, to hold it on one row of text", () => {
    seedLabels({ tanf: 'Temporary Assistance for Needy Families cash assistance program' });

    render(<InlineHarness />);

    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
    const width = parseFloat(currentLaw.style.width);
    expect(width).toBeGreaterThan(400);
    expect(checklist.style.width).toBe(currentLaw.style.width);
    // Beside the dates, the lists ask for the room of one such box, once stacked.
    const pair = currentLaw.closest('[data-list-pair]') as HTMLElement;
    expect(pair.style.flexBasis).toBe(`${width + 16}px`);
  });

  test('given short options then both boxes keep the 320 px width', () => {
    seedLabels({ is_tanf_non_cash_eligible: 'TANF non-cash' });

    render(<InlineHarness />);

    const currentLaw = screen.getByRole('list', { name: 'Current law' });
    const checklist = screen.getByRole('group', { name: /Categorical eligibility/ });
    expect(currentLaw.style.width).toBe('320px');
    expect(checklist.style.width).toBe('320px');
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

    const currentLaw = bullets('SSI', 'Eligibility for TANF non-cash benefit', 'TANF');
    const lawRow = screen.getByRole('rowheader', { name: 'Current law' }).closest('tr')!;
    expect(within(lawRow).getAllByRole('cell').map(shownText)).toEqual([currentLaw, currentLaw]);
    expect(screen.queryByText(/is_tanf_non_cash_eligible/)).not.toBeInTheDocument();
    const hoverTexts = [...document.querySelectorAll('td[title]')].map((cell) =>
      cell.getAttribute('title')
    );
    expect(hoverTexts).toEqual([`Current law:\n${currentLaw}`, `Current law:\n${currentLaw}`]);
  });

  describe('given a breakdown of lists', () => {
    const region = (name: string) => `gov.test.region.${name}`;
    const REGIONS = ['NORTH', 'SOUTH'];
    const nameOf = (code: string) => `Programs by region (${code})`;
    const onChange = vi.fn();

    /** The breakdown as "New value" shows it, its first list without TANF non-cash. */
    const renderBreakdown = (lawOf: (path: string) => unknown = () => SNAP_PROGRAMS) =>
      render(
        <ValueGrid
          members={REGIONS.map((code) => ({ path: region(code), label: nameOf(code) }))}
          years={[2026]}
          openEnded
          inline
          lead={{ label: 'Applies from', content: <button type="button">2026</button> }}
          parameters={
            Object.fromEntries(
              REGIONS.map((code) => [
                region(code),
                { ...PARAMETERS[SNAP_PATH], parameter: region(code), label: nameOf(code) },
              ])
            ) as unknown as ParameterMetadataCollection
          }
          valueAt={(path) => (path === region('NORTH') ? ['ssi', 'tanf'] : lawOf(path))}
          baselineAt={lawOf}
          onChange={onChange}
          focusedPath={region('NORTH')}
          onFocus={vi.fn()}
        />
      );
    const section = (code: string) => screen.getByRole('group', { name: nameOf(code) });

    test('then each list has current law beside its checklist under its name, as a single list has', () => {
      seedLabels();

      renderBreakdown();

      for (const code of REGIONS) {
        const list = within(section(code));
        expect(list.getByText(nameOf(code))).toBeInTheDocument();
        // The two boxes' headings, then their options.
        expect(list.getByText('Current law')).toBeInTheDocument();
        expect(list.getByText('Your reform')).toBeInTheDocument();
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
      // Nothing repeats current law under a changed checklist.
      expect(screen.queryByText(/^Baseline/)).not.toBeInTheDocument();
      // The year they apply from shows once, beside them all.
      const lead = screen.getByText('Applies from').parentElement!;
      expect(lead.parentElement).toContainElement(section('NORTH'));
      expect(lead.parentElement).toContainElement(section('SOUTH'));
    });

    test("then every list's boxes share one width, wide enough for the longest option of any", () => {
      seedLabels({
        tanf: 'Temporary Assistance for Needy Families cash assistance program',
      });

      renderBreakdown((path) => (path === region('SOUTH') ? ['ssi'] : SNAP_PROGRAMS));

      const widths = REGIONS.flatMap((code) => [
        within(section(code)).getByRole('list', { name: 'Current law' }).style.width,
        within(section(code)).getByRole('group', { name: /^New value for/ }).style.width,
      ]);
      expect(new Set(widths).size).toBe(1);
      expect(parseFloat(widths[0])).toBeGreaterThan(400);
    });

    test("then unticking an option changes that list's value alone", async () => {
      const user = userEvent.setup();
      seedLabels();
      renderBreakdown();

      await user.click(within(section('SOUTH')).getByRole('checkbox', { name: 'TANF' }));

      expect(onChange).toHaveBeenCalledExactlyOnceWith(region('SOUTH'), 2026, [
        'ssi',
        'is_tanf_non_cash_eligible',
      ]);
    });

    test('then a list current law leaves empty keeps its place, under its name', () => {
      seedLabels();

      renderBreakdown((path) => (path === region('SOUTH') ? [] : SNAP_PROGRAMS));

      expect(within(section('SOUTH')).getByText('Current law')).toBeInTheDocument();
      expect(within(section('SOUTH')).getAllByText('None').length).toBeGreaterThan(0);
    });
  });
});
