import type { ReactElement } from 'react';
import { PublicApiUnavailableError } from '@policyengine/public-api-forwarding';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { ArticleAuthor } from '@/components/article/ArticleLayout';
import type { PublishedReportCardProperties } from '@/components/flagship/publishedReport/PublishedReportCard';
import {
  v2EconomyReport,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  OLDER_RUN_ID,
  OLDER_SLUG,
  OLDER_VERSION,
  outputBlock,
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
import PublishedReportError from '../../../../../calculator-app/src/app/[countryId]/(public)/research/[slug]/error';
import PublishedReportNotFound from '../../../../../calculator-app/src/app/[countryId]/(public)/research/[slug]/not-found';
import PublishedReportPage, {
  generateMetadata,
} from '../../../../../calculator-app/src/app/[countryId]/(public)/research/[slug]/page';

const mocks = vi.hoisted(() => ({
  fetchFromServer: vi.fn<(request: ServerRequest) => Promise<Response>>(),
  refresh: vi.fn(),
}));

vi.mock('../../../../../calculator-app/src/app/api/calculatorPublicApi', () => ({
  calculatorPublicApi: { fetchFromServer: mocks.fetchFromServer },
}));

// As in Next.js, both stop the page by throwing.
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found');
  },
  redirect: (path: string) => {
    throw new Error(`redirect to ${path}`);
  },
  useRouter: () => ({ refresh: mocks.refresh }),
  useParams: () => ({ countryId: 'uk', slug: 'no-such-report' }),
}));

// The cards, tested on their own (PublishedReportCard.test.tsx): a stand-in names the one shown.
vi.mock(
  '../../../../../calculator-app/src/app/[countryId]/(public)/research/[slug]/PublishedReportCards',
  () => ({
    LazyPublishedReportCard: ({ cardKey, version }: PublishedReportCardProperties) => (
      <div role="figure" aria-label={cardKey}>
        {version.run_id}
      </div>
    ),
  })
);

interface ServerRequest {
  path: string;
  query?: URLSearchParams;
}

const READ_PATH = `/v2/published-reports/${PUBLISHED_REPORT_ID}`;
const cardPage = (items: unknown[]) => ({
  status: 'ok',
  message: null,
  result: { items, offset: 0, limit: 20, has_more: false },
});

/** API v2 with one published report, which also keeps its older address. */
function answerWith(published: PublishedReportItem) {
  mocks.fetchFromServer.mockImplementation(async ({ path, query }: ServerRequest) => {
    if (path === '/v2/published-reports') {
      const known = [published.slug, OLDER_SLUG].includes(query?.get('slug') ?? '');
      return Response.json(cardPage(known ? [{ id: published.id, slug: published.slug }] : []));
    }
    const runId = query?.get('run_id');
    const version = published.versions.find((listed) => listed.run_id === runId);
    if (path !== READ_PATH || (runId && !version)) {
      return Response.json(v2ErrorBody('Not found'), { status: 404 });
    }
    return Response.json(v2ItemEnvelope(version ? { ...published, version } : published));
  });
}

const propertiesFor = (
  run?: string,
  { countryId = 'us', slug = PUBLISHED_REPORT_SLUG }: { countryId?: string; slug?: string } = {}
) => ({
  params: Promise.resolve({ countryId, slug }),
  searchParams: Promise.resolve(run ? { run } : {}),
});

async function renderPage(...address: Parameters<typeof propertiesFor>) {
  const page = await PublishedReportPage(propertiesFor(...address));
  return render(<QueryClientProvider client={testQueryClient()}>{page}</QueryClientProvider>);
}

/** Each request the page sent: its path and query. */
const requestsSent = () =>
  mocks.fetchFromServer.mock.calls.map(([{ path, query }]) => `${path}?${query ?? ''}`);

const cardsShown = () =>
  screen.getAllByRole('figure').map((card) => card.getAttribute('aria-label'));

describe('PublishedReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test.each([
    ['an economy report', v2EconomyReport(), ['budgetary_impact', 'reform_changes']],
    [
      'a report over several years',
      v2FinishedBudgetWindowReport(),
      ['all_years', 'reform_changes'],
    ],
    ['a household report', householdReportItem(), ['household_result', 'reform_changes']],
  ])(
    "given %s then its page has the author's cards in their order",
    async (_kind, report, cards) => {
      answerWith(
        publishedReportItem({ report, content: cards.map((cardKey) => outputBlock(cardKey)) })
      );

      await renderPage();

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(PUBLISHED_REPORT_TITLE);
      expect(cardsShown()).toEqual(cards);
      expect(requestsSent()).toEqual([
        `/v2/published-reports?country_id=us&slug=${PUBLISHED_REPORT_SLUG}`,
        `${READ_PATH}?country_id=us`,
      ]);
    }
  );

  test('given a report its author archived then the public page says so', async () => {
    const shown = publishedReportItem();
    answerWith({ ...shown, saved_report: { ...shown.saved_report, archived: true } });

    await renderPage();

    expect(screen.getByText(ARCHIVE_TEXT.PUBLIC_NOTICE)).toBeInTheDocument();
    expect(cardsShown()).toEqual(['budgetary_impact', 'poverty_impact']);
  });

  test("given a card the page doesn't offer then it is left out and the others show", async () => {
    answerWith(
      publishedReportItem({ content: [outputBlock('no_such_card'), outputBlock('poverty_impact')] })
    );

    await renderPage();

    expect(cardsShown()).toEqual(['poverty_impact']);
  });

  test('given the authors then each has a name, title and picture, and no email address', async () => {
    answerWith(publishedReportItem());

    const { container } = await renderPage();
    const page: ReactElement<{ authors: ArticleAuthor[] }> | null =
      await PublishedReportPage(propertiesFor());

    // 'no-such-author', the second of the page's authors, isn't in authors.json.
    expect(page?.props.authors).toEqual([
      {
        id: 'max-ghenis',
        name: 'Max Ghenis',
        title: "PolicyEngine's Co-founder and CEO",
        headshot: 'https://www.policyengine.org/assets/authors/max-ghenis.webp',
      },
    ]);
    expect(container.innerHTML).not.toContain('@policyengine.org');
  });

  test('given ?run= naming an older version then the page shows that version', async () => {
    answerWith(publishedReportWithPastVersion());

    await renderPage(OLDER_RUN_ID);

    expect(screen.getAllByRole('figure')[0]).toHaveTextContent(OLDER_RUN_ID);
    expect(
      screen.getByText(new RegExp(`v\\. ${OLDER_VERSION.policyengine_version}`))
    ).toBeInTheDocument();
    expect(requestsSent()).toContain(`${READ_PATH}?country_id=us&run_id=${OLDER_RUN_ID}`);
  });

  test("given ?run= naming no version a reader may open then it goes to the page's own address", async () => {
    answerWith(publishedReportItem());

    await expect(renderPage(OLDER_RUN_ID)).rejects.toThrow(
      `redirect to /us/research/${PUBLISHED_REPORT_SLUG}`
    );
    await expect(renderPage(OLDER_RUN_ID)).rejects.not.toThrow('?run=');
  });

  test('given an address that no page has then it is not found', async () => {
    answerWith(publishedReportItem());

    await expect(renderPage(undefined, { slug: 'no-such-report' })).rejects.toThrow('not found');
  });

  test.each([
    ['a slug API v2 would refuse', { slug: 'Not_a_slug' }],
    ['another country', { countryId: 'ng' }],
  ])('given %s then it is not found, and API v2 is not asked', async (_case, address) => {
    answerWith(publishedReportItem());

    await expect(renderPage(undefined, address)).rejects.toThrow('not found');
    expect(mocks.fetchFromServer).not.toHaveBeenCalled();
  });

  test.each([
    ['without a run', undefined, `redirect to /us/research/${PUBLISHED_REPORT_SLUG}`],
    [
      'with a run',
      OLDER_RUN_ID,
      `redirect to /us/research/${PUBLISHED_REPORT_SLUG}?run=${OLDER_RUN_ID}`,
    ],
  ])('given an older address %s then it goes to the current one', async (_case, run, redirect) => {
    answerWith(publishedReportWithPastVersion());

    await expect(renderPage(run, { slug: OLDER_SLUG })).rejects.toEqual(new Error(redirect));
  });

  test('given a page taken down between the two reads then it is not found', async () => {
    mocks.fetchFromServer.mockImplementation(async ({ path }: ServerRequest) =>
      path === '/v2/published-reports'
        ? Response.json(cardPage([{ id: PUBLISHED_REPORT_ID, slug: PUBLISHED_REPORT_SLUG }]))
        : Response.json(v2ErrorBody('Not found'), { status: 404 })
    );

    await expect(renderPage()).rejects.toThrow('not found');
  });

  test.each([
    [
      "doesn't answer",
      () => Promise.reject(new PublicApiUnavailableError('timed out', 504, 'timed_out')),
    ],
    ['answers with an error', async () => Response.json(v2ErrorBody('Failed'), { status: 500 })],
  ])('given API v1 %s then the page fails, for error.tsx to show', async (_case, answer) => {
    mocks.fetchFromServer.mockImplementation(answer);

    const failure = await renderPage().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).not.toMatch(/^(not found|redirect)/);
  });
});

describe('generateMetadata', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('given a page then its title, summary and one address are for search engines and sharing cards', async () => {
    answerWith(publishedReportWithPastVersion());
    const address = `https://www.policyengine.org/us/research/${PUBLISHED_REPORT_SLUG}`;

    const metadata = await generateMetadata(propertiesFor(OLDER_RUN_ID));

    expect(metadata).toMatchObject({
      title: PUBLISHED_REPORT_TITLE,
      description: PUBLISHED_REPORT_SUMMARY,
      alternates: { canonical: address },
      openGraph: {
        title: PUBLISHED_REPORT_TITLE,
        description: PUBLISHED_REPORT_SUMMARY,
        type: 'article',
        url: address,
      },
    });
  });
});

describe('the pages shown in place of a published report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("given an address without a report then the page links to the country's research", () => {
    render(<PublishedReportNotFound />);

    expect(screen.getByRole('heading')).toHaveTextContent('This report isn’t published');
    expect(screen.getByRole('link', { name: 'Go to our research' })).toHaveAttribute(
      'href',
      'https://www.policyengine.org/uk/research'
    );
  });

  test('given a report that can’t be read then "Try again" reads the page again', async () => {
    const reset = vi.fn();
    render(<PublishedReportError error={new Error('timed out')} reset={reset} />);

    expect(screen.getByRole('heading')).toHaveTextContent('This report can’t be shown right now');
    expect(screen.queryByText(/timed out/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
  });
});
