import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** The shares of people whose net income rises and falls in a year, from 0 to 1. */
export interface PeopleShares {
  gaining: number;
  losing: number;
}

/** A year's results in which these shares of people gain and lose, half of each by more than 5%. */
export function mockYearWithShares({ gaining, losing }: PeopleShares): SocietyWideReportOutput {
  const output = createMockSocietyWideOutput();
  output.intra_decile.all = {
    'Gain more than 5%': gaining / 2,
    'Gain less than 5%': gaining / 2,
    'No change': 1 - gaining - losing,
    'Lose less than 5%': losing / 2,
    'Lose more than 5%': losing / 2,
  };
  return output;
}

/** A tax increase on few people: no one gains. */
export const LOSERS_ONLY: PeopleShares = { gaining: 0, losing: 0.015 };
/** A tax cut: no one loses. */
export const WINNERS_ONLY: PeopleShares = { gaining: 0.141, losing: 0 };
/** Some people gain, but more lose. */
export const MORE_LOSE: PeopleShares = { gaining: 0.02, losing: 0.3 };
/** Some people lose, but more gain. */
export const MORE_GAIN: PeopleShares = { gaining: 0.25, losing: 0.04 };
/** As many people lose as gain. */
export const AS_MANY_LOSE_AS_GAIN: PeopleShares = { gaining: 0.1, losing: 0.1 };
export const NO_ONE_AFFECTED: PeopleShares = { gaining: 0, losing: 0 };
/** Results whose shares can't be read. */
export const SHARES_NOT_NUMBERS: PeopleShares = { gaining: Number.NaN, losing: Number.NaN };

/** A year in which more people lose, with one of its shares null or missing. */
export function mockYearWithUnreadableShare(
  share: 'Gain less than 5%' | 'Lose less than 5%',
  value: null | undefined
): SocietyWideReportOutput {
  const output = mockYearWithShares(MORE_LOSE);
  Object.assign(output.intra_decile.all, { [share]: value });
  return output;
}
