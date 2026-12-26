// @vitest-environment node
import { describe, expect, test } from "vitest";

import { appZoneRoutes } from "@/data/appZoneRoutes";
import { OTHER_DASHBOARD_HOSTS } from "@/lib/dashboardApi/cors";
import { dashboardNameOf } from "@/lib/dashboardApi/dashboardName";

// The names API v1 accepts (DASHBOARD_NAME_PATTERN in policyengine-api's
// request_caller.py).
const ACCEPTED_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LONGEST_ACCEPTED_NAME = 63;

function requestFrom(page: { referer?: string; origin?: string }): Request {
  return new Request("https://www.policyengine.org/api/household/calculate", {
    method: "POST",
    headers: page,
  });
}

describe("dashboardNameOf", () => {
  test.each([
    [
      "a dashboard's page",
      "https://www.policyengine.org/us/south-carolina-2026-tax-changes",
      "south-carolina-2026-tax-changes",
    ],
    [
      "a page below a dashboard's path, with a query",
      "https://www.policyengine.org/us/obbba-households/explore/?income=50000",
      "obbba-households",
    ],
    [
      "a dashboard with no country in its path",
      "https://www.policyengine.org/ai-beliefs",
      "ai-beliefs",
    ],
    [
      "a dashboard two levels below its country",
      "https://www.policyengine.org/uk/budgets/scottish-2027-28",
      "scottish-2027-28",
    ],
    [
      "a dashboard served under any country",
      "https://www.policyengine.org/uk/bill-tracker",
      "bill-tracker",
    ],
    [
      "the model pages, which next.config.ts serves",
      "https://www.policyengine.org/us/model/rules",
      "model",
    ],
  ])("given %s on the website then it names it", (_label, referer, name) => {
    // When
    const dashboardName = dashboardNameOf(
      requestFrom({ referer, origin: "https://www.policyengine.org" }),
    );

    // Then
    expect(dashboardName).toBe(name);
  });

  test.each([
    ["https://wptra.vercel.app", "working-parents-tax-relief-act"],
    [
      "https://ri-ctc-calculator-policy-engine.vercel.app",
      "rhode-island-ctc-calculator",
    ],
    [
      "https://nc-governor-tax-proposals.vercel.app",
      "nc-stein-2027-tax-proposals",
    ],
    [
      "https://policyengine--state-legislative-tracker.modal.run",
      "bill-tracker",
    ],
  ])(
    "given a page on the dashboard's own host %s then it names the dashboard",
    (origin, name) => {
      // Then
      // A browser sends another origin only the page's origin.
      expect(
        dashboardNameOf(requestFrom({ referer: `${origin}/`, origin })),
      ).toBe(name);
      expect(dashboardNameOf(requestFrom({ origin }))).toBe(name);
    },
  );

  test.each([
    ["no page address", {}],
    ["only the website's origin", { origin: "https://www.policyengine.org" }],
    [
      "a website page that is no dashboard",
      { referer: "https://www.policyengine.org/us/research" },
    ],
    [
      "a path that only starts like a dashboard's",
      { referer: "https://www.policyengine.org/us/watca-notes" },
    ],
    [
      "a dashboard in local development",
      { referer: "http://localhost:3000/us/keep-your-pay-act" },
    ],
    [
      "a dashboard's preview",
      {
        referer:
          "https://keep-your-pay-act-git-fix-policy-engine.vercel.app/us/keep-your-pay-act",
      },
    ],
    [
      "another site with a dashboard's path",
      { referer: "https://other-site.example.test/us/keep-your-pay-act" },
    ],
    ["an address that can't be read", { referer: "not an address" }],
  ])("given %s then it names no dashboard", (_label, page) => {
    // Then
    expect(dashboardNameOf(requestFrom(page))).toBeUndefined();
  });

  test("given every listed dashboard then its page has that dashboard's name, which API v1 accepts", () => {
    // Given
    const namesByPage = new Map([
      ...appZoneRoutes.map((route): [string, string | undefined] => [
        `https://www.policyengine.org${route.source.replace(":countryId", "us")}`,
        route.source.split("/").at(-1),
      ]),
      ...[...OTHER_DASHBOARD_HOSTS].map(
        ([host, name]): [string, string | undefined] => [
          `https://${host}/`,
          name,
        ],
      ),
    ]);

    // Then
    expect(namesByPage.size).toBeGreaterThan(60);
    for (const [referer, name] of namesByPage) {
      expect(dashboardNameOf(requestFrom({ referer })), referer).toBe(name);
      expect(name).toMatch(ACCEPTED_NAME);
      expect(name?.length).toBeLessThanOrEqual(LONGEST_ACCEPTED_NAME);
    }
  });
});
