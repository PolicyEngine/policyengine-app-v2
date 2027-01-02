import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/us"),
  useRouter: vi.fn(() => ({ push: vi.fn(), replace: vi.fn() })),
}));

import Header from "@/components/Header";

const PAGES = [
  ["How it works", ""],
  ["What we cover", "/rules/coverage"],
  ["Data", "/data/pipeline"],
  ["Assumptions", "/behavioral"],
  ["Checks and limits", "/data/validation"],
  ["Rules overview", "/rules"],
  ["Parameters", "/rules/parameters"],
  ["Variables", "/rules/variables"],
  ["Data overview", "/data"],
  ["Calibration targets", "/data/calibration"],
];

const rowsOf = (list: HTMLElement) =>
  within(list)
    .getAllByRole("link")
    .map((link) => [link.textContent, link.getAttribute("href")]);

function desktopRows() {
  const nav = screen.getByTestId("desktop-nav");
  fireEvent.click(within(nav).getByRole("button", { name: "Model" }));
  return within(nav).getByRole("link", { name: "How it works" }).parentElement!;
}

function phoneRows() {
  fireEvent.click(screen.getByRole("button", { name: "Toggle navigation" }));
  const panel = screen.getByText("Menu").parentElement!.parentElement!;
  return within(panel).getByText("Model").parentElement!;
}

describe("Model menu", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.mocked(usePathname).mockReturnValue("/us");
  });

  // The model pages exist for the US and the UK only.
  test.each([
    ["/us", "us"],
    ["/uk", "uk"],
    ["/ca", "us"],
  ])(
    "given %s then both menus list every /%s model page in order",
    (path, country) => {
      vi.mocked(usePathname).mockReturnValue(path);
      const expected = PAGES.map(([label, page]) => [
        label,
        `/${country}/model${page}`,
      ]);
      render(<Header />);
      expect(rowsOf(desktopRows())).toEqual(expected);
      expect(rowsOf(phoneRows())).toEqual(expected);
    },
  );

  test("given a short window then the desktop panel scrolls inside it", () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(418);
    vi.stubGlobal("innerHeight", 400);
    vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => {
      run(0);
      return 0;
    });
    render(<Header />);
    const panel = desktopRows().parentElement!;
    expect(panel.style.overflowY).toBe("auto");
    expect(parseFloat(panel.style.maxHeight)).toBeLessThan(350);

    vi.stubGlobal("innerHeight", 900);
    act(() => void window.dispatchEvent(new Event("resize")));
    expect(panel.style.overflowY).toBe("hidden");
    expect(panel.style.maxHeight).toBe("418px");
  });
});
