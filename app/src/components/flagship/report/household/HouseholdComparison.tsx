import type { CSSProperties } from 'react';
import {
  effectColor,
  money,
  signedMoney,
} from '@/components/flagship/report/household/householdMoney';
import type { HouseholdTile } from '@/components/flagship/report/household/HouseholdSwitcher';
import { Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { CountryId } from '@/libs/countries';

const headerCell: CSSProperties = {
  padding: `0 0 ${spacing.sm}`,
  textAlign: 'right',
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
  whiteSpace: 'nowrap',
};

/** A number column's gap from the column before: narrow on a phone, so all four columns fit. */
const NUMBER_CELL = 'tw:pl-3 tw:md:pl-8';

const bodyCell: CSSProperties = {
  padding: `${spacing.sm} 0`,
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
  borderTop: `1px solid ${colors.border.light}`,
};

/** Where a household without a result stands, in the comparison's words. */
function pendingText(state: string | undefined): string {
  if (state === 'running') {
    return 'Calculating…';
  }
  if (state === 'failed') {
    return 'Could not calculate';
  }
  return 'Not calculated yet';
}

/**
 * Every household's annual net income under the report's baseline and
 * reform, one row each, so the households compare in one place. A
 * household's name opens its own results.
 */
export default function HouseholdComparison({
  currentLawOnly,
  households,
  countryId,
  year,
  onOpen,
}: {
  households: HouseholdTile[];
  currentLawOnly?: boolean;
  countryId: CountryId;
  year: string;
  onOpen: (key: number) => void;
}) {
  return (
    <section
      aria-label="All households"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.md,
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
        minWidth: 0,
      }}
    >
      <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
        Annual net income in {year} under{' '}
        {currentLawOnly ? 'current law' : "the report's baseline and reform"}.
      </Text>
      <div style={{ overflowX: 'auto' }}>
        <table
          aria-label="Households compared"
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: typography.fontSize.sm,
            fontFamily: typography.fontFamily.primary,
          }}
        >
          <thead>
            <tr>
              <th scope="col" style={{ ...headerCell, textAlign: 'left', paddingLeft: 0 }}>
                Household
              </th>
              <th scope="col" className={NUMBER_CELL} style={headerCell}>
                {currentLawOnly ? 'Current law' : 'Baseline'}
              </th>
              <th hidden={currentLawOnly} scope="col" className={NUMBER_CELL} style={headerCell}>
                Reform
              </th>
              <th hidden={currentLawOnly} scope="col" className={NUMBER_CELL} style={headerCell}>
                Change
              </th>
            </tr>
          </thead>
          <tbody>
            {households.map(({ key, name, status }) => {
              const net = status?.state === 'done' ? status.netIncome : undefined;
              return (
                <tr key={key}>
                  <th
                    scope="row"
                    style={{
                      ...bodyCell,
                      textAlign: 'left',
                      paddingLeft: 0,
                      whiteSpace: 'normal',
                      fontWeight: typography.fontWeight.normal,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onOpen(key)}
                      className="tw:cursor-pointer tw:hover:underline"
                      style={{
                        padding: 0,
                        border: 'none',
                        background: 'none',
                        textAlign: 'left',
                        font: 'inherit',
                        fontWeight: typography.fontWeight.semibold,
                        color: colors.primary[700],
                      }}
                    >
                      {name}
                    </button>
                    {status?.summary && (
                      <span
                        style={{
                          display: 'block',
                          fontSize: typography.fontSize.xs,
                          color: colors.text.secondary,
                        }}
                      >
                        {status.summary}
                        {net && status.stale ? ' · inputs changed since' : ''}
                      </span>
                    )}
                  </th>
                  {net ? (
                    <>
                      <td className={NUMBER_CELL} style={bodyCell}>
                        {money(net.baseline, countryId)}
                      </td>
                      <td hidden={currentLawOnly} className={NUMBER_CELL} style={bodyCell}>
                        {money(net.reform, countryId)}
                      </td>
                      <td
                        hidden={currentLawOnly}
                        className={NUMBER_CELL}
                        style={{
                          ...bodyCell,
                          fontWeight: typography.fontWeight.semibold,
                          color: effectColor(net.change),
                        }}
                      >
                        {signedMoney(net.change, countryId)}
                      </td>
                    </>
                  ) : (
                    <td
                      colSpan={currentLawOnly ? 1 : 3}
                      className={NUMBER_CELL}
                      style={{
                        ...bodyCell,
                        color: status?.state === 'failed' ? colors.error : colors.text.secondary,
                      }}
                    >
                      {pendingText(status?.state)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
