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
} from "./permission";
import { createChoices } from "./choices";

const options: RequestInit = {
  referrerPolicy: "no-referrer",
  redirect: "error",
  cache: "no-store",
};

async function enabled() {
  try {
    const response = await fetch(USAGE_URLS.policy, {
      ...options,
      credentials: "omit",
    });
    if (!response.ok) return false;
    const policy = parsePolicy(await response.json());
    return policy?.enabled && policy.purpose === PURPOSE;
  } catch {
    return false;
  }
}

async function post(url: string, body: ChoiceRequest | UsageEvent) {
  try {
    const response = await fetch(url, {
      ...options,
      method: "POST",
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
  if (window.policyengineUsage) return;
  clearLegacyCookies();
  let page: ApprovedPage | null = null;
  let active = false;
  let answering = false;
  let revision = 0;
  let manual = false;
  let settled = false;
  let alreadyAllowed = false;
  let shownAnswer: ReturnType<typeof currentPermission> | undefined;
  let blocked = false;
  let choices: ReturnType<typeof createChoices> | undefined;

  function send() {
    if (!active || answering || blocked || !page) return;
    if (currentPermission() !== "yes") return;
    void post(USAGE_URLS.events, {
      protocol: PROTOCOL,
      event: "page_view",
      page,
    });
  }

  function ready(surface: Surface) {
    const { origin, pathname } = location;
    page = approvedPage({ origin, pathname, surface });
    send();
  }

  async function answer(choice: ChoiceRequest["choice"]) {
    if (privacySignal()) return;
    const id = ++revision;
    answering = true;
    saveChoice(choice);
    const saved = currentPermission() === choice;
    blocked = !saved;
    if (choice === "no") choices?.thanks(choice);
    const success = await post(USAGE_URLS.choice, {
      protocol: PROTOCOL,
      purpose: PURPOSE,
      choice,
    });
    if (id !== revision) return;
    answering = false;
    if (choice === "no") return;
    if (privacySignal() || currentPermission() === "no") {
      choices?.close();
    } else if (!success) {
      clearChoice();
      blocked = true;
      choices?.failed();
    } else {
      choices?.thanks(choice);
      if (saved) send();
    }
  }

  function display() {
    if (!document.body) return;
    choices ??= createChoices(answer);
    if (privacySignal()) {
      if (manual) choices.show("signal", true);
    } else if (!active) {
      if (manual) {
        if (currentPermission() === "yes") void answer("no");
        choices.show("off", true);
      }
    } else {
      const state = currentPermission();
      if (manual || state === "ask") {
        shownAnswer = state;
        choices.show(state, manual);
      }
      if (!settled && state === "yes" && alreadyAllowed) send();
    }
  }

  function openChoices() {
    manual = true;
    if (settled) display();
  }

  window.policyengineUsage = { ready, openChoices };
  const pending = window.policyengineUsagePending;
  delete window.policyengineUsagePending;
  if (pending?.pathname === location.pathname) ready(pending.surface);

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
    if (!document.body) {
      await new Promise((resolve) =>
        document.addEventListener("DOMContentLoaded", resolve, { once: true }),
      );
    }
    active = !!allowed;
    display();
    settled = true;
  }
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", refresh);
  void initialize();
}

start();
