import { useMemo, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { economyReportState, simulationPolicyId, type V2ReportItem } from '@/api/v2Reports';
import { reportPlaceLabel } from '@/components/flagship/reform/PopulationPicker';
import CongressionalDistrictSection from '@/components/flagship/report/CongressionalDistrictSection';
import {
  economyOutputCards,
  type EconomyCardProperties,
} from '@/components/flagship/report/economyOutputCards';
import HouseholdBreakdowns, {
  type HouseholdBreakdownView,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import {
  HouseholdCardChanges,
  HouseholdRead,
} from '@/components/flagship/report/household/householdOutputCards';
import HouseholdReportResult from '@/components/flagship/report/household/HouseholdReportResult';
import ReadReportProviders from '@/components/flagship/report/ReadReportProviders';
import UKLocalAreaSection from '@/components/flagship/report/UKLocalAreaSection';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { CongressionalDistrictDataProvider } from '@/contexts/CongressionalDistrictDataContext';
import { ReportLookContext, type ReportLook } from '@/contexts/ReportLookContext';
import { NamedChartProvider } from '@/contexts/SharedChartContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import { useFlagshipMetadataStatus } from '@/hooks/useFlagshipMetadataStatus';
import type { CountryId } from '@/libs/countries';
import { reportYearLabel, reportYearSpanLabel } from '@/libs/flagship/draftLabels';
import { sharedChartTitle, type SharedChart } from '@/libs/flagship/sharedCharts';
import type { RootState } from '@/store';
import { PictureWithoutChart } from './PictureFrame';

export interface ChartPictureProperties {
  countryId: CountryId;
  /** The report at `runId`, read for the year that `sharedChartReportYear` says. */
  report: V2ReportItem;
  runId: string;
  /** A chart that this report has (`offersSharedChart`). */
  chart: SharedChart;
}

type EconomyReport = EconomyCardProperties['report'];

/** Draws `children` as a picture, headed by the chart and by who or where it is for. */
function PictureLook({
  title,
  details,
  children,
}: {
  title: string;
  details: string;
  children: ReactNode;
}) {
  const look = useMemo<ReportLook>(
    () => ({ look: 'picture', heading: { title, details } }),
    [title, details]
  );
  return <ReportLookContext.Provider value={look}>{children}</ReportLookContext.Provider>;
}

/** The years that a chart of the report shows: every year of the report, or its own one. */
function yearsShown(report: EconomyReport, countryId: CountryId): string {
  if (report.kind !== 'budget_window' || report.year === null || report.budget_window_size === 1) {
    return reportYearLabel(report.year ?? '', countryId);
  }
  return reportYearSpanLabel(report.year, report.year + report.budget_window_size - 1, countryId);
}

/** The map of the report's districts or local areas. */
function MapOfReport({ countryId, report }: { countryId: CountryId; report: EconomyReport }) {
  const output = useMemo(
    () => (report.kind === 'economy' ? economyReportState(report).output : null),
    [report]
  );
  if (report.kind !== 'economy' || !output) {
    return <PictureWithoutChart title="" failed />;
  }
  const policies = {
    reformPolicyId: simulationPolicyId(report.reform_simulation),
    baselinePolicyId: simulationPolicyId(report.baseline_simulation),
    year: String(report.year),
    region: report.region_code ?? undefined,
  };
  return (
    <V2ShownReportContext.Provider value={{ report }}>
      {countryId === 'uk' ? (
        <UKLocalAreaSection output={output} {...policies} />
      ) : (
        <CongressionalDistrictDataProvider {...policies}>
          <CongressionalDistrictSection output={output} />
        </CongressionalDistrictDataProvider>
      )}
    </V2ShownReportContext.Provider>
  );
}

function EconomyPicture({
  countryId,
  report,
  chart,
}: Pick<ChartPictureProperties, 'countryId' | 'chart'> & { report: EconomyReport }) {
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  // The place's name comes with the model's metadata; without it only its code is known.
  const { status: metadataStatus } = useFlagshipMetadataStatus();
  const place = reportPlaceLabel(report.region_code, countryId, regions);
  const { card } = chart;
  const Card =
    card === 'districts_map' || card === 'local_areas_map' ? undefined : economyOutputCards[card];
  if (metadataStatus !== 'ready') {
    return <PictureWithoutChart title="" failed={metadataStatus === 'error'} />;
  }
  return (
    <PictureLook
      title={sharedChartTitle(report, chart)}
      details={`${place} · ${yearsShown(report, countryId)}`}
    >
      {Card ? (
        <Card countryId={countryId} report={report} baselineName={null} fullWidth />
      ) : (
        <MapOfReport countryId={countryId} report={report} />
      )}
    </PictureLook>
  );
}

/**
 * One chart of a report as the picture that a site shows with the chart's
 * link: the chart alone, set as the link says, under what it shows, where
 * and when, with PolicyEngine's mark.
 */
export default function ChartPicture({ countryId, report, runId, chart }: ChartPictureProperties) {
  const [output] = chart.positions;
  return (
    <ReadReportProviders countryId={countryId} report={report} runId={runId}>
      <NamedChartProvider chart={chart}>
        {report.kind === 'household' ? (
          <V3VariablesGate label="Loading the household report">
            <HouseholdRead countryId={countryId} report={report}>
              {({ run, summary, runsReform, breakdowns }) => (
                <PictureLook title={sharedChartTitle(report, chart)} details={summary}>
                  {output === 'summary' ? (
                    <HouseholdCardChanges run={run} source={breakdowns} countryId={countryId}>
                      {(explained) => (
                        <HouseholdReportResult
                          run={explained}
                          countryId={countryId}
                          summary={summary}
                          runsReform={runsReform}
                        />
                      )}
                    </HouseholdCardChanges>
                  ) : (
                    <HouseholdBreakdowns
                      view={output as HouseholdBreakdownView}
                      source={breakdowns}
                    />
                  )}
                </PictureLook>
              )}
            </HouseholdRead>
          </V3VariablesGate>
        ) : (
          <EconomyPicture countryId={countryId} report={report} chart={chart} />
        )}
      </NamedChartProvider>
    </ReadReportProviders>
  );
}
