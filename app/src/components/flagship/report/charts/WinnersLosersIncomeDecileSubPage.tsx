import { useSelector } from 'react-redux';
import { Bar, BarChart, Cell, Label, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { ChartContainer } from '@/components/ChartContainer';
import { TOOLTIP_STYLE } from '@/components/charts';
import ChartExplanation from '@/components/flagship/report/ChartExplanation';
import { measureTextWidth } from '@/components/flagship/report/charts/barLayout';
import {
  WINNERS_LOSERS_CATEGORIES as CATEGORIES,
  getWinnersLosersCsvRows,
  WINNERS_LOSERS_COLORS,
  WINNERS_LOSERS_LABELS,
  type DecileBreakdown,
  type WinnersLosersCategory,
} from '@/components/flagship/report/charts/distributionalChartUtils';
import {
  runOpacity,
  RunVersionsKey,
  type ComparedRun,
} from '@/components/flagship/report/charts/RunComparisonBarChart';
import { Stack, Text } from '@/components/ui';
import { usePhoneLayout } from '@/contexts/ColumnWidthContext';
import { colors } from '@/designTokens/colors';
import { spacing } from '@/designTokens/spacing';
import { typography } from '@/designTokens/typography';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import type { RootState } from '@/store';
import { CHART_EXPORT_KEEP, RECHARTS_FONT_STYLE } from '@/utils/chartUtils';
import { formatPercent } from '@/utils/formatters';
import { regionName } from '@/utils/impactChartUtils';

interface Props {
  output: SocietyWideReportOutput;
  /** The report's runs to compare, oldest first: two or more draw a bar for each run in each row. */
  comparedRuns?: readonly ComparedRun[];
  chartHeight?: number;
  fillHeight?: boolean;
  compact?: boolean;
  /** Households ranked by wealth rather than income: the UK's wealth deciles. */
  breakdown?: DecileBreakdown;
}

const BAR_SIZE = 18;
/** The legend: a 12px swatch, its name 8px on, rows 8px apart. */
const LEGEND_SWATCH = 12;
const LEGEND_TEXT_GAP = 8;
const LEGEND_ROW_GAP = 8;
const LEGEND_ROW = LEGEND_SWATCH + LEGEND_ROW_GAP;
const LEGEND_FONT_SIZE = 12;
/** Between the key's two columns on a phone. */
const LEGEND_COLUMN_GAP = 24;
const TOOLTIP_POSITION = { x: 72, y: 0 };
const TOOLTIP_WRAPPER_STYLE = {
  zIndex: 1000,
  pointerEvents: 'none' as const,
  maxWidth: 'min(280px, calc(100vw - 32px))',
};

/** A row's outcome shares on hover. The shares count people, so "All" is everyone. */
export function WinnersLosersTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) {
    return null;
  }
  // A compared run's row names its decile and its run.
  const decileLabel =
    payload[0]?.payload?.tooltipLabel ?? (label === 'All' ? 'All people' : `Decile ${label}`);
  return (
    <div style={TOOLTIP_STYLE}>
      <p style={{ fontWeight: typography.fontWeight.semibold, margin: 0 }}>{decileLabel}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ margin: '2px 0', fontSize: typography.fontSize.sm }}>
          <span
            style={{
              display: 'inline-block',
              width: 10,
              height: 10,
              backgroundColor: p.fill,
              borderRadius: spacing.radius.chip,
              marginRight: 6,
              verticalAlign: 'middle',
            }}
          />
          {WINNERS_LOSERS_LABELS[p.dataKey as WinnersLosersCategory]}: {(p.value * 100).toFixed(1)}%
        </p>
      ))}
    </div>
  );
}

/** One row of a chart: a name, each outcome's share, and, when runs are compared, its run. */
type ShareRow = { name: string; tooltipLabel?: string; runIndex?: number } & Partial<
  Record<WinnersLosersCategory, number>
>;

/** Between two deciles' groups of rows when runs are compared. */
const GAP_ROW = ':gap';

export default function WinnersLosersIncomeDecileSubPage({
  output,
  comparedRuns,
  chartHeight: _chartHeight,
  fillHeight = false,
  compact = false,
  breakdown = 'income',
}: Props) {
  const countryId = useCurrentCountry();
  const metadata = useSelector((state: RootState) => state.metadata);
  // On a phone, or in a column as narrow, the key sits under the chart, in two columns.
  const phone = usePhoneLayout();

  // Extract data
  const wealth = breakdown === 'wealth';
  const sharesOf = (runOutput: SocietyWideReportOutput) => {
    const intraDecile = wealth ? runOutput.intra_wealth_decile : runOutput.intra_decile;
    return {
      deciles: (intraDecile?.deciles ?? {}) as Partial<Record<string, number[]>>,
      all: (intraDecile?.all ?? {}) as Partial<Record<string, number>>,
    };
  };
  const { deciles, all } = sharesOf(output);
  const compared = comparedRuns && comparedRuns.length > 1 ? comparedRuns : null;
  const runShares = (compared ?? [{ key: '', output }]).map((run) => sharesOf(run.output));
  const runCount = runShares.length;
  // A stacked bar needs every share. Keep the overall bar even without decile detail.
  const decileNumbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((decile) =>
    runShares.every((shares) =>
      CATEGORIES.every((cat) => Number.isFinite(shares.deciles[cat]?.[decile - 1]))
    )
  );
  const sharesRow = (values: (cat: WinnersLosersCategory) => number | undefined) =>
    Object.fromEntries(CATEGORIES.map((cat) => [cat, values(cat)]));

  // Transform data for Recharts. Compared runs have a row each, oldest first,
  // in every decile's group, with a gap row between the groups.
  const runRows = (decile: number | 'All'): ShareRow[] =>
    runShares.map((shares, runIndex) => ({
      name: `${decile}:${runIndex}`,
      tooltipLabel: `${decile === 'All' ? 'All people' : `Decile ${decile}`} · ${compared![runIndex].key}`,
      runIndex,
      ...sharesRow((cat) =>
        decile === 'All' ? shares.all[cat] : shares.deciles[cat]?.[decile - 1]
      ),
    }));
  // Decile 10 on top, 1 at the bottom: the income ladder reads upward.
  const decileData: ShareRow[] = compared
    ? [...decileNumbers]
        .reverse()
        .flatMap((decile, index) => [
          ...(index > 0 ? [{ name: `${decile}${GAP_ROW}` }] : []),
          ...runRows(decile),
        ])
    : [...decileNumbers].reverse().map((decile) => ({
        name: decile.toString(),
        ...sharesRow((cat) => deciles[cat]?.[decile - 1]),
      }));

  const allData: ShareRow[] = compared
    ? runRows('All')
    : [{ name: 'All', ...sharesRow((cat) => all[cat]) }];
  // A group of compared rows names its decile once, at its middle row.
  const middleRun = Math.floor((runCount - 1) / 2);
  const rowTick = (name: string) => {
    if (!compared) {
      return name;
    }
    const [group, runIndex] = name.split(':');
    return runIndex === String(middleRun) ? group : '';
  };
  const rowOpacity = (row: ShareRow) =>
    compared && row.runIndex !== undefined ? runOpacity(row.runIndex, runCount) : undefined;

  // Compute tight chart heights
  const allBarHeight = (compact ? 28 : 42) + (runCount - 1) * (compact ? 16 : 20);
  const gapHeight = compact ? 4 : 8;
  const decileHeight = compared
    ? decileData.length * 12 + 50
    : decileData.length * (BAR_SIZE + 1) + 50;

  // Generate chart title
  const getChartTitle = () => {
    const share = (cat: string) => all[cat] ?? NaN;
    const totalAhead = share('Gain more than 5%') + share('Gain less than 5%');
    const totalBehind = share('Lose more than 5%') + share('Lose less than 5%');
    if (!Number.isFinite(totalAhead) || !Number.isFinite(totalBehind)) {
      return 'Winners and losers';
    }
    const percent = (n: number) => formatPercent(n, countryId, { maximumFractionDigits: 0 });
    const totalAheadTerm = percent(totalAhead);
    const totalBehindTerm = percent(totalBehind);
    const objectTerm = 'the net income';
    const region = regionName(metadata);
    const regionPhrase = region ? ` in ${region}` : '';

    if (totalAhead > 0 && totalBehind > 0) {
      return `This reform would increase ${objectTerm} for ${totalAheadTerm} of the population${regionPhrase} and decrease it for ${totalBehindTerm}`;
    }
    if (totalAhead > 0) {
      return `This reform would increase ${objectTerm} for ${totalAheadTerm} of the population${regionPhrase}`;
    }
    if (totalBehind > 0) {
      return `This reform would decrease ${objectTerm} for ${totalBehindTerm} of the population${regionPhrase}`;
    }
    return `This reform would have no effect on ${objectTerm} for the population${regionPhrase}`;
  };

  // Description text
  const description = wealth ? (
    <Text size="sm" c="dimmed">
      The chart shows the distribution of winners and losers from the reform, grouped by wealth
      decile. Wealth deciles contain an equal number of people (ranked by wealth).
    </Text>
  ) : (
    <Text size="sm" c="dimmed">
      PolicyEngine sorts households into ten equally-populated groups according to their baseline{' '}
      {countryId === 'uk' ? 'equivalised' : 'equivalized'} household net income.
    </Text>
  );

  /** Each outcome's bar, stacked; a compared run's rows at its run's opacity. */
  const shareBars = (rows: ShareRow[]) =>
    CATEGORIES.map((cat) => (
      <Bar
        key={cat}
        dataKey={cat}
        stackId="a"
        fill={WINNERS_LOSERS_COLORS[cat]}
        isAnimationActive={false}
      >
        {compared &&
          rows.map((row) => (
            <Cell key={row.name} fill={WINNERS_LOSERS_COLORS[cat]} fillOpacity={rowOpacity(row)} />
          ))}
      </Bar>
    ));

  const allBarChart = (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        layout="vertical"
        data={allData}
        stackOffset="expand"
        barSize={compared ? undefined : BAR_SIZE}
        // The same left edge as the deciles below, so "All" lines up with them.
        margin={{ top: 8, right: 10, bottom: 0, left: compact ? 10 : 40 }}
      >
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="name"
          tick={RECHARTS_FONT_STYLE}
          tickLine={false}
          axisLine={false}
          width={40}
          interval={0}
          tickFormatter={rowTick}
        />
        <Tooltip
          content={<WinnersLosersTooltip />}
          allowEscapeViewBox={{ x: true, y: true }}
          offset={20}
          position={TOOLTIP_POSITION}
          wrapperStyle={TOOLTIP_WRAPPER_STYLE}
        />
        {shareBars(allData)}
      </BarChart>
    </ResponsiveContainer>
  );

  const decileBarChart = (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        layout="vertical"
        data={decileData}
        stackOffset="expand"
        barSize={compared ? undefined : BAR_SIZE}
        barCategoryGap={1}
        margin={{ top: 0, right: 10, bottom: compact ? 0 : 40, left: compact ? 10 : 40 }}
      >
        <XAxis
          type="number"
          tick={RECHARTS_FONT_STYLE}
          tickLine={false}
          tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
        >
          {!compact && (
            <Label
              value="Population share"
              position="bottom"
              offset={20}
              style={RECHARTS_FONT_STYLE}
            />
          )}
        </XAxis>
        <YAxis
          type="category"
          dataKey="name"
          tick={RECHARTS_FONT_STYLE}
          tickLine={false}
          width={40}
          interval={0}
          tickFormatter={rowTick}
        >
          <Label
            value={wealth ? 'Wealth decile' : 'Income decile'}
            angle={-90}
            position="insideLeft"
            style={{ textAnchor: 'middle', ...RECHARTS_FONT_STYLE }}
          />
        </YAxis>
        <Tooltip
          content={<WinnersLosersTooltip />}
          allowEscapeViewBox={{ x: true, y: true }}
          offset={20}
          position={TOOLTIP_POSITION}
          wrapperStyle={TOOLTIP_WRAPPER_STYLE}
        />
        {shareBars(decileData)}
      </BarChart>
    </ResponsiveContainer>
  );

  // Drawn in SVG, so the chart's download keeps the key to its colors. A
  // few pixels spare keep a name whole if the font loads wider than measured.
  const legendWidth =
    LEGEND_SWATCH +
    LEGEND_TEXT_GAP +
    4 +
    Math.ceil(
      Math.max(
        ...CATEGORIES.map((cat) => measureTextWidth(WINNERS_LOSERS_LABELS[cat], LEGEND_FONT_SIZE))
      )
    );
  // Beside the chart in one column, or under it on a phone, where the chart
  // needs the width, in two: the gains and no change, then the losses.
  const legendRows = phone ? Math.ceil(CATEGORIES.length / 2) : CATEGORIES.length;
  const legendColumns = Math.ceil(CATEGORIES.length / legendRows);
  const legend = (
    <div
      {...CHART_EXPORT_KEEP}
      className="tw:pr-sm tw:pl-lg tw:max-sm:px-0 tw:max-sm:pt-sm tw:@max-[48rem]/article:px-0 tw:@max-[48rem]/article:pt-sm"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <svg
        width={legendColumns * legendWidth + (legendColumns - 1) * LEGEND_COLUMN_GAP}
        height={legendRows * LEGEND_ROW - LEGEND_ROW_GAP}
        aria-label="Legend"
      >
        {CATEGORIES.map((cat, index) => (
          <g
            key={cat}
            transform={`translate(${Math.floor(index / legendRows) * (legendWidth + LEGEND_COLUMN_GAP)}, ${(index % legendRows) * LEGEND_ROW})`}
          >
            <rect
              width={LEGEND_SWATCH}
              height={LEGEND_SWATCH}
              rx={2}
              fill={WINNERS_LOSERS_COLORS[cat]}
            />
            <text
              x={LEGEND_SWATCH + LEGEND_TEXT_GAP}
              y={LEGEND_SWATCH / 2}
              dominantBaseline="central"
              fontSize={LEGEND_FONT_SIZE}
              fontFamily={typography.fontFamily.primary}
              fill={colors.gray[500]}
            >
              {WINNERS_LOSERS_LABELS[cat]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );

  const runsKey = compared && (
    <div style={{ flexShrink: 0, marginBottom: spacing.sm }}>
      <RunVersionsKey keys={compared.map((run) => run.key)} />
    </div>
  );

  if (fillHeight) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {runsKey}
        <div
          className="tw:flex tw:max-sm:flex-col tw:@max-[48rem]/article:flex-col"
          style={{ flex: 1, minHeight: 0 }}
        >
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            {/* Kept by the download at its short compact height. */}
            <div {...CHART_EXPORT_KEEP} style={{ height: allBarHeight, flexShrink: 0 }}>
              {allBarChart}
            </div>
            <div style={{ height: gapHeight, flexShrink: 0 }} />
            <div style={{ flex: 1, minHeight: 0 }}>{decileBarChart}</div>
          </div>
          {legend}
        </div>
        <div style={{ flexShrink: 0 }}>
          <ChartExplanation compact={compact}>{description}</ChartExplanation>
        </div>
      </div>
    );
  }

  return (
    <ChartContainer
      title={getChartTitle()}
      downloadFilename={`winners-losers-${breakdown}-decile.svg`}
      csvFilename={`winners-losers-${breakdown}-decile.csv`}
      csvData={getWinnersLosersCsvRows(output, breakdown)}
    >
      <Stack gap="sm">
        {runsKey}
        <div className="tw:flex tw:max-sm:flex-col tw:@max-[48rem]/article:flex-col">
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <div {...CHART_EXPORT_KEEP} style={{ height: allBarHeight }}>
              {allBarChart}
            </div>
            <div style={{ height: gapHeight }} />
            <div style={{ height: decileHeight }}>{decileBarChart}</div>
          </div>
          {legend}
        </div>
        {description}
      </Stack>
    </ChartContainer>
  );
}
