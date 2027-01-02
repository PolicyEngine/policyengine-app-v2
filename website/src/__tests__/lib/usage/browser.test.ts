// @vitest-environment-options {"url":"https://www.policyengine.org/us"}
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  CHOICE_COOKIE,
  PROTOCOL,
  PURPOSE,
  USAGE_URLS,
} from "@/lib/usage/contract";
import {
  clearChoice,
  currentPermission,
  saveChoice,
} from "@/lib/usage/permission";
import { usageReady } from "@/lib/usage/ready";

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
  vi.stubGlobal("fetch", request);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearChoice();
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
      { ...post, body: '{"protocol":1,"purpose":1,"choice":"yes"}' },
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
  expect(request.mock.calls[2][1]?.body).toBe(
    '{"protocol":1,"purpose":1,"choice":"no"}',
  );
  await tick();
  reply.finish(new Response(null, { status }));
  await tick();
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

test("a late first Yes cannot release a second pending Yes", async () => {
  await start();
  const first = deferred();
  const last = deferred();
  request
    .mockReturnValueOnce(first.response)
    .mockReturnValueOnce(last.response);
  click("Yes");
  click("Yes");
  first.finish(ok());
  await tick();
  api().ready("page");
  expect(request).toHaveBeenCalledTimes(3);
  last.finish(ok());
  await tick();
  expect(request).toHaveBeenCalledTimes(4);
  expect(request.mock.calls[3][0]).toBe(USAGE_URLS.events);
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
