/**
 * What the daily page check looks for, how it judges a page, and its report.
 * Nothing here needs a browser; visit.mjs opens the pages.
 */

/** Counting and advertising services. Each host stands for its subdomains too. */
export const SERVICES = {
  "Google Analytics": ["google-analytics.com", "analytics.google.com"],
  "Google Tag Manager": ["googletagmanager.com"],
  "Google Ads and DoubleClick": [
    "doubleclick.net",
    "googleadservices.com",
    "googletagservices.com",
    "adservice.google.com",
    "2mdn.net",
  ],
  "Google syndication": ["googlesyndication.com"],
  "Vercel analytics": [
    "va.vercel-scripts.com",
    "vercel-insights.com",
    "vercel-analytics.com",
  ],
  PostHog: ["posthog.com"],
  Plausible: ["plausible.io"],
  Umami: ["umami.is", "umami.dev"],
  Matomo: ["matomo.cloud", "matomo.org"],
  Fathom: ["usefathom.com"],
  Mixpanel: ["mixpanel.com", "mxpnl.com"],
  Amplitude: ["amplitude.com"],
  Segment: ["segment.com", "segment.io"],
  Clarity: ["clarity.ms"],
  Hotjar: ["hotjar.com", "hotjar.io"],
  "Meta Pixel": ["connect.facebook.net"],
  "Cloudflare Web Analytics": ["cloudflareinsights.com"],
  "Streamlit usage statistics": ["data.streamlit.io", "webhooks.fivetran.com"],
};

export const SERVICE_HOSTS = Object.values(SERVICES).flat();

const isHostOrBelow = (hostname, host) =>
  hostname === host || hostname.endsWith(`.${host}`);

const isOurs = (hostname) => isHostOrBelow(hostname, "policyengine.org");
const isFacebook = (hostname) => isHostOrBelow(hostname, "facebook.com");

/** google.com, google.co.uk, google.de and the hosts below them. */
const isGoogle = (hostname) =>
  /(^|\.)google\.(com|[a-z]{2}|com?\.[a-z]{2})$/.test(hostname);

/** Services recognised by a path, on any host or only `on` some. */
const SERVICE_PATHS = [
  // `anywhere`: also below another path, such as a tool's.
  { service: "Vercel analytics", path: "/_vercel/insights", anywhere: true },
  {
    service: "Vercel speed insights",
    path: "/_vercel/speed-insights",
    anywhere: true,
  },
  { service: "Matomo", path: "/matomo.js", anywhere: true },
  { service: "Matomo", path: "/matomo.php", anywhere: true },
  { service: "Cloudflare Web Analytics", path: "/cdn-cgi/rum" },
  { service: "Google Ads and DoubleClick", path: "/pagead", on: isGoogle },
  { service: "Google Ads and DoubleClick", path: "/ads", on: isGoogle },
  { service: "Google Ads and DoubleClick", path: "/ccm", on: isGoogle },
  { service: "Meta Pixel", path: "/tr", on: isFacebook },
  // PostHog through our address, and our own counting address.
  { service: "PostHog", path: "/ingest", on: isOurs },
  { service: "PolicyEngine usage", path: "/api/usage/events", method: "POST" },
];

/** Cookies that no visitor should have before answering, by their start. */
const COOKIES = ["_ga", "__Secure-pe_usage"];

const GOOGLE_HOSTS = [
  "googleapis.com",
  "googleusercontent.com",
  "googlevideo.com",
  "gstatic.com",
  "ggpht.com",
  "youtube.com",
  "youtube-nocookie.com",
  "youtu.be",
  "ytimg.com",
  "forms.gle",
];

/** A path the way servers read it: decoded, lower case, single slashes. */
function readPath(pathname) {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // Not valid percent-encoding: compare it as it is.
  }
  return path.toLowerCase().replace(/\/{2,}/g, "/");
}

/**
 * What a request is: `{ kind, service, host, path }` for a counting service
 * ("counter") or another Google host ("google"), or null. Only the address's
 * host and path count, never its query or fragment.
 */
export function checkRequest(url, method = "GET", services = SERVICES) {
  if (!URL.canParse(url)) return null;
  const { protocol, hostname, pathname } = new URL(url);
  if (!/^(https?|wss?):$/.test(protocol)) return null;
  const host = hostname.replace(/\.$/, "");
  const path = readPath(pathname);
  const found = (kind, service) => ({ kind, service, host, path: pathname });

  for (const [service, hosts] of Object.entries(services)) {
    if (hosts.some((each) => isHostOrBelow(host, each))) {
      return found("counter", service);
    }
  }
  for (const { service, path: part, anywhere, on, ...rule } of SERVICE_PATHS) {
    const position = `${path}/`.indexOf(`${part}/`);
    if (
      (anywhere ? position >= 0 : position === 0) &&
      (!on || on(host)) &&
      (!rule.method || rule.method === method.toUpperCase())
    ) {
      return found("counter", service);
    }
  }
  return isGoogle(host) ||
    GOOGLE_HOSTS.some((each) => isHostOrBelow(host, each))
    ? found("google", "Google")
    : null;
}

/** A cookie that counts visits, by its name's start only, or null. */
export function checkCookie({ name, domain }) {
  const start = COOKIES.find((each) => name.startsWith(each));
  if (!start) return null;
  const host = domain.replace(/^\./, "");
  return { kind: "counter", service: `a cookie named ${start}…`, host };
}

/**
 * Browser settings that keep every listed host from being found. Playwright
 * shows the check a request's first address only, not those it is redirected
 * to, so this stops a redirect to a counter as well.
 */
export function blockingArguments(hosts = SERVICE_HOSTS) {
  const maps = hosts.flatMap((host) => [
    `MAP ${host} ~NOTFOUND`,
    `MAP *.${host} ~NOTFOUND`,
  ]);
  return [`--host-resolver-rules=${maps.join(", ")}`];
}

/** What our error screens say (the calculator's error.tsx files), and Next's. */
export const ERROR_SCREENS = [
  "Something went wrong. Please try again.",
  "Something went wrong loading this page.",
  "Something went wrong while we were loading it.",
];
const NEXT_ERROR = /^Application error: a (client|server)-side/m;

/** `/` and a country's home page, such as `/us`. */
const isHome = (pathname) => /^\/([a-z]{2}\/?)?$/.test(pathname);

/**
 * Why an opened page can't count as checked, or null when it can. `shown` is
 * what the page shows, and its address, at the end of the watch. `ownPages`
 * has the addresses of our own pages on the list.
 */
export function pageProblem({
  page,
  status,
  type = "",
  shown,
  ownPages = new Set(),
}) {
  if (!status) return "it gave no answer";
  if (status >= 400) return `it answered ${status}`;
  if (!/^text\/html\b/i.test(type)) return "it isn't a web page";
  const from = new URL(page.url);
  const to = new URL(URL.canParse(shown.url) ? shown.url : "about:blank");
  if (
    to.hostname !== from.hostname &&
    !(isOurs(to.hostname) && isOurs(from.hostname))
  ) {
    return `it led to another site, ${to.hostname || "a blank page"}`;
  }
  // /be is a tool's own address, though it looks like a country's home page.
  const isOwnHome = page.own && isHome(from.pathname);
  if (isHome(to.pathname) && !isOwnHome && to.pathname !== from.pathname) {
    return "it led to our home page";
  }
  // A page of ours can't stand in for a tool that is gone.
  if (!page.own && ownPages.has(to.origin + to.pathname.replace(/\/$/, ""))) {
    return "it led to a page that isn't the tool's";
  }
  if (shown.password) return "it asks for a password";
  if (!shown.text && !shown.picture) return "it is empty";
  if (
    NEXT_ERROR.test(shown.text) ||
    ERROR_SCREENS.some((words) => shown.text.includes(words))
  ) {
    return "it shows an application error";
  }
  return null;
}

/** Why a page didn't load, without the address that the browser's words hold. */
export function loadProblem(error) {
  const words = String(error?.message ?? error);
  const code = /net::(ERR_\w+)/.exec(words)?.[1];
  if (code) return `it didn't load (${code})`;
  return /timeout|too long/i.test(words)
    ? "it didn't load in time"
    : "the browser couldn't open it";
}

const section = (title, lines) =>
  lines.length > 0 ? [`## ${title}`, "", ...lines, ""] : [];

/**
 * The result of a run: whether it passed, and its report. `results` has
 * `{ page, findings, problem?, paused? }` for each page of `list`.
 */
export function summarise(list, results) {
  const lines = (kind, wanted) =>
    results
      .filter(({ page }) => wanted(page))
      .flatMap(({ page, findings }) =>
        findings
          .filter((finding) => finding.kind === kind)
          .map(({ service, host, path = "" }) =>
            kind === "counter"
              ? `- ${page.url}: ${service}, ${host}${path}`
              : `- ${page.url}: ${host}${path}`,
          ),
      );
  const all = () => true;
  const counters = lines("counter", all);
  const ownGoogle = lines("google", (page) => page.own);
  const toolGoogle = lines("google", (page) => !page.own);

  const visited = new Set(results.map(({ page }) => page.url));
  const notChecked = [
    ...results
      .filter(({ problem }) => problem)
      .map(({ page, problem }) => `- ${page.url}: ${problem}`),
    ...list.pages
      .filter(({ url }) => !visited.has(url))
      .map(({ url }) => `- ${url}: it wasn't visited`),
    ...list.missing.map((name) => `- ${name}: not found`),
    ...(list.pages.length === 0 ? ["- The list of pages is empty"] : []),
  ];
  const paused = results.filter((result) => result.paused);
  const reasons = Map.groupBy(list.notPages, ({ reason }) => reason);

  const passed = [counters, ownGoogle, notChecked, list.unclassified].every(
    (each) => each.length === 0,
  );
  const report = [
    `# Page check: ${passed ? "passed" : "failed"}`,
    "",
    `Each page is opened as a new visitor who has answered nothing. Pages: ${list.pages.length}. Rules read: ${list.rules}.`,
    "",
    ...section("Pages that tried to reach a counting service", counters),
    ...section("Other Google requests on our own pages", ownGoogle),
    ...section("Not checked", notChecked),
    ...section(
      "Rules that are neither a page nor on the not-a-page list",
      list.unclassified.map((rule) => `- ${rule}`),
    ),
    ...section(
      "Paused on purpose",
      paused.map(({ page }) => `- ${page.url}`),
    ),
    ...section("Other Google requests on tools (allowed)", toolGoogle),
    ...section(
      "Rules that are not a page",
      [...reasons].map(([reason, rules]) => `- ${reason}: ${rules.length}`),
    ),
  ].join("\n");
  return { passed, report };
}
