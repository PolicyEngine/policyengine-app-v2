import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { povertyMeasureWords } from '@/libs/flagship/povertyMeasures';
import { capitalizeFirst } from '@/utils/parameterLabels';

function baseline(item: unknown) {
  return item && typeof item === 'object' && 'baseline' in item ? item.baseline : undefined;
}

export default function CurrentLawOverview({
  output,
  countryId,
}: {
  output: SocietyWideReportOutput;
  countryId: string;
}) {
  const money = new Intl.NumberFormat(countryId === 'uk' ? 'en-GB' : 'en-US', {
    style: 'currency',
    currency: countryId === 'uk' ? 'GBP' : 'USD',
    maximumFractionDigits: 0,
  });
  const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 });
  const number = new Intl.NumberFormat('en');
  const row = (label: string, value: unknown, format = money) =>
    typeof value === 'number' && Number.isFinite(value) ? (
      <tr key={label} className="tw:border-b">
        <th scope="row" className="tw:py-2 tw:text-left tw:font-normal">
          {label}
        </th>
        <td className="tw:text-right tw:tabular-nums">{format.format(value)}</td>
      </tr>
    ) : null;
  const { households, baseline_net_income: income } = output.budget;
  return (
    <table className="tw:w-full">
      <caption className="tw:text-left tw:font-semibold">Current law</caption>
      <tbody>
        {row('Households', Math.round(households), number)}
        {row('Total household net income', income)}
        {households > 0 && row('Average household net income', income / households)}
        {Object.entries(output.detailed_budget ?? {}).map(([key, item]) =>
          row(key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' '), baseline(item))
        )}
        {(['poverty', 'deep_poverty'] as const).map((measure) =>
          Object.entries(output.poverty?.[measure] ?? {}).map(([group, item]) =>
            row(
              `${capitalizeFirst(povertyMeasureWords(countryId, measure).name)} rate · ${group}`,
              baseline(item),
              percent
            )
          )
        )}
        {row('Gini coefficient', output.inequality?.gini?.baseline, number)}
        {row('Top 10% income share', output.inequality?.top_10_pct_share?.baseline, percent)}
        {row('Top 1% income share', output.inequality?.top_1_pct_share?.baseline, percent)}
      </tbody>
    </table>
  );
}
