// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, test } from "vitest";

import middleware from "@/middleware";

const WEBSITE = "https://www.policyengine.org";

const US_RETIRED_REPORT_PAGE = `${WEBSITE}/us/retired-report`;
const UK_RETIRED_REPORT_PAGE = `${WEBSITE}/uk/retired-report`;

describe("middleware", () => {
  test.each([
    ["/us/household", US_RETIRED_REPORT_PAGE],
    ["/us/household?reform=44066&household=39725", US_RETIRED_REPORT_PAGE],
    ["/us/policy", US_RETIRED_REPORT_PAGE],
    ["/us/policy?reform=46315&region=enhanced_us", US_RETIRED_REPORT_PAGE],
    ["/uk/household", UK_RETIRED_REPORT_PAGE],
    ["/uk/household?basic_rate=16", UK_RETIRED_REPORT_PAGE],
    ["/uk/policy", UK_RETIRED_REPORT_PAGE],
    ["/uk/policy?reform=93107", UK_RETIRED_REPORT_PAGE],
  ])(
    "given the old app's link %s then it redirects temporarily to that country's retired report page",
    (link, retiredReportPage) => {
      const response = middleware(new NextRequest(`${WEBSITE}${link}`));

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(retiredReportPage);
    },
  );

  test.each(["/us/research", "/us/retired-report"])(
    "given the current page %s then it lets the request through",
    (page) => {
      const response = middleware(new NextRequest(`${WEBSITE}${page}`));

      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-next")).toBe("1");
    },
  );
});
