import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import NotFound from "../../app/not-found";

const GA_DISABLE_FLAG = "ga-disable-G-2YHG89FY0N";

describe("NotFound", () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>)[GA_DISABLE_FLAG];
    window.history.replaceState(null, "", "/");
  });

  test("renders page not found heading", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /page not found/i,
    );
  });

  test("keeps only the path of the address and stays out of Google Analytics", () => {
    window.history.replaceState(null, "", "/uk/no-such-page?made_up=1#also=2");
    const { container } = render(<NotFound />);

    // React doesn't run a script it renders in the browser, so run its text.
    const script = container.querySelector("script")?.textContent ?? "";
    new Function(script)();

    expect(window.location.pathname).toBe("/uk/no-such-page");
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("");
    expect(
      (window as unknown as Record<string, unknown>)[GA_DISABLE_FLAG],
    ).toBe(true);
  });
});
