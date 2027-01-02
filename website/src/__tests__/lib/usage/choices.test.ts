import { beforeEach, expect, test, vi } from "vitest";
import { createChoices } from "@/lib/usage/choices";

const opener = document.createElement("button");
beforeEach(() => {
  document.body.replaceChildren(opener);
  opener.focus();
});

function root() {
  return document.body.firstElementChild!.shadowRoot!;
}

test("the labelled banner comes first without moving or trapping focus", () => {
  history.replaceState(null, "", "/uk/team");
  const click = vi.fn();
  createChoices(click).show("ask", false);
  expect(document.activeElement).toBe(opener);
  const panel = root().querySelector("section")!;
  expect(panel.getAttribute("aria-labelledby")).toBe("question");
  expect(root().getElementById("question")?.textContent).toBe(
    "May we count your visits?",
  );
  expect(panel.textContent).toContain("Google Analytics");
  const buttons = Array.from(panel.querySelectorAll("button"));
  expect(buttons.map((b) => b.textContent)).toEqual(["Yes", "No"]);
  expect(buttons[0].attributes.length + buttons[1].attributes.length).toBe(0);
  const css = root().querySelector("style")!.textContent!;
  expect(css).toMatch(/button\s*{[^}]*min-height: 44px/);
  expect(css).toContain("max-height: 50vh");
  expect(css).toContain(":focus-visible");
  const link = panel.querySelector("a")!;
  expect(link.textContent).toBe("Privacy policy");
  expect(link.href).toBe("https://www.policyengine.org/uk/privacy");
  expect(link.target).toBe("");
  panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  expect(panel.isConnected).toBe(true);
  buttons.forEach((button) => button.click());
  expect(click.mock.calls).toEqual([["yes"], ["no"]]);
});

test("manual choices show the answer and restore focus on Escape", () => {
  history.replaceState(null, "", "/ca");
  const choices = createChoices(vi.fn());
  choices.show("yes", true);
  const panel = root().querySelector("section")!;
  expect(root().activeElement).toBe(panel);
  expect(panel.querySelector("h2")?.textContent).toBe("Cookie choices");
  expect(panel.textContent).toContain("You said yes.");
  expect(panel.querySelector("a")?.pathname).toBe("/us/privacy");
  panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  expect(document.activeElement).toBe(opener);
  expect(panel.isConnected).toBe(false);
  choices.show("no", true);
  expect(panel.textContent).toContain("You said no.");
  choices.thanks("no");
  expect(root().querySelector("[aria-live=polite]")?.textContent).toBe(
    "We won't count your visits.",
  );
  expect(document.activeElement).toBe(opener);
});

test.each(["signal", "off"] as const)("%s allows only Close", (state) => {
  createChoices(vi.fn()).show(state, true);
  const actions = root().querySelectorAll("button,a");
  expect(actions).toHaveLength(1);
  expect(actions[0].textContent).toBe("Close");
  (actions[0] as HTMLElement).click();
  expect(document.activeElement).toBe(opener);
  expect(root().querySelector("section")).toBeNull();
});

const css = () => root().querySelector("style")!.textContent!;

test("repair: host and spacer have custom element names", () => {
  createChoices(vi.fn()).show("ask", false);
  expect(root().host.localName).toContain("-");
  expect(document.body.lastElementChild?.localName).toContain("-");
});

test("repair: only manual choices float over dialogs", () => {
  const choices = createChoices(vi.fn());
  choices.show("ask", false);
  const panel = root().querySelector("section")!;
  expect(panel.style.zIndex).toBe("20");
  choices.show("ask", true);
  expect(Number(panel.style.zIndex)).toBeGreaterThan(2000);
});

test("repair: scroll text separately above equal columns and a second row", () => {
  createChoices(vi.fn()).show("ask", true);
  const panel = root().querySelector("section")!;
  const [yes, no, close] = panel.querySelectorAll("button");
  expect(panel.firstElementChild?.localName).toBe("article");
  expect(yes.parentElement).toBe(no.parentElement);
  expect(yes.parentElement?.nextElementSibling).toBe(close.parentElement);
  expect(close.parentElement).toBe(panel.querySelector("a")?.parentElement);
  expect(css()).toMatch(/article\s*{[^}]*overflow: auto/);
  expect(css()).toContain("grid-template-columns: repeat(2, minmax(0, 1fr))");
  expect(css()).toContain("border-top: 1px solid");
});

function covered() {
  const choices = createChoices(vi.fn());
  choices.show("ask", false);
  const panel = root().querySelector("section")!;
  panel.getBoundingClientRect = () => new DOMRect(0, 400, 500, 200);
  opener.getBoundingClientRect = () => new DOMRect(10, 450, 100, 44);
  opener.scrollIntoView = vi.fn();
  document.elementFromPoint = vi.fn(() => root().host);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
  opener.blur();
  return choices;
}

test("repair: reveal covered focus only while the panel is visible", () => {
  const choices = covered();
  opener.focus();
  expect(opener.scrollIntoView).toHaveBeenCalledTimes(1);
  choices.close();
  opener.blur();
  opener.focus();
  expect(opener.scrollIntoView).toHaveBeenCalledTimes(1);
});

test("repair: forced colors preserve borders and print hides choices", () => {
  createChoices(vi.fn()).show("ask", false);
  expect(css()).toMatch(/button\s*{[^}]*border: 1px solid transparent/);
  expect(css()).toMatch(/@media print\s*{\s*:host\s*{\s*display: none/);
});

test("second repair: pointer focus stays still", () => {
  const choices = covered();
  document.dispatchEvent(new Event("pointerdown"));
  opener.focus();
  expect(opener.scrollIntoView).not.toHaveBeenCalled();
  choices.close();
});

test("second repair: keyboard focus above the panel stays still", () => {
  const choices = covered();
  document.elementFromPoint = () => opener;
  opener.focus();
  expect(opener.scrollIntoView).not.toHaveBeenCalled();
  choices.close();
});

test("second repair: nearest scroll temporarily clears the panel", () => {
  const choices = covered();
  opener.style.scrollMarginBottom = "3px";
  let margin = "";
  opener.scrollIntoView = vi.fn(() => {
    margin = opener.style.scrollMarginBottom;
  });
  opener.focus();
  expect(opener.scrollIntoView).toHaveBeenCalledWith(
    expect.objectContaining({ block: "nearest" }),
  );
  expect(margin).toBe("208px");
  expect(opener.style.scrollMarginBottom).toBe("3px");
  choices.close();
});

test.each(["yes", "no"] as const)(
  "second repair: the fixed answer describes choices for %s",
  (answer) => {
    createChoices(vi.fn()).show(answer, true);
    const panel = root().querySelector("section")!;
    const line = panel.querySelector("footer div")!.previousElementSibling!;
    expect(line.textContent).toBe(`You said ${answer}.`);
    expect(panel.getAttribute("aria-describedby")).toBe(line.id);
  },
);

test("second repair: the heading names the scroll area", () => {
  createChoices(vi.fn()).show("ask", false);
  expect(root().querySelector("article")?.getAttribute("aria-labelledby")).toBe(
    root().querySelector("h2")!.id,
  );
});

test("second repair: failed Yes keeps the button and updates the line", () => {
  const choices = createChoices(vi.fn());
  choices.show("yes", true);
  const yes = root().querySelector("button")!;
  yes.focus();
  choices.failed("no");
  expect(root().activeElement).toBe(yes);
  expect(root().querySelector("footer")?.textContent).toContain("You said no.");
  expect(root().querySelector("[role=alert]")?.textContent).toContain(
    "try again",
  );
});

test.each(["close", "failed"] as const)(
  "second repair: %s leaves outside focus alone",
  (action) => {
    const choices = createChoices(vi.fn());
    choices.show("ask", true);
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    choices[action]();
    expect(document.activeElement).toBe(outside);
  },
);

test("second repair: off keeps focus inside only while still there", () => {
  const choices = createChoices(vi.fn());
  choices.show("ask", true);
  root().querySelector("button")!.focus();
  choices.show("off", true);
  expect(root().activeElement).toBe(root().querySelector("section"));
  opener.focus();
  choices.show("off", true);
  expect(document.activeElement).toBe(opener);
});

test("second repair: automatic choices rise only during focus", () => {
  createChoices(vi.fn()).show("ask", false);
  const panel = root().querySelector("section")!;
  for (const button of panel.querySelectorAll("button")) {
    button.focus();
    expect(Number(panel.style.zIndex)).toBeGreaterThan(2000);
  }
  opener.focus();
  expect(panel.style.zIndex).toBe("20");
});
