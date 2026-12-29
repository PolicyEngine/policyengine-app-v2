import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Stack, TabsContent, TabsList, TabsTrigger, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  REPORT_OVERVIEW_TAB,
  REPORT_PYTHON_CODE_TAB,
  REPORT_RUN_HISTORY_TAB,
  REPORT_SETTINGS_TAB,
  useReportTabHistory,
} from '@/hooks/useReportTabHistory';

/**
 * The page tabs of a report: an economy report's sections (ReportView),
 * and a household report's Overview, outputs and Run history. Each tab
 * opened is in the URL (`?tab=`), so Back and Forward move between them.
 */

/** One of a report page's tabs. */
export interface ReportTabSection {
  id: string;
  label: string;
}

/** The tab a report opens on. */
export const OVERVIEW_SECTION: ReportTabSection = { id: REPORT_OVERVIEW_TAB, label: 'Overview' };

/** The tab holding Python code that calculates the report, after its sections and before Run history. */
export const PYTHON_CODE_SECTION: ReportTabSection = {
  id: REPORT_PYTHON_CODE_TAB,
  label: 'Python',
};

/** The tab listing a report's runs, after its sections and Python code, for a report with more than one. */
export const RUN_HISTORY_SECTION: ReportTabSection = {
  id: REPORT_RUN_HISTORY_TAB,
  label: 'Run history',
};

/** The tab holding the owner's settings of their saved report, after every other. */
export const SETTINGS_SECTION: ReportTabSection = {
  id: REPORT_SETTINGS_TAB,
  label: 'Report settings',
};

/** A section's heading, which a link to the section scrolls to. */
export function ReportSectionHeading({ id, title }: { id: string; title: string }) {
  return (
    <Title
      id={id}
      order={2}
      style={{
        margin: 0,
        fontSize: typography.fontSize.xl,
        scrollMarginTop: 96,
      }}
    >
      {title}
    </Title>
  );
}

export interface ReportTabs {
  /** The tab the URL names, else the Overview. */
  activeTab: string;
  /** The tabs opened so far, whose content stays drawn when another opens. */
  visitedTabs: ReadonlySet<string>;
  /** Opens a tab, as a click or a keyboard move does. */
  selectTab: (tab: string) => void;
  /** Given to each tab's focus event, so a tab reached by keyboard is told apart from a click. */
  markTabFocused: () => void;
}

/**
 * Which of a report page's tabs is open, and how to open another: each
 * opened by a click is a new history entry, and moving between tabs with
 * the arrow, Home or End keys replaces the open one's entry rather than
 * adding one per tab passed. `onOpened` is told each tab opened, once.
 */
export function useReportTabs(
  sections: readonly ReportTabSection[],
  { onOpened }: { onOpened?: (tab: string) => void } = {}
): ReportTabs {
  // The open section is in the URL, so Back and Forward move between the
  // sections opened. One this report doesn't have opens the Overview.
  const { activeTab, openTab } = useReportTabHistory(sections.map((section) => section.id));
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<string>>(() => new Set([activeTab]));
  // A section opened by the URL (Back, Forward or a link) draws its
  // content like one opened by a click, and keeps it.
  useEffect(() => {
    setVisitedTabs((visited) =>
      visited.has(activeTab) ? visited : new Set([...visited, activeTab])
    );
  }, [activeTab]);
  // Radix Tabs opens the tab that takes focus, which is how the arrow,
  // Home and End keys move between tabs. A click opens its tab on press,
  // before focus arrives, so a tab opening on focus was reached by keyboard.
  const openingOnFocusRef = useRef(false);
  function markTabFocused() {
    openingOnFocusRef.current = true;
    // Radix opens the tab in the same focus event, right after this.
    queueMicrotask(() => {
      openingOnFocusRef.current = false;
    });
  }
  function selectTab(tab: string) {
    const keyboardMove = openingOnFocusRef.current;
    openingOnFocusRef.current = false;
    // Told per tab opened, from the click: the open tab again tells
    // nothing and adds no history entry.
    if (openTab(tab, { keyboardMove })) {
      onOpened?.(tab);
    }
  }
  return { activeTab, visitedTabs, selectTab, markTabFocused };
}

/** The row of a report page's tabs, inside its `Tabs`. */
export function ReportTabList({
  sections,
  onTabFocus,
}: {
  sections: readonly ReportTabSection[];
  onTabFocus: () => void;
}) {
  return (
    <TabsList
      aria-label="Report sections"
      variant="line"
      style={{
        flexWrap: 'wrap',
        height: 'auto',
        width: '100%',
        justifyContent: 'flex-start',
        borderBottom: `1px solid ${colors.border.light}`,
        paddingBottom: spacing.sm,
      }}
    >
      {sections.map((section) => (
        <TabsTrigger
          key={section.id}
          value={section.id}
          onFocus={onTabFocus}
          style={{
            flex: '0 0 auto',
            padding: `${spacing.sm} ${spacing.md}`,
            fontSize: typography.fontSize.sm,
          }}
        >
          {section.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

/**
 * One tab's content, inside the page's `Tabs`: drawn once the tab has been
 * opened, and kept, hidden, while another is open.
 */
export function ReportTabPanel({
  id,
  tabs,
  children,
}: {
  id: string;
  tabs: Pick<ReportTabs, 'activeTab' | 'visitedTabs'>;
  children: ReactNode;
}) {
  const open = tabs.activeTab === id;
  return (
    <TabsContent
      value={id}
      forceMount
      hidden={!open}
      // Shown again, a section fades in rather than snapping into place.
      className="tw:motion-safe:fade-in-soft"
      style={{ display: open ? undefined : 'none' }}
    >
      {(tabs.visitedTabs.has(id) || open) && children}
    </TabsContent>
  );
}

/** The Run history tab's content: its heading, and the list of runs. */
export function ReportRunHistorySection({ children }: { children: ReactNode }) {
  return (
    <Stack style={{ gap: spacing.md, paddingBottom: spacing['2xl'] }}>
      <ReportSectionHeading id={RUN_HISTORY_SECTION.id} title={RUN_HISTORY_SECTION.label} />
      {children}
    </Stack>
  );
}
