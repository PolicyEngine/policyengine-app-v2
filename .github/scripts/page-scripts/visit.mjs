#!/usr/bin/env node
/**
 * Opens each page of the list as a new visitor and fails when one tries to
 * reach a counting or advertising service. Nothing reaches those services.
 *
 *   node .github/scripts/page-scripts/visit.mjs pages.json
 */
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  blockingArguments,
  checkCookie,
  checkRequest,
  loadProblem,
  pageProblem,
  SERVICE_HOSTS,
  SERVICES,
  summarise,
} from "./rules.mjs";

const DEFAULTS = {
  services: SERVICES,
  /** How many pages are open at once. */
  atOnce: 4,
  tries: 3,
  loadMs: 60_000,
  watchMs: 5_000,
  /** How long the browser has to open, read or close a visitor's session. */
  browserMs: 10_000,
  /** When no more visits start. The workflow stops the job at 40 minutes. */
  limitMs: 30 * 60_000,
};

/** For a request that is still open when its page is closed. */
const ignore = () => {};

/** `work`, or an error once `ms` have passed. */
function within(ms, work) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Took too long")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Whether a request is for the page itself, not for something in it. */
function opensPage(request, tab) {
  try {
    return request.isNavigationRequest() && request.frame() === tab.mainFrame();
  } catch {
    // Playwright can't name the frame yet, so it isn't the page's own.
    return false;
  }
}

/** Runs inside the page. */
function scrollToEnd() {
  const top = document.documentElement.scrollHeight;
  window.scrollTo({ top, behavior: "instant" });
}

/** What the open page shows; runs inside the page. */
function readDocument() {
  const isShown = (element) => element.getBoundingClientRect().width > 1;
  const some = (selector) =>
    [...document.querySelectorAll(selector)].some(isShown);
  return {
    url: location.href,
    text: document.body?.innerText.trim() ?? "",
    picture: some("img, svg, canvas, video, iframe, embed, object"),
    password: some('input[type="password"]'),
  };
}

/** Opens a page once: `{ problem?, paused? }`. Findings go to `keep`. */
async function visitOnce(browser, page, options, keep) {
  const { services, loadMs, watchMs, browserMs, ownPages } = options;
  const isCounter = (url, method) => keep(checkRequest(url, method, services));

  const opening = browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 1000 },
  });
  const context = await within(browserMs, opening).catch((error) => {
    // One that opens after all is closed again.
    opening.then((late) => late.close()).catch(ignore);
    throw error;
  });
  const visit = async () => {
    // Requests of pages, frames, popups and workers, beacons included. Two
    // limits. An address that a request is redirected to comes too late to be
    // stopped here: a listed host can't be found anyway, but a counter known
    // by its path only, such as /ingest, is reported and not stopped. And what
    // a shared worker requests isn't seen, though listed hosts are out of its
    // reach too.
    await context.route(
      () => true,
      (route) =>
        isCounter(route.request().url(), route.request().method())
          ? route.abort().catch(ignore)
          : route.continue().catch(ignore),
    );
    await context.routeWebSocket(
      (url) => isCounter(url.href),
      (socket) => socket.close().catch(ignore),
    );
    // Addresses that a request is redirected to only show up here.
    context.on("request", (request) => {
      if (request.redirectedFrom()) isCounter(request.url(), request.method());
    });

    const tab = await context.newPage();
    // The page may move on by itself: what it shows at the end counts.
    let moved;
    tab.on("response", (answer) => {
      if (opensPage(answer.request(), tab)) moved = answer;
    });
    const response = await tab.goto(page.url, {
      waitUntil: "load",
      timeout: loadMs,
    });
    const headers = response?.headers() ?? {};
    if (page.paused && headers["x-vercel-error"] === "DEPLOYMENT_PAUSED") {
      return { paused: true };
    }
    // A page that is moving on by itself can't scroll; what it opens counts.
    await tab.evaluate(scrollToEnd).catch(ignore);
    await tab.waitForTimeout(watchMs);
    const shown = await tab.evaluate(readDocument);
    const last = moved ?? response;
    const status = last?.status();
    const type = last?.headers()["content-type"];
    return { problem: pageProblem({ page, status, type, shown, ownPages }) };
  };

  let outcome;
  try {
    outcome = await within(loadMs + watchMs + 15_000, visit());
  } catch (error) {
    outcome = { problem: loadProblem(error) };
  }
  const stopped = () => {
    outcome = { problem: outcome.problem ?? "the browser stopped answering" };
  };
  await within(browserMs, context.cookies())
    .then((cookies) => cookies.forEach((cookie) => keep(checkCookie(cookie))))
    .catch(stopped);
  await within(browserMs, context.close()).catch(stopped);
  return outcome;
}

/** Opens a page, again when it couldn't be checked, and keeps all it found. */
async function visitPage(browser, page, options, endsAt) {
  const found = new Map();
  const keep = (finding) => {
    if (finding) found.set(JSON.stringify(finding), finding);
    return finding?.kind === "counter";
  };
  let outcome = { problem: "there was no time left" };
  for (let tried = 0; tried < options.tries; tried += 1) {
    const left = endsAt - Date.now();
    if (left <= 0) break;
    const loadMs = Math.min(options.loadMs, left);
    outcome = await visitOnce(
      browser,
      page,
      { ...options, loadMs },
      keep,
    ).catch((error) => ({ problem: loadProblem(error) }));
    if (!outcome.problem) break;
  }
  return { page, findings: [...found.values()], ...outcome };
}

/** Opens every page, whatever happens to the others. */
export async function visitAll(browser, pages, settings = {}) {
  const own = pages.filter((page) => page.own).map(({ url }) => url);
  const ownPages = new Set(own.map((url) => url.replace(/\/$/, "")));
  const options = { ...DEFAULTS, ownPages, ...settings };
  const endsAt = Date.now() + options.limitMs;
  const results = [];
  const waiting = pages.entries();
  // The workers share one iterator, so each page goes to one of them.
  const worker = async () => {
    for (const [index, page] of waiting) {
      results[index] = await visitPage(browser, page, options, endsAt);
    }
  };
  await Promise.all(Array.from({ length: options.atOnce }, worker));
  return results;
}

/** Chromium with the listed hosts out of its reach. */
export async function launchBrowser(hosts = SERVICE_HOSTS) {
  const { chromium } = await import("playwright");
  return chromium.launch({ args: blockingArguments(hosts) });
}

async function main(file) {
  if (!file) throw new Error("Give the file that pages.ts printed.");
  const list = JSON.parse(readFileSync(file, "utf8"));
  const browser = await launchBrowser();
  const results = await visitAll(browser, list.pages);
  const { passed, report } = summarise(list, results);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  }
  await within(10_000, browser.close()).catch(() => {});
  return passed ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv[2]).then(
    // An open page must not keep the finished run alive.
    (code) => process.exit(code),
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );
}
