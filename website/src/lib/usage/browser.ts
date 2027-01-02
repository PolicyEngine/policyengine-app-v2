import {
  PROTOCOL,
  PURPOSE,
  USAGE_URLS,
  parsePolicy,
  type ChoiceRequest,
  type Surface,
  type UsageEvent,
} from "./contract";
import { approvedPage, type ApprovedPage } from "./pages";
import {
  clearChoice,
  clearLegacyCookies,
  currentPermission,
  privacySignal,
  saveChoice,
  storedChoice,
} from "./permission";
import { createChoices } from "./choices";

const options: RequestInit = {
  referrerPolicy: "no-referrer",
  redirect: "error",
  cache: "no-store",
};

const choiceLock = "policyengine-usage";

async function timed(
  ms: number,
  run: (signal: AbortSignal) => Promise<boolean>,
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(false);
      }, ms);
    });
    return await Promise.race([run(controller.signal), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function enabled() {
  return timed(5000, async (signal) => {
    const response = await fetch(USAGE_URLS.policy, {
      ...options,
      signal,
      credentials: "omit",
    });
    if (!response.ok) return false;
    const policy = parsePolicy(await response.json());
    return !!policy?.enabled && policy.purpose === PURPOSE;
  });
}

async function post(
  url: string,
  body: ChoiceRequest | UsageEvent,
  signal?: AbortSignal,
) {
  try {
    const response = await fetch(url, {
      ...options,
      method: "POST",
      ...(signal && { signal }),
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.status === 204;
  } catch {
    return false;
  }
}

function start() {
  try {
    if (window.top !== window.self) return;
  } catch {
    return;
  }
  if (Reflect.get(document, "prerendering")) {
    document.addEventListener("prerenderingchange", start, { once: true });
    return;
  }
  if (window.policyengineUsage) return;
  clearLegacyCookies();
  let page: ApprovedPage | null = null;
  let path = "";
  let active = false;
  type Answer = ChoiceRequest["choice"];
  let answering: Answer | undefined;
  let queued: Answer | undefined;
  let answered = false;
  let manual = false;
  let settled = false;
  let alreadyAllowed = false;
  let shownAnswer: ReturnType<typeof currentPermission> | undefined;
  let blocked = false;
  let choices: ReturnType<typeof createChoices> | undefined;

  function send() {
    if (!active || answering || queued || blocked || !page) return;
    if (path !== location.pathname) {
      page = null;
      return;
    }
    if (currentPermission() !== "yes") return;
    const view = page;
    page = null;
    void post(USAGE_URLS.events, {
      protocol: PROTOCOL,
      event: "page_view",
      page: view,
    });
  }

  function ready(surface: Surface) {
    const { origin, pathname } = location;
    path = pathname;
    page = approvedPage({ origin, pathname, surface });
    send();
  }

  function answer(choice: Answer) {
    if (privacySignal()) return;
    if (choice === "no") {
      answered = true;
      saveChoice("no");
      blocked = currentPermission() === "yes";
      choices?.thanks("no");
    } else if (path !== location.pathname) {
      page = null;
    }
    // Ignore a repeated click, but keep a change of mind after an intervening No.
    if ((queued ?? answering) === choice) return;
    queued = choice;
    void drain();
  }

  async function drain() {
    if (answering || !queued || (queued === "yes" && !settled)) return;
    const choice = queued;
    queued = undefined;
    if (privacySignal() || (choice === "yes" && !active)) return;
    answering = choice;
    const prior = currentPermission() === "no" ? storedChoice() : null;
    const finish = (success: boolean) => {
      // The response can overwrite the immediate No or delete it altogether.
      if (choice === "no" || queued) {
        saveChoice("no");
        blocked = currentPermission() === "yes";
      } else if (!queued && !success) {
        if (prior) saveChoice("no", prior.lastDay);
        else if (currentPermission() !== "no") clearChoice();
        blocked = currentPermission() === "yes";
        shownAnswer = currentPermission();
        choices?.failed(shownAnswer);
      }
      answering = undefined;
      if (queued) {
        void drain();
      } else if (choice === "yes" && success) {
        answered = true;
        blocked = false;
        const state = currentPermission();
        if (state === "no") choices?.close();
        else choices?.thanks(state === "yes" ? "yes" : "missing");
        // A No from another tab may already be waiting behind this Yes.
        if (navigator.locks && page) {
          void navigator.locks.request(choiceLock, send).catch(() => {});
        } else send();
      }
    };
    const run = async () => {
      if (choice === "no" || !queued) saveChoice(choice);
      const success = await timed(8000, (signal) =>
        post(
          USAGE_URLS.choice,
          { protocol: PROTOCOL, purpose: PURPOSE, choice },
          signal,
        ),
      );
      finish(success);
    };
    if (navigator.locks) {
      try {
        await navigator.locks.request(choiceLock, run);
      } catch {
        finish(false);
      }
    } else {
      await run();
    }
  }

  function display() {
    if (document.readyState === "loading" || !document.body) return;
    choices ??= createChoices(answer, () => {
      manual = false;
    });
    if (privacySignal()) {
      if (manual) choices.show("signal", true);
    } else if (settled && !active) {
      if (manual) {
        if (currentPermission() === "yes") void answer("no");
        manual = true;
        choices.show("off", true);
      }
    } else {
      const state = currentPermission();
      if (manual || (settled && !answered && state === "ask")) {
        shownAnswer = state;
        choices.show(state, manual);
      }
    }
  }

  function openChoices() {
    manual = true;
    display();
  }

  window.policyengineUsage = { ready, openChoices };
  const pending = window.policyengineUsagePending;
  delete window.policyengineUsagePending;
  if (pending?.pathname === location.pathname) ready(pending.surface);
  if (window.policyengineChoicesPending) {
    delete window.policyengineChoicesPending;
    openChoices();
  }

  function refresh() {
    if (!active) return;
    const state = currentPermission();
    if (state === shownAnswer && !answering) return;
    if (state === "no" || (!answering && state === "yes")) {
      choices?.close();
    }
  }

  async function initialize() {
    const request = !privacySignal() && enabled();
    // A Yes arriving from another tab during the lookup starts next screen.
    if (request) alreadyAllowed = currentPermission() === "yes";
    const allowed = await request;
    if (document.readyState === "loading" || !document.body) {
      await new Promise((resolve) =>
        document.addEventListener("DOMContentLoaded", resolve, { once: true }),
      );
    }
    active = !!allowed;
    settled = true;
    if (!active || !manual || !choices) display();
    if (queued) void drain();
    else if (alreadyAllowed) send();
  }
  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        if (manual && !choices) display();
      },
      { once: true },
    );
  }
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", refresh);
  void initialize();
}

start();
