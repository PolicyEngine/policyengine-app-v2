// @vitest-environment node
import { PublicApiUnavailableError } from "@policyengine/public-api-forwarding";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { getPostsSorted } from "@/data/posts/postTransformers";
import { websitePublicApi } from "@/lib/publicApi/forwarder";
import {
  publishedReportItems,
  readPublishedReports,
} from "@/lib/publishedReports";
import {
  listingAnswer,
  publishedReportCard,
  UK_REPORT_ID,
  US_REPORT_ID,
} from "../helpers/publishedReports";

const UK_CARD = publishedReportCard({
  id: UK_REPORT_ID,
  slug: "raising-the-personal-allowance",
  country_id: "uk",
  title: "Raising the personal allowance",
});

type ListingRequest = Parameters<typeof websitePublicApi.fetchFromServer>[0];
type ListingOptions = Parameters<typeof websitePublicApi.fetchFromServer>[1];
const countryOf = (request: ListingRequest) =>
  request.query?.get("country_id") ?? "";

/** Answers each country's read with `answers[country]`. */
function answerByCountry(
  answers: Record<
    string,
    (request: ListingRequest, options: ListingOptions) => Promise<Response>
  >,
) {
  return vi
    .spyOn(websitePublicApi, "fetchFromServer")
    .mockImplementation((request, options) =>
      answers[countryOf(request)](request, options),
    );
}

const logged = () =>
  vi.mocked(console.error).mock.calls.map((call) => call.join(" "));

describe("readPublishedReports", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("given both countries' reports then it reads each country's newest 500 once, kept 5 minutes, waiting at most 10 seconds in all", async () => {
    // Given
    const fetchFromServer = answerByCountry({
      us: async () => listingAnswer([publishedReportCard()]),
      uk: async () => listingAnswer([UK_CARD]),
    });

    // When
    const cards = await readPublishedReports();

    // Then
    expect(cards).toEqual([publishedReportCard(), UK_CARD]);
    expect(
      fetchFromServer.mock.calls.map(([request, options]) => [
        request.method,
        request.path,
        request.query?.toString(),
        options,
      ]),
    ).toEqual(
      ["us", "uk"].map((country) => [
        "GET",
        "/v2/published-reports",
        `country_id=${country}&limit=500`,
        {
          next: { revalidate: 300 },
          timeoutMilliseconds: 10_000,
          // Ends the read, the server credential's request included.
          signal: expect.any(AbortSignal),
        },
      ]),
    );
    expect(logged()).toEqual([]);
  });

  test("given a read that takes longer than 10 seconds in all then it stops, and that country adds no card", async () => {
    // Given
    vi.useFakeTimers();
    answerByCountry({
      us: (request, options) =>
        new Promise<Response>((_resolve, reject) =>
          options?.signal?.addEventListener("abort", () =>
            reject(options.signal?.reason),
          ),
        ),
      uk: async () => listingAnswer([UK_CARD]),
    });

    // When
    const reading = readPublishedReports();
    await vi.advanceTimersByTimeAsync(10_000);
    const cards = await reading;

    // Then
    expect(cards).toEqual([UK_CARD]);
    expect(logged()).toEqual([expect.stringMatching(/\bus\b.*10 seconds/)]);
  });

  test("given a card API v2 gives without its address then only that card is left out, and the log names it", async () => {
    // Given
    const unreadable = {
      ...publishedReportCard(),
      id: "c9d1e2f3-0000-4000-8000-000000000001",
      slug: undefined,
    };
    answerByCountry({
      us: async () =>
        Response.json({
          status: "ok",
          message: null,
          result: {
            items: [unreadable, publishedReportCard()],
            offset: 0,
            limit: 500,
            has_more: false,
          },
        }),
      uk: async () => listingAnswer([UK_CARD]),
    });

    // When
    const cards = await readPublishedReports();

    // Then
    expect(cards).toEqual([publishedReportCard(), UK_CARD]);
    expect(logged()).toEqual([
      expect.stringMatching(/\bus\b.*c9d1e2f3-0000-4000-8000-000000000001/),
    ]);
  });

  test("given a country with more than 500 reports then its newest 500 are kept, and the log says the rest have no card", async () => {
    // Given
    answerByCountry({
      us: async () => listingAnswer([publishedReportCard()], { hasMore: true }),
      uk: async () => listingAnswer([]),
    });

    // When
    const cards = await readPublishedReports();

    // Then
    expect(cards).toEqual([publishedReportCard()]);
    expect(logged()).toEqual([expect.stringMatching(/\bus\b.*500/)]);
  });

  test.each<[string, () => Promise<Response>, RegExp]>([
    [
      "an answer of 503",
      async () => Response.json({ status: "error" }, { status: 503 }),
      /503/,
    ],
    [
      "an answer of 422",
      async () => Response.json({ status: "error" }, { status: 422 }),
      /422/,
    ],
    [
      "API v1 not configured",
      async () => {
        throw new PublicApiUnavailableError(
          "The Public API is not configured on this deployment.",
          503,
          "not_configured",
        );
      },
      /not_configured/,
    ],
    [
      "API v1 not reached",
      async () => {
        throw new PublicApiUnavailableError(
          "The Public API could not be reached.",
          502,
          "unreachable",
        );
      },
      /unreachable/,
    ],
    [
      "a timeout",
      async () => {
        throw new PublicApiUnavailableError(
          "The Public API did not answer in time.",
          504,
          "timed_out",
        );
      },
      /timed_out/,
    ],
    [
      "a body that isn't JSON",
      async () => new Response("<html>Bad gateway</html>", { status: 200 }),
      /not .*page/,
    ],
    [
      "a body without the page's items",
      async () => Response.json({ status: "ok", message: null, result: {} }),
      /not .*page/,
    ],
  ])(
    "given %s for one country then that country adds no card, the other's are kept, and the log names the country and why",
    async (_label, failingAnswer, reason) => {
      // Given
      answerByCountry({
        us: failingAnswer,
        uk: async () => listingAnswer([UK_CARD]),
      });

      // When
      const cards = await readPublishedReports();

      // Then
      expect(cards).toEqual([UK_CARD]);
      expect(logged()).toHaveLength(1);
      expect(logged()[0]).toMatch(/\bus\b/);
      expect(logged()[0]).toMatch(reason);
    },
  );
});

describe("publishedReportItems", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("given a card then its item is an article dated when its results last changed, which opens the report's page", () => {
    // When
    const items = publishedReportItems([publishedReportCard()]);

    // Then
    expect(items).toEqual([
      {
        title: "Expanding the Child Tax Credit",
        description: "What a larger credit would cost, and who would gain.",
        date: "2026-12-18 15:04:05",
        authors: ["max-ghenis"],
        tags: ["tax", "us"],
        image: "",
        slug: "expanding-the-child-tax-credit",
        href: "/us/research/expanding-the-child-tax-credit",
        isApp: false,
        countryId: "us",
      },
    ]);
  });

  test("given a date with an offset then the item's date is the same moment in UTC", () => {
    // When
    const [item] = publishedReportItems([
      publishedReportCard({
        report_data_last_modified: "2026-12-31T21:30:00-05:00",
      }),
    ]);

    // Then
    expect(item.date).toBe("2027-01-01 02:30:00");
  });

  test("given a card that has its country among its tags then the country isn't added again", () => {
    // When
    const [item] = publishedReportItems([
      publishedReportCard({ tags: ["us", "tax"] }),
    ]);

    // Then
    expect(item.tags).toEqual(["us", "tax"]);
  });

  test("given a card with a picture then the item's picture is its address on the app's server, for its country", () => {
    // When
    const [item] = publishedReportItems([
      {
        ...UK_CARD,
        image: { media_type: "image/webp", sha256: "a".repeat(64) },
      },
    ]);

    // Then
    expect(item.image).toBe(
      `/api/policyengine/v2/published-reports/${UK_REPORT_ID}/image?country_id=uk`,
    );
    expect(item.href).toBe("/uk/research/raising-the-personal-allowance");
  });

  test("given a card whose address a research post has then it has no item, and the log names it", () => {
    // Given
    const postAddress = getPostsSorted()[0].slug;

    // When
    const items = publishedReportItems([
      publishedReportCard({ slug: postAddress }),
      UK_CARD,
    ]);

    // Then
    expect(items.map((item) => item.slug)).toEqual([UK_CARD.slug]);
    expect(logged()).toEqual([expect.stringContaining(postAddress)]);
  });

  test.each<[string, () => string]>([
    [
      "a research post's address with a date in front",
      () => `2025-01-01-${getPostsSorted()[0].slug}`,
    ],
    [
      "an address the website redirects to another page",
      () => "obbba-household-explorer",
    ],
  ])(
    "given a card at %s then it has no item, and the log names it",
    (_label, address) => {
      // When
      const items = publishedReportItems([
        publishedReportCard({ slug: address() }),
        UK_CARD,
      ]);

      // Then
      expect(items.map((item) => item.slug)).toEqual([UK_CARD.slug]);
      expect(logged()).toEqual([expect.stringContaining(address())]);
    },
  );

  test("given a UK card at an address the website redirects only under /us/ then it has an item", () => {
    // When
    const items = publishedReportItems([
      { ...UK_CARD, slug: "obbba-household-explorer" },
    ]);

    // Then
    expect(items.map((item) => item.href)).toEqual([
      "/uk/research/obbba-household-explorer",
    ]);
    expect(logged()).toEqual([]);
  });

  test("given a card without a title then it has no item, and the log names it", () => {
    // When
    const items = publishedReportItems([publishedReportCard({ title: null })]);

    // Then
    expect(items).toEqual([]);
    expect(logged()).toEqual([expect.stringContaining(US_REPORT_ID)]);
  });
});
