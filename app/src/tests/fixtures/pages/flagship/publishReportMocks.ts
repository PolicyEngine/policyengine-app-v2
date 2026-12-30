import type { components } from '@/api/publicApi/schema';
import type { V2ReportItem } from '@/api/v2Reports';
import type { ArticleAuthor } from '@/components/article/ArticleLayout';
import {
  jsonResponse,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { reportHouseholdRoutes } from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import {
  ASSOCIATION_IDS,
  meItemOfType,
  noContentResponse,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import { outputBlock } from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import type { SharedReportItem, UserReportItem, UserType } from '@/types/v2User';

/**
 * Fixtures for the page where an author publishes their report, and for the
 * button that opens it: API v2's routes for a saved report's public page, which
 * keep what is sent to them.
 */

type Schemas = components['schemas'];
type PublicationItem = Schemas['PublicationItem'];

/** The user-report association, which the page's address names. */
export const OWN_REPORT_ID = ASSOCIATION_IDS.REPORT;
export const PUBLICATION_PATH = `/v2/user-reports/${OWN_REPORT_ID}/publication`;
export const VERSIONS_PATH = `${PUBLICATION_PATH}/versions`;
export const USER_REPORT_PATH = `/v2/user-reports/${OWN_REPORT_ID}`;
export const SHARED_REPORT_PATH = `/v2/shared-reports/${OWN_REPORT_ID}`;
export const REPORT_PATH = `/v2/reports/${V2_ECONOMY_REPORT_ID}`;

export const REPORT_TITLE = 'Expanding the Child Tax Credit';
/** REPORT_TITLE's words, as the address has them. */
export const REPORT_ADDRESS = 'expanding-the-child-tax-credit';
/** An address that a research post has. */
export const POST_ADDRESS = 'a-research-post';

export const AUTHORS: ArticleAuthor[] = [
  { id: 'max-ghenis', name: 'Max Ghenis', title: 'CEO' },
  { id: 'nikhil-woodruff', name: 'Nikhil Woodruff', title: 'CTO' },
];
/** The authors as the form offers them. */
export const AUTHOR_LABELS = { MAX: 'Ghenis, Max', NIKHIL: 'Woodruff, Nikhil' } as const;

/** Every card of a US economy report, in its standard order. */
export const ECONOMY_CARD_KEYS = [
  'reform_changes',
  'headline_numbers',
  'budgetary_impact',
  'income_change_by_decile',
  'winners_and_losers',
  'poverty_impact',
  'inequality_impact',
];

/** The session's own row of an economy report it can publish. */
export const ownReportItem = (overrides: Partial<UserReportItem> = {}): UserReportItem =>
  reportItem({
    report_id: V2_ECONOMY_REPORT_ID,
    current_run_id: V2_REPORT_RUN_ID,
    legacy_report_id: null,
    name: REPORT_TITLE,
    ...overrides,
  });

export const publicationItem = (overrides: Partial<PublicationItem> = {}): PublicationItem => ({
  user_report_id: OWN_REPORT_ID,
  slug: REPORT_ADDRESS,
  country_id: 'us',
  summary: 'What a larger credit costs.',
  author_ids: ['max-ghenis'],
  tags: [],
  content: ECONOMY_CARD_KEYS.map((key) => outputBlock(key)),
  show_past_versions: false,
  versions: [
    {
      run_id: V2_REPORT_RUN_ID,
      country_package_version: '1.420.0',
      policyengine_version: '4.18.11',
      published_at: '2026-12-18T15:00:00Z',
    },
  ],
  published_at: '2026-12-18T15:00:00Z',
  updated_at: '2026-12-18T15:00:00Z',
  image: null,
  image_credit: null,
  hide_header_image: false,
  ...overrides,
});

/** The economy report at a later run than the published one. */
export const newerReport = () =>
  v2EconomyReport({ run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID }) });

/** A request a test may look into: its method and path, and the body it sent. */
export interface SentRequest {
  request: string;
  body: unknown;
}

interface AuthorsApiOptions {
  userType?: UserType;
  /** The session's own row; null when someone else owns the report. */
  ownReport?: UserReportItem | null;
  /** What the shared read adds to the row. */
  shared?: Partial<SharedReportItem>;
  /** The public page; null when the report isn't published. */
  publication?: PublicationItem | null;
  /** The report at each of its runs: the first is given for a run that isn't here. */
  reports?: V2ReportItem[];
  /** Answers in place of the page's own, by method and path: "POST /v2/…". */
  answers?: Record<string, () => Response | Promise<Response>>;
  /** Other paths. */
  handlers?: Record<string, RouteHandler>;
}

/**
 * Stubs API v2 as an author's session meets it. The row and the public page
 * change as the requests ask, and every request that changes something is kept
 * in `sent`, in order.
 */
export function stubAuthorsApi({
  userType = 'author',
  ownReport = ownReportItem(),
  shared = {},
  publication = null,
  reports = [v2EconomyReport()],
  answers = {},
  handlers = {},
}: AuthorsApiOptions = {}) {
  const sent: SentRequest[] = [];
  const stored = { ownReport, publication };

  const answerOr =
    (
      answer: (request: string, body: Record<string, unknown>, url: URL) => Response
    ): RouteHandler =>
    async (url, request) => {
      const name = `${request.method} ${publicApiPathOf(url)}`;
      const text = request.method === 'GET' ? '' : await request.text();
      const body = text ? JSON.parse(text) : undefined;
      if (request.method !== 'GET') {
        sent.push({ request: name, body });
      }
      return answers[name]?.() ?? answer(request.method, body, url);
    };
  const notFound = () => jsonResponse(v2ErrorBody('Not found'), 404);
  const item = (value: unknown, code = 200) => jsonResponse(v2ItemEnvelope(value), code);
  const versionOf = (runId: unknown) => ({
    ...publicationItem().versions[0],
    run_id: String(runId),
  });

  const fetchStub = stubPublicApiFetch({
    '/v2/me': () => item(meItemOfType(userType)),
    [USER_REPORT_PATH]: answerOr((method, body) => {
      if (!stored.ownReport) {
        return notFound();
      }
      if (method === 'PATCH') {
        stored.ownReport = { ...stored.ownReport, ...body };
      }
      return item(stored.ownReport);
    }),
    [SHARED_REPORT_PATH]: () => {
      const row = stored.ownReport ?? ownReportItem();
      return item(
        sharedReportItem({
          report_id: row.report_id,
          current_run_id: row.current_run_id,
          legacy_report_id: row.legacy_report_id,
          name: row.name,
          source_note: null,
          ...shared,
        })
      );
    },
    [PUBLICATION_PATH]: answerOr((method, body) => {
      if (method === 'POST') {
        const { run_id: runId, ...page } = body;
        stored.publication = publicationItem({ ...page, versions: [versionOf(runId)] });
        return item(stored.publication, 201);
      }
      if (!stored.publication) {
        return notFound();
      }
      if (method === 'DELETE') {
        stored.publication = null;
        return noContentResponse();
      }
      if (method === 'PATCH') {
        stored.publication = { ...stored.publication, ...body };
      }
      return item(stored.publication);
    }),
    [VERSIONS_PATH]: answerOr((_method, body) => {
      const { run_id: runId, ...page } = body;
      stored.publication = {
        ...stored.publication!,
        ...page,
        versions: [versionOf(runId), ...stored.publication!.versions],
      };
      return item(stored.publication, 201);
    }),
    // No household is on the report, unless `handlers` says otherwise.
    ...reportHouseholdRoutes({ userReportId: OWN_REPORT_ID }),
    ...Object.fromEntries(
      reports.map((report) => [
        `/v2/reports/${report.id}`,
        (url: URL) =>
          item(reports.find(({ run }) => run?.id === url.searchParams.get('run_id')) ?? reports[0]),
      ])
    ),
    ...handlers,
  });
  return { fetchStub, sent, stored };
}
