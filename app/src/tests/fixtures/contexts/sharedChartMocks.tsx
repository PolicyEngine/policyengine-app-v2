import type { ReactNode } from 'react';
import { screen, userEvent, within } from '@test-utils';
import type { V2ReportItem } from '@/api/v2Reports';
import { LocationProvider } from '@/contexts/LocationContext';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { SharedChartProvider } from '@/contexts/SharedChartContext';
import type { CountryId } from '@/libs/countries';
import { V2_REPORT_RUN_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { ASSOCIATION_IDS } from '@/tests/fixtures/api/v2UserMocks';

/** What a report page sets around its cards, at an address whose query string is `search`. */
export function InSharedReport({
  report,
  search = '',
  shownYear = null,
  children,
}: {
  report: V2ReportItem;
  search?: string;
  /** The year shown of a report over several years. */
  shownYear?: number | null;
  children: ReactNode;
}) {
  return (
    <LocationProvider value={{ pathname: `/${report.country_id}/report/link`, search }}>
      <SharedChartProvider
        page={{
          countryId: report.country_id as CountryId,
          link: ASSOCIATION_IDS.REPORT,
          linkRunId: null,
          runId: V2_REPORT_RUN_ID,
          reports: [report],
          shownYear,
          isYearLoading: false,
          reportName: 'A report',
          details: 'A place · 2026',
        }}
      >
        {children}
      </SharedChartProvider>
    </LocationProvider>
  );
}

/** What a link's picture sets around the one card it draws. */
export function InPicture({ children }: { children: ReactNode }) {
  return (
    <ReportLookContext.Provider
      value={{
        look: 'picture',
        heading: { title: 'A chart: as it is set', details: 'Utah · 2026' },
      }}
    >
      {children}
    </ReportLookContext.Provider>
  );
}

/** The `chart` of the link that "Share" posts, read from the panel's email; it closes the panel. */
export async function chartSharedBy(card: HTMLElement): Promise<string | null> {
  const user = userEvent.setup();
  await user.click(within(card).getByRole('button', { name: 'Share' }));
  const email = new URL(screen.getByRole<HTMLAnchorElement>('link', { name: 'Email' }).href);
  await user.click(screen.getByRole('button', { name: 'Close' }));
  return new URL(email.searchParams.get('body')!).searchParams.get('chart');
}
