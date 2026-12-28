import { createContext, type ReactNode } from 'react';

export interface ReportLook {
  /**
   * 'app': a report's charts and tables as app v3's own pages draw them.
   * 'article': as a research post draws a figure, on a published report's
   * public page.
   */
  look: 'app' | 'article';
  /** What the page's author wrote under the figure. Only an article has one. */
  caption?: ReactNode;
  /** The figure's title, in place of its own: whose household it is about, or what it charts. */
  title?: string;
}

/** How the charts and tables of a report below are drawn. */
export const ReportLookContext = createContext<ReportLook>({ look: 'app' });
