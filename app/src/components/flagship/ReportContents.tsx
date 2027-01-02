import { IconChartBar, IconMap2, IconRosetteDiscountCheck, IconUsers } from '@tabler/icons-react';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import ReportSectionCard, {
  reportCardColumns,
} from '@/components/flagship/report/ReportSectionCard';
import ReportHeadlineNumbers from '@/components/flagship/ReportHeadlineNumbers';
import { colors, typography } from '@/designTokens';
import { povertyFigureWords } from '@/libs/flagship/povertyMeasures';
import { formatCurrencyAbbr } from '@/utils/formatters';

/** A figure's change against its baseline, in words: "0.5% decrease". */
export function relativeChangeText(values: { baseline: number; reform: number }): string {
  const { baseline, reform } = values;
  if (!Number.isFinite(baseline) || !Number.isFinite(reform)) {
    return 'Unavailable';
  }
  if (reform === baseline) {
    return 'No change';
  }
  if (baseline === 0) {
    return 'Relative change unavailable';
  }
  const magnitude = Math.abs((reform - baseline) / baseline) * 100;
  return `${magnitude < 0.1 ? '<0.1' : magnitude.toFixed(1)}% ${reform < baseline ? 'decrease' : 'increase'}`;
}

export interface ReportMetric {
  value: string;
  label: string;
}

/** A share of people as a percentage: "14.1%". */
export function peopleShareText(share: number): string {
  return Number.isFinite(share) ? `${(share * 100).toFixed(1)}%` : 'Unavailable';
}

/**
 * The shares of people whose net income rises and falls in a society-wide
 * run, from 0 to 1. They count people, not households: the API weights them
 * by the people in each household.
 */
export function gainAndLossShares(output: SocietyWideReportOutput): {
  gains: number;
  losses: number;
} {
  const distribution = output.intra_decile.all;
  const sum = (a: number, b: number) => (Number.isFinite(a) && Number.isFinite(b) ? a + b : NaN);
  return {
    gains: sum(distribution['Gain more than 5%'], distribution['Gain less than 5%']),
    losses: sum(distribution['Lose more than 5%'], distribution['Lose less than 5%']),
  };
}

/**
 * The overview's winners figure: the share of people whose net income
 * rises, or the share whose net income falls when more people lose than
 * gain. Its label goes with its value, so show the two together.
 */
export function winnerShareMetric(gains: number, losses: number): ReportMetric {
  if (Number.isFinite(gains) && Number.isFinite(losses) && losses > gains) {
    return { value: peopleShareText(losses), label: 'People losing income' };
  }
  return { value: peopleShareText(gains), label: 'People gaining income' };
}

/**
 * Whether a report leads with state revenue: a state reform (every
 * provision a state parameter) run on part of the country. A federal
 * reform run on one state leads with its full budget effect there; its
 * state revenue change is mostly nil.
 */
export function leadsWithStateRevenue(
  region: string | undefined,
  provisions: Array<{ path: string }>
): boolean {
  const subnational =
    !!region && (region.startsWith('state/') || region.startsWith('congressional_district/'));
  return (
    subnational &&
    provisions.length > 0 &&
    provisions.every((provision) => /^gov\.(contrib\.)?states\./.test(provision.path))
  );
}

/**
 * The overview's headline numbers from a completed society-wide run. A
 * run on one state's data leads with that state's revenue, the figure
 * state fiscal notes and the tracker report, rather than the combined
 * federal and state budget effect.
 */
export function reportMetrics(
  output: SocietyWideReportOutput,
  countryId: Parameters<typeof formatCurrencyAbbr>[1],
  { stateRevenue = false }: { stateRevenue?: boolean } = {}
): ReportMetric[] {
  const { gains, losses } = gainAndLossShares(output);
  const budget = stateRevenue
    ? output.budget.state_tax_revenue_impact
    : output.budget.budgetary_impact;
  const format = (value: number) =>
    Number.isFinite(value)
      ? formatCurrencyAbbr(Math.abs(value), countryId, { maximumFractionDigits: 1 })
      : 'Unavailable';
  return [
    stateRevenue
      ? {
          value: format(budget),
          label:
            budget < 0
              ? 'Annual state revenue loss'
              : budget > 0
                ? 'Annual state revenue gain'
                : 'Annual state revenue change',
        }
      : {
          value: format(budget),
          label:
            budget < 0
              ? 'Annual government cost'
              : budget > 0
                ? 'Annual government savings'
                : 'Annual budget change',
        },
    winnerShareMetric(gains, losses),
    {
      value: relativeChangeText(output.poverty.poverty.child),
      label: povertyFigureWords(countryId).childHeadline,
    },
  ];
}

/**
 * A headline figure as one phrase, the amount then its name with a small
 * first letter: "$560.4m annual government cost".
 */
export function headlinePhrase(metric: ReportMetric): string {
  return `${metric.value} ${metric.label.charAt(0).toLowerCase()}${metric.label.slice(1)}`;
}

/**
 * A budget window's total as a headline figure: the amount without its
 * sign, and what it is over the window's years ("10-year government cost").
 */
export function budgetWindowTotalMetric(
  total: number,
  windowSize: number,
  countryId: Parameters<typeof formatCurrencyAbbr>[1]
): ReportMetric {
  return {
    value: formatCurrencyAbbr(Math.abs(total), countryId, { maximumFractionDigits: 1 }),
    label:
      total < 0
        ? `${windowSize}-year government cost`
        : total > 0
          ? `${windowSize}-year government savings`
          : `${windowSize}-year budget change`,
  };
}

/** The districts card's words; a UK report's reads constituencies and local authorities. */
export interface DistrictsCardCopy {
  title: string;
  action: string;
  preview: string;
}

const DISTRICTS_CARD_COPY: DistrictsCardCopy = {
  title: 'District impacts',
  action: 'Explore districts',
  preview: 'Compare income changes across districts on a map.',
};

export default function ReportContents({
  metrics,
  metricsNote,
  districtAvailable,
  districtsCopy = DISTRICTS_CARD_COPY,
  showDistricts = true,
  onOpen,
}: {
  metrics: ReportMetric[];
  /** Shown under the headline numbers, e.g. that they are stored estimates. */
  metricsNote?: React.ReactNode;
  districtAvailable: boolean;
  /** The districts card's words, when the country names its areas otherwise. */
  districtsCopy?: DistrictsCardCopy;
  /** Off, the overview has no districts card: the report has no districts section. */
  showDistricts?: boolean;
  onOpen: (section: string) => void;
}) {
  const allSections = [
    {
      id: 'economy',
      title: 'Economic impacts',
      icon: IconChartBar,
      action: 'Explore economic impacts',
      preview: '',
    },
    {
      id: 'districts',
      title: districtsCopy.title,
      icon: IconMap2,
      action: districtsCopy.action,
      preview: districtAvailable
        ? districtsCopy.preview
        : 'District-level impacts are not available for this report’s scope.',
    },
    {
      id: 'household',
      title: 'Household impacts',
      icon: IconUsers,
      action: 'Explore household impacts',
      preview: 'Add a household to see how its taxes and benefits change.',
    },
    {
      id: 'validation',
      title: 'Validation',
      icon: IconRosetteDiscountCheck,
      action: 'Review validation',
      preview: 'Examine the data fit and evidence behind the estimates.',
    },
  ];
  const sections = showDistricts
    ? allSections
    : allSections.filter((section) => section.id !== 'districts');
  // The first card takes a row. The rest share the next.
  return (
    <div style={reportCardColumns(sections.length - 1)}>
      {sections.map((section) => (
        <ReportSectionCard
          key={section.id}
          title={section.title}
          icon={section.icon}
          action={section.action}
          tone={section.id === 'districts' ? 'teal' : section.id === 'household' ? 'blue' : 'plain'}
          lead={section.id === 'economy'}
          onOpen={() => onOpen(section.id)}
        >
          {section.id === 'economy' ? (
            <ReportHeadlineNumbers metrics={metrics} note={metricsNote} />
          ) : (
            <span
              style={{
                color: colors.text.secondary,
                fontSize: typography.fontSize.sm,
                lineHeight: 1.6,
              }}
            >
              {section.preview}
            </span>
          )}
        </ReportSectionCard>
      ))}
    </div>
  );
}
