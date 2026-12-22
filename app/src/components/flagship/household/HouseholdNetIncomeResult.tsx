import { useContext, useId, useState } from 'react';
import HouseholdBreakdowns, {
  HOUSEHOLD_BREAKDOWN_VIEWS,
  type HouseholdBreakdownSource,
  type HouseholdBreakdownView,
} from '@/components/flagship/report/household/HouseholdBreakdowns';
import { money } from '@/components/flagship/report/household/householdMoney';
import {
  householdHeadlineFigureStyle,
  householdHeadlineLabelStyle,
  HouseholdOutputTabs,
  householdResultCardStyle,
} from '@/components/flagship/report/household/householdResultParts';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import { Stack, Text, Title } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';
import type { CountryId } from '@/libs/countries';

/**
 * A household's result under one policy, with no reform to compare: its
 * annual net income, then the v2 breakdowns of it (the net income tree,
 * varying earnings, marginal tax rates), each under that policy alone.
 * It shows no SPM methodology footnote. On a published report's page it is a
 * figure.
 */
export default function HouseholdNetIncomeResult({
  netIncome,
  summary,
  breakdowns,
  variationStartedAt,
  onVariationOpen,
  countryId,
}: {
  /** The household's annual net income under the policy. */
  netIncome: number;
  /** Who the result is for, e.g. "Married · 2 children · California · 2026". */
  summary: string;
  /**
   * The run the breakdowns read; its baseline and reform policies are the
   * same one. Without it, only the net income shows.
   */
  breakdowns?: HouseholdBreakdownSource;
  /** When the household's variation run started, if it has: its bar carries on from there. */
  variationStartedAt?: number;
  /** Called when a variation output opens. */
  onVariationOpen?: () => void;
  /** The household's country: its currency. */
  countryId: CountryId;
}) {
  const [view, setView] = useState<HouseholdBreakdownView>('net-income');
  const { look } = useContext(ReportLookContext);
  const id = useId();

  const household = (
    <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
      {summary}
    </Text>
  );
  const headline = (
    <div
      role="group"
      aria-labelledby={`${id}-net`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        padding: spacing.lg,
        borderRadius: spacing.radius.feature,
        background: colors.gray[50],
      }}
    >
      <span id={`${id}-net`} style={householdHeadlineLabelStyle}>
        Annual net income
      </span>
      <span style={{ ...householdHeadlineFigureStyle, color: colors.text.primary }}>
        {money(netIncome, countryId)}
      </span>
    </div>
  );

  if (look === 'article') {
    return (
      <ReportFigure title="Household net income">
        <Stack style={{ gap: spacing.lg }}>
          {household}
          {headline}
        </Stack>
      </ReportFigure>
    );
  }
  return (
    <section aria-labelledby={`${id}-heading`} style={householdResultCardStyle}>
      <Stack style={{ gap: spacing.xs }}>
        <Title id={`${id}-heading`} order={3} style={{ margin: 0 }}>
          Household net income
        </Title>
        {household}
      </Stack>

      {headline}

      {breakdowns && (
        <>
          <HouseholdOutputTabs
            options={HOUSEHOLD_BREAKDOWN_VIEWS}
            selected={view}
            onSelect={setView}
          />

          <div style={{ minWidth: 0 }}>
            <HouseholdBreakdowns
              view={view}
              source={breakdowns}
              variationStartedAt={variationStartedAt}
              onVariationOpen={onVariationOpen}
            />
          </div>
        </>
      )}
    </section>
  );
}
