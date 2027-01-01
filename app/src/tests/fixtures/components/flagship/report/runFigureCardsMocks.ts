/** The keys of two compared runs, as the figure cards head their columns. */
export const OLDEST_RUN_KEY = 'December 16, 2026 · policyengine.py v. 6.25.2';
export const NEWEST_RUN_KEY = 'December 28, 2026 · policyengine.py v. 6.25.3';

/** A budget amount as the budget window writes it: billions to a tenth, else signed millions. */
export const budgetAmount = (value: number) =>
  Math.abs(value) >= 1e9
    ? `${value < 0 ? '−' : ''}$${(Math.abs(value) / 1e9).toFixed(1)}bn`
    : `+$${(value / 1e6).toFixed(1)}m`;

/** A net income in whole dollars. */
export const wholeDollars = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;

/** A change of net income in whole dollars, signed. */
export const signedWholeDollars = (value: number) => {
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${wholeDollars(Math.abs(value))}`;
};
