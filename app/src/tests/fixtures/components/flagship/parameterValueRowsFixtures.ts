import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';

/** A parameter with the unit given, as metadata sends it. */
export const parameterWithUnit = (
  path: string,
  unit: string | null,
  label: string = 'Test value'
): ParameterMetadata =>
  ({
    parameter: path,
    label,
    type: 'parameter',
    unit,
    values: {},
  }) as unknown as ParameterMetadata;

/** What a kind of value is set with, by its role. */
type InputRole = 'spinbutton' | 'switch' | 'button';

/**
 * A single value of each kind Build and a report's panel can set, as a
 * reader in the US sees its current law. Lists of names have their own
 * tests, as their options stand beside a checklist.
 */
export const SINGLE_VALUE_KINDS: {
  kind: string;
  unit: string | null;
  baseline: unknown;
  value: unknown;
  currentLaw: string;
  input: InputRole;
}[] = [
  {
    kind: 'an amount of money',
    unit: 'currency-USD',
    baseline: 1700,
    value: 2000,
    currentLaw: '$1,700',
    input: 'spinbutton',
  },
  {
    kind: 'a percentage',
    unit: '/1',
    baseline: 0.15,
    value: 0.2,
    currentLaw: '15%',
    input: 'spinbutton',
  },
  {
    kind: 'a plain number',
    unit: 'year',
    baseline: 26,
    value: 30,
    currentLaw: '26',
    input: 'spinbutton',
  },
  {
    kind: 'a yes/no value',
    unit: 'bool',
    baseline: true,
    value: false,
    currentLaw: 'True',
    input: 'switch',
  },
  {
    kind: 'a yes/no value stored as 0 or 1',
    unit: 'bool',
    baseline: 1,
    value: false,
    currentLaw: 'True',
    input: 'switch',
  },
  {
    kind: 'a true/false value whose unit is money',
    unit: 'currency-USD',
    baseline: false,
    value: true,
    currentLaw: 'False',
    input: 'switch',
  },
  {
    kind: 'an amount with no limit',
    unit: 'currency-USD',
    baseline: 'Infinity',
    value: 5000,
    currentLaw: 'No limit',
    input: 'spinbutton',
  },
  {
    kind: 'a date',
    unit: 'date',
    baseline: 20210401,
    value: 20220406,
    currentLaw: 'April 1, 2021',
    input: 'button',
  },
  {
    kind: 'an amount current law leaves to a formula',
    unit: 'currency-USD',
    baseline: null,
    value: 100,
    currentLaw: 'Set by formula (not legislated)',
    input: 'spinbutton',
  },
];
