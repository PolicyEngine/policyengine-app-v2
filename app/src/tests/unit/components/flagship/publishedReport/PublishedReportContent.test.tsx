import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { PublishedReportCardProperties } from '@/components/flagship/publishedReport/PublishedReportCard';
import { PublishedReportContent } from '@/components/flagship/publishedReport/PublishedReportContent';
import { useReportCalculationRoutes } from '@/contexts/ReportCalculationRoutesContext';
import { useReportRerun } from '@/contexts/ReportRerunContext';
import {
  useV2BudgetWindowReportId,
  useV2BudgetWindowRunId,
} from '@/contexts/V2BudgetWindowContext';
import { v2ReportQueryKeys } from '@/hooks/useV2Reports';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  markdownBlock,
  NEWEST_VERSION,
  OLDER_RUN_ID,
  OLDER_VERSION,
  outputBlock,
  PUBLISHED_REPORT_AUTHORS,
  PUBLISHED_REPORT_ID,
  PUBLISHED_REPORT_SLUG,
  PUBLISHED_REPORT_SUMMARY,
  PUBLISHED_REPORT_TITLE,
  publishedReportItem,
  publishedReportWithPastVersion,
  type PublishedReportItem,
} from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import { ARCHIVE_TEXT } from '@/tests/fixtures/hooks/useArchiveReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  chartBlock,
  householdBlock,
  householdReportAt,
  householdReportReads,
  NAMED_HOUSEHOLD,
  UNNAMED_HOUSEHOLD,
} from '@/tests/fixtures/pages/flagship/publishReportHouseholdMocks';

/** Stands for a card: its properties, and what the page gives the views inside one. */
function CardStandIn({
  cardKey,
  fullWidth,
  caption,
  baselineName,
  household,
  chart,
}: PublishedReportCardProperties) {
  const routes = useReportCalculationRoutes();
  const windowReportId = useV2BudgetWindowReportId();
  const windowRunId = useV2BudgetWindowRunId();
  const rerun = useReportRerun();
  return (
    <div
      role="figure"
      aria-label={cardKey}
      data-full-width={fullWidth}
      data-baseline={baselineName ?? ''}
      data-household={household?.name}
      data-charted={chart?.variable}
      data-routes={routes}
      data-window={`${windowReportId} ${windowRunId}`}
      data-can-rerun={rerun?.canRerun}
    >
      {caption}
    </div>
  );
}

function renderPage(overrides: Partial<PublishedReportItem> = {}) {
  return renderItem(publishedReportItem(overrides));
}

function renderItem(shown: PublishedReportItem) {
  const queryClient = testQueryClient();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <PublishedReportContent shown={shown} authors={PUBLISHED_REPORT_AUTHORS} Card={CardStandIn} />
    </QueryClientProvider>
  );
  return { ...view, queryClient };
}

/** The published report as it reads once its author archived the saved report. */
const archivedPublishedReport = (shown: PublishedReportItem): PublishedReportItem => ({
  ...shown,
  saved_report: { ...shown.saved_report, archived: true },
});

/** Whether `later` comes after `earlier` on the page. */
const follows = (earlier: Node, later: Node) =>
  Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);

/**
 * Each footnote call's number, checked against the note it leads to: the note
 * with that number's place in the page's one list.
 */
function expectCallsToMatchTheList(container: HTMLElement): string[] {
  const calls = [...container.querySelectorAll('sup a[href^="#user-content-fn-"]')];
  const listedNotes = [...container.querySelectorAll('li')].filter((item) =>
    item.querySelector('[id^="user-content-fn-"]')
  );
  for (const call of calls) {
    const note = container.querySelector(`[id="${call.getAttribute('href')!.slice(1)}"]`);
    expect(note?.closest('li')).toBe(listedNotes[Number(call.textContent) - 1]);
  }
  return listedNotes.map((note) => note.textContent ?? '');
}

/** The grid that holds a half-width card and its text. */
const rowOf = (element: HTMLElement) =>
  element.closest<HTMLElement>('[style*="grid-template-columns"]');

describe('PublishedReportContent', () => {
  test('given a published report then its heading is that of a research post', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(PUBLISHED_REPORT_TITLE);
    expect(screen.getByText(PUBLISHED_REPORT_SUMMARY)).toBeInTheDocument();
    expect(screen.getByText('December 18, 2026')).toBeInTheDocument();
    expect(screen.getByText('1 min read')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Max Ghenis' })[0]).toHaveAttribute(
      'href',
      'https://www.policyengine.org/us/research?authors=max-ghenis'
    );
  });

  test("given texts and cards then they show in the author's order", () => {
    renderPage({
      content: [
        outputBlock('poverty_impact'),
        markdownBlock('Between the two cards.'),
        outputBlock('budgetary_impact'),
      ],
    });

    const [first, second] = screen.getAllByRole('figure');
    const text = screen.getByText('Between the two cards.');
    expect(first).toHaveAccessibleName('poverty_impact');
    expect(second).toHaveAccessibleName('budgetary_impact');
    expect(first.compareDocumentPosition(text)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(text.compareDocumentPosition(second)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test("given a card that this kind of report doesn't offer then it is left out, with its text", () => {
    renderPage({
      content: [
        outputBlock('budgetary_impact'),
        outputBlock('household_inputs', { width: 'half', side_text: 'Beside an unknown card.' }),
        outputBlock('no_such_card', { caption: 'Under an unknown card.' }),
      ],
    });

    expect(screen.getAllByRole('figure')).toHaveLength(1);
    expect(screen.queryByText('Beside an unknown card.')).not.toBeInTheDocument();
    expect(screen.queryByText('Under an unknown card.')).not.toBeInTheDocument();
  });

  test('given a full-width card then it has its caption, and no text in its row', () => {
    renderPage({ content: [outputBlock('budgetary_impact', { caption: 'In billions.' })] });

    const card = screen.getByRole('figure', { name: 'budgetary_impact' });
    expect(card).toHaveAttribute('data-full-width', 'true');
    expect(card).toHaveTextContent('In billions.');
    expect(rowOf(card)).toBeNull();
  });

  test('given a half-width card then its text follows it in a row of two columns', () => {
    renderPage({
      content: [
        outputBlock('poverty_impact', {
          width: 'half',
          caption: 'Share of people.',
          side_text: 'Poverty falls most among children.',
        }),
      ],
    });

    const card = screen.getByRole('figure', { name: 'poverty_impact' });
    const text = screen.getByText('Poverty falls most among children.');
    expect(card).toHaveAttribute('data-full-width', 'false');
    expect(card).toHaveTextContent('Share of people.');
    const row = rowOf(card)!;
    expect(row).toContainElement(text);
    expect(row.children).toHaveLength(2);
    expect(row.children[0]).toContainElement(card);
    // Two columns of at least 300px, with 24px between them: 624px in all.
    expect(row.style.gridTemplateColumns).toBe(
      'repeat(auto-fit, minmax(min(100%, max(300px, calc((100% - 24px) / 2))), 1fr))'
    );
    expect(row.style.columnGap).toBe('24px');
    // Text that goes below the card is spaced by its own margins alone.
    expect(row.style.rowGap).toBe('');
  });

  test('given a footnote in each of two texts then each link opens its own text’s note', () => {
    const { container } = renderPage({
      content: [
        markdownBlock('The first claim.[^1]\n\n[^1]: The first source.'),
        outputBlock('poverty_impact', {
          width: 'half',
          side_text: 'The second claim.[^1]\n\n[^1]: The second source.',
        }),
      ],
    });

    const noteFor = (claim: string) => {
      const link = within(screen.getByText(claim, { exact: false })).getByRole('link');
      // The link leads to the end of the note, where the link back is.
      const target = container.querySelector(`[id="${link.getAttribute('href')!.slice(1)}"]`);
      return target?.closest('li');
    };
    expect(noteFor('The first claim.')).toHaveTextContent('The first source.');
    expect(noteFor('The second claim.')).toHaveTextContent('The second source.');
    const ids = [...container.querySelectorAll('[id]')].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('given a footnote 1 in each of two texts then the page numbers them 1 and 2, and lists both after its last text', () => {
    const { container } = renderPage({
      content: [
        markdownBlock('The first claim.[^1]\n\n[^1]: The first source.'),
        outputBlock('poverty_impact', {
          width: 'half',
          side_text: 'The second claim.[^1]\n\n[^1]: The second source.',
        }),
        markdownBlock('The last word.'),
      ],
    });

    const callIn = (claim: string) =>
      within(screen.getByText(claim, { exact: false })).getByRole('link');
    expect(callIn('The first claim.')).toHaveTextContent(/^1$/);
    expect(callIn('The second claim.')).toHaveTextContent(/^2$/);
    const noteOf = (call: HTMLElement) =>
      container.querySelector(`[id="${call.getAttribute('href')!.slice(1)}"]`)!.closest('li')!;
    const [firstNote, secondNote] = [
      noteOf(callIn('The first claim.')),
      noteOf(callIn('The second claim.')),
    ];
    expect(firstNote).toHaveTextContent('The first source.');
    expect(secondNote).toHaveTextContent('The second source.');
    // One list, between the last text and the details.
    expect(firstNote.parentElement).toBe(secondNote.parentElement);
    expect(follows(screen.getByText('The last word.'), firstNote)).toBe(true);
    expect(follows(secondNote, screen.getByText(/Published December 18, 2026/))).toBe(true);
  });

  test('given a note with a link to an address defined elsewhere in its text then the listed note keeps the link', () => {
    renderPage({
      content: [
        markdownBlock(
          'A claim.[^a]\n\n[^a]: See [the CBO report][cbo].\n\n[cbo]: https://www.cbo.gov/report'
        ),
      ],
    });

    expect(screen.getByRole('link', { name: 'the CBO report' })).toHaveAttribute(
      'href',
      'https://www.cbo.gov/report'
    );
  });

  test('given a footnote label typed with an escape then its call is numbered and its note listed', () => {
    const { container } = renderPage({
      content: [
        markdownBlock('The first claim.[^1]\n\n[^1]: The first source.'),
        markdownBlock('The second claim.[^a\\*b]\n\n[^a\\*b]: The second source.'),
      ],
    });

    const call = within(screen.getByText('The second claim.', { exact: false })).getByRole('link');
    expect(call).toHaveTextContent(/^2$/);
    const note = container.querySelector(`[id="${call.getAttribute('href')!.slice(1)}"]`);
    expect(note?.closest('li')).toHaveTextContent('The second source.');
  });

  test('given a note inside a quote then all of it is listed', () => {
    renderPage({
      content: [
        markdownBlock(
          'A claim.[^a]\n\n> [^a]: The first line\n> goes on.\n>\n>     The second paragraph.'
        ),
      ],
    });

    const note = screen.getByText('The first line', { exact: false }).closest('li');
    expect(note).toHaveTextContent('goes on.');
    expect(note).toHaveTextContent('The second paragraph.');
  });

  test('given a note that calls another then every link between calls and notes leads somewhere', () => {
    const { container } = renderPage({
      content: [markdownBlock('A claim.[^a]\n\n[^a]: See B.[^b]\n\n[^b]: The source of B.')],
    });

    const footnoteLinks = [...container.querySelectorAll('a[href^="#user-content-fn"]')];
    expect(footnoteLinks.length).toBeGreaterThan(0);
    for (const link of footnoteLinks) {
      expect(
        container.querySelector(`[id="${link.getAttribute('href')!.slice(1)}"]`)
      ).not.toBeNull();
    }
    expect(screen.getByText('The source of B.', { exact: false })).toBeInTheDocument();
  });

  test('given "[^2]" typed as text then it stays text when the page has a footnote 2', () => {
    renderPage({
      content: [
        markdownBlock('The first claim.[^x]\n\n[^x]: X.'),
        markdownBlock('Type [^2] as text, then claim.[^y]\n\n[^y]: Y.'),
      ],
    });

    const sentence = screen.getByText('Type [^2] as text, then claim.', { exact: false });
    expect(
      within(sentence)
        .getAllByRole('link')
        .map((link) => link.textContent)
    ).toEqual(['2']);
  });

  test("given a note defined inside a note that nothing calls then the list holds it, in its call's place", () => {
    const { container } = renderPage({
      content: [
        markdownBlock('A[^a] then B[^b]\n\n[^x]: X\n\n    [^a]: A nested in x\n\n[^b]: B top'),
      ],
    });

    const listed = expectCallsToMatchTheList(container);
    expect(listed).toHaveLength(2);
    expect(listed[0]).toContain('A nested in x');
    expect(listed[1]).toContain('B top');
  });

  test("given a call in a table cell past the heading's columns then the next call is still footnote 1", () => {
    const { container } = renderPage({
      content: [
        markdownBlock(
          '| H |\n|---|\n| x | extra[^a] |\n\nThe claim after the table.[^b]\n\n[^a]: Note A.\n\n[^b]: Note B.'
        ),
      ],
    });

    const listed = expectCallsToMatchTheList(container);
    expect(
      within(screen.getByText('The claim after the table.', { exact: false })).getByRole('link')
    ).toHaveTextContent(/^1$/);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toContain('Note B.');
  });

  test('given headings in the texts then "Contents" lists them in order', () => {
    renderPage({
      content: [
        markdownBlock('## What it costs\n\nA billion.'),
        outputBlock('poverty_impact', { width: 'half', side_text: '## Who gains\n\nChildren.' }),
        markdownBlock('## How we calculate it\n\nWith a model.'),
      ],
    });

    const contents = screen.getByText('Contents').parentElement!;
    const headings = ['What it costs', 'Who gains', 'How we calculate it'];
    const listed = headings.map((heading) => within(contents).getByText(heading));
    expect(listed[0].compareDocumentPosition(listed[1])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(listed[1].compareDocumentPosition(listed[2])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test('given HTML in a text then it shows as text', () => {
    const { container } = renderPage({
      content: [markdownBlock('Watch <iframe src="https://example.com"></iframe> this.')],
    });

    expect(container.querySelector('iframe')).not.toBeInTheDocument();
    expect(screen.getByText(/^Watch/)).toHaveTextContent(
      'Watch <iframe src="https://example.com"></iframe> this.'
    );
  });

  test('given a UK page then its tags have UK spellings, and one without a label is left out', () => {
    renderPage({ country_id: 'uk', tags: ['uk', 'org', 'no-such-tag'] });

    const tags = screen.getByText('More on').parentElement!;
    expect(within(tags).getAllByRole('link')).toHaveLength(2);
    expect(within(tags).getByRole('link', { name: 'United Kingdom' })).toHaveAttribute(
      'href',
      'https://www.policyengine.org/uk/research?locations=uk'
    );
    expect(within(tags).getByRole('link', { name: 'Organisation' })).toHaveAttribute(
      'href',
      'https://www.policyengine.org/uk/research?topics=org'
    );
  });

  test('given any report then it says what calculated it, when it was published, and links to the app', () => {
    renderPage();

    expect(screen.getByText(/policyengine\.py v\. 6\.25\.2/)).toHaveTextContent('1.653.0');
    expect(screen.getByText(/Published December 18, 2026/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open this report in PolicyEngine/ })).toHaveAttribute(
      'href',
      `https://app.policyengine.org/us/report/${PUBLISHED_REPORT_ID}?run=${NEWEST_VERSION.run_id}`
    );
  });

  test.each([
    ['neither', null, null, 'Published December 18, 2026.'],
    [
      'only policyengine.py',
      '6.25.2',
      null,
      'Calculated with policyengine.py v. 6.25.2. Published December 18, 2026.',
    ],
    [
      'only the country package',
      null,
      '1.653.0',
      'Calculated with policyengine-us 1.653.0. Published December 18, 2026.',
    ],
  ])(
    'given a version that names %s of its versions then the details say only what it names',
    (_named, policyengineVersion, countryPackageVersion, details) => {
      const shownVersion = {
        ...NEWEST_VERSION,
        policyengine_version: policyengineVersion,
        country_package_version: countryPackageVersion,
      };
      renderItem(publishedReportWithPastVersion({ version: shownVersion }));

      expect(screen.getByText(/Published December 18, 2026/)).toHaveTextContent(
        new RegExp(`^${details.replaceAll('.', '\\.')}$`)
      );
    }
  );

  test('given a past version that names no country package version then its entry is its date alone', () => {
    const unnamedVersion = { ...OLDER_VERSION, country_package_version: null };
    renderItem(publishedReportWithPastVersion({ versions: [NEWEST_VERSION, unnamedVersion] }));

    const entries = within(
      screen.getByRole('navigation', { name: 'Versions of this page' })
    ).getAllByRole('listitem');
    expect(entries.map((entry) => entry.textContent)).toEqual([
      'December 18, 2026, policyengine-us 1.653.0',
      'November 2, 2026',
    ]);
  });

  test('given an older version then its heading says so in italics, with its date and a link to the newest', () => {
    renderItem(publishedReportWithPastVersion({ version: OLDER_VERSION }));

    const notice = screen.getByText(/You’re viewing a previous version of this report/);
    expect(notice).toHaveTextContent(
      'You’re viewing a previous version of this report from November 2, 2026. View the latest version here.'
    );
    expect(notice).toHaveStyle({ fontStyle: 'italic' });
    expect(within(notice).getByRole('link', { name: 'here' })).toHaveAttribute(
      'href',
      `/us/research/${PUBLISHED_REPORT_SLUG}`
    );
    expect(follows(screen.getByText(PUBLISHED_REPORT_SUMMARY), notice)).toBe(true);
    expect(follows(notice, screen.getAllByRole('figure')[0])).toBe(true);
  });

  test('given a report its author archived then the page says so above the text', () => {
    renderItem(archivedPublishedReport(publishedReportItem()));

    const notice = screen.getByText(ARCHIVE_TEXT.PUBLIC_NOTICE);
    expect(follows(screen.getByText(PUBLISHED_REPORT_SUMMARY), notice)).toBe(true);
    expect(follows(notice, screen.getAllByRole('figure')[0])).toBe(true);
  });

  test('given an older version of a report its author archived then the archived notice comes first, then the older-version notice', () => {
    renderItem(archivedPublishedReport(publishedReportWithPastVersion({ version: OLDER_VERSION })));

    const archivedNotice = screen.getByText(ARCHIVE_TEXT.PUBLIC_NOTICE);
    const olderNotice = screen.getByText(/You’re viewing a previous version of this report/);
    expect(follows(archivedNotice, olderNotice)).toBe(true);
  });

  test('given a report that is not archived then the page says nothing about archiving', () => {
    renderItem(publishedReportWithPastVersion({ version: OLDER_VERSION }));

    expect(screen.queryByText(ARCHIVE_TEXT.PUBLIC_NOTICE)).not.toBeInTheDocument();
  });

  test('given the newest version then its heading has no such note', () => {
    renderItem(publishedReportWithPastVersion());

    expect(screen.queryByText(/a previous version of this report/)).not.toBeInTheDocument();
  });

  test('given a UK report then its heading and details write the date the UK way', () => {
    renderPage({ country_id: 'uk' });

    expect(screen.getByText('18 December 2026')).toBeInTheDocument();
    expect(screen.getByText(/Published 18 December 2026\./)).toBeInTheDocument();
    expect(screen.queryByText(/December 18, 2026/)).not.toBeInTheDocument();
  });

  test('given an older version of a UK report then its note and version links write dates the UK way', () => {
    renderItem(publishedReportWithPastVersion({ country_id: 'uk', version: OLDER_VERSION }));

    expect(screen.getByText(/You’re viewing a previous version of this report/)).toHaveTextContent(
      'You’re viewing a previous version of this report from 2 November 2026. View the latest version here.'
    );
    const versions = screen.getByRole('navigation', { name: 'Versions of this page' });
    expect(within(versions).getByRole('link', { name: /^2 November 2026/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(versions).getByRole('link', { name: /^18 December 2026/ })).toBeInTheDocument();
  });

  test('given past versions that readers may open then each has a link, as a path', () => {
    renderItem(publishedReportWithPastVersion());

    const versions = screen.getByRole('navigation', { name: 'Versions of this page' });
    expect(within(versions).getByRole('link', { name: /November 2, 2026/ })).toHaveAttribute(
      'href',
      `/us/research/${PUBLISHED_REPORT_SLUG}?run=${OLDER_RUN_ID}`
    );
    expect(within(versions).getByRole('link', { name: /December 18, 2026/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  test.each([
    ['the author keeps past versions closed', { show_past_versions: false }],
    ['there is one version', { versions: [NEWEST_VERSION] }],
  ])('given %s then no versions are listed', (_reason, overrides) => {
    renderItem(publishedReportWithPastVersion(overrides));

    expect(
      screen.queryByRole('navigation', { name: 'Versions of this page' })
    ).not.toBeInTheDocument();
  });

  test('given an economy report then its cards read it from the cache, and can start nothing', () => {
    const { queryClient } = renderPage();

    const item = publishedReportItem();
    const cached = queryClient.getQueryData(
      v2ReportQueryKeys.report('us', item.report.id, NEWEST_VERSION.run_id)
    );
    expect(cached).toEqual(item.report);
    const card = screen.getAllByRole('figure')[0];
    expect(card).toHaveAttribute('data-routes', 'v2');
    expect(card).toHaveAttribute('data-can-rerun', 'false');
    expect(card).toHaveAttribute('data-window', 'null null');
  });

  test('given a report over several years then its cards read the window at the version’s run', () => {
    renderPage({
      report: v2FinishedBudgetWindowReport(),
      content: [outputBlock('all_years')],
    });

    expect(screen.getByRole('figure', { name: 'all_years' })).toHaveAttribute(
      'data-window',
      `${V2_BUDGET_WINDOW_REPORT_ID} ${NEWEST_VERSION.run_id}`
    );
  });

  test.each([
    ['a named reform', { name: 'A smaller credit' }, 'A smaller credit'],
    ['a reform without a name', { name: null }, 'Untitled reform'],
    ['no reform of its own', null, ''],
  ])('given a report compared with %s then its cards have the name', (_case, baseline, name) => {
    const { saved_report: savedReport } = publishedReportItem();
    renderPage({ saved_report: { ...savedReport, baseline_reform: baseline } });

    expect(screen.getAllByRole('figure')[0]).toHaveAttribute('data-baseline', name);
  });

  describe("a society-wide report's households", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    test("given a society-wide report then its households' cards show and other household cards are left out", () => {
      stubPublicApiFetch({
        ...householdReportReads(NAMED_HOUSEHOLD),
        ...householdReportReads(UNNAMED_HOUSEHOLD),
      });
      renderPage({
        content: [
          householdBlock('household_result', NAMED_HOUSEHOLD),
          // Of no household, so there is nothing to draw it from.
          outputBlock('household_result'),
          outputBlock('household_earnings_chart'),
          // The policy changes are the society-wide report's own.
          householdBlock('reform_changes', NAMED_HOUSEHOLD),
          householdBlock('household_inputs', UNNAMED_HOUSEHOLD),
          chartBlock(UNNAMED_HOUSEHOLD, 'snap'),
        ],
      });

      expect(
        screen
          .getAllByRole('figure')
          .map((card) => [
            card.getAttribute('aria-label'),
            card.getAttribute('data-household'),
            card.getAttribute('data-charted'),
          ])
      ).toEqual([
        ['household_result', 'Rivera family', null],
        ['household_inputs', 'Household 2', null],
        ['household_earnings_chart', 'Household 2', 'snap'],
      ]);
    });

    test('given a household calculated on other versions then the details name them', async () => {
      const sameVersions = householdReportAt(NAMED_HOUSEHOLD);
      stubPublicApiFetch({
        ...householdReportReads(UNNAMED_HOUSEHOLD),
        [`/v2/reports/${NAMED_HOUSEHOLD.reportId}`]: () =>
          jsonResponse(
            v2ItemEnvelope({
              ...sameVersions,
              run: {
                ...sameVersions.run!,
                country_package_version: NEWEST_VERSION.country_package_version!,
                policyengine_version: NEWEST_VERSION.policyengine_version!,
              },
            })
          ),
      });
      renderPage({
        content: [
          householdBlock('household_result', NAMED_HOUSEHOLD),
          householdBlock('household_result', UNNAMED_HOUSEHOLD),
          householdBlock('household_inputs', UNNAMED_HOUSEHOLD),
        ],
      });

      expect(
        await screen.findByText(
          /Household 2 was calculated with policyengine\.py v\. 9\.4\.0 and policyengine-us 1\.700\.0\./
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(/Rivera family was calculated/)).not.toBeInTheDocument();
    });
  });
});
