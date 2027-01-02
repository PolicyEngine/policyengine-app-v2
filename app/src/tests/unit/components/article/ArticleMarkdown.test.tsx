import { render, screen, within } from '@test-utils';
import userEvent from '@testing-library/user-event';
import rehypeRaw from 'rehype-raw';
import { describe, expect, test } from 'vitest';
import {
  ArticleFootnotes,
  ArticleInlineMarkdown,
  ArticleMarkdown,
} from '@/components/article/ArticleMarkdown';
import {
  FOOTNOTE_MARKDOWN,
  HEADING_MARKDOWN,
  HEADING_SLUG,
  HTML_BLOCK_MARKDOWN,
  HTML_LINK_MARKDOWN,
  HTML_MARKDOWN,
  LINK_MARKDOWN,
  LIST_MARKDOWN,
  PICTURE_MARKDOWN,
  RESEARCH_URL,
  SCHEMELESS_LINK_MARKDOWN,
  TABLE_MARKDOWN,
  UNSAFE_LINK_MARKDOWN,
} from '@/tests/fixtures/components/article/articleMocks';

/** Every id in the page, in document order. */
function elementIds(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('[id]'), (element) => element.id);
}

describe('ArticleMarkdown', () => {
  test('given a heading then it is drawn with an id that a link can name', () => {
    render(<ArticleMarkdown markdown={HEADING_MARKDOWN} />);

    expect(
      screen.getByRole('heading', { level: 2, name: /^Budget, poverty and inequality/ })
    ).toHaveAttribute('id', HEADING_SLUG);
  });

  test('given a list then each item is drawn with its marker', () => {
    render(<ArticleMarkdown markdown={LIST_MARKDOWN} />);

    expect(screen.getByRole('list')).toHaveStyle({ listStyleType: 'disc' });
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Child poverty falls',
      'Deep poverty falls',
    ]);
  });

  test('given a link then it opens in a new tab', () => {
    render(<ArticleMarkdown markdown={LINK_MARKDOWN} />);

    const link = screen.getByRole('link', { name: 'our research' });
    expect(link).toHaveAttribute('href', RESEARCH_URL);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('given a table then it scrolls on its own and shades every second row', () => {
    render(<ArticleMarkdown markdown={TABLE_MARKDOWN} />);

    const table = screen.getByRole('table');
    expect(table.parentElement).toHaveStyle({ overflowX: 'auto' });
    const [, firstRow, secondRow] = within(table).getAllByRole('row');
    expect(firstRow.style.backgroundColor).not.toBe(secondRow.style.backgroundColor);
    const [yearCell, costCell] = within(firstRow).getAllByRole('cell');
    expect(yearCell).toHaveStyle({ textAlign: 'left' });
    expect(costCell).toHaveStyle({ textAlign: 'center' });
  });

  test('given a footnote in each of two texts then no id is used twice and each link stays in its text', () => {
    const { container } = render(
      <>
        <section aria-label="First text">
          <ArticleMarkdown markdown={FOOTNOTE_MARKDOWN} footnotePrefix="text-1" />
        </section>
        <section aria-label="Second text">
          <ArticleMarkdown markdown={FOOTNOTE_MARKDOWN} footnotePrefix="text-2" />
        </section>
      </>
    );

    const ids = elementIds(container);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(ids.length);
    for (const textName of ['First text', 'Second text']) {
      const text = screen.getByRole('region', { name: textName });
      const links = within(text).getAllByRole('link');
      expect(links).toHaveLength(2);
      for (const link of links) {
        const target = document.getElementById(link.getAttribute('href')!.slice(1));
        expect(text).toContainElement(target);
      }
    }
  });

  test('given a footnote and no prefix then its ids are the ones research posts have', () => {
    const { container } = render(<ArticleMarkdown markdown={FOOTNOTE_MARKDOWN} />);

    expect(elementIds(container)).toEqual(['user-content-fnref-1', 'user-content-fn-1']);
    expect(screen.getByRole('link', { name: '1' })).toHaveAttribute('href', '#user-content-fn-1');
  });

  test('given a footnote called twice then no id is used twice and each link has a target', () => {
    const { container } = render(
      <ArticleMarkdown markdown={'A claim.[^a] Another.[^a]\n\n[^a]: The source of both.'} />
    );

    const ids = elementIds(container);
    expect(new Set(ids).size).toBe(ids.length);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(4);
    for (const link of links) {
      expect(ids).toContain(link.getAttribute('href')!.slice(1));
    }
  });

  test('given the footnotes of two texts then one list holds their notes, without the texts, with the ids research posts have', () => {
    const { container } = render(
      <ArticleFootnotes
        texts={[
          { markdown: FOOTNOTE_MARKDOWN, footnoteNumbers: { '1': 1 } },
          { markdown: 'A claim.[^1]\n\n[^1]: Its source.', footnoteNumbers: { '1': 2 } },
        ]}
      />
    );

    expect(screen.queryByText('The credit expands.', { exact: false })).not.toBeInTheDocument();
    expect(screen.queryByText('A claim.', { exact: false })).not.toBeInTheDocument();
    const notes = screen.getAllByRole('listitem');
    expect(notes).toHaveLength(2);
    expect(notes[0]).toHaveTextContent('Includes the refundable part.');
    expect(notes[1]).toHaveTextContent('Its source.');
    expect(notes[0].parentElement).toBe(notes[1].parentElement);
    expect(elementIds(container)).toEqual(['user-content-fn-1', 'user-content-fn-2']);
  });

  test('given texts without footnotes then the list draws nothing', () => {
    const { container } = render(
      <ArticleFootnotes texts={[{ markdown: 'No notes here.', footnoteNumbers: {} }]} />
    );

    expect(container).toBeEmptyDOMElement();
  });

  test("given the page's footnote numbers then its call shows its number and a note without one is left out", () => {
    const { container } = render(
      <ArticleMarkdown
        markdown={'A claim.[^a]\n\n[^a]: The source.\n\n[^unused]: Nothing calls this.'}
        footnoteNumbers={{ a: 3 }}
      />
    );

    expect(screen.getByRole('link', { name: '3' })).toHaveAttribute('href', '#user-content-fn-3');
    expect(screen.getByText('The source.', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('Nothing calls this.', { exact: false })).not.toBeInTheDocument();
    expect(elementIds(container)).toEqual(['user-content-fnref-3', 'user-content-fn-3']);
  });

  test('given HTML and no plugin that reads it then it shows as text', () => {
    const { container } = render(<ArticleMarkdown markdown={HTML_MARKDOWN} />);

    expect(container).toHaveTextContent('The credit is <b>larger</b> now.');
    expect(container.querySelector('b')).toBeNull();
  });

  test('given a link in HTML inside a sentence and no plugin that reads it then it shows as typed, with no link', () => {
    const { container } = render(<ArticleMarkdown markdown={HTML_LINK_MARKDOWN} />);

    expect(container).toHaveTextContent(HTML_LINK_MARKDOWN);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  test('given a link to an address without a scheme then only its text shows', () => {
    render(<ArticleMarkdown markdown={SCHEMELESS_LINK_MARKDOWN} />);

    expect(screen.getByText('Open the tool')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  test('given HTML on a line of its own and no plugin that reads it then it shows as a paragraph', () => {
    render(<ArticleMarkdown markdown={HTML_BLOCK_MARKDOWN} />);

    expect(screen.getByText(HTML_BLOCK_MARKDOWN).tagName).toBe('P');
  });

  test('given a link to a script then only its text shows', () => {
    render(<ArticleMarkdown markdown={UNSAFE_LINK_MARKDOWN} />);

    expect(screen.getByText('Open the tool')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  test('given a component for a code language then it draws that block without a frame', () => {
    render(
      <ArticleMarkdown
        markdown={'```chart\n{"type":"bar"}\n```'}
        codeBlocks={{ chart: ({ data }) => <output>{data.trim()}</output> }}
      />
    );

    expect(screen.getByRole('status')).toHaveTextContent('{"type":"bar"}');
    expect(screen.queryByRole('button', { name: 'Copy to clipboard' })).not.toBeInTheDocument();
  });

  // Every object has a `constructor`, which isn't a component for a language.
  test.each(['chart', 'constructor'])(
    'given no component for the code language "%s" then the code shows in a frame with its name',
    (language) => {
      render(
        <ArticleMarkdown
          markdown={`\`\`\`${language}\nsome code\n\`\`\``}
          codeBlocks={{ household: () => <output /> }}
        />
      );

      expect(screen.getByText('some code')).toBeInTheDocument();
      expect(screen.getByText(language)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Copy to clipboard' })).toBeInTheDocument();
    }
  );
});

describe('ArticleInlineMarkdown', () => {
  test('given a link, emphasis and code then each is drawn, with no paragraph around them', () => {
    const { container } = render(
      <ArticleInlineMarkdown markdown={`${LINK_MARKDOWN} It is *new* and uses \`ctc\`.`} />
    );

    expect(screen.getByRole('link', { name: 'our research' })).toHaveAttribute(
      'href',
      RESEARCH_URL
    );
    expect(screen.getByText('new').tagName).toBe('EM');
    expect(screen.getByText('ctc').tagName).toBe('CODE');
    expect(container.querySelector('p')).toBeNull();
  });

  test.each([
    ['a heading', '# of households that gain'],
    ['a list', '1. Costs by year'],
    ['a quote', '> 50% of households gain'],
    ['a table', TABLE_MARKDOWN],
    ['HTML', 'A <b>larger</b> credit'],
    ['a picture', PICTURE_MARKDOWN],
    ['a picture with a title', `${PICTURE_MARKDOWN.slice(0, -1)} "Costs")`],
  ])('given %s then it shows as the text the author wrote', (_kind, markdown) => {
    const { container } = render(<ArticleInlineMarkdown markdown={markdown} />);

    expect(container.textContent).toBe(markdown);
    expect(container.querySelector('h1, ol, blockquote, table, b, img, a')).toBeNull();
  });

  test.each([1, 2])(
    'given a text that starts with %i byte-order marks then a picture in it shows as typed',
    (markCount) => {
      const { container } = render(
        <ArticleInlineMarkdown
          markdown={`${'\uFEFF'.repeat(markCount)}Costs: ${PICTURE_MARKDOWN} by year`}
        />
      );

      expect(container.textContent).toBe(`Costs: ${PICTURE_MARKDOWN} by year`);
    }
  );

  test('given a picture in a link then the link shows the picture as typed', () => {
    render(<ArticleInlineMarkdown markdown={`[${PICTURE_MARKDOWN}](${RESEARCH_URL})`} />);

    expect(screen.getByRole('link', { name: PICTURE_MARKDOWN })).toHaveAttribute(
      'href',
      RESEARCH_URL
    );
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  test('given a link to a script then only its text shows', () => {
    render(<ArticleInlineMarkdown markdown={UNSAFE_LINK_MARKDOWN} />);

    expect(screen.getByText('Open the tool')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

test('given repeated headings then direct links preserve numbered destinations across rerenders', () => {
  const markdown = [
    '## Economic analysis',
    '### Economic analysis',
    '## Economic analysis 2',
    '## **Economic** [analysis](/details)',
    '#### See [more *details*](/more)',
  ].join('\n');
  const { container, rerender } = render(<ArticleMarkdown markdown={markdown} />);
  const ids = [
    'economic-analysis',
    'economic-analysis-3',
    'economic-analysis-2',
    'economic-analysis-4',
    'see-more-details',
  ];
  expect(elementIds(container)).toEqual(ids);

  rerender(<ArticleMarkdown markdown={markdown} />);
  expect(elementIds(container)).toEqual(ids);
  screen.getAllByLabelText('Direct link to heading').forEach((link, index) => {
    expect(link).toHaveAttribute('href', `#${ids[index]}`);
    expect(document.getElementById(ids[index])).toBe(link.parentElement);
  });
});

describe('Raw article frames', () => {
  function frame(src: string) {
    return `<iframe width="560" height="315" src="${src}"></iframe>`;
  }

  test.each(['www.youtube.com', 'youtube-nocookie.com', 'video.youtu.be'])(
    'given a video on %s then only a click loads and focuses the player',
    async (host) => {
      const user = userEvent.setup();
      const src = `https://${host}/embed/af8Y5J_jLO0?start=10`;
      const { container } = render(
        <ArticleMarkdown markdown={frame(src)} rehypePlugins={[rehypeRaw]} />
      );

      expect(container.querySelector('iframe, [src], [href]:not(a)')).toBeNull();
      const button = screen.getByRole('button', { name: 'Play video' });
      expect(button.parentElement).toHaveStyle({ width: '560px', height: '315px' });
      expect(screen.getByText('Playing loads the video from YouTube.')).toBeInTheDocument();
      const link = screen.getByRole('link', { name: 'Watch on YouTube' });
      expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=af8Y5J_jLO0');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');

      await user.click(button);
      const player = screen.getByTitle('embedded-content');
      expect(player).toHaveAttribute('src', src);
      expect(player).toHaveFocus();
    }
  );

  test('given mixed frames on mobile then only Google content waits for a click', async () => {
    const user = userEvent.setup();
    const src = '//maps.google.com/maps/embed';
    const charts = [
      '/assets/posts/chart.html',
      'https://example.org/?x=youtube.com',
      'https://www.youtube.com.example.org',
    ];
    const markdown = [src, ...charts].map(frame).join('\n\n');
    render(
      <ArticleMarkdown markdown={markdown} displayCategory="mobile" rehypePlugins={[rehypeRaw]} />
    );

    const frames = screen.getAllByTitle('embedded-content');
    expect(frames.map((el) => el.getAttribute('src'))).toEqual(charts);
    expect(frames[0]).toHaveAttribute('scrolling', 'no');
    expect(frames[0]).toHaveStyle({ width: '100%', height: '315px' });
    const button = screen.getByRole('button', { name: 'Show content' });
    expect(button.parentElement).toHaveStyle({ width: '100%', height: '315px' });
    expect(screen.getByRole('link', { name: 'Open in a new tab' })).toHaveAttribute('href', src);
    await user.click(button);
    expect(screen.getAllByTitle('embedded-content')[0]).toHaveFocus();
  });

  test('given an invalid frame address then nothing is shown', () => {
    const { container } = render(
      <ArticleMarkdown markdown={frame('https://[')} rehypePlugins={[rehypeRaw]} />
    );
    expect(container.querySelector('iframe, button, a')).toBeNull();
  });

  function centeredVideo(displayCategory: 'mobile' | 'tablet') {
    const markdown = `<center><div>${frame('https://www.youtube.com/embed/af8Y5J_jLO0')}</div></center>`;
    return (
      <ArticleMarkdown
        markdown={markdown}
        displayCategory={displayCategory}
        rehypePlugins={[rehypeRaw]}
      />
    );
  }

  test('given an opened video then resizing keeps the same player', async () => {
    const user = userEvent.setup();
    const { rerender } = render(centeredVideo('mobile'));
    await user.click(screen.getByRole('button', { name: 'Play video' }));
    const player = screen.getByTitle('embedded-content');
    expect(player).toHaveStyle({ width: '100%' });

    rerender(centeredVideo('tablet'));

    expect(screen.getByTitle('embedded-content')).toBe(player);
    expect(player).toHaveStyle({ width: '560px' });
  });

  test('given an unopened video then resizing keeps the same placeholder', () => {
    const { rerender } = render(centeredVideo('mobile'));
    const button = screen.getByRole('button', { name: 'Play video' });
    expect(button.parentElement).toHaveStyle({ width: '100%' });

    rerender(centeredVideo('tablet'));

    expect(screen.queryByTitle('embedded-content')).toBeNull();
    expect(screen.getByRole('button', { name: 'Play video' })).toBe(button);
    expect(button.parentElement).toHaveStyle({ width: '560px' });
  });

  test('given a chart then a new width loads it again', () => {
    const chart = (displayCategory: 'mobile' | 'tablet') => (
      <ArticleMarkdown
        markdown={frame('/assets/posts/chart.html')}
        displayCategory={displayCategory}
        rehypePlugins={[rehypeRaw]}
      />
    );
    const { rerender } = render(chart('mobile'));
    const first = screen.getByTitle('embedded-content');

    rerender(chart('tablet'));

    expect(screen.getByTitle('embedded-content')).not.toBe(first);
    expect(screen.getByTitle('embedded-content')).toHaveStyle({ width: '560px' });
  });

  test('given a frame without an address then nothing is shown', () => {
    const { container } = render(
      <ArticleMarkdown markdown={frame('')} rehypePlugins={[rehypeRaw]} />
    );
    expect(container.querySelector('iframe, button, a')).toBeNull();
  });

  test('given a chart address with a space then the frame keeps its address', () => {
    const src = '/assets/posts/income chart.html';
    render(<ArticleMarkdown markdown={frame(src)} rehypePlugins={[rehypeRaw]} />);

    expect(screen.getByTitle('embedded-content')).toHaveAttribute('src', src);
  });

  test.each(['videoseries?list=PL123', 'live_stream?channel=UC123'])(
    'given a YouTube embed without a video ID then the link keeps %s',
    (path) => {
      const src = `https://www.youtube.com/embed/${path}`;
      render(<ArticleMarkdown markdown={frame(src)} rehypePlugins={[rehypeRaw]} />);

      expect(screen.getByRole('link', { name: 'Watch on YouTube' })).toHaveAttribute('href', src);
    }
  );
});
