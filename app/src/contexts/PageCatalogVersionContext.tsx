import { createContext, useContext } from 'react';

/**
 * API v2's running .py version, as the website's server read it for this
 * page (the calculator's country layout), or null: on the 'v1' routes, when
 * the server could not read it, and outside the calculator's country pages.
 *
 * App v3 names it in its catalog reads (the model catalog and the search
 * file), so the browser never reads the running version itself.
 */
export const PageCatalogVersionContext = createContext<string | null>(null);

/** The version the page's server read, or null when it has none. */
export function usePageCatalogVersion(): string | null {
  return useContext(PageCatalogVersionContext);
}
