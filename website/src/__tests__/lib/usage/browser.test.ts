// @vitest-environment-options {"url":"https://www.policyengine.org/us"}
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  CHOICE_COOKIE,
  PROTOCOL,
  PURPOSE,
  USAGE_URLS,
  VISIT_COOKIE,
  VISITOR_COOKIE,
} from "@/lib/usage/contract";
import {
  clearChoice,
  currentPermission,
  saveChoice,
  storedChoice,
} from "@/lib/usage/permission";
import { openCookieChoices, usageReady } from "@/lib/usage/ready";

const policy = { protocol: PROTOCOL, purpose: PURPOSE, enabled: true };
const request = vi.fn<typeof fetch>();
const ok = () => new Response(null, { status: 204 });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const api = () => window.policyengineUsage!;
const root = () => document.body.firstElementChild?.shadowRoot;
const panel = () => root()?.querySelector("section");
function click(label: string) {
  Array.from(panel()!.querySelectorAll("button"))
    .find((button) => button.textContent === label)!
    .click();
}
async function start() {
  await import("@/lib/usage/browser");
  await tick();
}
function deferred() {
  let finish!: (value: Response) => void;
  const response = new Promise<Response>((resolve) => (finish = resolve));
  return { response, finish };
}

beforeEach(() => {
  vi.resetModules();
  document.body.replaceChildren();
  history.replaceState(null, "", "/us");
  request.mockReset().mockImplementation(async (url) => {
    return url === USAGE_URLS.policy ? Response.json(policy) : ok();
  });
  // Model Set-Cookie before fetch resolves, including on deferred responses.
  let visitor = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const response = await request(url, init);
    if (
      url === USAGE_URLS.choice &&
      response.status === 204 &&
      !init.signal?.aborted
    ) {
      const yes = JSON.parse(String(init.body)).choice === "yes";
      saveChoice(yes ? "yes" : "no");
      if (!yes) document.cookie = `${VISIT_COOKIE}=; Max-Age=0; Secure; Path=/`;
      document.cookie = `${VISITOR_COOKIE}=${yes ? ++visitor : "; Max-Age=0"}; Secure; Path=/`;
    }
    return response;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearChoice();
  document.cookie = `${VISIT_COOKIE}=; Max-Age=0; Secure; Path=/`;
  document.cookie = `${VISITOR_COOKIE}=; Max-Age=0; Secure; Path=/`;
  delete window.policyengineUsage;
  delete window.policyengineUsagePending;
});

test.each([false, true])("frames exit early (throws %s)", async (throws) => {
  const read = vi.spyOn(document, "cookie", "get");
  const write = vi.spyOn(document, "cookie", "set");
  vi.stubGlobal("window", {
    get top() {
      if (throws) throw new Error();
      return {};
    },
    self: {},
  });
  await start();
  expect(api()).toBeUndefined();
  expect(request).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(document.body.childElementCount).toBe(0);
});

test("GPC overrides Yes and even suppresses policy", async () => {
  saveChoice("yes");
  vi.stubGlobal("navigator", { globalPrivacyControl: true });
  await start();
  api().ready("page");
  expect(panel()).toBeFalsy();
  api().openChoices();
  expect(panel()?.textContent).toContain("Your browser asks sites");
  expect(request).not.toHaveBeenCalled();
});

test.each([
  { ...policy, enabled: false },
  { ...policy, purpose: PURPOSE + 1 },
  { ...policy, extra: true },
  null,
  "offline",
  "http",
])("fails closed for policy %j", async (value) => {
  if (value === "offline") request.mockRejectedValueOnce(new Error());
  else if (value === "http")
    request.mockResolvedValueOnce(Response.json(policy, { status: 500 }));
  else
    request.mockResolvedValueOnce(
      value ? Response.json(value) : new Response("{"),
    );
  saveChoice("yes");
  await start();
  api().ready("page");
  expect(panel()).toBeFalsy();
  expect(request).toHaveBeenCalledTimes(1);
  api().openChoices();
  expect(panel()?.textContent).toContain("We aren't counting visits");
  expect(currentPermission()).toBe("no");
  expect(request.mock.calls[1][0]).toBe(USAGE_URLS.choice);
});

test("ignoring and loading twice leave only the credentialless lookup", async () => {
  const write = vi.spyOn(document, "cookie", "set");
  await start();
  const first = api();
  vi.resetModules();
  await start();
  expect(api()).toBe(first);
  api().ready("page");
  expect(panel()).toBeTruthy();
  const writes = write.mock.calls.flat();
  expect(writes.every((s) => s.includes("Max-Age=0"))).toBe(true);
  expect(request.mock.calls).toEqual([
    [
      USAGE_URLS.policy,
      {
        credentials: "omit",
        signal: expect.any(AbortSignal),
        referrerPolicy: "no-referrer",
        redirect: "error",
        cache: "no-store",
      },
    ],
  ]);
  expect(window).not.toHaveProperty("gtag");
  expect(window).not.toHaveProperty("dataLayer");
});

test("Yes sends exact bytes then only the latest approved screen after 204", async () => {
  await start();
  api().ready("page");
  const reply = deferred();
  request.mockReturnValueOnce(reply.response);
  click("Yes");
  document.title = "secret title";
  history.replaceState(null, "", "/uk/research/secret?secret#secret");
  api().ready("article");
  expect(request).toHaveBeenCalledTimes(2);
  reply.finish(ok());
  await tick();
  const post = {
    credentials: "include",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
  };
  expect(request.mock.calls.slice(1)).toEqual([
    [
      USAGE_URLS.choice,
      {
        ...post,
        signal: expect.any(AbortSignal),
        body: '{"protocol":1,"purpose":1,"choice":"yes"}',
      },
    ],
    [
      USAGE_URLS.events,
      {
        ...post,
        body: '{"protocol":1,"event":"page_view","page":"research_article"}',
      },
    ],
  ]);
  expect(panel()).toBeFalsy();
  expect(root()?.textContent).toContain("Thanks. We'll count your visits.");
  history.pushState(null, "", "/us");
  api().ready("page");
  history.back();
  await new Promise((resolve) =>
    window.addEventListener("popstate", resolve, { once: true }),
  );
  api().ready("article");
  expect(request.mock.calls[3][1]?.body).toContain("website_home");
  expect(request.mock.calls[4]).toEqual(request.mock.calls[2]);
});

test.each([204, 500])("failed No beats late Yes (%i)", async (status) => {
  await start();
  const reply = deferred();
  request
    .mockReturnValueOnce(reply.response)
    .mockRejectedValueOnce(new Error());
  click("Yes");
  click("No");
  expect(currentPermission()).toBe("no");
  expect(request).toHaveBeenCalledTimes(2);
  await tick();
  reply.finish(new Response(null, { status }));
  await tick();
  expect(request.mock.calls[2][1]?.body).toBe(
    '{"protocol":1,"purpose":1,"choice":"no"}',
  );
  api().ready("page");
  expect(request).toHaveBeenCalledTimes(3);
  expect(currentPermission()).toBe("no");
  expect(panel()).toBeFalsy();
});

test("non-204 Yes rolls back and offers retry, unknown screen clears the view", async () => {
  await start();
  api().ready("page");
  request.mockResolvedValueOnce(new Response());
  click("Yes");
  await tick();
  expect(currentPermission()).toBe("ask");
  expect(panel()?.textContent).toContain("That didn't work. Please try again.");
  history.replaceState(null, "", "/us/secret");
  api().ready("page");
  click("Yes");
  await tick();
  expect(request).toHaveBeenCalledTimes(3);
});

const signals = ["focus", "visibilitychange", "pageshow"];
test.each(signals)("%s synchronizes another tab", async (event) => {
  await start();
  api().ready("page");
  saveChoice("yes");
  const target = event === "visibilitychange" ? document : window;
  target.dispatchEvent(new Event(event));
  expect(panel()).toBeFalsy();
  expect(request).toHaveBeenCalledTimes(1);
  api().ready("page");
  expect(request).toHaveBeenCalledTimes(2);
  api().openChoices();
  saveChoice("no");
  api().ready("page");
  target.dispatchEvent(new Event(event));
  expect(panel()).toBeFalsy();
  expect(request).toHaveBeenCalledTimes(2);
});

test("double Yes shares one request and holds views until it ends", async () => {
  await start();
  const first = deferred();
  request.mockReturnValueOnce(first.response);
  click("Yes");
  click("Yes");
  api().ready("page");
  expect(request).toHaveBeenCalledTimes(2);
  first.finish(ok());
  await tick();
  expect(request).toHaveBeenCalledTimes(3);
  expect(request.mock.calls[2][0]).toBe(USAGE_URLS.events);
});

test("another tab's Yes during policy never counts the pending view", async () => {
  const reply = deferred();
  request.mockReturnValueOnce(reply.response);
  await start();
  api().ready("page");
  saveChoice("yes");
  reply.finish(Response.json(policy));
  await tick();
  expect(request).toHaveBeenCalledTimes(1);
  api().ready("page");
  expect(request).toHaveBeenCalledTimes(2);
});

test("stored No stays quiet until manually changed", async () => {
  saveChoice("no");
  await start();
  api().ready("page");
  expect(panel()).toBeFalsy();
  expect(request).toHaveBeenCalledTimes(1);
  api().openChoices();
  window.dispatchEvent(new Event("focus"));
  expect(panel()?.textContent).toContain("You said no.");
  click("Yes");
  await tick();
  expect(request).toHaveBeenCalledTimes(3);
});

const stale = ["1.yes.2001-01-01", "2.yes.2099-01-01"];
test.each(stale)("asks again for %s", async (cookie) => {
  document.cookie = `${CHOICE_COOKIE}=${cookie}; Domain=policyengine.org; Path=/`;
  await start();
  api().ready("page");
  expect(panel()).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(1);
});

test.each(["/us", "/uk"])("slow policy and pending path %s", async (path) => {
  saveChoice("yes");
  usageReady("page");
  history.replaceState(null, "", path);
  const reply = deferred();
  request.mockReturnValueOnce(reply.response);
  await start();
  expect(window.policyengineUsagePending).toBeUndefined();
  expect(request).toHaveBeenCalledTimes(1);
  expect(panel()).toBeFalsy();
  reply.finish(Response.json(policy));
  await tick();
  expect(request).toHaveBeenCalledTimes(path === "/us" ? 2 : 1);
});

test("blocked cookies do not cause another question or an event", async () => {
  vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
  await start();
  click("Yes");
  await tick();
  window.dispatchEvent(new Event("focus"));
  api().ready("page");
  expect(panel()).toBeFalsy();
  expect(request).toHaveBeenCalledTimes(2);
});

const events = () =>
  request.mock.calls.filter(([url]) => url === USAGE_URLS.events);

test("repair: a fast No response must wait for a slow Yes", async () => {
  await start();
  const slow = deferred();
  request.mockReturnValueOnce(slow.response);
  click("Yes");
  click("No");
  await tick();
  expect(request).toHaveBeenCalledTimes(2);
  slow.finish(ok());
  await tick();
  expect(currentPermission()).toBe("no");
  expect(document.cookie).not.toContain(VISITOR_COOKIE);
  expect(request).toHaveBeenCalledTimes(3);
});

test("repair: a pending No finishes before a later Yes", async () => {
  await start();
  const slow = deferred();
  request.mockReturnValueOnce(slow.response);
  click("No");
  api().openChoices();
  click("Yes");
  expect(request).toHaveBeenCalledTimes(2);
  slow.finish(ok());
  await tick();
  expect(currentPermission()).toBe("yes");
  expect(document.cookie).toContain(VISITOR_COOKIE);
});

test("repair: a hung Yes aborts and releases No after eight seconds", async () => {
  await start();
  vi.useFakeTimers();
  request.mockReturnValueOnce(deferred().response);
  click("Yes");
  click("No");
  await vi.advanceTimersByTimeAsync(7999);
  expect(request).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(request.mock.calls[1][1]?.signal?.aborted).toBe(true);
  expect(request).toHaveBeenCalledTimes(3);
  expect(currentPermission()).toBe("no");
});

test("second repair: a shared No survives the Yes response cookies", async () => {
  await start();
  vi.useFakeTimers();
  document.cookie = `${VISIT_COOKIE}=123; Secure; Path=/`;
  const slow = deferred();
  request.mockReturnValueOnce(slow.response);
  api().ready("page");
  click("Yes");
  document.cookie = `${CHOICE_COOKIE}=1.no.2099-01-01; Domain=policyengine.org; Path=/`;
  await vi.advanceTimersByTimeAsync(200);
  expect(currentPermission()).toBe("no");
  expect(panel()).toBeFalsy();
  expect(request).toHaveBeenCalledTimes(2);
  slow.finish(ok());
  await vi.advanceTimersByTimeAsync(0);
  expect(request.mock.calls[2][1]?.body).toContain('"choice":"no"');
  expect(events()).toHaveLength(0);
  expect(currentPermission()).toBe("no");
  expect(document.cookie).not.toContain(VISITOR_COOKIE);
  expect(document.cookie).not.toContain(VISIT_COOKIE);
});

test("repair: Yes, Yes, No, Yes counts one ready once", async () => {
  await start();
  api().ready("page");
  for (const label of ["Yes", "Yes", "No", "Yes"]) {
    api().openChoices();
    click(label);
    await tick();
  }
  expect(events()).toHaveLength(1);
});

test("repair: navigation without ready invalidates the open view", async () => {
  await start();
  api().ready("page");
  history.pushState(null, "", "/uk");
  click("Yes");
  await tick();
  expect(events()).toHaveLength(0);
});

test("repair: failed retries restore No and announce each failure", async () => {
  saveChoice("no");
  await start();
  api().openChoices();
  for (let attempt = 0; attempt < 2; attempt++) {
    request.mockRejectedValueOnce(new Error());
    click("Yes");
    expect(panel()?.textContent).not.toContain("try again");
    await tick();
    expect(currentPermission()).toBe("no");
    expect(panel()?.textContent).toContain("You said no.");
    expect(panel()?.textContent).toContain("try again");
  }
});

test("repair: another tab can allow the next screen after a failure", async () => {
  await start();
  request.mockRejectedValueOnce(new Error());
  click("Yes");
  await tick();
  saveChoice("yes");
  window.dispatchEvent(new Event("focus"));
  expect(events()).toHaveLength(0);
  api().ready("page");
  expect(events()).toHaveLength(1);
});

test("repair: blocked storage gets an accurate announcement", async () => {
  vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
  await start();
  click("Yes");
  await tick();
  expect(root()?.querySelector("[role=status]")?.textContent).toBe(
    "Your browser didn't keep your answer, so we won't count your visits.",
  );
});

test("repair: prerender waits for activation", async () => {
  Object.defineProperty(document, "prerendering", {
    configurable: true,
    value: true,
  });
  try {
    await start();
    expect(api()).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  } finally {
    Reflect.deleteProperty(document, "prerendering");
  }
  document.dispatchEvent(new Event("prerenderingchange"));
  await tick();
  expect(panel()).toBeTruthy();
});

test("repair: nothing mounts while the parser is loading", async () => {
  const state = vi
    .spyOn(document, "readyState", "get")
    .mockReturnValue("loading");
  await start();
  openCookieChoices();
  expect(document.body.childElementCount).toBe(0);
  state.mockReturnValue("interactive");
  document.dispatchEvent(new Event("DOMContentLoaded"));
  await tick();
  expect(panel()?.textContent).toContain("Cookie choices");
});

test("repair: choices requested before the script can decline during policy", async () => {
  saveChoice("yes");
  openCookieChoices();
  const slow = deferred();
  request.mockReturnValueOnce(slow.response);
  await start();
  expect(panel()?.textContent).toContain("You said yes.");
  click("No");
  expect(currentPermission()).toBe("no");
  expect(request).toHaveBeenCalledTimes(2);
  slow.finish(Response.json(policy));
  await tick();
  expect(panel()).toBeFalsy();
});

test("repair: Yes waits for policy and runs once enabled", async () => {
  const slow = deferred();
  request.mockReturnValueOnce(slow.response);
  await start();
  api().openChoices();
  click("Yes");
  expect(request).toHaveBeenCalledTimes(1);
  expect(currentPermission()).toBe("ask");
  slow.finish(Response.json(policy));
  await tick();
  expect(currentPermission()).toBe("yes");
  expect(request).toHaveBeenCalledTimes(2);
});

test("repair: policy timeout cancels pending Yes and shows off", async () => {
  vi.useFakeTimers();
  request.mockReturnValueOnce(deferred().response);
  await import("@/lib/usage/browser");
  api().openChoices();
  click("Yes");
  await vi.advanceTimersByTimeAsync(5000);
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(panel()?.textContent).toContain("We aren't counting");
  expect(request).toHaveBeenCalledTimes(1);
});

test("second repair: leaving a pending Yes asks again on restart", async () => {
  await start();
  vi.useFakeTimers();
  request.mockReturnValueOnce(deferred().response);
  click("Yes");
  document.body.replaceChildren();
  delete window.policyengineUsage;
  vi.resetModules();
  await import("@/lib/usage/browser");
  await vi.advanceTimersByTimeAsync(0);
  expect(panel()).toBeTruthy();
  expect(currentPermission()).toBe("ask");
});

test("second repair: failed Yes restores the original last day", async () => {
  saveChoice("no", "2099-01-01");
  await start();
  api().openChoices();
  request.mockRejectedValueOnce(new Error());
  click("Yes");
  expect(currentPermission()).toBe("ask");
  await tick();
  expect(storedChoice()).toMatchObject({ answer: "no", lastDay: "2099-01-01" });
});

test("second repair: No just before failure wins before the first poll", async () => {
  await start();
  request.mockRejectedValueOnce(new Error());
  click("Yes");
  saveChoice("no");
  await tick();
  expect(request.mock.calls[2]?.[1]?.body).toContain('"choice":"no"');
  expect(panel()).toBeFalsy();
});

test("second repair: blocked cookies and throwing locks", async () => {
  vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
  vi.stubGlobal("navigator", {
    get locks() {
      throw new Error("blocked");
    },
  });
  await start();
  click("Yes");
  await tick();
  window.dispatchEvent(new Event("pageshow"));
  api().ready("page");
  expect(root()?.querySelector("[role=status]")?.textContent).toBe(
    "Your browser didn't keep your answer, so we won't count your visits.",
  );
  expect(panel()).toBeFalsy();
  expect(events()).toHaveLength(0);
});

test("second repair: off after stored Yes respects focus outside", async () => {
  saveChoice("yes");
  const slow = deferred();
  request.mockReturnValueOnce(slow.response);
  await start();
  api().openChoices();
  const outside = document.createElement("button");
  document.body.append(outside);
  outside.focus();
  slow.finish(Response.json({ ...policy, enabled: false }));
  await tick();
  expect(panel()?.textContent).toContain("We aren't counting");
  expect(document.activeElement).toBe(outside);
  expect(currentPermission()).toBe("no");
});
