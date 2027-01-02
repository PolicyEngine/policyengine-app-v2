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
  expect(css).toMatch(/button\s*{[^}]*width: 6em; min-height: 44px/);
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
