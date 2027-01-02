import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/us"),
  useRouter: vi.fn(() => ({ push: vi.fn(), replace: vi.fn() })),
}));

import Header from "@/components/Header";

describe("Header", () => {
  test("uses border-box sizing with responsive inline padding", () => {
    const { container } = render(<Header />);

    const header = container.querySelector('[data-testid="site-header"]');
    expect(header).toHaveStyle({
      width: "100%",
      boxSizing: "border-box",
      paddingInline: "clamp(16px, 4vw, 32px)",
    });
  });

  test("does not force desktop navigation to display via inline styles", () => {
    render(<Header />);

    expect(screen.getByTestId("desktop-nav")).not.toHaveStyle({
      display: "flex",
    });
    expect(screen.getByTestId("mobile-controls")).toBeInTheDocument();
  });

  test("given the phone menu then Model reaches every model page", () => {
    const { container } = render(<Header />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle navigation" }));
    for (const trigger of screen.getAllByRole("button", { name: /^Model/ })) {
      fireEvent.click(trigger);
    }
    const links = [...container.ownerDocument.querySelectorAll("a")].map(
      (link) => link.getAttribute("href"),
    );
    for (const page of [
      "",
      "/rules",
      "/rules/coverage",
      "/rules/parameters",
      "/rules/variables",
      "/data",
      "/data/pipeline",
      "/data/calibration",
      "/data/validation",
      "/behavioral",
    ]) {
      expect(links).toContain(`/us/model${page}`);
    }
  });

  test("keeps the mobile menu panel within the viewport", () => {
    render(<Header />);

    const buttons = screen.getAllByRole("button");
    const menuButton = buttons.find(
      (button) => button.getAttribute("aria-label") === "Toggle navigation",
    );

    expect(menuButton).toBeDefined();
    fireEvent.click(menuButton!);

    expect(screen.getByText("Menu").parentElement?.parentElement).toHaveStyle({
      width: "min(300px, calc(100vw - 24px))",
      maxWidth: "100vw",
      boxSizing: "border-box",
    });
  });

  test("keeps the menu visible when opened", () => {
    render(<Header />);

    const buttons = screen.getAllByRole("button");
    const menuButton = buttons.find(
      (button) => button.getAttribute("aria-label") === "Toggle navigation",
    );

    expect(menuButton).toBeDefined();
    fireEvent.click(menuButton!);

    expect(screen.getByTestId("site-header")).not.toHaveStyle({ opacity: "0" });
    expect(screen.getByText("Menu")).toBeVisible();
  });

  test("Tab enters only the open drawer and closing restores focus", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Header />
        <button>After header</button>
      </>,
    );
    const trigger = screen.getByRole("button", { name: "Toggle navigation" });
    const after = screen.getByRole("button", { name: "After header" });
    trigger.focus();
    await user.tab();
    expect(after).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const close = screen.getByRole("button", { name: "Close menu" });
    expect(close.closest("[inert]")).toBeNull();
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab();
    expect(document.activeElement).toHaveAccessibleName("Research");

    await user.click(close);
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(close.closest("[inert]")).not.toBeNull();
    await user.tab();
    expect(after).toHaveFocus();
  });
});
