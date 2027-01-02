import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import EventsClient from "../../app/[countryId]/events/EventsClient";

vi.mock("@/data/events.json", () => ({
  default: [
    {
      title: "First webinar",
      date: "2026-03-03",
      type: "webinar",
      location: "Virtual",
      host: "PolicyEngine",
      recordingUrl: "https://www.youtube.com/watch?v=first-01",
      slidesUrl: "https://policyengine.org/slides/first",
      image: "first.jpg",
      tags: ["us"],
    },
    {
      title: "Second webinar",
      date: "2026-02-02",
      type: "webinar",
      location: "Virtual",
      host: "Second host",
      recordingUrl: "https://youtu.be/second-02",
      tags: ["us"],
    },
    {
      title: "Talk without links",
      date: "2026-01-01",
      type: "talk",
      location: "Virtual",
      host: "PolicyEngine",
      tags: ["us"],
    },
    {
      title: "Talk with slides",
      date: "2026-01-01",
      type: "talk",
      location: "Virtual",
      host: "PolicyEngine",
      slidesUrl: "https://policyengine.org/slides/talk",
      tags: ["uk"],
    },
  ],
}));

const FIRST_PLAYER =
  "https://www.youtube.com/embed/first-01?modestbranding=1&rel=0&autoplay=1";
const SECOND_PLAYER =
  "https://www.youtube.com/embed/second-02?modestbranding=1&rel=0&autoplay=1";

const playButton = (title: string) =>
  screen.getByRole("button", { name: `Play recording: ${title}` });

const cardLink = (title: string) =>
  screen.getByRole("link", { name: new RegExp(title) });

/** The address of every frame on the page. */
const frames = () =>
  Array.from(document.querySelectorAll("iframe"), (frame) =>
    frame.getAttribute("src"),
  );

/** What the Tab key has reached, in words. */
const focused = () =>
  document.activeElement?.getAttribute("aria-label") ??
  document.activeElement?.getAttribute("title") ??
  document.activeElement?.getAttribute("href");

beforeAll(() => {
  // jsdom has no PointerEvent, so fired pointer events lose pointerType.
  if (!("PointerEvent" in window)) {
    class PointerEvent extends MouseEvent {
      pointerType: string;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerType = init.pointerType ?? "";
      }
    }
    Object.defineProperty(window, "PointerEvent", {
      value: PointerEvent,
      configurable: true,
    });
  }
});

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

describe("event recordings", () => {
  test("given the pointer over a card then no player loads", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);

    await user.hover(screen.getByAltText("First webinar — PolicyEngine"));
    expect(frames()).toEqual([]);
    await user.hover(playButton("First webinar"));
    expect(frames()).toEqual([]);
    await user.hover(screen.getByText("First webinar"));
    expect(frames()).toEqual([]);
  });

  test("given a touch on the button that is called off then no player loads", () => {
    render(<EventsClient countryId="us" />);
    const button = playButton("First webinar");

    fireEvent.pointerDown(button, { pointerType: "touch" });
    fireEvent.touchStart(button);
    expect(frames()).toEqual([]);
    fireEvent.touchCancel(button);
    fireEvent.pointerCancel(button, { pointerType: "touch" });

    expect(frames()).toEqual([]);
  });

  test("given the page as the server sends it then no link sits in another and nothing loads from YouTube", () => {
    const page = new DOMParser().parseFromString(
      renderToString(<EventsClient countryId="all" />),
      "text/html",
    );

    // A browser closes a link that meets another one and leaves an empty copy.
    const links = Array.from(page.querySelectorAll("a"));
    expect(links.map((link) => link.textContent)).not.toContain("");
    expect(links).toHaveLength(7);
    expect(page.querySelector("a button")).toBeNull();
    const loaded = Array.from(
      page.querySelectorAll("[src], [srcset], link[href]"),
      (element) =>
        ["src", "srcset", "href"]
          .map((name) => element.getAttribute(name) ?? "")
          .join(" "),
    );
    expect(loaded).not.toHaveLength(0);
    expect(loaded.join("\n")).not.toMatch(/youtu|ytimg/);
  });

  test("given the focus on a card's link or button then no player loads", () => {
    render(<EventsClient countryId="us" />);

    act(() => cardLink("First webinar").focus());
    expect(frames()).toEqual([]);
    act(() => playButton("First webinar").focus());
    expect(playButton("First webinar")).toHaveFocus();
    expect(frames()).toEqual([]);
  });

  test("given the Tab key then it reaches the button, the card's link and its smaller links, and no player loads", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);
    act(() => screen.getByRole("button", { name: "UK" }).focus());

    const reached = [];
    for (let i = 0; i < 7; i += 1) {
      await user.tab();
      reached.push(focused());
      expect(frames()).toEqual([]);
    }

    expect(reached).toEqual([
      "Play recording: First webinar",
      "https://www.youtube.com/watch?v=first-01",
      "https://www.youtube.com/watch?v=first-01",
      "https://policyengine.org/slides/first",
      "Play recording: Second webinar",
      "https://youtu.be/second-02",
      "https://youtu.be/second-02",
    ]);
  });

  test("given a click on the button then one player loads and takes the focus", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);

    await user.click(playButton("First webinar"));

    expect(frames()).toEqual([FIRST_PLAYER]);
    expect(screen.getByTitle("First webinar recording")).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: "Play recording: First webinar" }),
    ).not.toBeInTheDocument();
  });

  test.each(["{Enter}", " "])(
    "given the key %j on the button then the player loads",
    async (key) => {
      const user = userEvent.setup();
      render(<EventsClient countryId="us" />);

      act(() => playButton("First webinar").focus());
      await user.keyboard(key);

      expect(frames()).toEqual([FIRST_PLAYER]);
    },
  );

  test("given a play button then it sits outside every link", () => {
    render(<EventsClient countryId="us" />);

    const buttons = screen.getAllByRole("button", { name: /^Play recording/ });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button.closest("a")).toBeNull();
    }
  });

  test("given the foot of a card then only its links take a click from the card's own link", () => {
    render(<EventsClient countryId="us" />);

    const slides = screen.getByRole("link", { name: "Slides →" });
    expect(slides).toHaveStyle({ pointerEvents: "auto" });
    expect(slides.parentElement).toHaveStyle({
      position: "absolute",
      pointerEvents: "none",
    });
    expect(cardLink("First webinar")).not.toContainElement(slides);
  });

  test("given a playing recording then it keeps its player when the pointer or the focus leaves the card", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);
    await user.click(playButton("First webinar"));
    const player = screen.getByTitle("First webinar recording");

    // The pointer is on the player before it leaves the card.
    await user.hover(player);
    await user.hover(screen.getByText("Second webinar"));
    act(() => screen.getByRole("button", { name: "US" }).focus());

    expect(screen.getByTitle("First webinar recording")).toBe(player);
    expect(frames()).toEqual([FIRST_PLAYER]);
  });

  test("given a playing recording then it keeps its player after a click on its own card's text", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);
    await user.click(playButton("First webinar"));

    await user.click(screen.getByText("First webinar"));

    expect(frames()).toEqual([FIRST_PLAYER]);
  });

  test("given the focus moves from the player to another part of the page then the card shrinks back", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);
    await user.click(playButton("First webinar"));
    const card = screen
      .getByTitle("First webinar recording")
      .closest('[style*="z-index"]');
    expect(card).toHaveStyle({ zIndex: 50 });

    // Only the arrival is reported, as when the focus comes out of a frame.
    fireEvent.focusIn(screen.getByRole("button", { name: "US" }));

    expect(card).toHaveStyle({ zIndex: 1 });
    expect(frames()).toEqual([FIRST_PLAYER]);
  });

  test("given a second recording started then the first player goes", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);

    await user.click(playButton("First webinar"));
    await user.click(playButton("Second webinar"));

    expect(frames()).toEqual([SECOND_PLAYER]);
    expect(playButton("First webinar")).toBeInTheDocument();
  });

  test("given a click on another card then the player goes", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);
    await user.click(playButton("First webinar"));
    expect(frames()).toEqual([FIRST_PLAYER]);

    await user.click(screen.getByText("Talk without links"));

    expect(frames()).toEqual([]);
  });

  test("given another location chosen then the player goes and doesn't come back by itself", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);
    await user.click(playButton("First webinar"));
    expect(frames()).toEqual([FIRST_PLAYER]);

    await user.click(screen.getByRole("button", { name: "All" }));
    expect(frames()).not.toContain(FIRST_PLAYER);
    await user.click(screen.getByRole("button", { name: "US" }));
    expect(frames()).toEqual([]);
  });

  test("given the reader leaves the page then the player goes", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<EventsClient countryId="us" />);
    await user.click(playButton("First webinar"));
    expect(frames()).toEqual([FIRST_PLAYER]);

    unmount();

    expect(frames()).toEqual([]);
  });

  test("given a recording without a picture then the card shows the host and the button works", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);

    const button = playButton("Second webinar");
    expect(button.parentElement).toHaveTextContent("Second host");
    expect(button.parentElement?.querySelector("img")).toBeNull();

    await user.click(button);
    expect(frames()).toEqual([SECOND_PLAYER]);
  });

  test("given a picture that fails to load then the card shows the host and the button works", async () => {
    const user = userEvent.setup();
    render(<EventsClient countryId="us" />);

    fireEvent.error(screen.getByAltText("First webinar — PolicyEngine"));
    const button = playButton("First webinar");
    expect(button.parentElement).toHaveTextContent("PolicyEngine");
    expect(button.parentElement?.querySelector("img")).toBeNull();

    await user.click(button);
    expect(frames()).toEqual([FIRST_PLAYER]);
  });
});
