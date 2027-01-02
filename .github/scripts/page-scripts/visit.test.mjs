/**
 * Opens made-up pages, served here, in the real browser. Nothing outside this
 * computer is visited. `counter.localhost` is the made-up counting service.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";

import { chromium } from "playwright";

import { summarise } from "./rules.mjs";
import { launchBrowser, visitAll } from "./visit.mjs";

const COUNTER_HOST = "counter.localhost";

let site;
let counter;
let siteUrl;
let counterUrl;
let browser;
/** The paths each server was asked for. */
let siteSaw;
let counterSaw;

/** Each page that reaches the counter, by the way it does. */
const counterPages = () => ({
  "/script": `<script src="${counterUrl}/script"></script>`,
  "/late-script": `<script>
    setTimeout(() => {
      const script = document.createElement("script");
      script.src = "${counterUrl}/late-script";
      document.head.append(script);
    }, 200);
  </script>`,
  "/beacon": `<script>
    navigator.sendBeacon("${counterUrl}/beacon", "hello");
  </script>`,
  "/image": `<img src="${counterUrl}/image" alt="">`,
  "/frame": `<iframe src="${counterUrl}/frame"></iframe>`,
  "/inside-frame": `<iframe src="/inner"></iframe>`,
  "/socket": `<script>
    new WebSocket("${counterUrl.replace("http", "ws")}/socket");
  </script>`,
  "/popup": `<script>window.open("${counterUrl}/popup");</script>`,
  "/redirect": `<img src="/hop" alt="">`,
  "/end-of-page": `<div style="height: 9000px"></div><p id="end">End</p>
  <script>
    new IntersectionObserver(([end]) => {
      if (end.isIntersecting) new Image().src = "${counterUrl}/end-of-page";
    }).observe(document.getElementById("end"));
  </script>`,
});

/** What the made-up site answers: `{ status, headers, body }`. */
function answer(path) {
  const page = (content) => ({
    headers: { "Content-Type": "text/html; charset=utf-8" },
    body: `<!doctype html><title>Test</title><body>${content}</body>`,
  });
  const ways = counterPages();
  if (ways[path]) return page(`<p>Hello</p>${ways[path]}`);
  switch (path) {
    case "/clean":
      return page("<h1>Hello</h1>");
    case "/only-named":
      return page(
        `<p>counter.localhost and google-analytics.com</p>
         <img src="/picture?from=${COUNTER_HOST}&x=google-analytics.com" alt="">`,
      );
    case "/inner":
      return page(`<script src="${counterUrl}/inside-frame"></script>`);
    case "/hop":
      return { status: 302, headers: { Location: `${counterUrl}/redirect` } };
    case "/our-events":
      return page(
        `<p>Hello</p><script>
           fetch("/api/usage/events?a=secret", { method: "POST" });
         </script>`,
      );
    case "/cookie": {
      const { headers, body } = page("<p>Hello</p>");
      return { headers: { ...headers, "Set-Cookie": "_ga=secret" }, body };
    }
    case "/empty":
      return page("");
    case "/moves-home":
      return page(
        `<p>Hello</p><script>
           setTimeout(() => location.replace("/us"), 300);
         </script>`,
      );
    case "/moves-away":
      return page(
        `<p>Hello</p><script>
           setTimeout(() => location.replace("/gone"), 300);
         </script>`,
      );
    case "/us":
      return page("<h1>Home</h1>");
    case "/login":
      return page(`<p>Sign in</p><input type="password">`);
    case "/error":
      return { ...page("<h1>Something went wrong</h1>"), status: 500 };
    case "/never":
      return page(`<p>Hello</p><img src="/hangs" alt="">`);
    default:
      return { ...page("<h1>Not found</h1>"), status: 404 };
  }
}

const listen = (server) =>
  new Promise((done) =>
    server.listen(0, "127.0.0.1", () => done(server.address().port)),
  );

before(async () => {
  site = createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://site.test");
    siteSaw.push(pathname);
    if (pathname === "/hangs") return;
    const { status = 200, headers, body } = answer(pathname);
    response.writeHead(status, headers).end(body);
  });
  counter = createServer((request, response) => {
    counterSaw.push(request.url);
    response.writeHead(204).end();
  });
  counter.on("upgrade", (request, socket) => {
    counterSaw.push(request.url);
    socket.destroy();
  });
  siteUrl = `http://127.0.0.1:${await listen(site)}`;
  counterUrl = `http://${COUNTER_HOST}:${await listen(counter)}`;
  browser = await launchBrowser([COUNTER_HOST]);
});

beforeEach(() => {
  siteSaw = [];
  counterSaw = [];
});

after(async () => {
  await browser?.close();
  for (const server of [site, counter]) {
    server?.closeAllConnections();
    server?.close();
  }
});

/** Opens made-up pages as the check does, and sums up the run. */
async function check(paths, settings = {}, openIn = browser) {
  const pages = paths.map((path) => ({ url: siteUrl + path, own: true }));
  const results = await visitAll(openIn, pages, {
    services: { "Made-up counter": [COUNTER_HOST] },
    watchMs: 1_500,
    loadMs: 15_000,
    ...settings,
  });
  const list = { rules: 0, pages, notPages: [], unclassified: [], missing: [] };
  return { results, ...summarise(list, results) };
}

test("given a clean page then it passes", async () => {
  const { passed, report } = await check(["/clean"]);
  assert.equal(passed, true, report);
});

test("given a counter's name only in a query or the text then it passes", async () => {
  const { passed, report } = await check(["/only-named"]);
  assert.equal(passed, true, report);
  assert.ok(siteSaw.includes("/picture"));
});

test("given a counter that isn't listed then each page does reach it", async () => {
  // Shows that the made-up pages work: what the next tests miss is stopped.
  const open = await chromium.launch();
  try {
    const paths = Object.keys(counterPages());
    const { passed, report } = await check(paths, { services: {} }, open);
    assert.equal(passed, true, report);
    assert.deepEqual([...new Set(counterSaw)].sort(), paths.sort());
  } finally {
    await open.close();
  }
});

for (const way of [
  "/script",
  "/late-script",
  "/beacon",
  "/image",
  "/frame",
  "/inside-frame",
  "/socket",
  "/popup",
  "/redirect",
  "/end-of-page",
]) {
  test(`given a counter by ${way} then it fails and nothing is sent`, async () => {
    const { passed, report } = await check([way]);
    assert.equal(passed, false);
    assert.ok(
      report.includes(
        `- ${siteUrl}${way}: Made-up counter, ${COUNTER_HOST}${way}\n`,
      ),
      report,
    );
    assert.doesNotMatch(report, /Not checked/);
    assert.deepEqual(counterSaw, []);
  });
}

test("given no blocked names then stopping requests is enough", async () => {
  const open = await chromium.launch();
  try {
    const { report } = await check(["/image", "/socket"], {}, open);
    for (const way of ["/image", "/socket"]) {
      assert.ok(report.includes(`Made-up counter, ${COUNTER_HOST}${way}\n`));
    }
    assert.doesNotMatch(report, /Not checked/);
    assert.deepEqual(counterSaw, []);
  } finally {
    await open.close();
  }
});

test("given our counting address then it fails and nothing is sent", async () => {
  const { passed, report } = await check(["/our-events"]);
  assert.equal(passed, false);
  assert.match(
    report,
    /PolicyEngine usage, 127\.0\.0\.1\/api\/usage\/events\n/,
  );
  assert.ok(!siteSaw.includes("/api/usage/events"));
  assert.doesNotMatch(report, /secret/);
});

test("given a counting cookie then it fails without its value", async () => {
  const { passed, report } = await check(["/cookie"]);
  assert.equal(passed, false);
  assert.match(report, /a cookie named _ga/);
  assert.doesNotMatch(report, /secret/);
});

for (const [path, reason] of [
  ["/error", "it answered 500"],
  ["/missing", "it answered 404"],
  ["/empty", "it is empty"],
  ["/login", "it asks for a password"],
  ["/moves-home", "it led to our home page"],
  ["/moves-away", "it answered 404"],
  ["/never", "it didn't load in time"],
]) {
  test(`given ${path} then it is not checked after three tries`, async () => {
    const { passed, report } = await check([path], {
      watchMs: path.startsWith("/moves-") ? 1_500 : 100,
      loadMs: path === "/never" ? 1_000 : 15_000,
    });
    assert.equal(passed, false);
    assert.match(report, /## Not checked/);
    assert.ok(report.includes(`- ${siteUrl}${path}: ${reason}\n`), report);
    assert.equal(siteSaw.filter((each) => each === path).length, 3);
  });
}

test("given bad pages among many then all pages are visited", async () => {
  const clean = Array.from({ length: 6 }, () => "/clean");
  const paths = ["/error", "/script", ...clean, "/only-named"];
  const { passed, results, report } = await check(paths, { watchMs: 500 });
  assert.equal(passed, false);
  assert.equal(results.length, paths.length);
  assert.equal(siteSaw.filter((each) => each === "/clean").length, 6);
  assert.ok(siteSaw.includes("/only-named"), report);
  assert.deepEqual(counterSaw, []);
});
