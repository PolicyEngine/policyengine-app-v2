import { useId, type CSSProperties } from 'react';
import { IconUsers } from '@tabler/icons-react';
import type { BillHouseholdExamples, HouseholdExample } from '@/api/billFeed';
import {
  effectColor,
  money,
  signedMoney,
} from '@/components/flagship/report/household/householdMoney';
import { Button } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { CountryId } from '@/libs/countries';

const COUNT_WORDS = ['one', 'two', 'three'];

/** "How the bill affects three households", for as many examples as there are. */
export function householdExamplesHeading(count: number): string {
  return `How the bill affects ${COUNT_WORDS[count - 1] ?? count} household${count === 1 ? '' : 's'}`;
}

/** A yearly change in net income: "+$450 a year", "−$120 a year", or "No change". */
export function netIncomeChangeText(change: number, countryId: CountryId): string {
  return Math.round(change) === 0 ? 'No change' : `${signedMoney(change, countryId)} a year`;
}

/**
 * Why the household builder's results can differ from a card's: it runs an
 * example in the report's year, and a US one on national poverty
 * thresholds (see householdFromExample). The year is named only when it
 * may differ from the examples'; null when nothing differs.
 */
export function householdBuilderNote(countryId: CountryId, sameYear = false): string | null {
  if (countryId === 'us') {
    return sameYear
      ? 'The household builder uses national poverty thresholds, so its results may differ from these cards.'
      : 'The household builder uses the report’s year and national poverty thresholds, so its results may differ from these cards.';
  }
  return sameYear
    ? null
    : 'The household builder uses the report’s year, so its results may differ from these cards.';
}

/** The model as a footnote names it; a bare version is the country model's. */
function modelLabel(modelVersion: string | undefined, countryId: CountryId): string | undefined {
  if (!modelVersion) {
    return undefined;
  }
  return /^\d/.test(modelVersion) ? `policyengine-${countryId} ${modelVersion}` : modelVersion;
}

export interface HouseholdExampleLine {
  key: string;
  label: string;
  baseline: number;
  reform: number;
}

/** Headline amounts a card lists when they change; the stored lines leave them out. */
const TAX_LINES = [
  { key: 'state_income_tax', label: 'State income tax', field: 'stateIncomeTax' },
  { key: 'income_tax', label: 'Federal income tax', field: 'federalIncomeTax' },
] as const;

/**
 * What a card lists, current law then the bill: the amounts the bill
 * changes, as stored, then state and federal income tax when they change.
 */
export function householdExampleLines(example: HouseholdExample): HouseholdExampleLine[] {
  const lines: HouseholdExampleLine[] = example.changes.map((change) => ({
    key: change.variable,
    label: change.label,
    baseline: change.baseline,
    reform: change.reform,
  }));
  for (const { key, label, field } of TAX_LINES) {
    const baseline = example.baseline[field];
    const reform = example.reform[field];
    if (
      baseline !== undefined &&
      reform !== undefined &&
      Math.round(baseline) !== Math.round(reform)
    ) {
      lines.push({ key, label, baseline, reform });
    }
  }
  return lines;
}

/** A card's caption above its change, e.g. "Change in net income". */
const changeLabelStyle: CSSProperties = {
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
};

const headerCell: CSSProperties = {
  padding: `0 0 ${spacing.xs}`,
  textAlign: 'right',
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
  verticalAlign: 'bottom',
};

const bodyCell: CSSProperties = {
  padding: `${spacing.sm} 0`,
  textAlign: 'right',
  verticalAlign: 'top',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
  borderTop: `1px solid ${colors.border.light}`,
};

/** A number column's gap from the column before it. */
const NUMBER_CELL = 'tw:pl-3';

/** Three across in a wide section, two for two; one above another when narrow. */
const GRID_COLUMNS: Record<number, string> = {
  2: 'tw:@min-[480px]:grid-cols-2',
  3: 'tw:@min-[720px]:grid-cols-3',
};

function ExampleCard({
  example,
  countryId,
  footnote,
  onOpen,
}: {
  example: HouseholdExample;
  countryId: CountryId;
  footnote: string;
  onOpen?: () => void;
}) {
  const headingId = useId();
  const lines = householdExampleLines(example);
  const change = example.netIncomeChange;
  const changed = Math.round(change) !== 0;
  return (
    <article
      aria-labelledby={headingId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.lg,
        minWidth: 0,
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
        <h3
          id={headingId}
          style={{
            margin: 0,
            fontSize: typography.fontSize.base,
            fontWeight: typography.fontWeight.semibold,
            lineHeight: typography.lineHeight.snug,
            color: colors.text.primary,
          }}
        >
          {example.label}
        </h3>
        {example.reason && (
          <p
            style={{
              margin: 0,
              fontSize: typography.fontSize.sm,
              lineHeight: typography.lineHeight.relaxed,
              color: colors.text.secondary,
            }}
          >
            {example.reason}
          </p>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
        <span style={changeLabelStyle}>Change in net income</span>
        <p
          style={{
            margin: 0,
            fontSize: typography.fontSize['3xl'],
            lineHeight: typography.lineHeight.tight,
            fontWeight: typography.fontWeight.semibold,
            fontVariantNumeric: 'tabular-nums',
            color: effectColor(change),
          }}
        >
          {changed ? signedMoney(change, countryId) : netIncomeChangeText(change, countryId)}
          {changed && (
            <span
              style={{
                fontSize: typography.fontSize.sm,
                fontWeight: typography.fontWeight.normal,
                color: colors.text.secondary,
              }}
            >
              {' a year'}
            </span>
          )}
        </p>
      </div>
      {lines.length > 0 ? (
        <table
          aria-label={`What changes for this household: ${example.label}`}
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: typography.fontSize.sm,
            fontFamily: typography.fontFamily.primary,
          }}
        >
          <thead>
            <tr>
              <th scope="col" style={{ ...headerCell, textAlign: 'left' }}>
                <span className="tw:sr-only">Amount</span>
              </th>
              <th scope="col" className={NUMBER_CELL} style={headerCell}>
                Current law
              </th>
              <th scope="col" className={NUMBER_CELL} style={headerCell}>
                Under the bill
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.key}>
                <th
                  scope="row"
                  style={{
                    ...bodyCell,
                    textAlign: 'left',
                    whiteSpace: 'normal',
                    fontWeight: typography.fontWeight.normal,
                    color: colors.text.primary,
                  }}
                >
                  {line.label}
                </th>
                <td className={NUMBER_CELL} style={{ ...bodyCell, color: colors.text.secondary }}>
                  {money(line.baseline, countryId)}
                </td>
                <td
                  className={NUMBER_CELL}
                  style={{
                    ...bodyCell,
                    fontWeight: typography.fontWeight.semibold,
                    color: colors.text.primary,
                  }}
                >
                  {money(line.reform, countryId)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          No change in this household&apos;s taxes or benefits.
        </p>
      )}
      <div
        style={{
          marginTop: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: spacing.md,
        }}
      >
        <span style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
          {footnote}
        </span>
        {onOpen && (
          // In a narrow card the label wraps rather than running past its edge.
          <Button
            size="sm"
            variant="outline"
            onClick={onOpen}
            className="tw:h-auto tw:min-h-8 tw:max-w-full tw:whitespace-normal tw:py-1.5 tw:text-left"
          >
            Open in the household builder
          </Button>
        )}
      </div>
    </article>
  );
}

/**
 * A bill's example households on its report's overview, as the review
 * stored them: who each is, why it shows the bill's effect, its yearly
 * change in net income, and the amounts that change, under current law
 * and under the bill. A card opens its household in the household
 * builder when the report can run it.
 */
export default function HouseholdExamples({
  examples,
  countryId,
  year,
  openable,
  onOpen,
}: {
  examples: BillHouseholdExamples;
  countryId: CountryId;
  /** The report's year, which the household builder runs an example in. */
  year?: string;
  /** The examples the household builder can open, by id; none when unset. */
  openable?: ReadonlySet<string>;
  onOpen?: (example: HouseholdExample) => void;
}) {
  const count = examples.examples.length;
  if (count === 0) {
    return null;
  }
  const footnote = [String(examples.year), modelLabel(examples.modelVersion, countryId)]
    .filter(Boolean)
    .join(', ');
  const anyOpenable =
    Boolean(onOpen) && examples.examples.some((example) => openable?.has(example.id));
  const builderNote = anyOpenable
    ? householdBuilderNote(countryId, year === String(examples.year))
    : null;
  return (
    <section
      aria-labelledby="household-examples"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.md,
        padding: spacing['2xl'],
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.feature,
        background: colors.background.primary,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <h2
        id="household-examples"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: spacing.md,
          margin: 0,
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text.primary,
        }}
      >
        <IconUsers size={24} stroke={1.5} color={colors.primary[700]} aria-hidden />
        {householdExamplesHeading(count)}
      </h2>
      <div className="tw:@container">
        <div
          className={`tw:grid tw:grid-cols-1 ${GRID_COLUMNS[count] ?? ''}`}
          style={{ gap: spacing.lg }}
        >
          {examples.examples.map((example) => (
            <ExampleCard
              key={example.id}
              example={example}
              countryId={countryId}
              footnote={footnote}
              onOpen={onOpen && openable?.has(example.id) ? () => onOpen(example) : undefined}
            />
          ))}
        </div>
      </div>
      {builderNote && (
        <p style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
          {builderNote}
        </p>
      )}
    </section>
  );
}
