import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import type { Browser, Page, Request as PageRequest } from "playwright-core";
import {
  CHART_PICTURE_ATTRIBUTE,
  CHART_PICTURE_FRAME,
  CHART_PICTURE_PIXEL_RATIO,
} from "@/libs/flagship/sharedCharts";

/** How long the page has to draw the chart. The address itself has 60 seconds. */
const DRAWING_LIMIT_MILLISECONDS = 45_000;
/** How long the page has to stay unchanged before it counts as drawn. */
const UNCHANGED_MILLISECONDS = 400;
const REQUEST_CHECK_MILLISECONDS = 50;

/** Where the page's fonts come from. Every other file is the app's own. */
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

/** Chromium for Vercel's functions, or the Google Chrome installed on this computer. */
async function openBrowser(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  if (process.env.VERCEL_ENV !== "production") {
    return chromium.launch({ channel: "chrome" });
  }
  const { default: serverChromium } = await import("@sparticuz/chromium");
  // Nothing here is drawn with WebGL, whose files take time to unpack.
  serverChromium.setGraphicsMode = false;
  return chromium.launch({
    args: serverChromium.args,
    executablePath: await serverChromium.executablePath(),
    headless: true,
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
      if (Date.now() > deadline) {
        throw new Error("The chart was still loading");
      }
      await wait(REQUEST_CHECK_MILLISECONDS);
    }
    await page.waitForFunction(
      hasSettled,
      {
        attempt: randomUUID(),
        attribute: CHART_PICTURE_ATTRIBUTE,
        unchangedMilliseconds: UNCHANGED_MILLISECONDS,
      },
      { timeout: Math.max(1, deadline - Date.now()) },
    );
    const failure = await page.evaluate(errorShown);
    if (failure !== null) {
      throw new Error(`The chart could not be drawn: ${failure}`);
    }
  } while (requestsUnderWay.size > 0);
}

async function takePicture(address: string): Promise<Uint8Array<ArrayBuffer>> {
  const deadline = Date.now() + DRAWING_LIMIT_MILLISECONDS;
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({
      viewport: CHART_PICTURE_FRAME,
      deviceScaleFactor: CHART_PICTURE_PIXEL_RATIO,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(DRAWING_LIMIT_MILLISECONDS);
    const requestsUnderWay = new Set<PageRequest>();
    const ended = (request: PageRequest) => requestsUnderWay.delete(request);
    page.on("request", (request) => requestsUnderWay.add(request));
    page.on("requestfinished", ended);
    page.on("requestfailed", ended);
    await page.route("**/*", (route) =>
      mayLoad(route.request().url(), address)
        ? route.continue()
        : route.abort(),
    );
    const answer = await page.goto(address);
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
    return new Uint8Array(await page.screenshot({ type: "png" }));
  } finally {
    await browser.close();
  }
}

let pictureBefore: Promise<unknown> = Promise.resolve();

/**
 * A PNG of the chart on the page at `address`, once it is drawn. A function
 * takes one picture at a time, because each needs a browser of its own.
 * Throws when the page shows an error, or can't be drawn in time.
 */
export function photographChart(
  address: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const picture = pictureBefore.then(() => takePicture(address));
  pictureBefore = picture.catch(() => undefined);
  return picture;
}
