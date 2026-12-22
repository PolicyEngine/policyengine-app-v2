import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { PublishedReportCardProperties } from '@/components/flagship/publishedReport/PublishedReportCard';
import { v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  PUBLISHED_REPORT_ID,
  PUBLISHED_REPORT_SLUG,
  PUBLISHED_REPORT_SUMMARY,
  PUBLISHED_REPORT_TITLE,
  publishedReportItem,
  type PublishedReportItem,
} from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import PublishedReportPage, {
  generateMetadata,
} from '../../../../../calculator-app/src/app/[countryId]/(public)/research/[slug]/page';

const mocks = vi.hoisted(() => ({
  fetchFromServer: vi.fn<(request: { path: string }) => Promise<Response>>(),
}));

vi.mock('../../../../../calculator-app/src/app/api/calculatorPublicApi', () => ({
  calculatorPublicApi: { fetchFromServer: mocks.fetchFromServer },
}));

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found');
  },
  redirect: (path: string) => {
    throw new Error(`redirect to ${path}`);
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock(
  '../../../../../calculator-app/src/app/[countryId]/(public)/research/[slug]/PublishedReportCards',
  () => ({
    LazyPublishedReportCard: ({ cardKey }: PublishedReportCardProperties) => (
      <div role="figure" aria-label={cardKey} />
    ),
  })
);

/** The picture's address on the app's server, which policyengine.org passes on to it. */
const PICTURE_PATH = `/api/policyengine/v2/published-reports/${PUBLISHED_REPORT_ID}/image?country_id=us`;
const PICTURE = { media_type: 'image/png' as const, sha256: 'a'.repeat(64) };

/** API v2 with one published report. */
function answerWith(published: PublishedReportItem) {
  mocks.fetchFromServer.mockImplementation(async ({ path }) =>
    Response.json(
      path === '/v2/published-reports'
        ? {
            status: 'ok',
            message: null,
            result: {
              items: [{ id: published.id, slug: published.slug }],
              offset: 0,
              limit: 20,
              has_more: false,
            },
          }
        : v2ItemEnvelope(published)
    )
  );
}

const properties = () => ({
  params: Promise.resolve({ countryId: 'us', slug: PUBLISHED_REPORT_SLUG }),
  searchParams: Promise.resolve({}),
});

async function renderPage() {
  const page = await PublishedReportPage(properties());
  return render(<QueryClientProvider client={testQueryClient()}>{page}</QueryClientProvider>);
}

describe("a published report's picture", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("given a page with a picture then its og:image, which link previews show, is the picture's address on policyengine.org", async () => {
    answerWith(publishedReportItem({ image: PICTURE }));

    const metadata = await generateMetadata(properties());

    expect(metadata.openGraph?.images).toEqual([`https://www.policyengine.org${PICTURE_PATH}`]);
  });

  test('given a page without a picture then it names no og:image', async () => {
    answerWith(publishedReportItem({ image: null }));

    const metadata = await generateMetadata(properties());

    expect(metadata.openGraph?.images).toBeUndefined();
  });

  test('given a page with a picture then it shows below the summary, from the same host', async () => {
    answerWith(publishedReportItem({ image: PICTURE }));

    await renderPage();

    const picture = screen.getByRole('img', { name: PUBLISHED_REPORT_TITLE });
    expect(picture).toHaveAttribute('src', PICTURE_PATH);
    const summary = screen.getByText(PUBLISHED_REPORT_SUMMARY);
    expect(
      summary.compareDocumentPosition(picture) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test('given a page whose author hides its picture at the top then none shows there, and its og:image still names it', async () => {
    // Until the app's API types have E9 · 2a's field, the record is widened to hold it.
    const hiddenAtTop: PublishedReportItem & { hide_header_image: boolean } = {
      ...publishedReportItem({ image: PICTURE }),
      hide_header_image: true,
    };
    answerWith(hiddenAtTop);

    await renderPage();
    const metadata = await generateMetadata(properties());

    expect(screen.queryByRole('img', { name: PUBLISHED_REPORT_TITLE })).not.toBeInTheDocument();
    expect(metadata.openGraph?.images).toEqual([`https://www.policyengine.org${PICTURE_PATH}`]);
  });

  test('given a page without a picture then none shows', async () => {
    answerWith(publishedReportItem({ image: null }));

    await renderPage();

    expect(screen.queryByRole('img', { name: PUBLISHED_REPORT_TITLE })).not.toBeInTheDocument();
  });
});
