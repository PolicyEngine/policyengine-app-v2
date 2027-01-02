import { USAGE_ORIGIN, type StoredChoice } from "./contract";

const copy = [
  "If you say yes, PolicyEngine will use cookies and Google Analytics to count browsers, visits and page views on our website and calculator. We use the totals to improve our work and to report to funders and the public.",
  'We send Google a random browser number, a number for each visit, a broad country group, and the page or kind of page you open, such as "household calculator" or "report". Google can see when you visit and link your page views across visits, and between our website and calculator. We don\'t send your IP address, your account, anything you enter or search for, your results, or which household, report or article you open.',
  "The analytics cookies last up to six months. We also remember a Yes or No for up to six months. Everything works the same either way, and you can change your answer at any time in Cookie choices.",
];

const styles = `
  :host { all: initial; display: block; height: 0; }
  section {
    position: fixed; inset: auto 0 0; z-index: 2147483647;
    margin: auto; box-sizing: border-box; max-width: 56rem;
    max-height: 50vh; max-height: 50dvh; overflow: auto;
    padding: 1rem; background: white; color: #101828;
    border: 1px solid #285e61; overflow-wrap: anywhere;
    font: 1rem/1.55 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  h2 { font-size: 1.25rem; margin: 0; }
  p { margin: 0.75rem 0; }
  div { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
  button {
    font: inherit; cursor: pointer; width: 6em; min-height: 44px;
    background: #285e61; color: white; border: 0; border-radius: 0.375rem;
  }
  a { color: #285e61; }
  :focus-visible { outline: 3px solid #101828; outline-offset: 3px; }
  [role=status] { position: absolute; width: 1px; height: 1px; overflow: hidden; }
`;

type Answer = StoredChoice["answer"];
type State = Answer | "ask" | "signal" | "off";

export function createChoices(answer: (value: Answer) => void) {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = styles;
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const panel = document.createElement("section");
  panel.setAttribute("aria-labelledby", "question");
  const space = document.createElement("div");
  const error = document.createElement("p");
  error.setAttribute("role", "alert");
  root.append(style, status);
  let previous: Element | null = null;

  function resize() {
    space.style.height = panel.offsetHeight + "px";
  }
  const observer =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);

  function close() {
    observer?.disconnect();
    panel.remove();
    space.remove();
    if (previous instanceof HTMLElement) previous.focus();
    previous = null;
  }

  panel.onkeydown = (event) => {
    if (previous && event.key === "Escape") close();
  };

  function show(state: State, manual: boolean) {
    if (manual) previous ??= document.activeElement;
    document.body.prepend(host);
    status.textContent = "";
    const heading = document.createElement("h2");
    heading.id = "question";
    heading.textContent = manual
      ? "Cookie choices"
      : "May we count your visits?";
    panel.replaceChildren(heading);
    const actions = document.createElement("div");
    function paragraph(text: string) {
      const p = document.createElement("p");
      p.textContent = text;
      panel.append(p);
    }
    function button(label: string, click: () => void) {
      const control = document.createElement("button");
      control.textContent = label;
      control.onclick = click;
      actions.append(control);
    }
    if (state === "signal") {
      paragraph(
        "Your browser asks sites not to share your data, so we don't count your visits.",
      );
    } else if (state === "off") {
      paragraph("We aren't counting visits at the moment.");
    } else {
      if (manual) paragraph("May we count your visits?");
      copy.forEach(paragraph);
      if (state !== "ask") paragraph(`You said ${state}.`);
      error.textContent = "";
      panel.append(error);
      button("Yes", () => answer("yes"));
      button("No", () => answer("no"));
      const link = document.createElement("a");
      const country = location.pathname.split("/")[1] === "uk" ? "uk" : "us";
      link.href = `${USAGE_ORIGIN}/${country}/privacy`;
      link.textContent = "Privacy policy";
      actions.append(link);
    }
    if (manual) button("Close", close);
    panel.append(actions);
    root.append(panel);
    document.body.append(space);
    resize();
    observer?.observe(panel);
    if (manual) {
      panel.tabIndex = -1;
      panel.focus();
    }
  }

  return {
    show,
    close,
    failed() {
      if (!panel.isConnected) show("ask", false);
      error.textContent = "That didn't work. Please try again.";
    },
    thanks(value: Answer) {
      close();
      status.textContent =
        value === "yes"
          ? "Thanks. We'll count your visits."
          : "We won't count your visits.";
    },
  };
}
