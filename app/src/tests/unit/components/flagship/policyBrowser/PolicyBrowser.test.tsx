import { useState } from 'react';
import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import PolicyBrowser from '@/components/flagship/policyBrowser/PolicyBrowser';
import { DRAFTABLE, POLICY_TREE } from '@/tests/fixtures/components/flagship/policyTreeFixtures';

function Harness({
  onAdd = vi.fn(),
  draftPaths = new Set<string>(),
  initialPath = null,
}: {
  onAdd?: (path: string) => void;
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
      valueFor={(path) => (path === 'gov.irs.credits.ctc_amount' ? '$2,200' : null)}
    />
  );
}

/**
 * jsdom has no layout, so each element's top is given: the page's scrolling
 * content area and the tree panel inside it, each when passed, and every
 * other element, the open folder with them, at `folderTop`. Records the
 * elements asked to scroll into view after the first render.
 */
function renderAtTops({
  folderTop,
  panelTop,
  contentAreaTop,
  initialPath = null,
}: {
  folderTop: number;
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
      return new DOMRect(0, givenTop === null ? folderTop : Number(givenTop), 800, 600);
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

  test("given a folder opens with its top above the window then the scroll stops 48px short of it, leaving the close button in the tree panel's top padding in view (review round 13)", async () => {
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

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then: the panel's top padding, which holds its close button, is 48px
    const folder = folderTitle('Internal Revenue Service (IRS)').parentElement!;
    expect(scrollSpy.mock.contexts).toContain(folder);
    expect(folder.style.scrollMarginTop).toBe('48px');
  });

  test("given a folder opens with its top 20px below the window's top then it scrolls, so the close button above it shows", async () => {
    // Given
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({ folderTop: 20 });

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then
    const folder = folderTitle('Internal Revenue Service (IRS)').parentElement!;
    expect(scrollSpy.mock.contexts).toEqual([folder]);
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
  });

  test("given the tree panel scrolled so the folder's top is above the panel's visible top then it scrolls", async () => {
    // Given
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({ folderTop: 100, panelTop: 300 });

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then
    const folder = folderTitle('Internal Revenue Service (IRS)').parentElement!;
    expect(scrollSpy.mock.contexts).toEqual([folder]);
  });

  test("given the page scrolled so the tree panel's top is above the content area's then it scrolls", async () => {
    // Given: the folder starts 49px into the panel, whose own top is in the
    // window but above the content area, which starts under the top bar and
    // hides what scrolls past its own top
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({ folderTop: 69, panelTop: 20, contentAreaTop: 56 });

    // When
    await user.click(screen.getByRole('button', { name: 'Open Internal Revenue Service (IRS)' }));

    // Then
    const folder = folderTitle('Internal Revenue Service (IRS)').parentElement!;
    expect(scrollSpy.mock.contexts).toEqual([folder]);
  });

  test('given a folder opens with its top and the 48px above it in view then nothing scrolls', async () => {
    // Given
    const user = userEvent.setup();
    const scrollSpy = renderAtTops({ folderTop: 349, panelTop: 300, contentAreaTop: 56 });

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
      folderTop: 304,
      panelTop: 300,
      initialPath: 'gov.irs.credits',
    });

    // When
    await user.click(within(location()).getByRole('button', { name: 'All programs' }));

    // Then
    const programs = screen.getByRole('button', {
      name: 'Open Internal Revenue Service (IRS)',
    }).parentElement;
    expect(scrollSpy.mock.contexts).toEqual([programs]);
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
        valueFor={() => null}
      />
    );

    expect(screen.getByText(/loading the policy tree/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /browse the policy tree/i })).toBeInTheDocument();
  });
});
