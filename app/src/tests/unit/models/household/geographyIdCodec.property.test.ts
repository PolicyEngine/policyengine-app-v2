import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { buildV1CreateEnvelopeFromAppInput } from '@/models/household/appCodec';
import type { HouseholdFieldValue, HouseholdYearValueMap } from '@/models/household/appTypes';
import { buildPythonPackageHouseholdDataFromAppInput } from '@/models/household/pythonPackageCodec';
import {
  APP_CODEC_HOUSEHOLD_NAME,
  APP_CODEC_PREVIOUS_YEAR,
  APP_CODEC_YEAR,
  SMALLEST_GEOGRAPHY_ID_NUMBER,
  usHouseholdInputWith,
  ZERO_PADDED_GEOGRAPHY_FIELDS,
} from '@/tests/fixtures/models/household/appCodecMocks';

type SendHouseholdValue = (variableName: string, value: HouseholdFieldValue) => unknown;

function sentV1Value(variableName: string, value: HouseholdFieldValue) {
  const envelope = buildV1CreateEnvelopeFromAppInput({
    countryId: 'us',
    householdData: usHouseholdInputWith(variableName, value),
    year: APP_CODEC_YEAR,
  });

  return envelope.data.households?.[APP_CODEC_HOUSEHOLD_NAME][variableName];
}

function sentPythonPackageValue(variableName: string, value: HouseholdFieldValue) {
  const householdData = buildPythonPackageHouseholdDataFromAppInput({
    countryId: 'us',
    householdData: usHouseholdInputWith(variableName, value),
    year: APP_CODEC_YEAR,
  });

  return householdData.households?.[APP_CODEC_HOUSEHOLD_NAME][variableName];
}

const PAYLOADS: { payload: string; send: SendHouseholdValue }[] = [
  { payload: 'the v1 payload', send: sentV1Value },
  { payload: 'the Python package payload', send: sentPythonPackageValue },
];

/** The code a payload sends for one year of a household variable. */
function sentCode(sent: unknown, year: number): unknown {
  return (sent as HouseholdYearValueMap | undefined)?.[year];
}

/**
 * A whole number from 1 to the largest a code of this width can hold. Each count of digits
 * is equally likely, so every amount of zero padding is tried, not only the longest numbers.
 */
function geographyIdNumber(width: number): fc.Arbitrary<number> {
  return fc
    .integer({ min: 1, max: width })
    .chain((digits) => fc.integer({ min: 10 ** (digits - 1), max: 10 ** digits - 1 }));
}

/** Matches a code of exactly this many decimal digits. */
function codeOfWidth(width: number): RegExp {
  return new RegExp(`^[0-9]{${width}}$`);
}

describe.each(PAYLOADS)('$payload zero-padded geography ids', ({ send }) => {
  describe.each(ZERO_PADDED_GEOGRAPHY_FIELDS)(
    '$variableName',
    ({ variableName, width, largest, smallestCode, largestCode }) => {
      const endpoints: [number][] = [[SMALLEST_GEOGRAPHY_ID_NUMBER], [largest]];

      test(`given any whole number from 1 to ${largest} then sends a code of exactly ${width} digits`, () => {
        fc.assert(
          fc.property(geographyIdNumber(width), (value) => {
            const code = sentCode(send(variableName, value), APP_CODEC_YEAR);

            expect(code).toEqual(expect.stringMatching(codeOfWidth(width)));
          }),
          { examples: endpoints }
        );
      });

      test(`given any whole number from 1 to ${largest} then the code reads back as that number`, () => {
        fc.assert(
          fc.property(geographyIdNumber(width), (value) => {
            const code = sentCode(send(variableName, value), APP_CODEC_YEAR);

            expect(code).toEqual(expect.any(String));
            expect(Number(code)).toBe(value);
          }),
          { examples: endpoints }
        );
      });

      test('given a number in each of two years then each year is sent as its own code', () => {
        fc.assert(
          fc.property(geographyIdNumber(width), geographyIdNumber(width), (previous, current) => {
            const sent = send(variableName, {
              [APP_CODEC_PREVIOUS_YEAR]: previous,
              [APP_CODEC_YEAR]: current,
            });

            for (const [year, value] of [
              [APP_CODEC_PREVIOUS_YEAR, previous],
              [APP_CODEC_YEAR, current],
            ]) {
              const code = sentCode(sent, year);

              expect(code).toEqual(expect.stringMatching(codeOfWidth(width)));
              expect(Number(code)).toBe(value);
            }
          }),
          {
            examples: [
              [SMALLEST_GEOGRAPHY_ID_NUMBER, largest],
              [largest, SMALLEST_GEOGRAPHY_ID_NUMBER],
            ],
          }
        );
      });

      test.each([
        { label: 'one', value: SMALLEST_GEOGRAPHY_ID_NUMBER, code: smallestCode },
        { label: 'the largest number', value: largest, code: largestCode },
      ])('given $label then sends $code', ({ value, code }) => {
        expect(send(variableName, value)).toEqual({ [APP_CODEC_YEAR]: code });
      });
    }
  );
});

describe('the v1 and Python package payloads', () => {
  test.each(ZERO_PADDED_GEOGRAPHY_FIELDS)(
    'given any whole number as $variableName then both send the same code',
    ({ variableName, width, largest }) => {
      fc.assert(
        fc.property(geographyIdNumber(width), (value) => {
          expect(sentPythonPackageValue(variableName, value)).toEqual(
            sentV1Value(variableName, value)
          );
        }),
        { examples: [[SMALLEST_GEOGRAPHY_ID_NUMBER], [largest]] }
      );
    }
  );
});
