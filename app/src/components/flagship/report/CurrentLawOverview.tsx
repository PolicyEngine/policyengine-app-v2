import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { povertyMeasureWords } from '@/libs/flagship/povertyMeasures';
import { capitalizeFirst } from '@/utils/parameterLabels';

function baseline(item: unknown) {
  return item && typeof item === 'object' && 'baseline' in item ? item.baseline : undefined;
}

/** How a current-law figure is written: a count, an amount, a share, or an index such as Gini. */
export type CurrentLawFigureKind = 'count' | 'money' | 'share' | 'index';

/** One figure of a current-law report's Overview. */
export interface CurrentLawFigure {
  label: string;
  value: number;
  kind: CurrentLawFigureKind;
}

/**
 * The figures a current-law report's Overview lists, in its order: each
 * one the result holds as a finite number.
 */
export function currentLawFigures(
  output: SocietyWideReportOutput,
  countryId: string
): CurrentLawFigure[] {
  const { households, baseline_net_income: income } = output.budget;
  const figures: Array<{ label: string; value: unknown; kind: CurrentLawFigureKind }> = [
    { label: 'Households', value: Math.round(households), kind: 'count' },
    { label: 'Total household net income', value: income, kind: 'money' },
    ...(households > 0
      ? [
          {
            label: 'Average household net income',
            value: income / households,
            kind: 'money' as const,
          },
        ]
      : []),
    ...Object.entries(output.detailed_budget ?? {}).map(([key, item]) => ({
      label: key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' '),
      value: baseline(item),
      kind: 'money' as const,
    })),
    ...(['poverty', 'deep_poverty'] as const).flatMap((measure) =>
      Object.entries(output.poverty?.[measure] ?? {}).map(([group, item]) => ({
        label: `${capitalizeFirst(povertyMeasureWords(countryId, measure).name)} rate · ${group}`,
        value: baseline(item),
        kind: 'share' as const,
      }))
    ),
    { label: 'Gini coefficient', value: output.inequality?.gini?.baseline, kind: 'index' },
    {
      label: 'Top 10% income share',
      value: output.inequality?.top_10_pct_share?.baseline,
      kind: 'share',
    },
    {
      label: 'Top 1% income share',
      value: output.inequality?.top_1_pct_share?.baseline,
      kind: 'share',
    },
  ];
  return figures.filter(
    (figure): figure is CurrentLawFigure =>
      typeof figure.value === 'number' && Number.isFinite(figure.value)
  );
}

/**
 * How the Overview writes each kind of current-law figure, and how a
 * difference between two of them is written: signed, a share's in
 * percentage points ("+0.25pp").
 */
export function currentLawFormats(countryId: string): {
  write: Record<CurrentLawFigureKind, (value: number) => string>;
  change: Record<CurrentLawFigureKind, (value: number) => string>;
} {
  const money = new Intl.NumberFormat(countryId === 'uk' ? 'en-GB' : 'en-US', {
    style: 'currency',
    currency: countryId === 'uk' ? 'GBP' : 'USD',
    maximumFractionDigits: 0,
  });
  const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });
  const number = new Intl.NumberFormat('en');
  const points = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
  const signed = (write: (size: number) => string) => (value: number) => {
    const text = write(Math.abs(value));
    return value > 0 ? `+${text}` : value < 0 ? `−${text}` : text;
  };
  return {
    write: {
      count: (value) => number.format(value),
      money: (value) => money.format(value),
      share: (value) => percent.format(value),
      index: (value) => number.format(value),
    },
    change: {
      count: signed((size) => number.format(size)),
      money: signed((size) => money.format(size)),
      share: signed((size) => `${points.format(size * 100)}pp`),
      index: signed((size) => number.format(size)),
    },
  };
}

export default function CurrentLawOverview({
  output,
  countryId,
}: {
  output: SocietyWideReportOutput;
  countryId: string;
}) {
  const { write } = currentLawFormats(countryId);
  return (
    <table className="tw:w-full">
      <caption className="tw:text-left tw:font-semibold">Current law</caption>
      <tbody>
        {currentLawFigures(output, countryId).map(({ label, value, kind }) => (
          <tr key={label} className="tw:border-b">
            <th scope="row" className="tw:py-2 tw:text-left tw:font-normal">
              {label}
            </th>
            <td className="tw:text-right tw:tabular-nums">{write[kind](value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
