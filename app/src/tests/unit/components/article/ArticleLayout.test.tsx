import { useEffect, type ReactElement } from 'react';
import { act, render, screen, waitFor, within } from '@test-utils';
import { render as hydrate } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ArticleColumn } from '@/components/article/ArticleColumn';
import { ArticleLayout } from '@/components/article/ArticleLayout';
import { ArticleMarkdown } from '@/components/article/ArticleMarkdown';
import { useDisplayCategory } from '@/components/article/useDisplayCategory';
import { useMobileChartLayout, usePhoneLayout } from '@/contexts/ColumnWidthContext';
import { shareLinks } from '@/libs/shareLinks';
import {
  ARTICLE_AUTHORS,
  ARTICLE_LAYOUT_PROPERTIES,
  ARTICLE_TAG_LINKS,
  ARTICLE_TEXT,
  mockWindowWidth,
  WINDOW_WIDTHS,
} from '@/tests/fixtures/components/article/articleMocks';

const ARTICLE_IMAGE = '/assets/posts/child-tax-credit.webp';
const SHARED_TITLE = 'R&D tax credits: who gains? #1';
const SHARED_DESCRIPTION = 'Costs & benefits, part #1.';

/** The page's parts in the order a reader meets them, each found by a text in it. */
function partsInOrder(): string[] {
  const partTexts = ['Contents', ARTICLE_TEXT, ARTICLE_AUTHORS[0].title!, 'More on'];
  return partTexts
    .map((partText) => ({ partText, element: screen.getByText(partText) }))
    .sort((first, second) =>
      first.element.compareDocumentPosition(second.element) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1
    )
    .map(({ partText }) => partText);
}

/** Draws the page as the server does, where there is no `window`. */
function renderOnServer(page: ReactElement): string {
  vi.stubGlobal('window', undefined);
  try {
    return renderToString(page);
  } finally {
    vi.unstubAllGlobals();
  }
}

/** The address that a share link opens. */
function shareAddress(linkName: string): URL {
  return new URL(screen.getByTitle(linkName).getAttribute('href')!);
}

/** A CSS variable's value where the element is drawn. jsdom doesn't pass variables down. */
function inheritedVariable(element: HTMLElement, variableName: string): string {
  const ownValue = element.style.getPropertyValue(variableName);
  if (ownValue || !element.parentElement) {
    return ownValue;
  }
  return inheritedVariable(element.parentElement, variableName);
}

/** The parts' order in each layout, as the cases above find it. */
const TABLET_ORDER = ['Contents', 'More on', ARTICLE_TEXT, ARTICLE_AUTHORS[0].title];
const PHONE_ORDER = ['Contents', ARTICLE_TEXT, ARTICLE_AUTHORS[0].title, 'More on'];

/** Gives every element this width, as the browser lays the page out. */
function mockLaidOutWidth(width: number): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width,
    height: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
}

/** Stands in for the browser's ResizeObserver; `resize()` tells every observer that its element changed size. */
function mockResizeObserver(): { resize: () => void } {
  const callbacks: Array<() => void> = [];
  class ResizeObserverStandIn {
    constructor(callback: () => void) {
      callbacks.push(callback);
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  vi.stubGlobal('ResizeObserver', ResizeObserverStandIn);
  return { resize: () => callbacks.forEach((callback) => callback()) };
}

describe('ArticleLayout', () => {
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn();
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  test.each([
    [
      'a desktop',
      WINDOW_WIDTHS.DESKTOP,
      ['Contents', ARTICLE_TEXT, ARTICLE_AUTHORS[0].title, 'More on'],
    ],
    [
      'a tablet',
      WINDOW_WIDTHS.TABLET,
      ['Contents', 'More on', ARTICLE_TEXT, ARTICLE_AUTHORS[0].title],
    ],
    [
      'a phone',
      WINDOW_WIDTHS.PHONE,
      ['Contents', ARTICLE_TEXT, ARTICLE_AUTHORS[0].title, 'More on'],
    ],
  ])(
    'given %s then the heading, "Contents", the text, the authors and "More on" are drawn in order',
    (_device, windowWidth, expectedOrder) => {
      mockWindowWidth(windowWidth);

      render(
        <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>
          <p>{ARTICLE_TEXT}</p>
        </ArticleLayout>
      );

      expect(
        screen.getByRole('heading', { level: 1, name: ARTICLE_LAYOUT_PROPERTIES.title })
      ).toBeInTheDocument();
      expect(screen.getByText(ARTICLE_LAYOUT_PROPERTIES.description)).toBeInTheDocument();
      expect(screen.getByText(ARTICLE_LAYOUT_PROPERTIES.date)).toBeInTheDocument();
      expect(screen.getByText(ARTICLE_LAYOUT_PROPERTIES.readingTime)).toBeInTheDocument();
      expect(screen.getByText('Costs by year')).toBeInTheDocument();
      expect(partsInOrder()).toEqual(expectedOrder);
      for (const { label, href } of ARTICLE_TAG_LINKS) {
        expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', href);
      }
    }
  );

  test('given two authors then each is named in the byline and at the end, with a link to their research', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);

    render(<ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>{ARTICLE_TEXT}</ArticleLayout>);

    expect(screen.getByText(/^By/)).toHaveTextContent('By Max Ghenis and María Juaristi');
    for (const { id, name, title, headshot } of ARTICLE_AUTHORS) {
      const links = screen.getAllByRole('link', { name });
      expect(links).toHaveLength(2);
      for (const link of links) {
        expect(link).toHaveAttribute('href', `/us/research?authors=${id}`);
      }
      expect(screen.getByText(title!)).toBeInTheDocument();
      expect(screen.getByRole('img', { name })).toHaveAttribute('src', headshot);
    }
  });

  test('given three authors then the byline lists them with commas', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);
    const authors = [...ARTICLE_AUTHORS, { id: 'guest-author', name: 'Guest Author' }];

    render(
      <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES} authors={authors}>
        {ARTICLE_TEXT}
      </ArticleLayout>
    );

    expect(screen.getByText(/^By/)).toHaveTextContent(
      'By Max Ghenis, María Juaristi, and Guest Author'
    );
    // An author the page knows only by name is in the byline, not in the list at the end.
    expect(screen.getAllByRole('link', { name: 'Guest Author' })).toHaveLength(1);
  });

  test('given no tags then "More on" is left out', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);

    render(
      <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES} tagLinks={[]}>
        {ARTICLE_TEXT}
      </ArticleLayout>
    );

    expect(screen.getByText('Contents')).toBeInTheDocument();
    expect(screen.queryByText('More on')).not.toBeInTheDocument();
  });

  test('given a picture then it is drawn below the description', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);

    render(
      <ArticleLayout
        {...ARTICLE_LAYOUT_PROPERTIES}
        image={ARTICLE_IMAGE}
        imageCredit="Photo: PolicyEngine"
      >
        {ARTICLE_TEXT}
      </ArticleLayout>
    );

    const picture = screen.getByRole('img', { name: ARTICLE_LAYOUT_PROPERTIES.title });
    expect(picture).toHaveAttribute('src', ARTICLE_IMAGE);
    expect(picture).toHaveAttribute('title', 'Photo: PolicyEngine');
    const description = screen.getByText(ARTICLE_LAYOUT_PROPERTIES.description);
    expect(
      description.compareDocumentPosition(picture) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test.each([
    ['a wide window', WINDOW_WIDTHS.DESKTOP],
    ['a phone', WINDOW_WIDTHS.PHONE],
  ])('given a notice in %s then the heading shows it below the description', (_window, width) => {
    mockWindowWidth(width);

    render(
      <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES} notice={<p>An older version.</p>}>
        {ARTICLE_TEXT}
      </ArticleLayout>
    );

    const description = screen.getByText(ARTICLE_LAYOUT_PROPERTIES.description);
    const notice = screen.getByText('An older version.');
    expect(
      description.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      notice.compareDocumentPosition(screen.getByText(ARTICLE_TEXT)) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test('given a page drawn on the server then its share links get its address in the browser', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);
    const page = <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>{ARTICLE_TEXT}</ArticleLayout>;
    const container = document.createElement('div');
    container.innerHTML = renderOnServer(page);
    document.body.append(container);

    hydrate(page, { container, hydrate: true });

    expect(shareAddress('Twitter').searchParams.get('url')).toBe(window.location.href);
    expect(shareAddress('Facebook').searchParams.get('u')).toBe(window.location.href);
    expect(shareAddress('LinkedIn').searchParams.get('url')).toBe(window.location.href);
    expect(shareAddress('Email').searchParams.get('body')).toBe(window.location.href);
  });

  test('given a title and a description with "&" and "#" then the LinkedIn link holds all of both', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);

    render(
      <ArticleLayout
        {...ARTICLE_LAYOUT_PROPERTIES}
        title={SHARED_TITLE}
        description={SHARED_DESCRIPTION}
      >
        {ARTICLE_TEXT}
      </ArticleLayout>
    );

    const linkedInParameters = shareAddress('LinkedIn').searchParams;
    expect(linkedInParameters.get('title')).toBe(SHARED_TITLE);
    expect(linkedInParameters.get('summary')).toBe(SHARED_DESCRIPTION);
  });

  test('given a page then its share links are the addresses that a report shares its charts with', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);

    render(
      <ArticleLayout
        {...ARTICLE_LAYOUT_PROPERTIES}
        title={SHARED_TITLE}
        description={SHARED_DESCRIPTION}
      >
        {ARTICLE_TEXT}
      </ArticleLayout>
    );

    const links = shareLinks({
      url: window.location.href,
      title: SHARED_TITLE,
      summary: SHARED_DESCRIPTION,
    });
    expect(shareAddress('Twitter').href).toBe(new URL(links.x).href);
    expect(shareAddress('Facebook').href).toBe(new URL(links.facebook).href);
    expect(shareAddress('LinkedIn').href).toBe(new URL(links.linkedin).href);
    expect(shareAddress('Email').href).toBe(new URL(links.email).href);
  });

  test('given link and picture components then they draw every link to a page of the site and every picture', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);

    render(
      <ArticleLayout
        {...ARTICLE_LAYOUT_PROPERTIES}
        image={ARTICLE_IMAGE}
        Link={({ href, children }) => (
          <a href={`https://www.policyengine.org${href}`}>{children}</a>
        )}
        OptimisedImage={({ alt, src, width }) => <img alt={alt} src={`${src}?w=${width}`} />}
      >
        {ARTICLE_TEXT}
      </ArticleLayout>
    );

    for (const link of screen.getAllByRole('link', { name: ARTICLE_AUTHORS[0].name })) {
      expect(link).toHaveAttribute(
        'href',
        'https://www.policyengine.org/us/research?authors=max-ghenis'
      );
    }
    expect(screen.getByRole('link', { name: 'Child Tax Credit' })).toHaveAttribute(
      'href',
      'https://www.policyengine.org/us/research?topics=child-tax-credit'
    );
    expect(screen.getByRole('img', { name: ARTICLE_LAYOUT_PROPERTIES.title })).toHaveAttribute(
      'src',
      `${ARTICLE_IMAGE}?w=1080`
    );
    expect(screen.getByRole('img', { name: ARTICLE_AUTHORS[0].name })).toHaveAttribute(
      'src',
      `${ARTICLE_AUTHORS[0].headshot}?w=70`
    );
  });

  test('given a heading in "Contents" then choosing it scrolls to the heading, below the site header', async () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    render(
      <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>
        <h3 id="costs-by-year">Costs in each year</h3>
      </ArticleLayout>
    );
    const heading = screen.getByRole('heading', { name: 'Costs in each year' });
    vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue({ top: 500 } as DOMRect);
    screen.getByText('Costs by year').click();

    expect(scrollTo).toHaveBeenCalledWith({ top: 428, behavior: 'smooth' });
    scrollTo.mockRestore();
  });

  test('given a figure in the text then the layout supplies the colours and the typeface it names', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);

    render(
      <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>
        <figure aria-label="Chart" />
      </ArticleLayout>
    );

    const figure = within(document.body).getByRole('figure');
    for (const variableName of [
      '--foreground',
      '--muted-foreground',
      '--text-secondary',
      '--font-sans',
    ]) {
      expect(inheritedVariable(figure, variableName), variableName).not.toBe('');
    }
  });

  describe("in a column narrower than the window, as in the publish page's preview", () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    test.each([
      ['a tablet', 900, 'a desktop', WINDOW_WIDTHS.DESKTOP, TABLET_ORDER],
      ['a phone', 384, 'a tablet', WINDOW_WIDTHS.TABLET, PHONE_ORDER],
    ])(
      'given a column as wide as %s (%i px) in %s window then the article takes the layout of the column, not the window',
      async (_columnDevice, columnWidth, _windowDevice, windowWidth, expectedOrder) => {
        mockWindowWidth(windowWidth);
        mockResizeObserver();
        mockLaidOutWidth(columnWidth);

        render(
          <ArticleColumn>
            <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>
              <p>{ARTICLE_TEXT}</p>
            </ArticleLayout>
          </ArticleColumn>
        );

        await waitFor(() => expect(partsInOrder()).toEqual(expectedOrder));
      }
    );

    test("given a column the browser hasn't laid out yet, with no width, then the window's width decides", () => {
      mockWindowWidth(WINDOW_WIDTHS.TABLET);
      mockResizeObserver();
      mockLaidOutWidth(0);

      render(
        <ArticleColumn>
          <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>
            <p>{ARTICLE_TEXT}</p>
          </ArticleLayout>
        </ArticleColumn>
      );

      expect(partsInOrder()).toEqual(TABLET_ORDER);
    });

    test('given the column widened, as when the settings beside it are hidden, then the article takes the wider layout', async () => {
      // A tablet's window: only the column can give a phone's order.
      mockWindowWidth(WINDOW_WIDTHS.TABLET);
      const resizeObserver = mockResizeObserver();
      mockLaidOutWidth(384);
      render(
        <ArticleColumn>
          <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>
            <p>{ARTICLE_TEXT}</p>
          </ArticleLayout>
        </ArticleColumn>
      );
      await waitFor(() => expect(partsInOrder()).toEqual(PHONE_ORDER));
      expect(screen.queryByText('Share')).not.toBeInTheDocument();

      mockLaidOutWidth(1100);
      act(() => resizeObserver.resize());

      // Only the desktop layout names its share links.
      expect(screen.getByText('Share')).toBeInTheDocument();
    });

    test("given the column crossing a phone's width, as when the settings beside it are hidden or shown, then the article's text stays where it is, not drawn again", async () => {
      let textMounts = 0;
      function CountedText() {
        useEffect(() => {
          textMounts += 1;
        }, []);
        return <p>{ARTICLE_TEXT}</p>;
      }
      // A tablet's window: only the column can give a phone's order.
      mockWindowWidth(WINDOW_WIDTHS.TABLET);
      const resizeObserver = mockResizeObserver();
      mockLaidOutWidth(384);
      render(
        <ArticleColumn>
          <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>
            <CountedText />
          </ArticleLayout>
        </ArticleColumn>
      );
      await waitFor(() => expect(partsInOrder()).toEqual(PHONE_ORDER));

      // Each width takes another layout: tablet, desktop (named share links), phone again.
      mockLaidOutWidth(900);
      act(() => resizeObserver.resize());
      expect(partsInOrder()).toEqual(TABLET_ORDER);
      mockLaidOutWidth(1100);
      act(() => resizeObserver.resize());
      expect(screen.getByText('Share')).toBeInTheDocument();
      mockLaidOutWidth(384);
      act(() => resizeObserver.resize());
      expect(partsInOrder()).toEqual(PHONE_ORDER);

      expect(textMounts).toBe(1);
    });

    test('given the column resized by pixels that change no layout, as while the window is dragged, then what reads its width is not drawn again', async () => {
      let renders = 0;
      let lastReading = '';
      function WidthReader() {
        const reading = `${useDisplayCategory()}, phone ${usePhoneLayout()}, chart phone ${useMobileChartLayout()}`;
        renders += 1;
        lastReading = reading;
        return <p>{reading}</p>;
      }
      mockWindowWidth(WINDOW_WIDTHS.DESKTOP);
      const resizeObserver = mockResizeObserver();
      mockLaidOutWidth(1100);
      render(
        <ArticleColumn>
          <WidthReader />
        </ArticleColumn>
      );
      await waitFor(() => expect(lastReading).toBe('desktop, phone false, chart phone false'));
      const rendersBefore = renders;

      for (const columnWidth of [1099, 1050, 1025]) {
        mockLaidOutWidth(columnWidth);
        act(() => resizeObserver.resize());
      }
      expect(renders).toBe(rendersBefore);

      // The next pixel changes the article's layout, so it is drawn again then.
      mockLaidOutWidth(1024);
      act(() => resizeObserver.resize());
      expect(lastReading).toBe('tablet, phone false, chart phone false');
    });

    test("given the column then the cards' CSS can follow its width: it is a container named article", () => {
      mockWindowWidth(WINDOW_WIDTHS.DESKTOP);
      mockResizeObserver();
      mockLaidOutWidth(384);

      render(
        <ArticleColumn>
          <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES}>
            <p>{ARTICLE_TEXT}</p>
          </ArticleLayout>
        </ArticleColumn>
      );

      expect(
        screen.getByText(ARTICLE_TEXT).closest('[class~="tw:@container/article"]')
      ).toBeInTheDocument();
    });
  });

  test('given repeated and formatted headings then each Contents click reaches its own heading after rerender', () => {
    mockWindowWidth(WINDOW_WIDTHS.DESKTOP);
    const markdown = [
      '## Economic analysis',
      '### Economic analysis',
      '## Economic analysis 2',
      '## A **bold** test',
      '## See [details](/details)',
    ].join('\n');
    const page = () => (
      <ArticleLayout {...ARTICLE_LAYOUT_PROPERTIES} contentsMarkdown={markdown}>
        <ArticleMarkdown markdown={markdown} />
      </ArticleLayout>
    );
    const { rerender } = render(page());
    rerender(page());

    const entries = screen.getAllByText(/^(Economic analysis|A .*test|See |details)/, {
      selector: 'p',
    });
    const headings = screen
      .getAllByLabelText('Direct link to heading')
      .map((link) => link.parentElement!);
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    try {
      expect(entries).toHaveLength(5);
      entries.forEach((entry, index) => {
        const position = vi.spyOn(headings[index], 'getBoundingClientRect');
        entry.click();
        expect.soft(position).toHaveBeenCalledOnce();
        position.mockRestore();
      });
      expect(scroll).toHaveBeenCalledTimes(5);
      expect(entries[3]).toHaveTextContent('A bold test');
      expect(entries[4]).toHaveTextContent('See details');
    } finally {
      scroll.mockRestore();
    }
  });
});
