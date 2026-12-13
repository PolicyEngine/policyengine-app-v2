/**
 * The growth settings of a report's indexed change (D1 · 12): how Build
 * worked out the yearly values of a value it indexed. A saved report keeps
 * them, for now, so the change reopens in Build as indexed.
 */

/** The standard deduction, indexed in Build. */
export const INDEXED_PARAMETER = 'gov.irs.deductions.standard.amount.SINGLE';

/** Indexed to CPI-U from 2027 on a 2026 base, rounded down to a multiple of $50, as Build sets it. */
export const CPI_U_GROWTH = {
  growth: 'gov.bls.cpi.cpi_u',
  growthStart: 2027,
  growthBase: 2026,
  growthRoundTo: 50,
  growthRound: 'down' as const,
};

/**
 * The same settings as an item of `provisions` carries them on
 * `/v2/user-reports` and `/v2/shared-reports/{id}`, without its `path`.
 */
export const CPI_U_GROWTH_WIRE = {
  growth: 'gov.bls.cpi.cpi_u',
  growth_start: 2027,
  growth_base: 2026,
  growth_round_to: 50,
  growth_round: 'down' as const,
};

/** Indexed at current law's own rate from 2027 on a 2026 base, rounded to the nearest dollar. */
export const CURRENT_LAW_GROWTH = {
  growth: 'current_law',
  growthStart: 2027,
  growthBase: 2026,
  growthRoundTo: 1,
  growthRound: 'nearest' as const,
};

export const CURRENT_LAW_GROWTH_WIRE = {
  growth: 'current_law',
  growth_start: 2027,
  growth_base: 2026,
  growth_round_to: 1,
  growth_round: 'nearest' as const,
};

/** A record's settings: the indexed parameter's, by its path. */
export const REPORT_GROWTH_SETTINGS = { [INDEXED_PARAMETER]: CPI_U_GROWTH };

/** The same, as the saved report's row carries them in `provisions`. */
export const REPORT_GROWTH_SETTINGS_WIRE = [{ path: INDEXED_PARAMETER, ...CPI_U_GROWTH_WIRE }];

/** The standard deduction, indexed in Build: its yearly values and growth settings, as a run's change. */
export const INDEXED_PROVISION = {
  path: INDEXED_PARAMETER,
  breadcrumb: 'IRS → Deductions → Standard deduction → Single',
  unit: 'currency-USD',
  baselineValue: 16100,
  value: 18000,
  intervals: [
    { startDate: '2026-01-01', endDate: '2026-12-31', value: 18000 },
    { startDate: '2027-01-01', endDate: '2100-12-31', value: 18450 },
  ],
  ...CPI_U_GROWTH,
};
