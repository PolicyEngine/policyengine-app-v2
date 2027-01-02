import type { SPMSelection } from '@/types/spm';
import type {
  AppHouseholdInputData,
  AppHouseholdInputEnvelope,
  AppHouseholdInputGroup,
  AppHouseholdInputGroupMap,
  AppHouseholdInputPerson,
  HouseholdFieldValue,
  HouseholdScalar,
} from './appTypes';
import { parseNamedPeople, validateNamedGroupCollection } from './namedCodecHelpers';
import {
  getHouseholdGroupDefinitions,
  GROUP_DEFINITIONS,
  KNOWN_APP_ENTITY_KEYS,
  KNOWN_V1_ENTITY_KEYS,
} from './schema';
import {
  cloneValue,
  isYearValueMap,
  normalizeCountryId,
  normalizeHouseholdFieldValue,
  wrapForYear,
} from './utils';
import type {
  V1HouseholdCreateEnvelope,
  V1HouseholdData,
  V1HouseholdGroupData,
  V1HouseholdPersonData,
} from './v1Types';

function assertKnownAppEntityKeys(rawData: Record<string, unknown>): void {
  const unknownKeys = Object.keys(rawData).filter((key) => !KNOWN_APP_ENTITY_KEYS.has(key));

  if (unknownKeys.length > 0) {
    throw new Error(`Unsupported household entities: ${unknownKeys.join(', ')}`);
  }
}

export function cloneAppHouseholdInputData(
  householdData: AppHouseholdInputData
): AppHouseholdInputData {
  const rawData = householdData as unknown as Record<string, unknown>;
  assertKnownAppEntityKeys(rawData);
  const people = parseNamedPeople(rawData.people, 'Household input');
  const peopleNames = new Set(Object.keys(people));

  for (const definition of GROUP_DEFINITIONS) {
    validateNamedGroupCollection({
      rawGroupCollection: rawData[definition.appKey],
      context: 'Household input',
      groupKey: definition.appKey,
      peopleNames,
    });
  }

  return cloneValue(householdData);
}

// The builder keeps an empty string for an added or cleared text input so
// the row remains editable. Only omit it on export. Stored nulls are data.
export function cloneForHouseholdPayload(data: AppHouseholdInputData): AppHouseholdInputData {
  const copy = cloneAppHouseholdInputData(data);
  for (const collection of Object.values(copy)) {
    const entities = Object.values<AppHouseholdInputGroup | AppHouseholdInputPerson>(
      collection ?? {}
    );
    for (const entity of entities) {
      for (const [name, value] of Object.entries(entity)) {
        if (isYearValueMap(value)) {
          for (const [year, entry] of Object.entries(value)) {
            if (entry === '') {
              delete value[year];
            }
          }
          if (Object.keys(value).length === 0) {
            delete entity[name];
          }
        }
      }
    }
  }
  return copy;
}

export function buildAppHouseholdDataFromV1Data(
  householdData: V1HouseholdData
): AppHouseholdInputData {
  const rawData = householdData as unknown as Record<string, unknown>;
  const unknownKeys = Object.keys(rawData).filter((key) => !KNOWN_V1_ENTITY_KEYS.has(key));

  if (unknownKeys.length > 0) {
    throw new Error(`Unsupported household entities in v1 payload: ${unknownKeys.join(', ')}`);
  }

  const people: AppHouseholdInputData['people'] = Object.fromEntries(
    Object.entries(householdData.people).map(([personName, rawPerson]) => {
      const personData = Object.fromEntries(
        Object.entries(rawPerson).filter(([, fieldValue]) => fieldValue !== undefined)
      ) as AppHouseholdInputData['people'][string];

      return [personName, personData];
    })
  );

  const toAppGroupMap = (
    groupMap: Record<string, V1HouseholdGroupData> | undefined
  ): AppHouseholdInputGroupMap | undefined => {
    if (!groupMap) {
      return undefined;
    }

    return Object.fromEntries(
      Object.entries(groupMap).map(([groupName, rawGroup]) => {
        const { members, ...rawValues } = rawGroup;

        return [
          groupName,
          {
            members: cloneValue(members),
            ...Object.fromEntries(
              Object.entries(rawValues).filter(([, fieldValue]) => fieldValue !== undefined)
            ),
          },
        ];
      })
    );
  };

  return {
    people,
    households: toAppGroupMap(householdData.households),
    families: toAppGroupMap(householdData.families),
    taxUnits: toAppGroupMap(householdData.tax_units),
    spmUnits: toAppGroupMap(householdData.spm_units),
    maritalUnits: toAppGroupMap(householdData.marital_units),
    benunits: toAppGroupMap(householdData.benunits),
  };
}

function buildV1FieldValueFromAppInput(
  value: HouseholdFieldValue | string[],
  year: number | null,
  context: string
): Record<string, string | number | boolean | null> {
  if (Array.isArray(value)) {
    throw new Error(`${context} cannot serialize array values into a v1 field`);
  }

  const normalizedValue = normalizeHouseholdFieldValue(value, context);
  if (isYearValueMap(normalizedValue)) {
    return cloneValue(normalizedValue);
  }
  if (year === null) {
    throw new Error(`${context} requires a year to emit a v1 payload`);
  }

  return wrapForYear(normalizedValue, year);
}

// Geography ids whose codes can start with a zero, with each code's width: a
// county FIPS code (state and county), a census tract GEOID and a census block
// GEOID. A JSON number drops the leading zeros.
const ZERO_PADDED_GEOGRAPHY_ID_WIDTHS = new Map<string, number>([
  ['county_fips', 5],
  ['tract_geoid', 11],
  ['block_geoid', 15],
]);

/**
 * Writes a numeric geography id as the code it stands for: the number 6037 is
 * county "06037". Text and null go out as they are, for the API to check.
 * Zero, negative, fractional and over-long numbers stand for no code, so they
 * throw rather than being guessed at.
 */
function canonicalizeGeographyId(
  value: HouseholdScalar,
  width: number,
  context: string
): HouseholdScalar {
  if (value === null || typeof value === 'string') {
    return value;
  }

  const largest = 10 ** width - 1;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= largest) {
    return String(value).padStart(width, '0');
  }

  throw new Error(
    `${context} must be a string or a whole number from 1 to ${largest}, not ${value}`
  );
}

/**
 * Applies canonicalizeGeographyId to each year of a household-group variable
 * that is a zero-padded geography id, and returns any other variable's year map
 * as it is. The v1 payload and the Python package payload both call it, so they
 * send the same codes.
 */
export function canonicalizeGeographyIdYearMap(
  fieldKey: string,
  yearMap: Record<string, HouseholdScalar>,
  context: string
): Record<string, HouseholdScalar> {
  const width = ZERO_PADDED_GEOGRAPHY_ID_WIDTHS.get(fieldKey);
  if (width === undefined) {
    return yearMap;
  }

  return Object.fromEntries(
    Object.entries(yearMap).map(([yearKey, value]) => [
      yearKey,
      canonicalizeGeographyId(value, width, `${context} in ${yearKey}`),
    ])
  );
}

function buildV1GroupMapFromAppInput(
  groupMap: Record<string, AppHouseholdInputGroup> | undefined,
  year: number | null,
  context: string,
  geographyIdsAsHeld: boolean
): Record<string, V1HouseholdGroupData> | undefined {
  if (!groupMap) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(groupMap).map(([groupName, rawGroup]) => {
      const { members, ...rawValues } = rawGroup;
      const groupData: V1HouseholdGroupData = {
        members: cloneValue(members),
        ...Object.fromEntries(
          Object.entries(rawValues).map(([fieldKey, fieldValue]) => {
            const fieldContext = `${context}.${groupName}.${fieldKey}`;
            const yearMap = buildV1FieldValueFromAppInput(fieldValue, year, fieldContext);

            return [
              fieldKey,
              geographyIdsAsHeld
                ? yearMap
                : canonicalizeGeographyIdYearMap(fieldKey, yearMap, fieldContext),
            ];
          })
        ),
      };

      return [groupName, groupData];
    })
  );
}

export function buildV1CreateEnvelopeFromAppInput(args: {
  countryId: AppHouseholdInputEnvelope['countryId'];
  householdData: AppHouseholdInputData;
  label?: string | null;
  spm?: SPMSelection;
  year?: number | null;
  /**
   * Keep each geography id as the household holds it rather than as its
   * code. The two stored-content comparisons in v2DocumentCodec.ts set it,
   * for both households they compare, and useFlagshipHousehold.ts sets it to
   * open a stored report whose household holds an id that stands for no
   * code. Every payload that is sent leaves it unset.
   */
  geographyIdsAsHeld?: boolean;
}): V1HouseholdCreateEnvelope {
  const clonedData = cloneForHouseholdPayload(args.householdData);
  const countryId = normalizeCountryId(args.countryId);
  const year = args.year ?? null;
  const data: V1HouseholdData = {
    people: Object.fromEntries(
      Object.entries(clonedData.people).map(([personName, rawPerson]) => {
        const personData: V1HouseholdPersonData = Object.fromEntries(
          Object.entries(rawPerson).map(([fieldKey, fieldValue]) => [
            fieldKey,
            buildV1FieldValueFromAppInput(
              fieldValue,
              year,
              `Household input.people.${personName}.${fieldKey}`
            ),
          ])
        );

        return [personName, personData];
      })
    ),
  };

  for (const definition of getHouseholdGroupDefinitions(countryId)) {
    const groupMap = buildV1GroupMapFromAppInput(
      clonedData[definition.appKey],
      year,
      `Household input.${definition.appKey}`,
      args.geographyIdsAsHeld ?? false
    );

    if (groupMap) {
      data[definition.v1Key] = groupMap;
    }
  }

  return {
    country_id: countryId,
    ...(args.spm ? { spm: cloneValue(args.spm) } : {}),
    label: args.label ?? undefined,
    data,
  };
}
