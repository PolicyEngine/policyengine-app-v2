import { useEffect, useSyncExternalStore } from 'react';

/**
 * The confirmation after "Save to my reports", which outlives the shared
 * report's page: saving moves the reader to their copy's link, whose page
 * shows it until they dismiss it or open another report.
 */
export interface ReportCopyNotice {
  /** The ID of the reader's new user-report association, which its link holds. */
  copyId: string;
  /**
   * The name of the reader's user-policy association that Your reforms
   * lists the copy under; null when the report's reform runs current law.
   */
  reformLabel: string | null;
}

let currentNotice: ReportCopyNotice | null = null;
const listeners = new Set<() => void>();

function publishNotice(notice: ReportCopyNotice | null): void {
  currentNotice = notice;
  listeners.forEach((listener) => listener());
}

export function announceReportCopy(notice: ReportCopyNotice): void {
  publishNotice(notice);
}

export function dismissReportCopyNotice(): void {
  publishNotice(null);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The confirmation for the copy a report link opens; null for any other
 * link. A report page that opens on another link drops it, so it shows on
 * the page the save opened and not after another report has been opened.
 * Pages that aren't report pages (Your reforms, Build) don't drop it, so
 * going to one and back to the copy shows it again. (The shared report's
 * page, open when the save announces it, keeps it.)
 */
export function useReportCopyNotice(link: string | undefined): ReportCopyNotice | null {
  const notice = useSyncExternalStore(
    subscribe,
    () => currentNotice,
    () => null
  );
  useEffect(() => {
    if (currentNotice && currentNotice.copyId !== link) {
      dismissReportCopyNotice();
    }
  }, [link]);
  return notice && notice.copyId === link ? notice : null;
}
