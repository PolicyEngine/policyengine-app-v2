import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import {
  blockingArguments,
  checkCookie,
  checkRequest,
  ERROR_SCREENS,
  loadProblem,
  pageProblem,
  summarise,
} from "./rules.mjs";
import { visitAll } from "./visit.mjs";

const TOOL = { url: "https://www.policyengine.org/us/tool", own: false };
const OWN = { url: "https://www.policyengine.org/us", own: true };
const SHOWN = { url: TOOL.url, text: "Hello", picture: false, password: false };

const COUNTERS = {
  "https://www.google-analytics.com/g/collect?v=2": "Google Analytics",
  "https://region1.google-analytics.com/g/collect": "Google Analytics",
  "https://www.googletagmanager.com/gtag/js?id=G-1": "Google Tag Manager",
  "https://stats.g.doubleclick.net/j/collect": "Google Ads and DoubleClick",
  "https://www.googleadservices.com/x": "Google Ads and DoubleClick",
  "https://www.google.co.uk/ads/ga-audiences": "Google Ads and DoubleClick",
  "https://pagead2.googlesyndication.com/x": "Google syndication",
  "https://va.vercel-scripts.com/v1/script.js": "Vercel analytics",
  "https://any.example/_vercel/insights/script.js": "Vercel analytics",
  "https://any.example/us/tool/_vercel/insights/view": "Vercel analytics",
  "https://any.example/_vercel/speed-insights/vitals": "Vercel speed insights",
  "https://us-assets.i.posthog.com/static/array.js": "PostHog",
  "https://www.policyengine.org/ingest/e/": "PostHog",
  "https://plausible.io/js/script.js": "Plausible",
  "https://cloud.umami.is/script.js": "Umami",
  "https://ours.matomo.cloud/matomo.php": "Matomo",
  "https://any.example/stats/matomo.js": "Matomo",
  "https://cdn.usefathom.com/script.js": "Fathom",
  "https://api-js.mixpanel.com/track": "Mixpanel",
  "https://api2.amplitude.com/2/httpapi": "Amplitude",
  "https://cdn.segment.com/analytics.js": "Segment",
  "https://www.clarity.ms/tag/x": "Clarity",
  "wss://ws.hotjar.com/api": "Hotjar",
  "https://connect.facebook.net/en_US/fbevents.js": "Meta Pixel",
  "https://www.facebook.com/tr?id=1": "Meta Pixel",
  "https://static.cloudflareinsights.com/beacon.min.js":
    "Cloudflare Web Analytics",
  "https://data.streamlit.io/metrics.json": "Streamlit usage statistics",
  // The same hosts, written another way.
  "https://WWW.Google-Analytics.com./x": "Google Analytics",
  "http://google-analytics.com:8080/x": "Google Analytics",
  "https://any.example//%5Fvercel/insights/x": "Vercel analytics",
};

for (const [url, service] of Object.entries(COUNTERS)) {
  test(`given ${url} then it is a counter`, () => {
    const found = checkRequest(url);
    assert.equal(found?.kind, "counter");
    assert.equal(found.service, service);
  });
}

for (const url of [
  "https://example.org/?x=google-analytics.com",
  "https://example.org/google-analytics.com/#plausible.io",
  "https://google-analytics.com.example.org/",
  "https://notgoogle-analytics.com/",
  "https://notgoogle.com/ads",
  "https://any.example/_vercel/image?url=x",
  "https://any.example/ingest/x",
  "https://www.policyengine.org/ingestion",
  "https://www.facebook.com/policyengine",
  "data:text/html,google-analytics.com",
  "blob:https://plausible.io/x",
  "not an address",
]) {
  test(`given ${url} then it is allowed`, () => {
    assert.equal(checkRequest(url), null);
  });
}

test("given our counting address then only a POST is a counter", () => {
  const url = "https://api.policyengine.org/api/usage/events?a=1";
  assert.equal(checkRequest(url, "POST").service, "PolicyEngine usage");
  assert.equal(checkRequest(url, "GET"), null);
});

test("given other Google hosts then they are named apart", () => {
  for (const url of [
    "https://fonts.googleapis.com/css2?family=Inter",
    "https://fonts.gstatic.com/s/x.woff2",
    "https://www.youtube.com/embed/x",
    "https://docs.google.com/forms/d/x",
  ]) {
    assert.equal(checkRequest(url).kind, "google", url);
  }
});

test("given cookies then only counting ones are found, without values", () => {
  const cookie = (name) => ({ name, value: "GS1.2", domain: ".example.org" });
  for (const name of ["_ga", "_ga_ABC", "__Secure-pe_usage"]) {
    const found = checkCookie(cookie(name));
    assert.equal(found.host, "example.org");
    assert.doesNotMatch(JSON.stringify(found), /GS1|ABC/);
  }
  assert.equal(checkCookie(cookie("session_ga")), null);
});

test("given hosts then the browser can't find them or any below", () => {
  assert.deepEqual(blockingArguments(["a.example", "b.example"]), [
    "--host-resolver-rules=MAP a.example ~NOTFOUND, MAP *.a.example ~NOTFOUND, MAP b.example ~NOTFOUND, MAP *.b.example ~NOTFOUND",
  ]);
});

test("given what a page answered then it is checked or says why not", () => {
  const problem = (more = {}, shown = {}) =>
    pageProblem({
      page: TOOL,
      status: 200,
      type: "text/html; charset=utf-8",
      ...more,
      shown: { ...SHOWN, ...shown },
    });

  assert.equal(problem(), null);
  assert.equal(problem({}, { text: "", picture: true }), null);
  assert.equal(
    problem({}, { url: "https://app.policyengine.org/us/build" }),
    null,
  );
  assert.match(problem({ status: undefined }), /no answer/);
  assert.match(problem({ status: 404 }), /404/);
  assert.match(problem({ type: "application/json" }), /web page/);
  assert.match(problem({ type: undefined }), /web page/);
  assert.match(problem({}, { text: "" }), /empty/);
  assert.match(problem({}, { password: true }), /password/);
  assert.match(
    problem({}, { url: "https://vercel.com/login?next=secret" }),
    /another site, vercel\.com$/,
  );
  assert.match(
    problem({}, { text: "Application error: a client-side exception" }),
    /application error/,
  );
});

test("given a page that ends on a home page then it is not checked", () => {
  const WWW = "https://www.policyengine.org";
  const end = (page, url) =>
    pageProblem({
      page,
      status: 200,
      type: "text/html",
      shown: { ...SHOWN, url },
    });

  for (const home of ["/", "/us", "/uk/", "/us?from=tool#top"]) {
    assert.equal(end(TOOL, WWW + home), "it led to our home page", home);
  }
  assert.match(end(TOOL, "https://app.policyengine.org/"), /home page/);
  assert.match(end({ url: `${WWW}/be`, own: false }, `${WWW}/us`), /home page/);

  assert.equal(end({ url: `${WWW}/be`, own: false }, `${WWW}/be`), null);
  assert.equal(end({ url: `${WWW}/`, own: true }, `${WWW}/us`), null);
  assert.equal(end(OWN, OWN.url), null);
  assert.equal(end(TOOL, `${WWW}/us/research`), null);
});

test("given our error screens then each is known by the words in its source", () => {
  const sources = ["website", "calculator-app"].flatMap((app) => {
    const folder = new URL(`../../../${app}/src/app/`, import.meta.url);
    return readdirSync(folder, { recursive: true })
      .filter((file) => /(^|\/)(global-)?error\.[jt]sx?$/.test(file))
      .map((file) => readFileSync(new URL(encodeURI(file), folder), "utf8"));
  });

  assert.ok(sources.length > 0);
  for (const source of sources) {
    assert.ok(ERROR_SCREENS.some((words) => source.includes(words)));
  }
  for (const words of ERROR_SCREENS) {
    assert.ok(
      sources.some((source) => source.includes(words)),
      words,
    );
    const shown = { ...SHOWN, text: `Error\n${words}\nTry again` };
    const answer = { page: TOOL, status: 200, type: "text/html", shown };
    assert.equal(pageProblem(answer), "it shows an application error");
  }
});

test("given a browser error then the reason holds no address", () => {
  const reason = (words) => loadProblem(new Error(words));
  assert.equal(
    reason("page.goto: net::ERR_FAILED at https://x.example/?secret"),
    "it didn't load (ERR_FAILED)",
  );
  assert.match(reason("page.goto: Timeout 60000ms exceeded."), /in time/);
  assert.doesNotMatch(reason("broke at https://x.example/?secret"), /secret/);
});

const listOf = (pages, more = {}) => ({
  rules: pages.length,
  pages,
  notPages: [],
  unclassified: [],
  missing: [],
  ...more,
});

test("given only clean pages then the run passes", () => {
  const { passed, report } = summarise(listOf([TOOL, OWN]), [
    { page: TOOL, findings: [] },
    { page: OWN, findings: [], problem: null },
  ]);
  assert.equal(passed, true);
  assert.match(report, /passed/);
});

test("given a counter then the run fails and names host and path only", () => {
  const findings = [
    checkRequest("https://plausible.io/api/event?visitor=secret#secret"),
  ];
  const { passed, report } = summarise(listOf([TOOL]), [
    { page: TOOL, findings },
  ]);
  assert.equal(passed, false);
  assert.ok(
    report.includes(`- ${TOOL.url}: Plausible, plausible.io/api/event\n`),
  );
  assert.doesNotMatch(report, /secret/);
});

test("given another Google host then only our own pages fail", () => {
  const findings = [checkRequest("https://fonts.googleapis.com/css2?x=1")];
  const run = (page) => summarise(listOf([page]), [{ page, findings }]);
  assert.equal(run(OWN).passed, false);
  assert.equal(run(TOOL).passed, true);
  assert.match(run(TOOL).report, /tool: fonts\.googleapis\.com\/css2\n/);
});

test("given a gap in the list or the visits then the run fails", () => {
  const clean = [{ page: TOOL, findings: [] }];
  for (const [list, results] of [
    [listOf([TOOL]), [{ page: TOOL, findings: [], problem: "it is empty" }]],
    [listOf([TOOL, OWN]), clean],
    [listOf([TOOL], { unclassified: ["website /new/:name"] }), clean],
    [listOf([TOOL], { missing: ["a published report"] }), clean],
    [listOf([]), []],
  ]) {
    assert.equal(summarise(list, results).passed, false);
  }
});

test("given a page paused on purpose then the run passes and says so", () => {
  const { passed, report } = summarise(listOf([TOOL]), [
    { page: TOOL, findings: [], paused: true },
  ]);
  assert.equal(passed, true);
  assert.match(report, /Paused on purpose/);
});

/** A stand-in for Playwright's browser. `open` says what each page does. */
function standIn(open) {
  const state = { opened: [], now: 0, most: 0, sent: [] };
  const newContext = async () => {
    let route;
    const listeners = [];
    const request = async (url, { method = "GET", from = null } = {}) => {
      const seen = {
        url: () => url,
        method: () => method,
        redirectedFrom: () => from,
      };
      listeners.forEach((listener) => listener(seen));
      if (from) return;
      await route({
        request: () => seen,
        abort: async () => {},
        continue: async () => state.sent.push(url),
      });
    };
    let answer;
    const answers = [];
    const tab = {
      on: (_, listener) => answers.push(listener),
      mainFrame: () => "page",
      goto: async (url) => {
        state.opened.push(url);
        answer = {
          status: 200,
          type: "text/html",
          ...(await open(url, request)),
        };
        for (const { frame, status } of answer.later ?? []) {
          const later = {
            request: () => ({
              isNavigationRequest: () => true,
              frame: () => frame,
            }),
            status: () => status,
            headers: () => ({ "content-type": "text/html" }),
          };
          answers.forEach((listener) => listener(later));
        }
        return {
          status: () => answer.status,
          headers: () => ({
            "content-type": answer.type,
            "x-vercel-error": answer.vercelError,
          }),
        };
      },
      waitForTimeout: () => new Promise((done) => setTimeout(done, 2)),
      evaluate: async () => ({
        ...SHOWN,
        url: answer.ends ?? state.opened.at(-1),
      }),
    };
    state.now += 1;
    state.most = Math.max(state.most, state.now);
    return {
      route: async (_, handler) => (route = handler),
      routeWebSocket: async () => {},
      on: (_, listener) => listeners.push(listener),
      newPage: async () => tab,
      cookies: async () => [],
      close: async () => (state.now -= 1),
    };
  };
  return { state, newContext };
}

const many = Array.from({ length: 12 }, (_, index) => ({
  url: `https://www.policyengine.org/us/${index}`,
  own: false,
}));

test("given a page that moves on to an error then it is not checked", async () => {
  const moved = standIn(() => ({ later: [{ frame: "page", status: 404 }] }));
  const [{ problem }] = await visitAll(moved, [TOOL]);
  assert.equal(problem, "it answered 404");

  const framed = standIn(() => ({ later: [{ frame: "inner", status: 404 }] }));
  const [result] = await visitAll(framed, [TOOL]);
  assert.equal(result.problem, null);
});

test("given a tool that ends on a page of ours then it is not checked", async () => {
  const pages = [
    TOOL,
    { url: "https://app.policyengine.org/us/build", own: true },
  ];
  const ending = (ends) => standIn((url) => (url === TOOL.url ? { ends } : {}));

  for (const ends of [pages[1].url, `${pages[1].url}/?from=tool`]) {
    const [tool, own] = await visitAll(ending(ends), pages);
    assert.equal(tool.problem, "it led to a page that isn't the tool's");
    assert.equal(own.problem, null);
  }
  const [within] = await visitAll(ending(`${TOOL.url}/start`), pages);
  assert.equal(within.problem, null);
});

test("given bad pages among many then all are visited, four at once", async () => {
  const browser = standIn(async (url, request) => {
    if (url.endsWith("/3")) throw new Error("net::ERR_FAILED");
    if (url.endsWith("/5")) await request("https://plausible.io/js/script.js");
    if (url.endsWith("/7")) return { status: 500 };
  });

  const results = await visitAll(browser, many);

  assert.deepEqual(
    new Set(browser.state.opened),
    new Set(many.map((p) => p.url)),
  );
  assert.deepEqual(
    results.map(({ page }) => page),
    many,
  );
  assert.equal(browser.state.most, 4);
  const { passed, report } = summarise(listOf(many), results);
  assert.equal(passed, false);
  assert.match(report, /us\/3: it didn't load \(ERR_FAILED\)/);
  assert.match(report, /us\/5: Plausible, plausible\.io\/js\/script\.js/);
  assert.match(report, /us\/7: it answered 500/);
  // Three tries for each of the two pages that couldn't be checked.
  assert.equal(browser.state.opened.length, many.length + 4);
});

test("given a counter then its request is stopped and others go on", async () => {
  const browser = standIn(async (_, request) => {
    await request("https://example.org/a.js?x=plausible.io");
    await request("https://plausible.io/js/script.js");
    await request("https://www.clarity.ms/tag/x", { from: {} });
  });

  const [{ findings }] = await visitAll(browser, [TOOL]);

  assert.deepEqual(browser.state.sent, [
    "https://example.org/a.js?x=plausible.io",
  ]);
  assert.deepEqual(
    findings.map(({ service }) => service),
    ["Plausible", "Clarity"],
  );
});

test("given a first try that fails then what it found is kept", async () => {
  let tries = 0;
  const browser = standIn(async (_, request) => {
    tries += 1;
    if (tries > 1) return;
    await request("https://plausible.io/js/script.js");
    throw new Error("Timeout 60000ms exceeded");
  });

  const [result] = await visitAll(browser, [TOOL]);

  assert.equal(tries, 2);
  assert.equal(result.problem, null);
  assert.equal(result.findings.length, 1);
});

test("given a browser that fails later then what was found is kept", async () => {
  const browser = standIn(async (_, request) => {
    await request("https://plausible.io/js/script.js");
    throw new Error("Timeout 60000ms exceeded");
  });
  const { newContext } = browser;
  let sessions = 0;
  browser.newContext = async () => {
    sessions += 1;
    if (sessions > 1) throw new Error("Browser has been closed");
    return newContext();
  };

  const [result] = await visitAll(browser, [TOOL]);

  assert.equal(sessions, 3);
  assert.match(result.problem, /couldn't open it/);
  assert.equal(result.findings.length, 1);
});

test("given a browser that never opens a session then the run ends", async () => {
  const browser = { newContext: () => new Promise(() => {}) };
  const results = await visitAll(browser, many, { browserMs: 5 });
  assert.equal(results.length, many.length);
  assert.ok(results.every(({ problem }) => /in time/.test(problem)));
});

test("given a session that opens too late then it is closed", async () => {
  let closed = 0;
  const late = { close: async () => (closed += 1) };
  const browser = {
    newContext: () => new Promise((open) => setTimeout(open, 30, late)),
  };
  await visitAll(browser, [TOOL], { browserMs: 5 });
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(closed, 3);
});

test("given cookies that can't be read then the session is still closed", async () => {
  const browser = standIn(async () => {});
  const { newContext } = browser;
  browser.newContext = async () => ({
    ...(await newContext()),
    cookies: () => new Promise(() => {}),
  });

  const [{ problem }] = await visitAll(browser, [TOOL], { browserMs: 5 });

  assert.match(problem, /stopped answering/);
  assert.equal(browser.state.now, 0);
});

test("given no time left then the rest is not checked", async () => {
  const browser = standIn(async () => {});
  const results = await visitAll(browser, many, { limitMs: 0 });
  assert.equal(browser.state.opened.length, 0);
  assert.ok(results.every(({ problem }) => /no time left/.test(problem)));
});

test("given a paused tool then only a listed one is let off", async () => {
  const paused = { status: 402, vercelError: "DEPLOYMENT_PAUSED" };
  const listed = { ...TOOL, paused: true };
  const visit = async (page, answer) =>
    (
      await visitAll(
        standIn(async () => answer),
        [page],
      )
    )[0];

  assert.equal((await visit(listed, paused)).paused, true);
  assert.match((await visit(TOOL, paused)).problem, /402/);
  assert.match((await visit(listed, { status: 500 })).problem, /500/);
});
