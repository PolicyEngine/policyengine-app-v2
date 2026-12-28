import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import type { Browser, Page, Request as PageRequest } from "playwright-core";
import {
  CHART_PICTURE_ATTRIBUTE,
  CHART_PICTURE_FRAME,
  CHART_PICTURE_PIXEL_RATIO,
} from "@/libs/flagship/sharedCharts";

/** How long a browser has to close before nothing waits for it any longer. */
const CLOSING_LIMIT_MILLISECONDS = 5_000;
/** How long the page has to stay unchanged before it counts as drawn. */
const UNCHANGED_MILLISECONDS = 400;
const REQUEST_CHECK_MILLISECONDS = 50;

const OUT_OF_TIME = "The chart could not be drawn in time";

/** Where the page's fonts come from. Every other file is the app's own. */
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

/** The milliseconds until `deadline`; throws once it has passed. */
function timeLeft(deadline: number): number {
  const left = deadline - Date.now();
  if (left <= 0) {
    throw new Error(OUT_OF_TIME);
  }
  return left;
}

/** What `work` gives, or a rejection at `deadline`: a browser that hangs never answers. */
async function finishBy<Result>(
  deadline: number,
  work: Promise<Result>,
): Promise<Result> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const outOfTime = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(OUT_OF_TIME)),
      Math.max(0, deadline - Date.now()),
    );
  });
  try {
    return await Promise.race([work, outOfTime]);
  } finally {
    clearTimeout(timer);
  }
}

/** Chromium for Vercel's functions, or the Google Chrome installed on this computer. */
async function openBrowser(deadline: number): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  if (process.env.VERCEL_ENV !== "production") {
    return chromium.launch({
      channel: "chrome",
      timeout: timeLeft(deadline),
    });
  }
  const { default: serverChromium } = await import("@sparticuz/chromium");
  // Nothing here is drawn with WebGL, whose files take time to unpack.
  serverChromium.setGraphicsMode = false;
  const executablePath = await serverChromium.executablePath();
  return chromium.launch({
    args: serverChromium.args,
    executablePath,
    headless: true,
    timeout: timeLeft(deadline),
  });
}

/** Whether the page may load this: the app's own files and answers, without its visit counts, and the fonts. */
function mayLoad(requested: string, address: string): boolean {
  const { host, origin, pathname } = new URL(requested);
  return (
    FONT_HOSTS.includes(host) ||
    (origin === new URL(address).origin && !pathname.startsWith("/_vercel/"))
  );
}

interface WatchedWindow extends Window {
  chartPictureWatch?: {
    attempt: string;
    changedAt: number;
    observer: MutationObserver;
  };
}

/**
 * Run in the page: whether the chart shows, nothing says it is loading, and
 * the page hasn't changed for a while since this `attempt` began; or whether
 * the page shows an error.
 */
function hasSettled({
  attempt,
  attribute,
  unchangedMilliseconds,
}: {
  attempt: string;
  attribute: string;
  unchangedMilliseconds: number;
}): boolean {
  const watched = window as WatchedWindow;
  if (watched.chartPictureWatch?.attempt !== attempt) {
    watched.chartPictureWatch?.observer.disconnect();
    const watch = {
      attempt,
      changedAt: performance.now(),
      observer: new MutationObserver(() => {
        watch.changedAt = performance.now();
      }),
    };
    watch.observer.observe(document.documentElement, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    watched.chartPictureWatch = watch;
  }
  if (document.querySelector('[role="alert"]')) {
    return true;
  }
  return (
    document.fonts.status === "loaded" &&
    !!document.querySelector(`[${attribute}]`) &&
    !document.querySelector('[role="status"]') &&
    performance.now() - watched.chartPictureWatch!.changedAt >=
      unchangedMilliseconds
  );
}

/** Run in the page: what its error says, if it shows one. */
function errorShown(): string | null {
  return document.querySelector('[role="alert"]')?.textContent ?? null;
}

/**
 * Run in the page: makes a card that is taller than the picture smaller, and
 * as much wider, so that all of it is in the picture. Returns whether it did.
 */
function shrinkToFit({
  attribute,
  height,
  width,
}: {
  attribute: string;
  height: number;
  width: number;
}): boolean {
  const frame = document.querySelector<HTMLElement>(`[${attribute}]`);
  const scale = Number(frame?.dataset.scale ?? 1);
  if (!frame || frame.offsetHeight * scale <= height + 1) {
    return false;
  }
  const smaller = height / frame.offsetHeight;
  frame.dataset.scale = String(smaller);
  frame.style.width = `${width / smaller}px`;
  frame.style.minHeight = "0";
  frame.style.transform = `scale(${smaller})`;
  frame.style.transformOrigin = "top left";
  return true;
}

/** Waits until the page has drawn the chart, and throws what its error says if it shows one. */
async function waitUntilDrawn(
  page: Page,
  requestsUnderWay: ReadonlySet<PageRequest>,
  deadline: number,
): Promise<void> {
  do {
    while (requestsUnderWay.size > 0) {
      await wait(Math.min(REQUEST_CHECK_MILLISECONDS, timeLeft(deadline)));
    }
    await page.waitForFunction(
      hasSettled,
      {
        attempt: randomUUID(),
        attribute: CHART_PICTURE_ATTRIBUTE,
        unchangedMilliseconds: UNCHANGED_MILLISECONDS,
      },
      { timeout: timeLeft(deadline) },
    );
    const failure = await page.evaluate(errorShown);
    if (failure !== null) {
      throw new Error(`The chart could not be drawn: ${failure}`);
    }
  } while (requestsUnderWay.size > 0);
}

async function photographPage(
  browser: Browser,
  address: string,
  deadline: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const page = await browser.newPage({
    viewport: CHART_PICTURE_FRAME,
    deviceScaleFactor: CHART_PICTURE_PIXEL_RATIO,
    reducedMotion: "reduce",
  });
  const requestsUnderWay = new Set<PageRequest>();
  const ended = (request: PageRequest) => requestsUnderWay.delete(request);
  page.on("request", (request) => requestsUnderWay.add(request));
  page.on("requestfinished", ended);
  page.on("requestfailed", ended);
  await page.route("**/*", (route) =>
    mayLoad(route.request().url(), address) ? route.continue() : route.abort(),
  );
  const answer = await page.goto(address, { timeout: timeLeft(deadline) });
  if (!answer?.ok()) {
    throw new Error(`The chart's page answered ${answer?.status()}`);
  }
  await waitUntilDrawn(page, requestsUnderWay, deadline);
  while (
    await page.evaluate(shrinkToFit, {
      attribute: CHART_PICTURE_ATTRIBUTE,
      ...CHART_PICTURE_FRAME,
    })
  ) {
    await waitUntilDrawn(page, requestsUnderWay, deadline);
  }
  return new Uint8Array(
    await page.screenshot({ type: "png", timeout: timeLeft(deadline) }),
  );
}

async function takePicture(
  address: string,
  deadline: number,
): Promise<Uint8Array<ArrayBuffer>> {
  timeLeft(deadline);
  const browser = await openBrowser(deadline);
  try {
    return await finishBy(deadline, photographPage(browser, address, deadline));
  } finally {
    await finishBy(
      Date.now() + CLOSING_LIMIT_MILLISECONDS,
      browser.close(),
    ).catch(() => undefined);
  }
}

let pictureBefore: Promise<unknown> = Promise.resolve();

/**
 * A PNG of the chart on the page at `address`, once it is drawn. A function
 * takes one picture at a time, because each needs a browser of its own.
 * Throws when the page shows an error, or when the picture isn't taken by
 * `deadline`, the wait for the pictures before it included.
 */
export function photographChart(
  address: string,
  deadline: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const picture = pictureBefore.then(() => takePicture(address, deadline));
  pictureBefore = picture.catch(() => undefined);
  return picture;
}
