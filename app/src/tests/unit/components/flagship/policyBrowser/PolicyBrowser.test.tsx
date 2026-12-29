import { useState } from 'react';
import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import PolicyBrowser, {
  folderAbbreviation,
} from '@/components/flagship/policyBrowser/PolicyBrowser';
import { DRAFTABLE, POLICY_TREE } from '@/tests/fixtures/components/flagship/policyTreeFixtures';

const CLOSE_LABEL = 'Close the policy tree';

function Harness({
  onAdd = vi.fn(),
  onClose = vi.fn(),
  draftPaths = new Set<string>(),
  initialPath = null,
}: {
  onAdd?: (path: string) => void;
  onClose?: () => void;
  draftPaths?: Set<string>;
  initialPath?: string | null;
}) {
  const [path, setPath] = useState<string | null>(initialPath);
  return (
    <PolicyBrowser
      tree={POLICY_TREE}
      addablePaths={DRAFTABLE}
      draftPaths={draftPaths}
      path={path}
      onNavigate={setPath}
      onAdd={onAdd}
      onClose={onClose}
      closeLabel={CLOSE_LABEL}
      valueFor={(path) => (path === 'gov.irs.credits.ctc_amount' ? '$2,200' : null)}
    />
  );
}

/**
 * jsdom has no layout, so each element's top is given: the page's scrolling
 * content area and the tree panel inside it, each when passed, and every
 * other element, the browser's heading with them, at `browserTop`. Records
 * the elements asked to scroll into view after the first render.
 */
function renderAtTops({
  browserTop,
  panelTop,
  contentAreaTop,
  initialPath = null,
}: {
  browserTop: number;
  panelTop?: number;
  contentAreaTop?: number;
  initialPath?: string | null;
}) {
  // The test setup gives HTML elements a scrollIntoView that does nothing.
  const scrollSpy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
  const boundsSpy = vi
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function mockBounds(this: Element) {
      const givenTop = this.getAttribute('data-top');
      return new DOMRect(0, givenTop === null ? browserTop : Number(givenTop), 800, 600);
    });
  onTestFinished(() => {
    scrollSpy.mockRestore();
    boundsSpy.mockRestore();
  });
  const scrollerAt = (top: number | undefined) =>
    top === undefined ? {} : { 'data-top': top, style: { overflowY: 'auto' as const } };
  render(
    <div {...scrollerAt(contentAreaTop)}>
      <div {...scrollerAt(panelTop)}>
        <Harness initialPath={initialPath} />
      </div>
    </div>
  );
  scrollSpy.mockClear();
  return scrollSpy;
}

const location = () => screen.getByRole('navigation', { name: /policy tree location/i });
/** Visually hidden, at the top of the level on the page: what scrolls into view. */
const browserHeading = () => screen.getByRole('heading', { level: 2 });
const folderTitle = (name: string) => screen.getByRole('heading', { level: 3, name });

describe('PolicyBrowser', () => {
  test('given the top level then programs show as cards with their counts', () => {
    render(<Harness />);

    const irs = screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' });
    expect(irs).toHaveTextContent('3 parameters');
    expect(screen.queryByRole('button', { name: /bureau of labor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /policy tree location/i })).toBeNull();
  });

  test('given a program is opened then its folder shows as a titled list', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));
    await user.click(screen.getByRole('button', { name: 'Open Credits' }));

    expect(folderTitle('Credits')).toBeInTheDocument();
    expect(
      within(location()).getByRole('button', { name: 'Internal Revenue Service (IRS)' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open EITC maximum' })).toHaveTextContent('2');
  });

  test('given a parameter row then it shows its value and keeps the description as a tooltip', () => {
    render(<Harness initialPath="gov.irs.credits" />);

    const row = screen.getByRole('button', { name: 'Add Child tax credit amount to your draft' });
    expect(row).toHaveTextContent('$2,200');
    expect(row).not.toHaveTextContent('Maximum credit per qualifying child.');
    expect(row).toHaveAttribute('title', 'Maximum credit per qualifying child.');
  });

  test('given subfolders and parameters then subfolders list first', () => {
    render(<Harness initialPath="gov.irs.credits" />);

    const rows = screen
      .getAllByRole('button')
      .filter((button) => /^(Open|Add) /.test(button.getAttribute('aria-label') ?? ''));
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Open EITC maximum',
      'Add Child tax credit amount to your draft',
    ]);
  });

  test("given a folder opens with its top above the window then the scroll stops short of it by the tree panel's padding (review round 13)", async () => {
    // Given: jsdom has no layout or scrolling, so every element reads as
    // starting above the window, and scrolling is recorded
    const user = userEvent.setup();
    // The test setup gives HTML elements a scrollIntoView that does nothing.
    const scrollSpy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    const boundsSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: -200,
      top: -200,
      left: 0,
      right: 800,
      bottom: 400,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });
    onTestFinished(() => {
      scrollSpy.mockRestore();
      boundsSpy.mockRestore();
    });
    render(<Harness />);
    scrollSpy.mockClear();

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then: the panel's padding is 16px
    expect(scrollSpy.mock.contexts).toContain(browserHeading());
    expect(browserHeading().style.scrollMarginTop).toBe('16px');
  });

  test("given a folder opens with its top 10px below the window's top then it scrolls, so the panel's padding above it shows", async () => {
    // Given
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({ browserTop: 10 });

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then
    expect(scrollSpy.mock.contexts).toEqual([browserHeading()]);
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });
  });

  test("given the tree panel scrolled so the folder's top is above the panel's visible top then it scrolls", async () => {
    // Given
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({ browserTop: 100, panelTop: 300 });

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then
    expect(scrollSpy.mock.contexts).toEqual([browserHeading()]);
  });

  test("given the page scrolled so the tree panel's top is above the content area's then it scrolls", async () => {
    // Given: the folder starts 16px into the panel, whose own top is in the
    // window but above the content area, which starts under the top bar and
    // hides what scrolls past its own top
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({ browserTop: 36, panelTop: 20, contentAreaTop: 56 });

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then
    expect(scrollSpy.mock.contexts).toEqual([browserHeading()]);
  });

  test("given a folder opens with its top and the panel's padding above it in view then nothing scrolls", async () => {
    // Given
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({ browserTop: 316, panelTop: 300, contentAreaTop: 56 });

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then
    expect(folderTitle('Internal Revenue Service (IRS)')).toBeInTheDocument();
    expect(scrollSpy).not.toHaveBeenCalled();
  });

  test('given the top level is opened from the breadcrumb with its top hidden then it scrolls', async () => {
    // Given
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({
      browserTop: 304,
      panelTop: 300,
      initialPath: 'gov.irs.credits',
    });

    // When
    await user.click(within(location()).getByRole('button', { name: 'All programs' }));

    // Then
    expect(
      screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' })
    ).toBeInTheDocument();
    expect(scrollSpy.mock.contexts).toEqual([browserHeading()]);
  });

  test('given an open folder whose top is hidden renders again then nothing scrolls', () => {
    // Given
    const browser = (draftPaths: Set<string>) => (
      <PolicyBrowser
        tree={POLICY_TREE}
        addablePaths={DRAFTABLE}
        draftPaths={draftPaths}
        path="gov.irs.credits"
        onNavigate={vi.fn()}
        onAdd={vi.fn()}
        onClose={vi.fn()}
        closeLabel={CLOSE_LABEL}
        valueFor={() => null}
      />
    );
    const scrollSpy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    const boundsSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, -200, 800, 600));
    onTestFinished(() => {
      scrollSpy.mockRestore();
      boundsSpy.mockRestore();
    });
    const { rerender } = render(browser(new Set()));
    scrollSpy.mockClear();

    // When
    rerender(browser(new Set(['gov.irs.credits.ctc_amount'])));

    // Then
    expect(
      screen.getByRole('button', { name: /edit child tax credit amount, in your draft/i })
    ).toBeInTheDocument();
    expect(scrollSpy).not.toHaveBeenCalled();
  });

  test("given an open folder then its close button sits in the breadcrumb's row and closes the tree", async () => {
    // Given
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness initialPath="gov.irs.credits" onClose={onClose} />);

    // When
    const close = screen.getByRole('button', { name: CLOSE_LABEL });
    await user.click(close);

    // Then
    expect(location().nextElementSibling).toBe(close);
    expect(close.parentElement).toHaveStyle({ display: 'flex' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('given an open folder then its close button has its resting background as a class, so its hover background shows (found by E9 · 3)', () => {
    // Given / When
    render(<Harness initialPath="gov.irs.credits" />);

    // Then
    const close = screen.getByRole('button', { name: CLOSE_LABEL });
    // An inline background would override the hover class.
    expect(close).toHaveClass('tw:bg-transparent', 'tw:hover:bg-gray-100');
    expect(close.style.background).toBe('');
  });

  test("given a breadcrumb name too long for a phone's row then it wraps from the left and its arrow keeps its size", () => {
    // Given / When
    render(<Harness initialPath="gov.irs.credits" />);

    // Then
    for (const folder of within(location()).getAllByRole('button')) {
      expect(folder).toHaveStyle({ textAlign: 'left' });
      expect(folder.nextElementSibling).toHaveStyle({ flexShrink: '0' });
    }
  });

  test('given a breadcrumb that wraps on a phone then its rows are 2px apart in tight lines (visual review)', () => {
    // Given / When
    render(<Harness initialPath="gov.irs.credits" />);

    // Then
    const { style } = within(location()).getByRole('list');
    expect(style.gap).toBe('2px 4px');
    expect(style.lineHeight).toBe('1.4');
    for (const folder of within(location()).getAllByRole('button')) {
      expect(folder.className).not.toMatch(/min-h-/);
    }
    // The X stays 40px to press, and takes no more than its row's height.
    expect(screen.getByRole('button', { name: CLOSE_LABEL })).toHaveClass(
      'tw:max-sm:size-10',
      'tw:max-sm:-m-sm'
    );
  });

  test('given a folder name with its abbreviation then the breadcrumb shows only the abbreviation on a phone (visual review)', () => {
    // Given / When
    render(<Harness initialPath="gov.irs.credits" />);

    // Then
    const folder = within(location()).getByRole('button', {
      name: 'Internal Revenue Service (IRS)',
    });
    expect(within(folder).getByText('Internal Revenue Service (IRS)')).toHaveClass(
      'tw:max-sm:hidden'
    );
    expect(within(folder).getByText('IRS')).toHaveClass('tw:sm:hidden');
    // A name without one is the same at every width.
    expect(within(location()).getByRole('button', { name: 'All programs' })).toHaveTextContent(
      /^All programs$/
    );
  });

  test.each([
    ['Low Income Home Energy Assistance Program (LIHEAP)', 'LIHEAP'],
    ['Massachusetts Department of Transportation (MassDoT)', 'MassDoT'],
    ['Streamlined EITC maximum (single/HOH filers)', undefined],
    ['ACA PTC income eligibility conditions (extended)', undefined],
    ['Department of Energy & Environment', undefined],
  ])('given the folder name %s then its abbreviation is %s', (label, abbreviation) => {
    expect(folderAbbreviation(label)).toBe(abbreviation);
  });

  test('given the top level then it has no close button of its own', () => {
    // Given / When
    render(<Harness />);

    // Then
    expect(screen.queryByRole('button', { name: CLOSE_LABEL })).not.toBeInTheDocument();
  });

  test('given a breadcrumb ancestor is clicked then that folder opens', async () => {
    const user = userEvent.setup();
    render(<Harness initialPath="gov.irs.credits.eitc.max" />);

    await user.click(
      within(location()).getByRole('button', { name: 'Internal Revenue Service (IRS)' })
    );

    expect(folderTitle('Internal Revenue Service (IRS)')).toBeInTheDocument();
  });

  test('given all programs in the breadcrumb is clicked then the program cards return', async () => {
    const user = userEvent.setup();
    render(<Harness initialPath="gov.irs.credits" />);

    await user.click(within(location()).getByRole('button', { name: 'All programs' }));

    expect(
      screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' })
    ).toBeInTheDocument();
  });

  test('given a parameter row is clicked then it is added by path', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<Harness onAdd={onAdd} initialPath="gov.irs.credits" />);

    await user.click(screen.getByRole('button', { name: /add child tax credit amount/i }));

    expect(onAdd).toHaveBeenCalledWith('gov.irs.credits.ctc_amount');
  });

  test('given a parameter already in the draft then its row reopens it instead of adding', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(
      <Harness
        onAdd={onAdd}
        initialPath="gov.irs.credits"
        draftPaths={new Set(['gov.irs.credits.ctc_amount'])}
      />
    );

    await user.click(
      screen.getByRole('button', { name: /edit child tax credit amount, in your draft/i })
    );

    expect(onAdd).toHaveBeenCalledWith('gov.irs.credits.ctc_amount');
  });

  test('given a path the tree does not hold then the top level shows', () => {
    render(<Harness initialPath="gov.nowhere" />);

    expect(
      screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' })
    ).toBeInTheDocument();
  });

  test('given no tree yet then a loading state stands in', () => {
    render(
      <PolicyBrowser
        tree={null}
        addablePaths={DRAFTABLE}
        draftPaths={new Set()}
        path={null}
        onNavigate={vi.fn()}
        onAdd={vi.fn()}
        onClose={vi.fn()}
        closeLabel={CLOSE_LABEL}
        valueFor={() => null}
      />
    );

    expect(screen.getByText(/loading the policy tree/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /browse the policy tree/i })).toBeInTheDocument();
  });
});
