import { isApprovedPage, type ApprovedPage } from "./pages";

// PROTOCOL versions the request shape. PURPOSE versions what visitors agreed to.
export const PROTOCOL = 1;
export const PURPOSE = 1;
export const USAGE_ORIGIN = "https://www.policyengine.org";
export const USAGE_URLS = {
  script: USAGE_ORIGIN + "/usage/v1.js",
  policy: USAGE_ORIGIN + "/api/usage/policy",
  choice: USAGE_ORIGIN + "/api/usage/choice",
  events: USAGE_ORIGIN + "/api/usage/events",
} as const;
export const ALLOWED_ORIGINS = [
  USAGE_ORIGIN,
  "https://app.policyengine.org",
] as const;
export type AllowedOrigin = (typeof ALLOWED_ORIGINS)[number];

export function isAllowedOrigin(value: unknown): value is AllowedOrigin {
  return ALLOWED_ORIGINS.some((origin) => origin === value);
}

export const MAX_BODY_BYTES = 256;
export const VISIT_IDLE_SECONDS = 1800;
export const CHOICE_COOKIE = "pe_usage_choice";
export const VISITOR_COOKIE = "__Secure-pe_usage_id";
export const VISIT_COOKIE = "__Secure-pe_usage_visit";
export const SERVER_COOKIE_PATH = "/api/usage";
export const OLD_COOKIES = ["_ga", "_ga_2YHG89FY0N", "_ga_91M4529HE7"] as const;

export type UsagePolicy = {
  protocol: typeof PROTOCOL;
  purpose: number;
  enabled: boolean;
};
export type UsageEvent = {
  protocol: typeof PROTOCOL;
  event: "page_view";
  page: ApprovedPage;
};
export type ChoiceRequest = {
  protocol: typeof PROTOCOL;
  purpose: typeof PURPOSE;
  choice: "yes" | "no";
};
export type StoredChoice = {
  purpose: number;
  answer: "yes" | "no";
  lastDay: string;
};

function validPurpose(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function parsePolicy(value: unknown): UsagePolicy | null {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Reflect.ownKeys(value).sort().join() !== "enabled,protocol,purpose"
    ) {
      return null;
    }
    const { protocol, purpose, enabled } = value as Record<string, unknown>;
    return protocol === PROTOCOL &&
      validPurpose(purpose) &&
      typeof enabled === "boolean"
      ? { protocol, purpose, enabled }
      : null;
  } catch {
    return null;
  }
}

// Senders must use JSON.stringify in the field order below. Comparing the
// rebuilt request rejects even duplicate keys that JSON.parse silently drops.
function parseBody<T>(
  text: string,
  rebuild: (body: Record<string, unknown>) => T | null,
): T | null {
  if (typeof text !== "string" || text.length > MAX_BODY_BYTES) return null;
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return null;
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    const result = rebuild(body);
    return result && JSON.stringify(result) === text ? result : null;
  } catch {
    return null;
  }
}

export function parseEvent(text: string): UsageEvent | null {
  return parseBody<UsageEvent>(text, ({ page }) =>
    isApprovedPage(page)
      ? { protocol: PROTOCOL, event: "page_view", page }
      : null,
  );
}

export function parseChoiceRequest(text: string): ChoiceRequest | null {
  return parseBody<ChoiceRequest>(text, ({ choice }) =>
    choice === "yes" || choice === "no"
      ? { protocol: PROTOCOL, purpose: PURPOSE, choice }
      : null,
  );
}

function validDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(day);
}

export function formatChoice({
  purpose,
  answer,
  lastDay,
}: StoredChoice): string {
  return `${purpose}.${answer}.${lastDay}`;
}

export function parseChoice(value: string): StoredChoice | null {
  if (typeof value !== "string") return null;
  const match = /^([1-9]\d*)\.(yes|no)\.(\d{4}-\d{2}-\d{2})$/.exec(value);
  if (!match) return null;
  const [, version, answer, lastDay] = match;
  const purpose = Number(version);
  return validPurpose(purpose) &&
    (answer === "yes" || answer === "no") &&
    validDay(lastDay)
    ? { purpose, answer, lastDay }
    : null;
}

export function lastDayOf(now: Date): string {
  const end = new Date(now);
  end.setUTCMonth(now.getUTCMonth() + 7, 0);
  end.setUTCDate(Math.min(now.getUTCDate(), end.getUTCDate()));
  return end.toISOString().slice(0, 10);
}

export function readCookie(header: string, name: string): string | null {
  let result: string | null = null;
  // Only spaces and tabs surround a cookie; trim() would take more.
  const strip = (text: string) => text.replace(/^[ \t]+|[ \t]+$/g, "");
  for (const pair of header.split(";")) {
    const index = pair.indexOf("=");
    if (index < 0 || strip(pair.slice(0, index)) !== name) continue;
    if (result !== null) return null;
    result = strip(pair.slice(index + 1));
  }
  return result;
}

export function permission({
  choice,
  purpose,
  today,
  privacySignal,
}: {
  choice: StoredChoice | null;
  purpose: number;
  today: string;
  privacySignal: boolean;
}): "yes" | "no" | "ask" {
  if (privacySignal) return "no";
  if (
    !choice ||
    !validPurpose(choice.purpose) ||
    !validDay(choice.lastDay) ||
    !validDay(today) ||
    today > choice.lastDay
  ) {
    return "ask";
  }
  if (choice.answer === "no") return "no";
  return choice.answer === "yes" && choice.purpose === purpose ? "yes" : "ask";
}

export type Surface = "page" | "article" | "published_report" | "screen";

export interface PolicyEngineUsage {
  // Call once per loaded screen, never for failures, redirects or missing screens.
  ready(surface: Surface): void;
  openChoices(): void;
}
