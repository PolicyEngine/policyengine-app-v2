import { isCalculatorCountry, VALID_COUNTRIES } from "../countries";
import type { Surface } from "./contract";

export const APPROVED_PAGES = [
  "website_home",
  "about",
  "research_index",
  "research_article",
  "published_report",
  "ai",
  "ai_agents",
  "brand",
  "citations",
  "developer_tools",
  "donate",
  "events",
  "privacy",
  "support",
  "supporters",
  "team",
  "terms",
  "users",
  "release",
  "calculator_build",
  "calculator_reforms",
  "calculator_bills",
  "calculator_household",
  "calculator_report",
] as const;

export type ApprovedPage = (typeof APPROVED_PAGES)[number];

export function isApprovedPage(value: unknown): value is ApprovedPage {
  return APPROVED_PAGES.some((page) => page === value);
}

const website = new Map<string, ApprovedPage>([
  ["", "website_home"],
  ["about", "about"],
  ["research", "research_index"],
  ["ai", "ai"],
  ["ai-agents", "ai_agents"],
  ["brand", "brand"],
  ["brand/assets", "brand"],
  ["brand/design", "brand"],
  ["brand/writing", "brand"],
  ["citations", "citations"],
  ["dev-tools", "developer_tools"],
  ["dev-tools/api-status", "developer_tools"],
  ["dev-tools/deployments", "developer_tools"],
  ["dev-tools/run-times", "developer_tools"],
  ["donate", "donate"],
  ["events", "events"],
  ["events/iariw-2026", "events"],
  ["privacy", "privacy"],
  ["support", "support"],
  ["supporters", "supporters"],
  ["team", "team"],
  ["terms", "terms"],
  ["users", "users"],
]);

export function approvedPage({
  origin,
  pathname,
  surface,
}: {
  origin: string;
  pathname: string;
  surface: Surface;
}): ApprovedPage | null {
  if (!pathname.startsWith("/")) return null;
  const [country, ...parts] = pathname.slice(1).replace(/\/$/, "").split("/");
  if (
    parts.some(
      (part) => !/^[\w.-]+$/.test(part) || part === "." || part === "..",
    )
  ) {
    return null;
  }
  const path = parts.join("/");
  if (origin === "https://www.policyengine.org") {
    if (country === "releases" && parts.length === 1 && surface === "page") {
      return "release";
    }
    if (!VALID_COUNTRIES.some((id) => id === country)) return null;
    if (parts.length === 2 && parts[0] === "research") {
      if (surface === "article") return "research_article";
      if (surface === "published_report") return "published_report";
      return null;
    }
    return surface === "page" ? (website.get(path) ?? null) : null;
  }
  if (
    origin !== "https://app.policyengine.org" ||
    surface !== "screen" ||
    !isCalculatorCountry(country)
  ) {
    return null;
  }
  if (path === "build") return "calculator_build";
  if (path === "reforms") return "calculator_reforms";
  if (path === "bills") return "calculator_bills";
  if (parts[0] === "households" && parts.length <= 2) {
    return "calculator_household";
  }
  if (parts[0] === "report") {
    if (parts[1] === "bill") {
      return parts.length === 3 ? "calculator_report" : null;
    }
    if (parts.length === 2) return "calculator_report";
  }
  return null;
}

// Whole strings, so that a bundle of approvedPage leaves the list out.
export const NOT_COUNTED = [
  {
    file: "website/src/app/[countryId]/embed/org-logos/page.tsx",
    reason: "Made for other sites to embed",
  },
  { file: "calculator-app/src/app/page.tsx", reason: "Country redirect" },
  {
    file: "calculator-app/src/app/[countryId]/(public)/research/[slug]/page.tsx",
    reason: "Published reports count on the website",
  },
  {
    file: "calculator-app/src/app/[countryId]/(picture)/chart-picture-page/[reportId]/[runId]/[chart]/page.tsx",
    reason: "Picture of a chart",
  },
  {
    file: "calculator-app/src/app/invitations/accept/page.tsx",
    reason: "Invitation",
  },
  {
    file: "calculator-app/src/app/[countryId]/(workspace)/account/page.tsx",
    reason: "Account",
  },
  {
    file: "calculator-app/src/app/[countryId]/(workspace)/account/data/page.tsx",
    reason: "Account data",
  },
  {
    file: "calculator-app/src/app/[countryId]/(workspace)/admin/invitations/page.tsx",
    reason: "Admins only",
  },
  {
    file: "calculator-app/src/app/[countryId]/(workspace)/admin/users/page.tsx",
    reason: "Admins only",
  },
  {
    file: "calculator-app/src/app/[countryId]/(workspace)/callback/page.tsx",
    reason: "Sign-in return",
  },
  {
    file: "calculator-app/src/app/[countryId]/(workspace)/invitations/accept/page.tsx",
    reason: "Invitation",
  },
  {
    file: "calculator-app/src/app/[countryId]/(workspace)/report/[userReportId]/publish/page.tsx",
    reason: "Restricted publishing screen",
  },
] as const;
