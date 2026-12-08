import {
  areUkLaParentsIdentical,
  areUsCountyCodesCompatible,
  areUsZipAndZctaCompatible,
  decodeUkEnumValue,
  isBlockOrTractCompatibleWithCounty,
  isCtPlanningRegionFips,
  isCtSubCountySetJointlyCompatible,
  isEquivalentUkParentValue,
  isFieldStrictlyInsideState,
  isNamedCountyCompatibleWithState,
  isPlaceCompatibleWithCounty,
  isPlaceCompatibleWithState,
  isSubCountyCompatibleWithCtPair,
  isSubCountyStrictlyInsideCounty,
  isUkFieldCompatibleWithParent,
  isUkFieldStrictlyInsideParent,
  isUkLaConstituencyBrmaJointlyCompatible,
  isUsCountyPlaceDistrictSetJointlyCompatible,
  isUsCountyPlaceSchoolDistrictCompatible,
  isUsCountyZipDistrictSetJointlyCompatible,
  isUsCountyZipPlaceCompatible,
  isUsCountyZipPlaceSchoolDistrictCompatible,
  isUsCountyZipSchoolDistrictCompatible,
  isUsDistrictCompatibleWithCounty,
  isUsDistrictCompatibleWithState,
  isUsDistrictSetJointlyCompatibleInCounty,
  isUsFlagCompatibleWithConstraints,
  isUsFlagCompatibleWithCounty,
  isUsFlagCompatibleWithState,
  isUsGeoFlag,
  isUsPartialCountyFlag,
  isUsPartialFlagCompatibleWithZip,
  isUsStateStraddlerSetJointlyCompatible,
  isZipCompatibleWithCounty,
  isZipCompatibleWithState,
  namedCountyToFips,
  normalizeUnambiguous4DigitUsCountyFips,
  normalizeValidUsCountyFips,
  resolveUsShortCountyFromSiblings,
  stateAbbrToFips,
} from '@/data/geoCompatibility';
import type { CountryId } from '@/libs/countries';
import type { SPMSelection } from '@/types/spm';
import { BaseModel } from './BaseModel';
import {
  buildAppHouseholdDataFromV1Data,
  buildV1CreateEnvelopeFromAppInput,
  cloneAppHouseholdInputData,
} from './household/appCodec';
import type {
  AppHouseholdInputData,
  AppHouseholdInputEnvelope,
  AppHouseholdInputGroup,
  AppHouseholdInputGroupMap,
  AppHouseholdInputPerson,
  HouseholdFieldValue,
  HouseholdModelData,
  HouseholdScalar,
} from './household/appTypes';
import { buildPythonPackageHouseholdDataFromAppInput } from './household/pythonPackageCodec';
import type { PythonPackageHouseholdData } from './household/pythonPackageTypes';
import {
  buildGeneratedGroupName,
  getGroupDefinitionByAppKey,
  getHouseholdDefaultEntityKeys,
  getHouseholdGroupDefinitions,
  getHouseholdHeadGroupKeys,
  GROUP_META_KEYS,
  isHouseholdGroupEntityConfigured,
  normalizeHouseholdGroupAppKey,
  PERSON_META_KEYS,
  type HouseholdGroupAppKey,
} from './household/schema';
import {
  cloneValue,
  deepEqual,
  inferYearFromData,
  isYearValueMap,
  normalizeCountryId,
} from './household/utils';
import type { V1HouseholdCreateEnvelope, V1HouseholdMetadataEnvelope } from './household/v1Types';

export type { HouseholdModelData } from './household/appTypes';

export type HouseholdBuilderMaritalStatus = 'single' | 'married';

export interface HouseholdBuilderComposition {
  people: string[];
  primaryPersonKey: string | null;
  partnerKey: string | null;
  childKeys: string[];
  maritalStatus: HouseholdBuilderMaritalStatus;
  numChildren: number;
}

const BUILDER_DEFAULT_ADULT_AGE = 30;
const BUILDER_DEFAULT_CHILD_AGE = 10;
const BUILDER_DEFAULT_EMPLOYMENT_INCOME = 0;
const BUILDER_PRIMARY_PERSON_NAME = 'you';
const BUILDER_DEFAULT_PARTNER_NAME = 'your partner';
const BUILDER_DEPENDENT_ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];

/**
 * policyengine-uk person input naming the benefit unit's claimant and partner. Without it the
 * model infers the couple from ages, so an adult dependant can be read as the partner.
 */
export const UK_CLAIMANT_OR_PARTNER_VARIABLE = 'is_claimant_or_partner';

/** The unit whose members the builder's partner and child controls manage, by country. */
const BUILDER_FAMILY_GROUPS: Partial<Record<CountryId, HouseholdGroupAppKey>> = {
  uk: 'benunits',
  us: 'taxUnits',
};

export interface PersonWithName extends AppHouseholdInputPerson {
  name: string;
}

export interface HouseholdGroupSummary {
  key: string;
  members: string[];
}

export interface HouseholdVariableEntry {
  name: string;
  value: HouseholdFieldValue;
}

export interface HouseholdGroupVariableReference extends HouseholdVariableEntry {
  entity: HouseholdGroupAppKey;
  entityName: string;
}

export interface HouseholdGroupVariableCollection {
  entityName: HouseholdGroupAppKey;
  groupName: string;
  members: string[];
  variables: HouseholdVariableEntry[];
}

export interface HouseholdInputVariableEntry {
  entity: 'people' | HouseholdGroupAppKey;
  entityName: string;
  name: string;
  value: HouseholdScalar;
}

function normalizeYear(year: string | number): string {
  const normalized = String(year);
  if (!/^\d{4}$/.test(normalized)) {
    throw new Error('Household year must be a four-digit year');
  }

  return normalized;
}

function expandVariables(
  variables: Record<string, unknown> | undefined,
  year: string
): Record<string, HouseholdFieldValue> {
  if (!variables) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(variables).map(([key, value]) => [
      key,
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (cloneValue(value) as HouseholdFieldValue)
        : { [year]: value as HouseholdScalar },
    ])
  );
}

function normalizeBuilderFieldValue(value: HouseholdFieldValue, year: string): HouseholdFieldValue {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return cloneValue(value) as HouseholdFieldValue;
  }

  return { [year]: value as HouseholdScalar };
}

function resolveRequiredYear(year: number | null, householdData: AppHouseholdInputData): string {
  const resolvedYear = year ?? inferYearFromData(householdData);
  if (resolvedYear === null) {
    throw new Error('Household requires a year for builder operations');
  }

  return normalizeYear(resolvedYear);
}

function ensureGroupCollection(
  householdData: AppHouseholdInputData,
  entityName: HouseholdGroupAppKey
): Record<string, AppHouseholdInputGroup> {
  if (!householdData[entityName]) {
    householdData[entityName] = {};
  }

  return householdData[entityName] as Record<string, AppHouseholdInputGroup>;
}

/** Adds the person to the group holding "you" (the builder's own unit), else the first group. */
function addPersonToBuilderGroup(
  groupMap: Record<string, AppHouseholdInputGroup>,
  defaultGroupName: string,
  personKey: string
): void {
  if (Object.keys(groupMap).length === 0) {
    groupMap[defaultGroupName] = { members: [] };
  }

  const groups = Object.values(groupMap);
  const builderGroup =
    groups.find((group) => group.members.includes(BUILDER_PRIMARY_PERSON_NAME)) ?? groups[0];
  if (!builderGroup.members.includes(personKey)) {
    builderGroup.members.push(personKey);
  }
}

function addPersonToNamedGroup(
  groupMap: Record<string, AppHouseholdInputGroup>,
  groupName: string,
  personKey: string
): void {
  if (!groupMap[groupName]) {
    groupMap[groupName] = { members: [] };
  }

  if (!groupMap[groupName].members.includes(personKey)) {
    groupMap[groupName].members.push(personKey);
  }
}

function getAllGroupCollections(
  householdData: AppHouseholdInputData
): Array<Record<string, AppHouseholdInputGroup>> {
  return [
    householdData.households,
    householdData.families,
    householdData.taxUnits,
    householdData.spmUnits,
    householdData.maritalUnits,
    householdData.benunits,
  ].filter((groups): groups is Record<string, AppHouseholdInputGroup> => Boolean(groups));
}

function getGroupCollectionFromData(
  householdData: AppHouseholdInputData,
  entityName: string
): AppHouseholdInputGroupMap | undefined {
  const entityKey = normalizeHouseholdGroupAppKey(entityName);
  if (!entityKey) {
    return undefined;
  }

  return householdData[entityKey];
}

function normalizeGroupKeyOrThrow(entityName: string): HouseholdGroupAppKey {
  const entityKey = normalizeHouseholdGroupAppKey(entityName);
  if (!entityKey) {
    throw new Error(`Unsupported household entity group "${entityName}"`);
  }

  return entityKey;
}

function normalizeConfiguredGroupKeyOrThrow(
  countryId: CountryId,
  entityName: string
): HouseholdGroupAppKey {
  const entityKey = normalizeGroupKeyOrThrow(entityName);
  if (!isHouseholdGroupEntityConfigured(countryId, entityKey)) {
    throw new Error(
      `Group entity "${entityName}" is not configured for ${countryId.toUpperCase()} households`
    );
  }

  return entityKey;
}

function getPreferredGroupNameFromData(
  householdData: AppHouseholdInputData,
  entityName: string
): string | undefined {
  const groups = getGroupCollectionFromData(householdData, entityName);
  if (!groups) {
    return undefined;
  }

  const groupNames = Object.keys(groups);
  if (groupNames.length === 0) {
    return undefined;
  }

  return [...groupNames].sort((left, right) => left.localeCompare(right))[0];
}

function getYearValue(
  value: AppHouseholdInputPerson[string] | AppHouseholdInputGroup[string] | undefined,
  year: string,
  defaultScalarYear?: string
): HouseholdScalar | undefined {
  if (!isYearValueMap(value)) {
    if (
      value !== undefined &&
      !Array.isArray(value) &&
      (defaultScalarYear === undefined || defaultScalarYear === year)
    ) {
      return value as HouseholdScalar;
    }
    return undefined;
  }

  return value[year];
}

function getBuilderPersonAge(
  person: AppHouseholdInputPerson | undefined,
  year: string
): number | null {
  const age = getYearValue(person?.age, year);
  return typeof age === 'number' ? age : null;
}

function isManagedBuilderChild(person: AppHouseholdInputPerson | undefined, year: string): boolean {
  if (!person) {
    return false;
  }

  const age = getBuilderPersonAge(person, year);
  if (age !== null) {
    return age < 18;
  }

  return getYearValue(person.is_tax_unit_dependent, year) === true;
}

function getFirstScalarFieldValue(
  value: HouseholdFieldValue | string[] | undefined
): HouseholdScalar | undefined {
  if (value === undefined || Array.isArray(value)) {
    return undefined;
  }

  if (isYearValueMap(value)) {
    return Object.values(value)[0];
  }

  return value;
}

function getFirstAdultOrMemberFromData(
  members: string[] | undefined,
  people: Record<string, AppHouseholdInputPerson>,
  year: string | null
): string | null {
  if (!Array.isArray(members) || members.length === 0) {
    return null;
  }

  const existingMembers = members.filter((member) => member in people);
  if (existingMembers.length === 0) {
    return null;
  }

  const firstAdult = year
    ? existingMembers.find((member) => {
        const age = getBuilderPersonAge(people[member], year);
        return age !== null && age >= 18;
      })
    : undefined;

  return firstAdult ?? existingMembers[0];
}

function sortBuilderPersonKeys(peopleKeys: string[]): string[] {
  return [...peopleKeys].sort((left, right) => {
    if (left === BUILDER_PRIMARY_PERSON_NAME) {
      return -1;
    }
    if (right === BUILDER_PRIMARY_PERSON_NAME) {
      return 1;
    }

    if (left === BUILDER_DEFAULT_PARTNER_NAME) {
      return -1;
    }
    if (right === BUILDER_DEFAULT_PARTNER_NAME) {
      return 1;
    }

    const leftOrdinalIndex = BUILDER_DEPENDENT_ORDINALS.findIndex((ordinal) =>
      left.includes(ordinal)
    );
    const rightOrdinalIndex = BUILDER_DEPENDENT_ORDINALS.findIndex((ordinal) =>
      right.includes(ordinal)
    );
    if (leftOrdinalIndex !== -1 && rightOrdinalIndex !== -1) {
      return leftOrdinalIndex - rightOrdinalIndex;
    }
    if (leftOrdinalIndex !== -1) {
      return -1;
    }
    if (rightOrdinalIndex !== -1) {
      return 1;
    }

    return left.localeCompare(right);
  });
}

function getBuilderDependentName(index: number): string {
  return `your ${BUILDER_DEPENDENT_ORDINALS[index] || `${index + 1}th`} dependent`;
}

/** The index getBuilderDependentName gave this name, or -1 for any other name. */
function getBuilderDependentIndex(personKey: string): number {
  const ordinal = /^your (\S+) dependent$/.exec(personKey)?.[1];
  if (!ordinal) {
    return -1;
  }

  const namedIndex = BUILDER_DEPENDENT_ORDINALS.indexOf(ordinal);
  if (namedIndex !== -1) {
    return namedIndex;
  }

  const numbered = /^(\d+)th$/.exec(ordinal)?.[1];
  return numbered ? Number(numbered) - 1 : -1;
}

/** Everyone who shares a group with the person, the person included. */
function getGroupMatesOf(
  groups: AppHouseholdInputGroupMap | undefined,
  personKey: string
): Set<string> {
  return new Set(
    Object.values(groups ?? {})
      .filter((group) => group.members.includes(personKey))
      .flatMap((group) => group.members)
  );
}

function getUniqueBuilderPersonName(existingKeys: Set<string>, preferredName: string): string {
  if (!existingKeys.has(preferredName)) {
    return preferredName;
  }

  let suffix = 2;
  let candidate = `${preferredName} ${suffix}`;
  while (existingKeys.has(candidate)) {
    suffix += 1;
    candidate = `${preferredName} ${suffix}`;
  }

  return candidate;
}

/**
 * Coarser household geography variables mapped to the finer-grained dependent
 * variables that must be cleared for that year when the coarser variable
 * changes, preventing cross-region/cross-state conflicts (e.g. changing UK
 * region from SCOTLAND to WALES while retaining CITY_OF_EDINBURGH / LOTHIAN,
 * or changing US state_name from NY to CA while retaining zip_code 10001).
 */
const US_STATE_DEPENDENT_GEOGRAPHY: readonly string[] = [
  'state_name',
  'state_code',
  'state_code_str',
  'state_fips',
  'county',
  'county_fips',
  'county_str',
  'zip_code',
  'zcta',
  'three_digit_zip_code',
  'place_fips',
  'cbsa_code',
  'congressional_district_geoid',
  'sldu',
  'sldl',
  'puma',
  'school_district',
  'tract_geoid',
  'block_geoid',
  'in_nyc',
  'in_yonkers',
  'in_wilmington',
  // County boolean flags
  'in_ala',
  'in_cc',
  'in_la',
  'in_marin',
  'in_oc',
  'in_riv',
  'in_sbd',
  'in_san_francisco',
  'in_smc',
  'in_scc',
  'in_denver',
  'in_multnomah_county_or',
  'in_harris_county_tx',
  // State boolean flags
  'in_al',
  'in_ak',
  'in_az',
  'in_ar',
  'in_ca',
  'in_co',
  'in_ct',
  'in_de',
  'in_dc',
  'in_fl',
  'in_ga',
  'in_hi',
  'in_id',
  'in_il',
  'in_in',
  'in_ia',
  'in_ks',
  'in_ky',
  'in_la_state',
  'in_me',
  'in_md',
  'in_ma',
  'in_mi',
  'in_mn',
  'in_ms',
  'in_mo',
  'in_mt',
  'in_ne',
  'in_nv',
  'in_nh',
  'in_nj',
  'in_nm',
  'in_ny',
  'in_nc',
  'in_nd',
  'in_oh',
  'in_ok',
  'in_or',
  'in_pa',
  'in_ri',
  'in_sc',
  'in_sd',
  'in_tn',
  'in_tx',
  'in_ut',
  'in_vt',
  'in_va',
  'in_wa',
  'in_wv',
  'in_wi',
  'in_wy',
];

const US_COUNTY_DEPENDENT_GEOGRAPHY: readonly string[] = [
  'county',
  'county_fips',
  'county_str',
  'cbsa_code',
  'congressional_district_geoid',
  'sldu',
  'sldl',
  'puma',
  'school_district',
  'zip_code',
  'zcta',
  'three_digit_zip_code',
  'place_fips',
  'tract_geoid',
  'block_geoid',
  'in_nyc',
  'in_yonkers',
  'in_wilmington',
  'in_ala',
  'in_cc',
  'in_la',
  'in_marin',
  'in_oc',
  'in_riv',
  'in_sbd',
  'in_san_francisco',
  'in_smc',
  'in_scc',
  'in_denver',
  'in_multnomah_county_or',
  'in_harris_county_tx',
];

const UK_ALL_GEOGRAPHY_VARIABLES: readonly string[] = [
  'country',
  'region',
  'region_code',
  'region_code_oa',
  'local_authority',
  'local_authority_code',
  'la_code_oa',
  'brma',
  'constituency_code',
  'constituency_code_oa',
  'ward_code',
  'oa_code',
  'lsoa_code',
  'msoa_code',
  'itl3_code',
  'itl2_code',
  'itl1_code',
];

const UK_LOCAL_GEOGRAPHY_VARIABLES: readonly string[] = [
  'local_authority',
  'local_authority_code',
  'la_code_oa',
  'brma',
  'constituency_code',
  'constituency_code_oa',
  'ward_code',
  'oa_code',
  'lsoa_code',
  'msoa_code',
  'itl3_code',
  'itl2_code',
];

const US_STATE_ALIAS_VARIABLES: readonly string[] = [
  'state_name',
  'state_code',
  'state_code_str',
  'state_fips',
];

const US_STATE_TO_CANONICAL: Record<string, string> = {
  AL: 'AL',
  ALABAMA: 'AL',
  '1': 'AL',
  '01': 'AL',
  AK: 'AK',
  ALASKA: 'AK',
  '2': 'AK',
  '02': 'AK',
  AZ: 'AZ',
  ARIZONA: 'AZ',
  '4': 'AZ',
  '04': 'AZ',
  AR: 'AR',
  ARKANSAS: 'AR',
  '5': 'AR',
  '05': 'AR',
  CA: 'CA',
  CALIFORNIA: 'CA',
  '6': 'CA',
  '06': 'CA',
  CO: 'CO',
  COLORADO: 'CO',
  '8': 'CO',
  '08': 'CO',
  CT: 'CT',
  CONNECTICUT: 'CT',
  '9': 'CT',
  '09': 'CT',
  DE: 'DE',
  DELAWARE: 'DE',
  '10': 'DE',
  DC: 'DC',
  DISTRICT_OF_COLUMBIA: 'DC',
  '11': 'DC',
  FL: 'FL',
  FLORIDA: 'FL',
  '12': 'FL',
  GA: 'GA',
  GEORGIA: 'GA',
  '13': 'GA',
  HI: 'HI',
  HAWAII: 'HI',
  '15': 'HI',
  ID: 'ID',
  IDAHO: 'ID',
  '16': 'ID',
  IL: 'IL',
  ILLINOIS: 'IL',
  '17': 'IL',
  IN: 'IN',
  INDIANA: 'IN',
  '18': 'IN',
  IA: 'IA',
  IOWA: 'IA',
  '19': 'IA',
  KS: 'KS',
  KANSAS: 'KS',
  '20': 'KS',
  KY: 'KY',
  KENTUCKY: 'KY',
  '21': 'KY',
  LA: 'LA',
  LOUISIANA: 'LA',
  '22': 'LA',
  ME: 'ME',
  MAINE: 'ME',
  '23': 'ME',
  MD: 'MD',
  MARYLAND: 'MD',
  '24': 'MD',
  MA: 'MA',
  MASSACHUSETTS: 'MA',
  '25': 'MA',
  MI: 'MI',
  MICHIGAN: 'MI',
  '26': 'MI',
  MN: 'MN',
  MINNESOTA: 'MN',
  '27': 'MN',
  MS: 'MS',
  MISSISSIPPI: 'MS',
  '28': 'MS',
  MO: 'MO',
  MISSOURI: 'MO',
  '29': 'MO',
  MT: 'MT',
  MONTANA: 'MT',
  '30': 'MT',
  NE: 'NE',
  NEBRASKA: 'NE',
  '31': 'NE',
  NV: 'NV',
  NEVADA: 'NV',
  '32': 'NV',
  NH: 'NH',
  NEW_HAMPSHIRE: 'NH',
  '33': 'NH',
  NJ: 'NJ',
  NEW_JERSEY: 'NJ',
  '34': 'NJ',
  NM: 'NM',
  NEW_MEXICO: 'NM',
  '35': 'NM',
  NY: 'NY',
  NEW_YORK: 'NY',
  '36': 'NY',
  NC: 'NC',
  NORTH_CAROLINA: 'NC',
  '37': 'NC',
  ND: 'ND',
  NORTH_DAKOTA: 'ND',
  '38': 'ND',
  OH: 'OH',
  OHIO: 'OH',
  '39': 'OH',
  OK: 'OK',
  OKLAHOMA: 'OK',
  '40': 'OK',
  OR: 'OR',
  OREGON: 'OR',
  '41': 'OR',
  PA: 'PA',
  PENNSYLVANIA: 'PA',
  '42': 'PA',
  RI: 'RI',
  RHODE_ISLAND: 'RI',
  '44': 'RI',
  SC: 'SC',
  SOUTH_CAROLINA: 'SC',
  '45': 'SC',
  SD: 'SD',
  SOUTH_DAKOTA: 'SD',
  '46': 'SD',
  TN: 'TN',
  TENNESSEE: 'TN',
  '47': 'TN',
  TX: 'TX',
  TEXAS: 'TX',
  '48': 'TX',
  UT: 'UT',
  UTAH: 'UT',
  '49': 'UT',
  VT: 'VT',
  VERMONT: 'VT',
  '50': 'VT',
  VA: 'VA',
  VIRGINIA: 'VA',
  '51': 'VA',
  WA: 'WA',
  WASHINGTON: 'WA',
  '53': 'WA',
  WV: 'WV',
  WEST_VIRGINIA: 'WV',
  '54': 'WV',
  WI: 'WI',
  WISCONSIN: 'WI',
  '55': 'WI',
  WY: 'WY',
  WYOMING: 'WY',
  '56': 'WY',
  GU: 'GU',
  GUAM: 'GU',
  '66': 'GU',
  MP: 'MP',
  NORTHERN_MARIANA_ISLANDS: 'MP',
  '69': 'MP',
  PR: 'PR',
  PUERTO_RICO: 'PR',
  '72': 'PR',
  VI: 'VI',
  US_VIRGIN_ISLANDS: 'VI',
  VIRGIN_ISLANDS: 'VI',
  '78': 'VI',
  PW: 'PW',
  PALAU: 'PW',
  '70': 'PW',
  AA: 'AA',
  ARMED_FORCES_AMERICAS: 'AA',
  'ARMED_FORCES_AMERICAS_(EXCEPT_CANADA)': 'AA',
  AE: 'AE',
  ARMED_FORCES_EUROPE: 'AE',
  'ARMED_FORCES_AFRICA/CANADA/EUROPE/MIDDLE_EAST': 'AE',
  AP: 'AP',
  ARMED_FORCES_PACIFIC: 'AP',
};

const US_STATE_CODE_ENUM_NAMES: readonly string[] = [
  'AL',
  'AK',
  'AZ',
  'AR',
  'CA',
  'CO',
  'CT',
  'DE',
  'FL',
  'GA',
  'HI',
  'ID',
  'IL',
  'IN',
  'IA',
  'KS',
  'KY',
  'LA',
  'ME',
  'MD',
  'MA',
  'MI',
  'MN',
  'MS',
  'MO',
  'MT',
  'NE',
  'NV',
  'NH',
  'NJ',
  'NM',
  'NY',
  'NC',
  'ND',
  'OH',
  'OK',
  'OR',
  'PA',
  'RI',
  'SC',
  'SD',
  'TN',
  'TX',
  'UT',
  'VT',
  'VA',
  'WA',
  'WV',
  'WI',
  'WY',
  'DC',
  'GU',
  'MP',
  'PW',
  'PR',
  'VI',
  'AA',
  'AE',
  'AP',
];

const US_STATE_NAME_ENUM_NAMES: readonly string[] = [
  'AL',
  'AK',
  'AZ',
  'AR',
  'CA',
  'CO',
  'CT',
  'DC',
  'DE',
  'FL',
  'GA',
  'HI',
  'ID',
  'IL',
  'IN',
  'IA',
  'KS',
  'KY',
  'LA',
  'ME',
  'MD',
  'MA',
  'MI',
  'MN',
  'MS',
  'MO',
  'MT',
  'NE',
  'NV',
  'NH',
  'NJ',
  'NM',
  'NY',
  'NC',
  'ND',
  'OH',
  'OK',
  'OR',
  'PA',
  'RI',
  'SC',
  'SD',
  'TN',
  'TX',
  'UT',
  'VT',
  'VA',
  'WA',
  'WV',
  'WI',
  'WY',
  'GU',
  'MP',
  'PW',
  'PR',
  'VI',
  'AA',
  'AE',
  'AP',
];

function normalizeUsStateValue(value: unknown, fieldName?: string): string | undefined {
  if (typeof value === 'number' && Number.isInteger(value)) {
    if (fieldName === 'state_code') {
      const code = US_STATE_CODE_ENUM_NAMES[value];
      return code ? US_STATE_TO_CANONICAL[code] : undefined;
    }
    if (fieldName === 'state_name') {
      const code = US_STATE_NAME_ENUM_NAMES[value];
      return code ? US_STATE_TO_CANONICAL[code] : undefined;
    }
    return US_STATE_TO_CANONICAL[String(value)];
  }
  if (typeof value === 'string') {
    const key = value
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, '_');
    return US_STATE_TO_CANONICAL[key];
  }
  return undefined;
}

function normalizeCompleteCountyFips(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{5}$/.test(trimmed)) {
      return trimmed;
    }
    return normalizeUnambiguous4DigitUsCountyFips(trimmed);
  }
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1000 && value <= 99999) {
    return String(value).padStart(5, '0');
  }
  return undefined;
}

function normalizeStateQualifiedCountyFips(value: unknown, stateFips?: string): string | undefined {
  const direct = normalizeCompleteCountyFips(value) ?? normalizeValidUsCountyFips(value);
  if (direct) {
    return stateFips && !direct.startsWith(stateFips) ? undefined : direct;
  }
  if (stateFips && (typeof value === 'string' || typeof value === 'number')) {
    const trimmed = String(value).trim();
    if (/^\d{1,3}$/.test(trimmed) && Number(trimmed) > 0) {
      return normalizeValidUsCountyFips(`${stateFips}${trimmed.padStart(3, '0')}`);
    }
  }
  return undefined;
}

const US_FLAG_CHECK_SUBSTATE_FIELDS = [
  'zip_code',
  'zcta',
  'three_digit_zip_code',
  'sldl',
  'sldu',
  'puma',
  'cbsa_code',
  'congressional_district_geoid',
  'school_district',
] as const;

export function coerceGeoBoolean(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') {
    return val;
  }
  if (typeof val === 'number') {
    if (val === 1) {
      return true;
    }
    if (val === 0) {
      return false;
    }
    return undefined;
  }
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'yes' || low === 't') {
      return true;
    }
    if (low === 'false' || low === '0' || low === 'no' || low === 'f') {
      return false;
    }
  }
  return undefined;
}

function inferUsMilitaryStateFromZip(v: unknown): 'AA' | 'AE' | 'AP' | undefined {
  if (typeof v !== 'string' && typeof v !== 'number') {
    return undefined;
  }
  const t = String(v).trim();
  const five = /^\d{5}-\d{4}$/.test(t) ? t.slice(0, 5) : /^\d{1,5}$/.test(t) ? t : undefined;
  if (!five) {
    return undefined;
  }
  const n = Number(five);
  if (n >= 34000 && n <= 34099) {
    return 'AA';
  }
  if (n >= 9000 && n <= 9999) {
    return 'AE';
  }
  if (n >= 96200 && n <= 96699) {
    return 'AP';
  }
  return undefined;
}

function inferUsMilitaryStateFromZip3(v: unknown): 'AA' | 'AE' | 'AP' | undefined {
  if (typeof v !== 'string' && typeof v !== 'number') {
    return undefined;
  }
  const t = String(v).trim();
  if (!/^\d{1,3}$/.test(t)) {
    return undefined;
  }
  const n = Number(t);
  if (n === 340) {
    return 'AA';
  }
  if (n >= 90 && n <= 99) {
    return 'AE';
  }
  if (n >= 962 && n <= 966) {
    return 'AP';
  }
  return undefined;
}

function normalizeBlockOrTractDep(
  field: 'block_geoid' | 'tract_geoid',
  val: unknown
): string | undefined {
  if (typeof val === 'number' && Number.isInteger(val) && val > 0) {
    return String(val).padStart(field === 'block_geoid' ? 15 : 11, '0');
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function isZeroStateFipsValue(v: unknown): boolean {
  return v === 0 || (typeof v === 'string' && /^\s*0+\s*$/.test(v));
}

function isUsGeoFieldSentinelOrBlank(field: string, v: unknown): boolean {
  if (v === undefined || v === null) {
    return true;
  }
  if (typeof v === 'boolean') {
    return !isUsGeoFlag(field);
  }
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) {
      return true;
    }
    if (field === 'congressional_district_geoid') {
      return v === 0;
    }
    if (field === 'county') {
      return v === 0;
    }
    return false;
  }
  if (typeof v !== 'string') {
    return true;
  }
  const t = v.trim();
  if (!t) {
    return true;
  }
  if (
    (field === 'zip_code' ||
      field === 'zcta' ||
      field === 'three_digit_zip_code' ||
      field === 'county' ||
      field === 'county_str' ||
      field === 'county_fips') &&
    t.toUpperCase() === 'UNKNOWN'
  ) {
    return true;
  }
  if ((field === 'puma' || field === 'cbsa_code' || field === 'place_fips') && t === '00000') {
    return true;
  }
  if (field === 'school_district' && t === '0000000') {
    return true;
  }
  if (field === 'congressional_district_geoid' && /^\d+$/.test(t) && Number(t) === 0) {
    return true;
  }
  return false;
}

function readUsShortCountyWithSiblings(
  value: unknown,
  groupData: Record<string, HouseholdFieldValue | string[]>,
  year: string | undefined,
  defaultScalarYear: string | undefined
): string | undefined {
  const stateFipsAtYr = readUsStateFipsAtYear(groupData, year, defaultScalarYear);
  const direct = normalizeStateQualifiedCountyFips(value, stateFipsAtYr);
  if (direct) {
    return direct;
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    return undefined;
  }
  const readField = (field: string): unknown => {
    const raw = groupData[field];
    return isYearValueMap(raw)
      ? year !== undefined
        ? raw[year]
        : undefined
      : year === undefined || defaultScalarYear === undefined || defaultScalarYear === year
        ? raw
        : undefined;
  };
  const isActiveGeoVal = (field: string, v: unknown): v is string | number =>
    (typeof v === 'string' || typeof v === 'number') && !isUsGeoFieldSentinelOrBlank(field, v);
  const entries: Array<{ field: string; value: string | number }> = [];
  for (const f of US_FLAG_CHECK_SUBSTATE_FIELDS) {
    const v = readField(f);
    if (isActiveGeoVal(f, v)) {
      entries.push({ field: f, value: v });
    }
  }
  const flags: Array<{ field: string; value: boolean }> = [];
  for (const key of Object.keys(groupData)) {
    if (!isUsGeoFlag(key) && !/^in_[a-z]{2}$/i.test(key)) {
      continue;
    }
    const bv = coerceGeoBoolean(readField(key));
    if (bv !== undefined) {
      flags.push({ field: key, value: bv });
    }
  }
  const namedCountyFips: string[] = [];
  for (const countyField of ['county', 'county_str'] as const) {
    const rawNamed = readField(countyField);
    if (isUsGeoFieldSentinelOrBlank(countyField, rawNamed)) {
      continue;
    }
    const ncf = namedCountyToFips(rawNamed);
    if (!ncf) {
      return undefined;
    }
    namedCountyFips.push(ncf);
  }
  const rawPlace = readField('place_fips');
  const rawBlock = readField('block_geoid');
  const rawTract = readField('tract_geoid');
  const normalizedBlock =
    typeof rawBlock === 'number' && Number.isInteger(rawBlock) && rawBlock > 0
      ? String(rawBlock).padStart(15, '0')
      : typeof rawBlock === 'string' && isActiveGeoVal('block_geoid', rawBlock)
        ? rawBlock.trim()
        : undefined;
  const normalizedTract =
    typeof rawTract === 'number' && Number.isInteger(rawTract) && rawTract > 0
      ? String(rawTract).padStart(11, '0')
      : typeof rawTract === 'string' && isActiveGeoVal('tract_geoid', rawTract)
        ? rawTract.trim()
        : undefined;
  return resolveUsShortCountyFromSiblings(value, {
    ...(stateFipsAtYr ? { stateFips: stateFipsAtYr } : {}),
    ...(isActiveGeoVal('place_fips', rawPlace) ? { placeFips: rawPlace } : {}),
    ...(normalizedBlock ? { blockGeoid: normalizedBlock } : {}),
    ...(normalizedTract ? { tractGeoid: normalizedTract } : {}),
    ...(namedCountyFips.length > 0 ? { namedCountyFips } : {}),
    entries,
    flags,
  });
}

function readUsStateFipsAtYear(
  groupData: Record<string, HouseholdFieldValue | string[]>,
  year: string | undefined,
  defaultScalarYear: string | undefined
): string | undefined {
  for (const stateVar of US_STATE_ALIAS_VARIABLES) {
    const raw = groupData[stateVar];
    const val = isYearValueMap(raw)
      ? year !== undefined
        ? raw[year]
        : undefined
      : year === undefined || defaultScalarYear === undefined || defaultScalarYear === year
        ? raw
        : undefined;
    const canon = normalizeUsStateValue(val, stateVar);
    if (canon) {
      const fips = stateAbbrToFips(canon);
      if (fips) {
        return fips;
      }
    }
  }
  return undefined;
}

const DEPENDENT_GEOGRAPHY_VARIABLES: Record<string, readonly string[]> = {
  // UK hierarchy
  country: UK_ALL_GEOGRAPHY_VARIABLES.filter((v) => v !== 'country'),
  region: UK_ALL_GEOGRAPHY_VARIABLES.filter((v) => v !== 'region'),
  region_code: UK_ALL_GEOGRAPHY_VARIABLES.filter((v) => v !== 'region_code'),
  region_code_oa: UK_ALL_GEOGRAPHY_VARIABLES.filter((v) => v !== 'region_code_oa'),
  local_authority: UK_LOCAL_GEOGRAPHY_VARIABLES.filter((v) => v !== 'local_authority'),
  local_authority_code: UK_LOCAL_GEOGRAPHY_VARIABLES.filter((v) => v !== 'local_authority_code'),
  la_code_oa: UK_LOCAL_GEOGRAPHY_VARIABLES.filter((v) => v !== 'la_code_oa'),
  // US hierarchy
  state_name: US_STATE_DEPENDENT_GEOGRAPHY.filter((v) => v !== 'state_name'),
  state_code: US_STATE_DEPENDENT_GEOGRAPHY.filter((v) => v !== 'state_code'),
  state_code_str: US_STATE_DEPENDENT_GEOGRAPHY.filter((v) => v !== 'state_code_str'),
  state_fips: US_STATE_DEPENDENT_GEOGRAPHY.filter((v) => v !== 'state_fips'),
  county: US_COUNTY_DEPENDENT_GEOGRAPHY.filter((v) => v !== 'county'),
  county_fips: US_COUNTY_DEPENDENT_GEOGRAPHY.filter((v) => v !== 'county_fips'),
  county_str: US_COUNTY_DEPENDENT_GEOGRAPHY.filter((v) => v !== 'county_str'),
};

function clearVariableAtYear(
  target: Record<string, HouseholdFieldValue | string[]>,
  variableName: string,
  year: string,
  defaultScalarYear?: string
): void {
  const existing = target[variableName];
  if (existing === undefined) {
    return;
  }
  if (isYearValueMap(existing)) {
    if (!(year in existing)) {
      return;
    }
    const { [year]: _removed, ...rest } = existing;
    if (Object.keys(rest).length === 0) {
      delete target[variableName];
    } else {
      target[variableName] = rest;
    }
    return;
  }
  if (defaultScalarYear !== undefined && defaultScalarYear !== year && !Array.isArray(existing)) {
    // Scalar inputs belong to the household's active year; preserve them when editing another year.
    target[variableName] = { [defaultScalarYear]: existing };
    return;
  }
  delete target[variableName];
}

function setYearValue(
  target: Record<string, HouseholdFieldValue | string[]>,
  variableName: string,
  year: string,
  value: HouseholdScalar,
  defaultScalarYear?: string
): void {
  const existing = target[variableName];
  if (isYearValueMap(existing)) {
    target[variableName] = {
      ...existing,
      [year]: value,
    };
    return;
  }
  if (
    existing !== undefined &&
    !Array.isArray(existing) &&
    defaultScalarYear !== undefined &&
    defaultScalarYear !== year
  ) {
    target[variableName] = {
      [defaultScalarYear]: existing,
      [year]: value,
    };
    return;
  }
  target[variableName] = {
    [year]: value,
  };
}

function removeVariableFromEntityData(
  entityData: Record<string, HouseholdFieldValue | string[]> | undefined,
  variableName: string
): void {
  if (entityData) {
    delete entityData[variableName];
  }
}

function applyDefaultHouseholdGroups(
  householdData: AppHouseholdInputData,
  personKey: string
): void {
  addPersonToBuilderGroup(
    ensureGroupCollection(householdData, 'households'),
    'your household',
    personKey
  );
}

function applyUSDefaultGroups(
  householdData: AppHouseholdInputData,
  personKey: string,
  personType: 'adult' | 'child'
): void {
  addPersonToBuilderGroup(
    ensureGroupCollection(householdData, 'taxUnits'),
    'your tax unit',
    personKey
  );
  addPersonToBuilderGroup(
    ensureGroupCollection(householdData, 'families'),
    'your family',
    personKey
  );
  addPersonToBuilderGroup(
    ensureGroupCollection(householdData, 'spmUnits'),
    'your household',
    personKey
  );

  const maritalUnits = ensureGroupCollection(householdData, 'maritalUnits');
  const maritalUnitKey =
    personType === 'adult' ? 'your marital unit' : `${personKey}'s marital unit`;
  addPersonToNamedGroup(maritalUnits, maritalUnitKey, personKey);

  applyDefaultHouseholdGroups(householdData, personKey);
}

function applyUKDefaultGroups(householdData: AppHouseholdInputData, personKey: string): void {
  addPersonToBuilderGroup(
    ensureGroupCollection(householdData, 'benunits'),
    'your benefit unit',
    personKey
  );
  applyDefaultHouseholdGroups(householdData, personKey);
}

interface HouseholdCountryStrategy {
  applyPersonDefaults: (
    householdData: AppHouseholdInputData,
    personKey: string,
    personType: 'adult' | 'child'
  ) => void;
}

const DEFAULT_COUNTRY_STRATEGY: HouseholdCountryStrategy = {
  applyPersonDefaults: (householdData, personKey) =>
    applyDefaultHouseholdGroups(householdData, personKey),
};

const HOUSEHOLD_COUNTRY_STRATEGIES: Partial<Record<CountryId, HouseholdCountryStrategy>> = {
  us: {
    applyPersonDefaults: applyUSDefaultGroups,
  },
  uk: {
    applyPersonDefaults: applyUKDefaultGroups,
  },
};

function getHouseholdCountryStrategy(countryId: CountryId): HouseholdCountryStrategy {
  return HOUSEHOLD_COUNTRY_STRATEGIES[normalizeCountryId(countryId)] ?? DEFAULT_COUNTRY_STRATEGY;
}

export class Household extends BaseModel<HouseholdModelData> {
  readonly id: string;

  private readonly countryIdValue: CountryId;

  private readonly labelValue: string | null;

  private readonly yearValue: number | null;

  private readonly spmValue?: SPMSelection;

  private readonly appInputData: AppHouseholdInputData;

  private readonly lastCompleteCountyValue: Readonly<Record<string, string>>;

  private readonly invalidSpmCountyDraftsValue: Readonly<Record<string, string>>;

  private readonly invalidGeoDraftsValue: Readonly<Record<string, string>>;

  private constructor(args: {
    id: string;
    countryId: CountryId;
    label?: string | null;
    year?: number | null;
    appInputData: AppHouseholdInputData;
    spm?: SPMSelection;
    lastCompleteCounty?: Readonly<Record<string, string>>;
    invalidSpmCountyDrafts?: Readonly<Record<string, string>>;
    invalidGeoDrafts?: Readonly<Record<string, string>>;
  }) {
    super();

    if (!args.id) {
      throw new Error('Household requires an id');
    }

    if (args.spm && args.countryId !== 'us') {
      throw new Error('SPM settings are only available for US households');
    }
    this.spmValue = args.spm ? cloneValue(args.spm) : undefined;
    this.id = args.id;
    this.countryIdValue = normalizeCountryId(args.countryId);
    this.labelValue = args.label ?? null;
    this.yearValue = args.year ?? null;
    this.appInputData = cloneAppHouseholdInputData(args.appInputData);
    const seeded: Record<string, string> = { ...(args.lastCompleteCounty ?? {}) };
    if (args.lastCompleteCounty === undefined) {
      const defaultScalarYear = this.yearValue !== null ? String(this.yearValue) : '';
      const allow4DigitFallback = this.spmValue?.geography_kind !== 'county';
      for (const [groupKey, groupData] of Object.entries(this.appInputData.households ?? {})) {
        const cf = groupData.county_fips;
        if (isYearValueMap(cf)) {
          for (const [yr, val] of Object.entries(cf)) {
            const normalized =
              normalizeCompleteCountyFips(val) ??
              (allow4DigitFallback ? normalizeValidUsCountyFips(val) : undefined);
            if (normalized !== undefined) {
              seeded[`${groupKey}:${normalizeYear(yr)}`] = normalized;
            }
          }
        } else if (defaultScalarYear) {
          const normalized =
            normalizeCompleteCountyFips(cf) ??
            (allow4DigitFallback ? normalizeValidUsCountyFips(cf) : undefined);
          if (normalized !== undefined) {
            seeded[`${groupKey}:${defaultScalarYear}`] = normalized;
          }
        }
      }
    }
    this.lastCompleteCountyValue = seeded;
    this.invalidSpmCountyDraftsValue = { ...(args.invalidSpmCountyDrafts ?? {}) };
    this.invalidGeoDraftsValue = { ...(args.invalidGeoDrafts ?? {}) };
  }

  get spm(): SPMSelection | undefined {
    return this.spmValue ? cloneValue(this.spmValue) : undefined;
  }

  hasInvalidSpmCountyDraft(): boolean {
    return Object.keys(this.invalidSpmCountyDraftsValue).length > 0;
  }

  hasInvalidGeoDraft(): boolean {
    return this.hasInvalidSpmCountyDraft() || Object.keys(this.invalidGeoDraftsValue).length > 0;
  }

  getInvalidSpmCountyDraft(groupKey: string): string | undefined {
    return this.invalidSpmCountyDraftsValue[groupKey];
  }

  getInvalidGeoDraft(draftKey: string): string | undefined {
    return this.invalidGeoDraftsValue[draftKey];
  }

  withInvalidGeoDraft(draftKey: string, draft: string | null): Household {
    const nextDrafts = { ...this.invalidGeoDraftsValue };
    if (draft === null) {
      delete nextDrafts[draftKey];
    } else {
      nextDrafts[draftKey] = draft;
    }
    return new Household({
      id: this.id,
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      label: this.label,
      year: this.year,
      appInputData: this.appInputData,
      lastCompleteCounty: this.lastCompleteCountyValue,
      invalidSpmCountyDrafts: this.invalidSpmCountyDraftsValue,
      invalidGeoDrafts: nextDrafts,
    });
  }

  withInvalidSpmCountyDraft(groupKey: string, draft: string | null): Household {
    const nextDrafts = { ...this.invalidSpmCountyDraftsValue };
    if (draft === null) {
      delete nextDrafts[groupKey];
    } else {
      nextDrafts[groupKey] = draft;
    }
    return new Household({
      id: this.id,
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      label: this.label,
      year: this.year,
      appInputData: this.appInputData,
      lastCompleteCounty: this.lastCompleteCountyValue,
      invalidSpmCountyDrafts: nextDrafts,
      invalidGeoDrafts: this.invalidGeoDraftsValue,
    });
  }

  withSPM(spm: SPMSelection | undefined): Household {
    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const reconcile4DigitCountyYears: Array<{
      groupKey: string;
      year: string;
      padded: string;
      raw: string;
    }> = [];
    const defaultScalarYear = this.yearValue !== null ? String(this.yearValue) : undefined;
    if (spm?.geography_kind !== 'county' && nextData.households) {
      for (const [groupKey, groupData] of Object.entries(nextData.households)) {
        const cf = groupData.county_fips;
        if (isYearValueMap(cf)) {
          const cleaned: Record<string, HouseholdScalar> = {};
          for (const [yr, val] of Object.entries(cf)) {
            const resolvedCf = readUsShortCountyWithSiblings(val, groupData, yr, defaultScalarYear);
            if (typeof val === 'string' && val.trim() !== '' && resolvedCf === undefined) {
              continue;
            }
            if (typeof val === 'string' && !/^\d{5}$/.test(val.trim()) && resolvedCf) {
              reconcile4DigitCountyYears.push({
                groupKey,
                year: yr,
                padded: resolvedCf,
                raw: val,
              });
            }
            cleaned[yr] = val;
          }
          if (Object.keys(cleaned).length === 0) {
            delete groupData.county_fips;
          } else {
            groupData.county_fips = cleaned;
          }
        } else if (typeof cf === 'string' && cf.trim() !== '') {
          const resolvedCf = readUsShortCountyWithSiblings(
            cf,
            groupData,
            defaultScalarYear,
            defaultScalarYear
          );
          if (resolvedCf === undefined) {
            delete groupData.county_fips;
          } else if (!/^\d{5}$/.test(cf.trim()) && defaultScalarYear) {
            reconcile4DigitCountyYears.push({
              groupKey,
              year: defaultScalarYear,
              padded: resolvedCf,
              raw: cf,
            });
          }
        }
      }
    } else if (spm?.geography_kind === 'county' && nextData.households) {
      for (const groupData of Object.values(nextData.households)) {
        const cf = groupData.county_fips;
        if (isYearValueMap(cf)) {
          for (const [yr, val] of Object.entries(cf)) {
            if (
              typeof val === 'number' ||
              (typeof val === 'string' && /^\d{1,4}$/.test(val.trim()))
            ) {
              const norm =
                normalizeValidUsCountyFips(val) ??
                readUsShortCountyWithSiblings(val, groupData, yr, defaultScalarYear);
              if (norm) {
                cf[yr] = norm;
              }
            }
          }
        } else if (
          typeof cf === 'number' ||
          (typeof cf === 'string' && /^\d{1,4}$/.test(cf.trim()))
        ) {
          const norm =
            normalizeValidUsCountyFips(cf) ??
            readUsShortCountyWithSiblings(cf, groupData, defaultScalarYear, defaultScalarYear);
          if (norm) {
            groupData.county_fips = norm;
          }
        }
      }
    }
    let nextHousehold = new Household({
      id: this.id,
      countryId: this.countryId,
      ...(spm ? { spm } : {}),
      label: this.label,
      year: this.year,
      appInputData: nextData,
      lastCompleteCounty: this.lastCompleteCountyValue,
      invalidSpmCountyDrafts:
        spm?.geography_kind === 'county' ? this.invalidSpmCountyDraftsValue : {},
      invalidGeoDrafts: this.invalidGeoDraftsValue,
    });
    for (const item of reconcile4DigitCountyYears) {
      // Short 1-3 digit county suffixes already resolved against sibling/state
      // geography: clear only genuinely incompatible dependents without pruning
      // compatible siblings needed to keep the suffix disambiguated (e.g. PUMA).
      if (/^\d{1,3}$/.test(item.raw.trim())) {
        const reconciledData = cloneAppHouseholdInputData(nextHousehold.appInputData);
        const grp = reconciledData.households?.[item.groupKey];
        if (grp) {
          const normYr = normalizeYear(item.year);
          const readGrpField = (field: string): unknown => {
            const raw = grp[field];
            return isYearValueMap(raw)
              ? raw[normYr]
              : defaultScalarYear === undefined || defaultScalarYear === normYr
                ? raw
                : undefined;
          };
          for (const dep of US_COUNTY_DEPENDENT_GEOGRAPHY) {
            if (dep === 'county_fips' || isUsGeoFlag(dep)) {
              continue;
            }
            const depVal = readGrpField(dep);
            if (isUsGeoFieldSentinelOrBlank(dep, depVal)) {
              continue;
            }
            let depOk = true;
            if (dep === 'county' || dep === 'county_str') {
              depOk = areUsCountyCodesCompatible(namedCountyToFips(depVal), item.padded);
            } else if (dep === 'zip_code' || dep === 'zcta') {
              depOk =
                (typeof depVal === 'string' || typeof depVal === 'number') &&
                isZipCompatibleWithCounty(depVal, item.padded, dep === 'zip_code');
            } else if (dep === 'block_geoid' || dep === 'tract_geoid') {
              const normBt = normalizeBlockOrTractDep(dep, depVal);
              depOk =
                normBt !== undefined && isBlockOrTractCompatibleWithCounty(normBt, item.padded);
            } else if (dep === 'place_fips') {
              depOk =
                (typeof depVal === 'string' || typeof depVal === 'number') &&
                isPlaceCompatibleWithCounty(depVal, item.padded);
            } else if (typeof depVal === 'string' || typeof depVal === 'number') {
              depOk = isUsDistrictCompatibleWithCounty(dep, depVal, item.padded);
            }
            if (!depOk) {
              clearVariableAtYear(grp, dep, normYr, defaultScalarYear);
            }
          }
          const survivingCountyS = namedCountyToFips(readGrpField('county'));
          const survivingCountyStrS = namedCountyToFips(readGrpField('county_str'));
          if (
            survivingCountyS &&
            survivingCountyStrS &&
            !areUsCountyCodesCompatible(survivingCountyS, survivingCountyStrS)
          ) {
            clearVariableAtYear(grp, 'county_str', normYr, defaultScalarYear);
          }
          const ctPairOtherS = [survivingCountyS, survivingCountyStrS].find(
            (ncf): ncf is string =>
              Boolean(ncf) && ncf !== item.padded && areUsCountyCodesCompatible(item.padded, ncf)
          );
          if (ctPairOtherS) {
            for (const dep of US_COUNTY_DEPENDENT_GEOGRAPHY) {
              if (
                dep === 'county_fips' ||
                dep === 'county' ||
                dep === 'county_str' ||
                isUsGeoFlag(dep)
              ) {
                continue;
              }
              const depVal = readGrpField(dep);
              if (
                (typeof depVal === 'string' || typeof depVal === 'number') &&
                !isUsGeoFieldSentinelOrBlank(dep, depVal) &&
                !isSubCountyCompatibleWithCtPair(dep, depVal, item.padded, ctPairOtherS)
              ) {
                clearVariableAtYear(grp, dep, normYr, defaultScalarYear);
              }
            }
          }
          const countyStateFips = item.padded.slice(0, 2);
          const survivingPlaceS = readGrpField('place_fips');
          const survivingBlockS = normalizeBlockOrTractDep(
            'block_geoid',
            readGrpField('block_geoid')
          );
          const survivingTractS = normalizeBlockOrTractDep(
            'tract_geoid',
            readGrpField('tract_geoid')
          );
          const survivingSubEntriesS: Array<{ field: string; value: string | number }> = [];
          for (const f of US_FLAG_CHECK_SUBSTATE_FIELDS) {
            const v = readGrpField(f);
            if (
              (typeof v === 'number' || typeof v === 'string') &&
              !isUsGeoFieldSentinelOrBlank(f, v)
            ) {
              survivingSubEntriesS.push({ field: f, value: v });
            }
          }
          const flagConstraintsS = {
            countyFips: item.padded,
            ...((typeof survivingPlaceS === 'string' || typeof survivingPlaceS === 'number') &&
            !isUsGeoFieldSentinelOrBlank('place_fips', survivingPlaceS)
              ? { placeFips: survivingPlaceS }
              : {}),
            ...(survivingBlockS ? { blockGeoid: survivingBlockS } : {}),
            ...(survivingTractS ? { tractGeoid: survivingTractS } : {}),
            entries: survivingSubEntriesS,
          };
          for (const dep of US_COUNTY_DEPENDENT_GEOGRAPHY) {
            if (!isUsGeoFlag(dep)) {
              continue;
            }
            const flagVal = readGrpField(dep);
            if (typeof flagVal !== 'boolean') {
              continue;
            }
            if (
              !isUsFlagCompatibleWithConstraints(dep, flagVal, countyStateFips, flagConstraintsS)
            ) {
              clearVariableAtYear(grp, dep, normYr, defaultScalarYear);
            }
          }
          nextHousehold = nextHousehold.withHouseholdData(reconciledData);
        }
        continue;
      }
      // Ensure any surviving 4-digit unpadded county FIPS (including prefix-ambiguous
      // ones like "2013" -> "02013") reconciles conflicting finer geography on SPM exit.
      const prepData = cloneAppHouseholdInputData(nextHousehold.appInputData);
      const prepGrp = prepData.households?.[item.groupKey];
      if (prepGrp) {
        clearVariableAtYear(prepGrp, 'county_fips', normalizeYear(item.year), defaultScalarYear);
      }
      const nextSeeded = { ...nextHousehold.lastCompleteCountyValue };
      delete nextSeeded[`${item.groupKey}:${normalizeYear(item.year)}`];
      const cleared = nextHousehold
        .withHouseholdData(prepData, nextSeeded)
        .setGroupVariableAtYear('households', item.groupKey, 'county_fips', item.year, item.padded);
      const restoredData = cloneAppHouseholdInputData(cleared.appInputData);
      const grp = restoredData.households?.[item.groupKey];
      if (grp) {
        if (isYearValueMap(grp.county_fips)) {
          grp.county_fips[normalizeYear(item.year)] = item.raw;
        } else {
          grp.county_fips = item.raw;
        }
      }
      nextHousehold = cleared.withHouseholdData(restoredData);
    }
    return nextHousehold;
  }

  get countryId(): CountryId {
    return this.countryIdValue;
  }

  get label(): string | null {
    return this.labelValue;
  }

  get year(): number | null {
    return this.yearValue;
  }

  get householdData(): AppHouseholdInputData {
    return cloneValue(this.appInputData);
  }

  get people(): AppHouseholdInputData['people'] {
    return cloneValue(this.appInputData.people);
  }

  get personCount(): number {
    return Object.keys(this.appInputData.people).length;
  }

  get personNames(): string[] {
    return Object.keys(this.appInputData.people);
  }

  getSortedPersonNames(): string[] {
    return sortBuilderPersonKeys(Object.keys(this.appInputData.people));
  }

  getHouseholdUnitCount(): number {
    return this.getGroupCount('households');
  }

  getAllPeople(): PersonWithName[] {
    return Object.entries(this.appInputData.people).map(([name, person]) => ({
      name,
      ...cloneValue(person),
    }));
  }

  getAdults(year: string): PersonWithName[] {
    return this.getAllPeople().filter((person) => {
      const age = getYearValue(person.age, year);
      return typeof age === 'number' && age >= 18;
    });
  }

  getChildren(year: string): PersonWithName[] {
    return this.getAllPeople().filter((person) => {
      const age = getYearValue(person.age, year);
      return typeof age === 'number' && age < 18;
    });
  }

  getAdultCount(year: string): number {
    return this.getAdults(year).length;
  }

  getChildCount(year: string): number {
    return this.getChildren(year).length;
  }

  isEmpty(): boolean {
    return this.personCount === 0;
  }

  getPersonVariableAtYear(
    personName: string,
    variableName: string,
    year: string
  ): HouseholdScalar | undefined {
    const defaultScalarYear = this.year !== null ? String(this.year) : undefined;
    return getYearValue(
      this.appInputData.people[personName]?.[variableName],
      normalizeYear(year),
      defaultScalarYear
    );
  }

  getPersonVariableEntries(personName: string): HouseholdVariableEntry[] {
    const person = this.appInputData.people[personName];
    if (!person) {
      return [];
    }

    return Object.entries(person)
      .filter(([variableName, value]) => !PERSON_META_KEYS.has(variableName) && value !== undefined)
      .map(([name, value]) => ({
        name,
        value: cloneValue(value) as HouseholdFieldValue,
      }));
  }

  getPersonLevelVariables(personName: string): string[] {
    return this.getPersonVariableEntries(personName).map(({ name }) => name);
  }

  getGroupVariableAtYear(
    entityName: string,
    groupKey: string,
    variableName: string,
    year: string
  ): HouseholdScalar | undefined {
    const groups = getGroupCollectionFromData(this.appInputData, entityName);
    const defaultScalarYear = this.year !== null ? String(this.year) : undefined;
    return getYearValue(groups?.[groupKey]?.[variableName], normalizeYear(year), defaultScalarYear);
  }

  getEntityVariableAtYear(
    entityName: string,
    entityKey: string,
    variableName: string,
    year: string
  ): HouseholdScalar | undefined {
    if (entityName === 'people') {
      return this.getPersonVariableAtYear(entityKey, variableName, year);
    }

    return this.getGroupVariableAtYear(entityName, entityKey, variableName, year);
  }

  getGroupCollection(entityName: string): AppHouseholdInputGroupMap | undefined {
    const groups = getGroupCollectionFromData(this.appInputData, entityName);
    return groups ? cloneValue(groups) : undefined;
  }

  hasGroupCollection(entityName: string): boolean {
    return getGroupCollectionFromData(this.appInputData, entityName) !== undefined;
  }

  getGroupCount(entityName: string): number {
    return Object.keys(getGroupCollectionFromData(this.appInputData, entityName) ?? {}).length;
  }

  isConfiguredGroupEntity(entityName: string): boolean {
    return isHouseholdGroupEntityConfigured(this.countryId, entityName);
  }

  getPreferredGroupName(entityName: string): string | undefined {
    return getPreferredGroupNameFromData(this.appInputData, entityName);
  }

  getGroupMembers(entityName: string, groupKey: string): string[] {
    const groups = getGroupCollectionFromData(this.appInputData, entityName);
    return cloneValue(groups?.[groupKey]?.members ?? []);
  }

  getGroups(entityName: string): HouseholdGroupSummary[] {
    const groups = getGroupCollectionFromData(this.appInputData, entityName);
    if (!groups) {
      return [];
    }

    return Object.entries(groups).map(([key, group]) => ({
      key,
      members: cloneValue(group.members),
    }));
  }

  getPeopleNotInGroupCollection(entityName: string): string[] {
    const groups = getGroupCollectionFromData(this.appInputData, entityName);
    if (!groups) {
      return [];
    }

    const groupedPeople = new Set(Object.values(groups).flatMap((group) => group.members));
    return this.personNames.filter((personName) => !groupedPeople.has(personName));
  }

  getGroupsWithMemberCountOutside(
    entityName: string,
    minMembers: number,
    maxMembers = Number.POSITIVE_INFINITY
  ): HouseholdGroupSummary[] {
    return this.getGroups(entityName).filter(
      (group) => group.members.length < minMembers || group.members.length > maxMembers
    );
  }

  getAllGroupCollections(): Array<{
    entityName: HouseholdGroupAppKey;
    groups: AppHouseholdInputGroupMap;
  }> {
    return [
      ['households', this.appInputData.households],
      ['families', this.appInputData.families],
      ['taxUnits', this.appInputData.taxUnits],
      ['spmUnits', this.appInputData.spmUnits],
      ['maritalUnits', this.appInputData.maritalUnits],
      ['benunits', this.appInputData.benunits],
    ]
      .filter((entry): entry is [HouseholdGroupAppKey, AppHouseholdInputGroupMap] =>
        Boolean(entry[1])
      )
      .map(([entityName, groups]) => ({ entityName, groups: cloneValue(groups) }));
  }

  getConfiguredGroupCollections(countryId: CountryId = this.countryId): Array<{
    entityName: HouseholdGroupAppKey;
    groups: AppHouseholdInputGroupMap;
  }> {
    return getHouseholdGroupDefinitions(countryId)
      .map((definition) => [definition.appKey, this.appInputData[definition.appKey]] as const)
      .filter((entry): entry is readonly [HouseholdGroupAppKey, AppHouseholdInputGroupMap] =>
        Boolean(entry[1])
      )
      .map(([entityName, groups]) => ({ entityName, groups: cloneValue(groups) }));
  }

  getUnexpectedGroupCollections(countryId: CountryId = this.countryId): HouseholdGroupAppKey[] {
    const allowedEntityNames = new Set(
      getHouseholdGroupDefinitions(countryId).map((definition) => definition.appKey)
    );

    return this.getAllGroupCollections()
      .map(({ entityName }) => entityName)
      .filter((entityName) => !allowedEntityNames.has(entityName));
  }

  getGroupVariableEntries(entityName: string, groupKey: string): HouseholdVariableEntry[] {
    const group = getGroupCollectionFromData(this.appInputData, entityName)?.[groupKey];
    if (!group) {
      return [];
    }

    return Object.entries(group)
      .filter(([variableName, value]) => {
        if (GROUP_META_KEYS.has(variableName) || value === undefined || Array.isArray(value)) {
          return false;
        }

        return true;
      })
      .map(([name, value]) => ({
        name,
        value: cloneValue(value) as HouseholdFieldValue,
      }));
  }

  getHouseholdLevelVariables(): HouseholdGroupVariableReference[] {
    const variables: HouseholdGroupVariableReference[] = [];

    for (const { entityName, groups } of this.getConfiguredGroupCollections()) {
      for (const groupName of Object.keys(groups)) {
        for (const variable of this.getGroupVariableEntries(entityName, groupName)) {
          variables.push({
            ...variable,
            entity: entityName,
            entityName: groupName,
          });
        }
      }
    }

    return variables;
  }

  getConfiguredGroupsWithVariables(): HouseholdGroupVariableCollection[] {
    const groupsWithVariables: HouseholdGroupVariableCollection[] = [];

    for (const { entityName, groups } of this.getConfiguredGroupCollections()) {
      for (const [groupName, group] of Object.entries(groups)) {
        const variables = this.getGroupVariableEntries(entityName, groupName);
        if (variables.length === 0) {
          continue;
        }

        groupsWithVariables.push({
          entityName,
          groupName,
          members: cloneValue(group.members),
          variables,
        });
      }
    }

    return groupsWithVariables;
  }

  getHouseholdInputVariableEntries(): HouseholdInputVariableEntry[] {
    const entries: HouseholdInputVariableEntry[] = [];

    for (const personName of this.personNames) {
      for (const variable of this.getPersonVariableEntries(personName)) {
        const value = getFirstScalarFieldValue(variable.value);
        if (value === undefined) {
          continue;
        }

        entries.push({
          entity: 'people',
          entityName: personName,
          name: variable.name,
          value,
        });
      }
    }

    for (const groupName of Object.keys(
      getGroupCollectionFromData(this.appInputData, 'households') ?? {}
    )) {
      for (const variable of this.getGroupVariableEntries('households', groupName)) {
        const value = getFirstScalarFieldValue(variable.value);
        if (value === undefined) {
          continue;
        }

        entries.push({
          entity: 'households',
          entityName: groupName,
          name: variable.name,
          value,
        });
      }
    }

    return entries;
  }

  getEntityInstanceNames(entityName: string): string[] {
    if (entityName === 'people') {
      return Object.keys(this.appInputData.people);
    }

    return Object.keys(getGroupCollectionFromData(this.appInputData, entityName) ?? {});
  }

  hasEntityInstance(entityName: string, entityKey: string): boolean {
    if (entityName === 'people') {
      return entityKey in this.appInputData.people;
    }

    return entityKey in (getGroupCollectionFromData(this.appInputData, entityName) ?? {});
  }

  getBuilderPrimaryPersonKey(year: string): string | null {
    const people = this.getSortedPersonNames();

    if (people.includes(BUILDER_PRIMARY_PERSON_NAME)) {
      return BUILDER_PRIMARY_PERSON_NAME;
    }

    const adults = this.getAdults(year).map((person) => person.name);
    if (adults.length > 0) {
      return adults[0];
    }

    return people[0] ?? null;
  }

  getBuilderPartnerKey(year: string, primaryPersonKey?: string | null): string | null {
    const resolvedPrimaryPersonKey = primaryPersonKey ?? this.getBuilderPrimaryPersonKey(year);
    if (!resolvedPrimaryPersonKey) {
      return null;
    }

    if (this.isConfiguredGroupEntity('maritalUnits')) {
      const maritalUnits = getGroupCollectionFromData(this.appInputData, 'maritalUnits') ?? {};
      for (const unit of Object.values(maritalUnits)) {
        if (!unit.members.includes(resolvedPrimaryPersonKey)) {
          continue;
        }

        const partnerKey =
          unit.members.find((member) => member !== resolvedPrimaryPersonKey) ?? null;
        if (partnerKey) {
          return partnerKey;
        }
      }
    }

    const people = Object.keys(this.appInputData.people);
    if (
      people.includes(BUILDER_DEFAULT_PARTNER_NAME) &&
      BUILDER_DEFAULT_PARTNER_NAME !== resolvedPrimaryPersonKey
    ) {
      return BUILDER_DEFAULT_PARTNER_NAME;
    }

    // Only an explicit partner counts. Age never makes one: a dependant aged 25 stays a dependant.
    // A claimant-or-partner flag names a partner only when the primary person is flagged as a
    // claimant too, and only inside their own family unit: a flagged member of another unit is
    // that unit's own claimant.
    const familyMembers = this.getBuilderFamilyMembers(resolvedPrimaryPersonKey);
    const isFlaggedClaimantOrPartner = (personKey: string) =>
      this.getPersonVariableAtYear(personKey, UK_CLAIMANT_OR_PARTNER_VARIABLE, year) === true;
    if (!familyMembers || !isFlaggedClaimantOrPartner(resolvedPrimaryPersonKey)) {
      return null;
    }

    return (
      this.getSortedPersonNames().find(
        (personKey) =>
          personKey !== resolvedPrimaryPersonKey &&
          familyMembers.has(personKey) &&
          isFlaggedClaimantOrPartner(personKey)
      ) ?? null
    );
  }

  getBuilderChildKeys(
    year: string,
    primaryPersonKey?: string | null,
    partnerKey?: string | null
  ): string[] {
    const resolvedPrimaryPersonKey = primaryPersonKey ?? this.getBuilderPrimaryPersonKey(year);
    const resolvedPartnerKey =
      partnerKey ?? this.getBuilderPartnerKey(year, resolvedPrimaryPersonKey);
    const familyMembers = resolvedPrimaryPersonKey
      ? this.getBuilderFamilyMembers(resolvedPrimaryPersonKey)
      : null;

    return Household.sortPersonNames(
      Object.entries(this.appInputData.people)
        .filter(([personKey, person]) => {
          if (personKey === resolvedPrimaryPersonKey || personKey === resolvedPartnerKey) {
            return false;
          }
          if (familyMembers && !familyMembers.has(personKey)) {
            return false;
          }

          return isManagedBuilderChild(person, year);
        })
        .map(([personKey]) => personKey)
    );
  }

  /**
   * Members of the primary person's own family unit (UK benefit unit, US tax unit). The builder's
   * partner and child controls manage only these; members of another unit belong to that unit's
   * own claimant. Null when the country has no such unit or the primary person is in none, and
   * then the whole household counts.
   */
  private getBuilderFamilyMembers(primaryPersonKey: string): Set<string> | null {
    const groupKey = BUILDER_FAMILY_GROUPS[this.countryId];
    const members = groupKey
      ? getGroupMatesOf(getGroupCollectionFromData(this.appInputData, groupKey), primaryPersonKey)
      : new Set<string>();
    return members.size > 0 ? members : null;
  }

  deriveBuilderComposition(year: string): HouseholdBuilderComposition {
    const people = this.getSortedPersonNames();
    const primaryPersonKey = this.getBuilderPrimaryPersonKey(year);
    const partnerKey = this.getBuilderPartnerKey(year, primaryPersonKey);
    const childKeys = this.getBuilderChildKeys(year, primaryPersonKey, partnerKey);

    return {
      people,
      primaryPersonKey,
      partnerKey,
      childKeys,
      maritalStatus: partnerKey ? 'married' : 'single',
      numChildren: childKeys.length,
    };
  }

  /**
   * Benefit-unit roles of a UK builder household: "you" and the explicit partner are the
   * claimant and partner, and every other member (a dependant of any age) is neither.
   *
   * Returns null unless the household has the builder's structure: a person named "you" and one
   * benefit unit holding everyone. Roles are all or nothing: policyengine-core gives anyone
   * without an input the variable's default (false), not its formula, so roles for one unit
   * would make another unit's claimant a non-claimant. Without roles, policyengine-uk infers
   * them as before.
   */
  getBuilderClaimantRoles(year: string): Record<string, boolean> | null {
    const benefitUnits = Object.values(this.appInputData.benunits ?? {});
    const hasBuilderStructure =
      this.countryId === 'uk' &&
      BUILDER_PRIMARY_PERSON_NAME in this.appInputData.people &&
      benefitUnits.length === 1 &&
      this.personNames.every((personKey) => benefitUnits[0].members.includes(personKey));
    if (!hasBuilderStructure) {
      return null;
    }

    const { primaryPersonKey, partnerKey } = this.deriveBuilderComposition(year);
    return Object.fromEntries(
      this.personNames.map((personKey) => [
        personKey,
        personKey === primaryPersonKey || personKey === partnerKey,
      ])
    );
  }

  /** Records getBuilderClaimantRoles for the year, keeping any value a person already has. */
  withBuilderClaimantRoles(year: string): Household {
    const roles = this.getBuilderClaimantRoles(year);
    if (!roles) {
      return this;
    }

    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const normalizedYear = normalizeYear(year);
    for (const [personKey, isClaimantOrPartner] of Object.entries(roles)) {
      const person = nextData.people[personKey];
      if (getYearValue(person[UK_CLAIMANT_OR_PARTNER_VARIABLE], normalizedYear) === undefined) {
        setYearValue(person, UK_CLAIMANT_OR_PARTNER_VARIABLE, normalizedYear, isClaimantOrPartner);
      }
    }

    return this.withHouseholdData(nextData);
  }

  getHeadPersonName(year: string | null | undefined): string | null {
    const people = this.appInputData.people;
    const orderedPeople = this.getSortedPersonNames();
    const normalizedYear = year ? String(year) : null;

    if (orderedPeople.length === 0) {
      return null;
    }

    if (orderedPeople.includes(BUILDER_PRIMARY_PERSON_NAME)) {
      return BUILDER_PRIMARY_PERSON_NAME;
    }

    for (const groupName of getHouseholdHeadGroupKeys(this.countryId)) {
      const groups = getGroupCollectionFromData(this.appInputData, groupName);
      if (!groups) {
        continue;
      }

      const orderedGroupKeys = Object.keys(groups).sort((left, right) => left.localeCompare(right));
      for (const groupKey of orderedGroupKeys) {
        const match = getFirstAdultOrMemberFromData(
          groups[groupKey]?.members,
          people,
          normalizedYear
        );
        if (match) {
          return match;
        }
      }
    }

    const firstAdult = normalizedYear
      ? orderedPeople.find((personName) => {
          const age = getBuilderPersonAge(people[personName], normalizedYear);
          return age !== null && age >= 18;
        })
      : undefined;

    return firstAdult ?? orderedPeople[0];
  }

  static fromAppInput(input: AppHouseholdInputEnvelope): Household {
    const appInputData = cloneAppHouseholdInputData(input.householdData);
    const year = input.year ?? inferYearFromData(appInputData);

    return new Household({
      id: input.id ?? 'draft-household',
      countryId: normalizeCountryId(input.countryId),
      label: input.label ?? null,
      spm: input.spm,
      year,
      appInputData,
    });
  }

  static fromDraft(args: {
    countryId: AppHouseholdInputEnvelope['countryId'];
    householdData: AppHouseholdInputData;
    label?: string | null;
    year?: number | null;
    id?: string;
    spm?: SPMSelection;
  }): Household {
    return Household.fromAppInput({
      id: args.id,
      spm: args.spm,
      countryId: args.countryId,
      householdData: args.householdData,
      label: args.label,
      year: args.year,
    });
  }

  static empty(countryId: CountryId, year: string | number): Household {
    const householdData: AppHouseholdInputData = {
      people: {},
    };

    for (const entity of getHouseholdDefaultEntityKeys(countryId)) {
      if (entity !== 'people') {
        householdData[entity] = {};
      }
    }

    return new Household({
      id: 'draft-household',
      countryId,
      label: null,
      year: Number(normalizeYear(year)),
      appInputData: householdData,
    });
  }

  static starter(countryId: CountryId, year: string | number): Household {
    return Household.empty(countryId, year).addAdult(
      BUILDER_PRIMARY_PERSON_NAME,
      BUILDER_DEFAULT_ADULT_AGE,
      {
        employment_income: BUILDER_DEFAULT_EMPLOYMENT_INCOME,
      }
    );
  }

  static sortPersonNames(personNames: string[]): string[] {
    return sortBuilderPersonKeys(personNames);
  }

  static fromV1Metadata(metadata: V1HouseholdMetadataEnvelope): Household {
    const appInputData = buildAppHouseholdDataFromV1Data(metadata.household_json);
    const year = inferYearFromData(appInputData);

    return Household.fromAppInput({
      id: String(metadata.id),
      countryId: metadata.country_id as CountryId,
      label: metadata.label ?? null,
      spm: metadata.spm,
      year,
      householdData: appInputData,
    });
  }

  static fromV1CreationPayload(
    payload: V1HouseholdCreateEnvelope,
    options: {
      id?: string;
      label?: string | null;
    } = {}
  ): Household {
    const appInputData = buildAppHouseholdDataFromV1Data(payload.data);
    const year = inferYearFromData(appInputData);

    return Household.fromAppInput({
      id: options.id ?? 'draft-household',
      countryId: payload.country_id as CountryId,
      label: options.label ?? payload.label ?? null,
      spm: payload.spm,
      year,
      householdData: appInputData,
    });
  }

  withId(id: string): Household {
    return new Household({
      id,
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      label: this.label,
      year: this.year,
      appInputData: this.appInputData,
      lastCompleteCounty: this.lastCompleteCountyValue,
      invalidSpmCountyDrafts: this.invalidSpmCountyDraftsValue,
      invalidGeoDrafts: this.invalidGeoDraftsValue,
    });
  }

  withLabel(label: string | null): Household {
    return new Household({
      id: this.id,
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      label,
      year: this.year,
      appInputData: this.appInputData,
      lastCompleteCounty: this.lastCompleteCountyValue,
      invalidSpmCountyDrafts: this.invalidSpmCountyDraftsValue,
      invalidGeoDrafts: this.invalidGeoDraftsValue,
    });
  }

  addAdult(name: string, age: number, variables?: Record<string, unknown>): Household {
    const year = resolveRequiredYear(this.year, this.appInputData);
    const nextData = cloneAppHouseholdInputData(this.appInputData);

    nextData.people[name] = {
      age: { [year]: age },
      ...expandVariables(variables, year),
    };

    return this.withHouseholdData(this.applyCountryDefaults(nextData, name, 'adult'));
  }

  addChild(
    name: string,
    age: number,
    _parentIds: string[] = [],
    variables?: Record<string, unknown>
  ): Household {
    const year = resolveRequiredYear(this.year, this.appInputData);
    const nextData = cloneAppHouseholdInputData(this.appInputData);

    nextData.people[name] = {
      age: { [year]: age },
      ...(this.countryId === 'us' ? { is_tax_unit_dependent: { [year]: true } } : {}),
      ...expandVariables(variables, year),
    };

    return this.withHouseholdData(this.applyCountryDefaults(nextData, name, 'child'));
  }

  addChildren(
    baseName: string,
    count: number,
    age: number,
    parentIds: string[] = [],
    variables?: Record<string, unknown>
  ): Household {
    let nextHousehold = this.withHouseholdData(this.appInputData);

    for (let index = 0; index < count; index += 1) {
      const name = count === 1 ? baseName : `${baseName} ${index + 1}`;
      nextHousehold = nextHousehold.addChild(name, age, parentIds, variables);
    }

    return nextHousehold;
  }

  withBuilderMaritalStatus(year: string, newStatus: HouseholdBuilderMaritalStatus): Household {
    const composition = this.deriveBuilderComposition(year);

    if (!composition.primaryPersonKey) {
      return this;
    }

    if (newStatus === 'married' && !composition.partnerKey) {
      const existingKeys = new Set(Object.keys(this.appInputData.people));
      const partnerKey = getUniqueBuilderPersonName(existingKeys, BUILDER_DEFAULT_PARTNER_NAME);

      return this.addAdult(partnerKey, BUILDER_DEFAULT_ADULT_AGE, {
        employment_income: BUILDER_DEFAULT_EMPLOYMENT_INCOME,
      }).setMaritalStatus(composition.primaryPersonKey, partnerKey);
    }

    if (newStatus === 'single' && composition.partnerKey) {
      return this.removePerson(composition.partnerKey);
    }

    return this;
  }

  withBuilderChildCount(year: string, newCount: number): Household {
    const composition = this.deriveBuilderComposition(year);
    let nextHousehold = this.withHouseholdData(this.appInputData);

    if (newCount < composition.childKeys.length) {
      for (const childKey of composition.childKeys.slice(newCount)) {
        nextHousehold = nextHousehold.removePerson(childKey);
      }
    }

    if (newCount > composition.childKeys.length) {
      const existingKeys = new Set(Object.keys(this.appInputData.people));
      const parentIds = [composition.primaryPersonKey, composition.partnerKey].filter(
        Boolean
      ) as string[];
      // Number new children after every dependant in the family unit, adult dependants included,
      // and after the highest dependant ordinal anyone uses, so names never collide or repeat.
      const familyMembers = composition.primaryPersonKey
        ? this.getBuilderFamilyMembers(composition.primaryPersonKey)
        : null;
      const dependantCount = composition.people.filter(
        (personKey) =>
          !parentIds.includes(personKey) && (!familyMembers || familyMembers.has(personKey))
      ).length;
      const firstNewIndex = Math.max(
        dependantCount,
        ...composition.people.map((personKey) => getBuilderDependentIndex(personKey) + 1)
      );

      for (let offset = 0; offset < newCount - composition.childKeys.length; offset += 1) {
        const childKey = getUniqueBuilderPersonName(
          existingKeys,
          getBuilderDependentName(firstNewIndex + offset)
        );
        existingKeys.add(childKey);
        nextHousehold = nextHousehold.addChild(childKey, BUILDER_DEFAULT_CHILD_AGE, parentIds, {
          employment_income: BUILDER_DEFAULT_EMPLOYMENT_INCOME,
        });
      }
    }

    return nextHousehold;
  }

  removePerson(personKey: string): Household {
    const nextData = cloneAppHouseholdInputData(this.appInputData);
    delete nextData.people[personKey];

    for (const groups of getAllGroupCollections(nextData)) {
      for (const [groupKey, group] of Object.entries(groups)) {
        group.members = group.members.filter((member) => member !== personKey);

        if (group.members.length === 0) {
          delete groups[groupKey];
        }
      }
    }

    return this.withHouseholdData(nextData);
  }

  setMaritalStatus(person1Key: string, person2Key: string): Household {
    if (!this.isConfiguredGroupEntity('maritalUnits')) {
      return this;
    }

    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const maritalUnits = ensureGroupCollection(nextData, 'maritalUnits');
    maritalUnits['your marital unit'] = {
      members: [person1Key, person2Key],
    };

    return this.withHouseholdData(nextData);
  }

  assignToGroupEntity(
    personKey: string,
    entityName: HouseholdGroupAppKey,
    groupKey: string
  ): Household {
    const entityKey = normalizeConfiguredGroupKeyOrThrow(this.countryId, entityName);
    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const groups = ensureGroupCollection(nextData, entityKey);

    if (!groups[groupKey]) {
      groups[groupKey] = { members: [] };
    }

    if (!groups[groupKey].members.includes(personKey)) {
      groups[groupKey].members.push(personKey);
    }

    return this.withHouseholdData(nextData);
  }

  setPersonVariable(
    personKey: string,
    variableName: string,
    value: HouseholdFieldValue
  ): Household {
    const year = resolveRequiredYear(this.year, this.appInputData);
    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const person = nextData.people[personKey];

    if (!person) {
      throw new Error(`Person ${personKey} not found`);
    }

    person[variableName] = normalizeBuilderFieldValue(value, year);

    return this.withHouseholdData(nextData);
  }

  setPersonVariableAtYear(
    personKey: string,
    variableName: string,
    year: string,
    value: HouseholdScalar
  ): Household {
    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const person = nextData.people[personKey];

    if (!person) {
      throw new Error(`Person ${personKey} not found`);
    }

    const defaultScalarYear = this.year !== null ? String(this.year) : undefined;
    setYearValue(person, variableName, normalizeYear(year), value, defaultScalarYear);

    return this.withHouseholdData(nextData);
  }

  setGroupVariable(
    entityName: HouseholdGroupAppKey,
    groupKey: string,
    variableName: string,
    value: HouseholdFieldValue
  ): Household {
    const entityKey = normalizeConfiguredGroupKeyOrThrow(this.countryId, entityName);
    const year = resolveRequiredYear(this.year, this.appInputData);
    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const groups = ensureGroupCollection(nextData, entityKey);

    if (!groups[groupKey]) {
      throw new Error(`Group ${groupKey} not found in ${String(entityKey)}`);
    }

    groups[groupKey][variableName] = normalizeBuilderFieldValue(value, year);

    return this.withHouseholdData(nextData);
  }

  setGroupVariableAtYear(
    entityName: string,
    groupKey: string,
    variableName: string,
    year: string,
    value: HouseholdScalar
  ): Household {
    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const entityKey = normalizeConfiguredGroupKeyOrThrow(this.countryId, entityName);
    const groups = ensureGroupCollection(nextData, entityKey);

    if (!groups[groupKey]) {
      throw new Error(`Group ${groupKey} not found in ${String(entityKey)}`);
    }

    const normalizedYear = normalizeYear(year);
    const defaultScalarYear = this.year !== null ? String(this.year) : undefined;
    const groupData = groups[groupKey];
    const previousField = groupData[variableName];
    const previousValue = isYearValueMap(previousField)
      ? previousField[normalizedYear]
      : defaultScalarYear === undefined || defaultScalarYear === normalizedYear
        ? previousField
        : undefined;

    // Capture any existing equivalent US state alias at this year BEFORE mutating
    // so adding e.g. state_name="NY" when state_code="NY" is already set (or adding
    // state_fips=0 alongside Armed Forces state_code="AE") does not wipe valid fields.
    const ARMED_FORCES_STATES = new Set(['AA', 'AE', 'AP']);
    let existingEquivalentUsState = false;
    if (entityKey === 'households' && US_STATE_ALIAS_VARIABLES.includes(variableName)) {
      const nextCanonicalState = normalizeUsStateValue(value, variableName);
      const isZeroStateFips = variableName === 'state_fips' && isZeroStateFipsValue(value);
      const readAliasAtYear = (aliasVar: string): unknown => {
        const rawAlias = groupData[aliasVar];
        return isYearValueMap(rawAlias)
          ? rawAlias[normalizedYear]
          : defaultScalarYear === undefined || defaultScalarYear === normalizedYear
            ? rawAlias
            : undefined;
      };
      if (nextCanonicalState !== undefined) {
        for (const aliasVar of US_STATE_ALIAS_VARIABLES) {
          const aliasValAtYear = readAliasAtYear(aliasVar);
          if (normalizeUsStateValue(aliasValAtYear, aliasVar) === nextCanonicalState) {
            existingEquivalentUsState = true;
            break;
          }
        }
      } else if (isZeroStateFips) {
        for (const aliasVar of US_STATE_ALIAS_VARIABLES) {
          if (aliasVar === 'state_fips') {
            continue;
          }
          const existingNorm = normalizeUsStateValue(readAliasAtYear(aliasVar), aliasVar);
          if (existingNorm !== undefined && ARMED_FORCES_STATES.has(existingNorm)) {
            existingEquivalentUsState = true;
            break;
          }
        }
      }
    }

    let existingEquivalentUkParent = false;
    const UK_PARENT_EQUIV_GROUPS: readonly (readonly string[])[] = [
      ['region', 'region_code', 'region_code_oa'],
      ['country'],
      ['local_authority', 'local_authority_code', 'la_code_oa'],
    ];
    if (entityKey === 'households') {
      const ukGroup = UK_PARENT_EQUIV_GROUPS.find((grp) => grp.includes(variableName));
      if (ukGroup) {
        let matchedAny = false;
        let hasConflictingAlias = false;
        for (const aliasVar of ukGroup) {
          const rawAlias = groupData[aliasVar];
          const aliasValAtYear = isYearValueMap(rawAlias)
            ? rawAlias[normalizedYear]
            : defaultScalarYear === undefined || defaultScalarYear === normalizedYear
              ? rawAlias
              : undefined;
          if (
            aliasValAtYear === undefined ||
            aliasValAtYear === null ||
            (typeof aliasValAtYear === 'string' &&
              (!aliasValAtYear.trim() || aliasValAtYear.trim().toUpperCase() === 'UNKNOWN'))
          ) {
            continue;
          }
          if (isEquivalentUkParentValue(aliasVar, aliasValAtYear, variableName, value)) {
            matchedAny = true;
          } else {
            hasConflictingAlias = true;
          }
        }
        if (matchedAny && !hasConflictingAlias) {
          existingEquivalentUkParent = true;
        }
      }
    }

    setYearValue(groupData, variableName, normalizedYear, value, defaultScalarYear);

    const nextLastCompleteCounty: Record<string, string> = { ...this.lastCompleteCountyValue };
    if (
      entityKey === 'households' &&
      previousValue !== value &&
      !existingEquivalentUsState &&
      !existingEquivalentUkParent
    ) {
      const dependents = DEPENDENT_GEOGRAPHY_VARIABLES[variableName];
      const countySlotKey = `${groupKey}:${normalizedYear}`;
      const isNamedCountyEdit = variableName === 'county' || variableName === 'county_str';
      const isCountyEdit = variableName === 'county_fips' || isNamedCountyEdit;
      const existingUsStateFipsAtYear = readUsStateFipsAtYear(
        groupData,
        normalizedYear,
        defaultScalarYear
      );
      const normalizeCountyEditValue = (val: unknown): string | undefined =>
        normalizeCompleteCountyFips(val) ??
        (this.spmValue?.geography_kind !== 'county'
          ? normalizeStateQualifiedCountyFips(val, existingUsStateFipsAtYear)
          : undefined);
      const prevCompleteCounty =
        variableName === 'county_fips'
          ? (normalizeCountyEditValue(previousValue) ?? this.lastCompleteCountyValue[countySlotKey])
          : isNamedCountyEdit
            ? namedCountyToFips(previousValue)
            : typeof previousValue === 'string' && previousValue.trim().length > 0
              ? previousValue.trim()
              : undefined;
      const nextCompleteCounty =
        variableName === 'county_fips'
          ? normalizeCountyEditValue(value)
          : isNamedCountyEdit
            ? namedCountyToFips(value)
            : typeof value === 'string' && value.trim().length > 0
              ? value.trim()
              : undefined;
      if (variableName === 'county_fips' && nextCompleteCounty !== undefined) {
        nextLastCompleteCounty[countySlotKey] = nextCompleteCounty;
      } else if (
        variableName === 'state_name' ||
        variableName === 'state_code' ||
        variableName === 'state_code_str' ||
        variableName === 'state_fips'
      ) {
        delete nextLastCompleteCounty[countySlotKey];
      }
      const readAtYear = (field: string): unknown => {
        const raw = groupData[field];
        return isYearValueMap(raw)
          ? raw[normalizedYear]
          : defaultScalarYear === undefined || defaultScalarYear === normalizedYear
            ? raw
            : undefined;
      };
      const UK_COMPATIBLE_PARENT_FIELDS = new Set([
        'region',
        'region_code',
        'region_code_oa',
        'country',
        'local_authority',
        'local_authority_code',
        'la_code_oa',
      ]);
      const isBlankGeoParent = (val: unknown, fieldName?: string): boolean => {
        if (val === undefined || val === null) {
          return true;
        }
        const effective =
          fieldName && UK_COMPATIBLE_PARENT_FIELDS.has(fieldName)
            ? (decodeUkEnumValue(fieldName, val) ?? val)
            : val;
        return (
          typeof effective === 'string' &&
          (!effective.trim() || effective.trim().toUpperCase() === 'UNKNOWN')
        );
      };

      const isFirstStateAdd =
        isBlankGeoParent(previousValue) &&
        US_STATE_ALIAS_VARIABLES.includes(variableName) &&
        !isBlankGeoParent(value);
      const isFirstUkParentAdd =
        isBlankGeoParent(previousValue, variableName) &&
        UK_COMPATIBLE_PARENT_FIELDS.has(variableName) &&
        (typeof value === 'string' || typeof value === 'number') &&
        !isBlankGeoParent(value, variableName);
      const isCompatibleUkLaSwap =
        (variableName === 'local_authority' ||
          variableName === 'local_authority_code' ||
          variableName === 'la_code_oa') &&
        !isBlankGeoParent(previousValue, variableName) &&
        (typeof value === 'string' || typeof value === 'number') &&
        !isBlankGeoParent(value, variableName) &&
        isUkFieldCompatibleWithParent(variableName, previousValue, variableName, value);
      const isFirstCountyAdd =
        isCountyEdit && prevCompleteCounty === undefined && nextCompleteCounty !== undefined;
      const isCompatibleCtCountySwap =
        isCountyEdit &&
        prevCompleteCounty !== undefined &&
        nextCompleteCounty !== undefined &&
        prevCompleteCounty !== nextCompleteCounty &&
        areUsCountyCodesCompatible(prevCompleteCounty, nextCompleteCounty);

      if (dependents) {
        if (isFirstStateAdd) {
          const isZeroStateFipsAdd = variableName === 'state_fips' && isZeroStateFipsValue(value);
          let nextCanonicalState = normalizeUsStateValue(value, variableName);
          if (nextCanonicalState === undefined && isZeroStateFipsAdd) {
            const rawZipMil = readAtYear('zip_code');
            const rawZip3Mil = readAtYear('three_digit_zip_code');
            nextCanonicalState =
              inferUsMilitaryStateFromZip(rawZipMil) ?? inferUsMilitaryStateFromZip3(rawZip3Mil);
          }
          const nextStateFips = nextCanonicalState
            ? stateAbbrToFips(nextCanonicalState)
            : undefined;
          const isArmedForcesZipCompatible = (val: unknown, code: string): boolean => {
            const trimmed = String(val ?? '').trim();
            let fiveDigit: string;
            if (/^\d{5}-\d{4}$/.test(trimmed)) {
              fiveDigit = trimmed.slice(0, 5);
            } else if (/^\d{1,5}$/.test(trimmed)) {
              fiveDigit = trimmed;
            } else {
              return false;
            }
            const n = Number(fiveDigit);
            if (code === 'AA') {
              return n >= 34000 && n <= 34099;
            }
            if (code === 'AE') {
              return n >= 9000 && n <= 9999;
            }
            if (code === 'AP') {
              return n >= 96200 && n <= 96699;
            }
            return false;
          };
          const isArmedForcesZip3Compatible = (val: unknown, code: string): boolean => {
            const digits = String(val ?? '').trim();
            if (!/^\d{1,3}$/.test(digits)) {
              return false;
            }
            const n = Number(digits);
            if (code === 'AA') {
              return n === 340;
            }
            if (code === 'AE') {
              return n >= 90 && n <= 99;
            }
            if (code === 'AP') {
              return n >= 962 && n <= 966;
            }
            return false;
          };
          const CROSS_STATE_STRADDLERS = new Set([
            'place_fips',
            'zip_code',
            'zcta',
            'puma',
            'sldl',
            'sldu',
            'cbsa_code',
            'three_digit_zip_code',
          ]);
          const STRADDLER_ORDER: readonly string[] = [
            'place_fips',
            'zip_code',
            'zcta',
            'puma',
            'sldl',
            'sldu',
            'cbsa_code',
            'three_digit_zip_code',
          ];
          let hasSingleStateDependent = false;
          const survivingStraddlers: string[] = [];
          for (const dependent of dependents) {
            const depVal = readAtYear(dependent);
            if (
              depVal === null ||
              (depVal !== undefined &&
                !isUsGeoFlag(dependent) &&
                !US_STATE_ALIAS_VARIABLES.includes(dependent) &&
                isUsGeoFieldSentinelOrBlank(dependent, depVal))
            ) {
              continue;
            }
            let keep = false;
            if (nextCanonicalState && ARMED_FORCES_STATES.has(nextCanonicalState)) {
              if (dependent === 'state_fips') {
                keep = isZeroStateFipsValue(depVal);
              } else if (US_STATE_ALIAS_VARIABLES.includes(dependent)) {
                keep = normalizeUsStateValue(depVal, dependent) === nextCanonicalState;
              } else if (dependent === 'zip_code') {
                keep = isArmedForcesZipCompatible(depVal, nextCanonicalState);
              } else if (dependent === 'three_digit_zip_code') {
                keep = isArmedForcesZip3Compatible(depVal, nextCanonicalState);
              } else if (isUsGeoFlag(dependent) && coerceGeoBoolean(depVal) !== undefined) {
                keep = coerceGeoBoolean(depVal) === false;
              }
            } else if (
              (dependent === 'zip_code' || dependent === 'zcta') &&
              (typeof depVal === 'string' || typeof depVal === 'number') &&
              nextStateFips
            ) {
              keep = isZipCompatibleWithState(depVal, nextStateFips, dependent === 'zip_code');
            } else if (dependent === 'county_fips' && nextStateFips) {
              keep = normalizeStateQualifiedCountyFips(depVal, nextStateFips) !== undefined;
            } else if (
              (dependent === 'county' || dependent === 'county_str') &&
              (typeof depVal === 'string' ||
                (dependent === 'county' && typeof depVal === 'number')) &&
              nextStateFips
            ) {
              keep = isNamedCountyCompatibleWithState(depVal, nextStateFips);
            } else if (
              dependent === 'place_fips' &&
              (typeof depVal === 'string' || typeof depVal === 'number') &&
              nextStateFips
            ) {
              keep = isPlaceCompatibleWithState(depVal, nextStateFips);
            } else if (
              (dependent === 'block_geoid' || dependent === 'tract_geoid') &&
              nextStateFips
            ) {
              const normBt = normalizeBlockOrTractDep(dependent, depVal);
              keep = normBt !== undefined && normBt.startsWith(nextStateFips);
            } else if (
              isUsGeoFlag(dependent) &&
              coerceGeoBoolean(depVal) !== undefined &&
              nextStateFips
            ) {
              keep = isUsFlagCompatibleWithState(
                dependent,
                coerceGeoBoolean(depVal)!,
                nextStateFips
              );
            } else if (
              (typeof depVal === 'string' || typeof depVal === 'number') &&
              nextStateFips
            ) {
              keep = isUsDistrictCompatibleWithState(dependent, depVal, nextStateFips);
            }
            if (!keep) {
              clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
            } else if (CROSS_STATE_STRADDLERS.has(dependent)) {
              if (
                (typeof depVal === 'string' || typeof depVal === 'number') &&
                nextStateFips &&
                isFieldStrictlyInsideState(dependent, depVal, nextStateFips)
              ) {
                hasSingleStateDependent = true;
              } else {
                survivingStraddlers.push(dependent);
              }
            } else if (!isUsGeoFlag(dependent) || coerceGeoBoolean(depVal) === true) {
              hasSingleStateDependent = true;
            }
          }
          if (!hasSingleStateDependent && survivingStraddlers.length > 1) {
            const ranked = [...survivingStraddlers].sort(
              (a, b) => STRADDLER_ORDER.indexOf(a) - STRADDLER_ORDER.indexOf(b)
            );
            const winner = ranked[0];
            const keepSet = new Set<string>([winner]);
            const keptEntries: Array<{ field: string; value: string | number }> = [];
            const winnerVal = readAtYear(winner);
            if (typeof winnerVal === 'string' || typeof winnerVal === 'number') {
              keptEntries.push({ field: winner, value: winnerVal });
            }
            for (let idx = 1; idx < ranked.length; idx += 1) {
              const dep = ranked[idx];
              const depVal = readAtYear(dep);
              if (typeof depVal !== 'string' && typeof depVal !== 'number') {
                continue;
              }
              if (winner === 'zip_code' && dep === 'zcta') {
                if (
                  (typeof winnerVal === 'string' || typeof winnerVal === 'number') &&
                  areUsZipAndZctaCompatible(winnerVal, depVal, { stateFips: nextStateFips })
                ) {
                  keepSet.add('zcta');
                  keptEntries.push({ field: dep, value: depVal });
                }
                continue;
              }
              if (
                nextStateFips &&
                isUsStateStraddlerSetJointlyCompatible(nextStateFips, [
                  ...keptEntries,
                  { field: dep, value: depVal },
                ])
              ) {
                keepSet.add(dep);
                keptEntries.push({ field: dep, value: depVal });
              }
            }
            for (const dep of survivingStraddlers) {
              if (!keepSet.has(dep)) {
                clearVariableAtYear(groupData, dep, normalizedYear, defaultScalarYear);
              }
            }
          }
          // Reconcile surviving sub-county fields against any surviving state-qualified
          // county (e.g. county_fips="007" + zip_code="02861" + state_name="MA" qualifies
          // 007 -> 25007 Dukes County, which conflicts with ZIP 02861 in Bristol 25005),
          // and cross-check surviving US locality flags against exact block/tract/place/
          // county/district constraints.
          if (
            nextStateFips &&
            !(nextCanonicalState && ARMED_FORCES_STATES.has(nextCanonicalState))
          ) {
            const survivingCfRaw = readAtYear('county_fips');
            const survivingCounty = readAtYear('county');
            const survivingCountyStr = readAtYear('county_str');
            let explicitCountyFips: string | undefined;
            if (survivingCfRaw !== undefined) {
              explicitCountyFips = normalizeStateQualifiedCountyFips(survivingCfRaw, nextStateFips);
            }
            if (
              !explicitCountyFips &&
              (typeof survivingCounty === 'string' || typeof survivingCounty === 'number')
            ) {
              explicitCountyFips = namedCountyToFips(survivingCounty);
            }
            if (!explicitCountyFips && typeof survivingCountyStr === 'string') {
              explicitCountyFips = namedCountyToFips(survivingCountyStr);
            }
            if (explicitCountyFips) {
              for (const dep of US_COUNTY_DEPENDENT_GEOGRAPHY) {
                if (dep === 'county_fips' || isUsGeoFlag(dep)) {
                  continue;
                }
                const depVal = readAtYear(dep);
                if (isUsGeoFieldSentinelOrBlank(dep, depVal)) {
                  continue;
                }
                let depOk = true;
                if (dep === 'county' || dep === 'county_str') {
                  depOk = areUsCountyCodesCompatible(namedCountyToFips(depVal), explicitCountyFips);
                } else if (dep === 'zip_code' || dep === 'zcta') {
                  depOk =
                    (typeof depVal === 'string' || typeof depVal === 'number') &&
                    isZipCompatibleWithCounty(depVal, explicitCountyFips, dep === 'zip_code');
                } else if (dep === 'block_geoid' || dep === 'tract_geoid') {
                  const normBt = normalizeBlockOrTractDep(dep, depVal);
                  depOk =
                    normBt !== undefined &&
                    isBlockOrTractCompatibleWithCounty(normBt, explicitCountyFips);
                } else if (dep === 'place_fips') {
                  depOk =
                    (typeof depVal === 'string' || typeof depVal === 'number') &&
                    isPlaceCompatibleWithCounty(depVal, explicitCountyFips);
                } else if (typeof depVal === 'string' || typeof depVal === 'number') {
                  depOk = isUsDistrictCompatibleWithCounty(dep, depVal, explicitCountyFips);
                }
                if (!depOk) {
                  clearVariableAtYear(groupData, dep, normalizedYear, defaultScalarYear);
                }
              }
              const survivingCountySt = namedCountyToFips(readAtYear('county'));
              const survivingCountyStrSt = namedCountyToFips(readAtYear('county_str'));
              if (
                survivingCountySt &&
                survivingCountyStrSt &&
                !areUsCountyCodesCompatible(survivingCountySt, survivingCountyStrSt)
              ) {
                clearVariableAtYear(groupData, 'county_str', normalizedYear, defaultScalarYear);
              }
              const ctPairOtherSt = [survivingCountySt, survivingCountyStrSt].find(
                (ncf): ncf is string =>
                  Boolean(ncf) &&
                  ncf !== explicitCountyFips &&
                  areUsCountyCodesCompatible(explicitCountyFips, ncf)
              );
              if (ctPairOtherSt) {
                for (const dep of US_COUNTY_DEPENDENT_GEOGRAPHY) {
                  if (
                    dep === 'county_fips' ||
                    dep === 'county' ||
                    dep === 'county_str' ||
                    isUsGeoFlag(dep)
                  ) {
                    continue;
                  }
                  const depVal = readAtYear(dep);
                  if (
                    (typeof depVal === 'string' || typeof depVal === 'number') &&
                    !isUsGeoFieldSentinelOrBlank(dep, depVal) &&
                    !isSubCountyCompatibleWithCtPair(dep, depVal, explicitCountyFips, ctPairOtherSt)
                  ) {
                    clearVariableAtYear(groupData, dep, normalizedYear, defaultScalarYear);
                  }
                }
              }
            }

            const survivingPlace = readAtYear('place_fips');
            const survivingBlock = normalizeBlockOrTractDep(
              'block_geoid',
              readAtYear('block_geoid')
            );
            const survivingTract = normalizeBlockOrTractDep(
              'tract_geoid',
              readAtYear('tract_geoid')
            );
            let resolvedCf = explicitCountyFips;
            if (!resolvedCf && survivingBlock && /^\d{5}/.test(survivingBlock)) {
              resolvedCf = survivingBlock.slice(0, 5);
            }
            if (!resolvedCf && survivingTract && /^\d{5}/.test(survivingTract)) {
              resolvedCf = survivingTract.slice(0, 5);
            }
            const FLAG_CHECK_FIELDS = [
              'zip_code',
              'zcta',
              'three_digit_zip_code',
              'sldl',
              'sldu',
              'puma',
              'cbsa_code',
              'congressional_district_geoid',
              'school_district',
            ] as const;
            const survivingSubEntries: Array<{ field: string; value: string | number }> = [];
            for (const f of FLAG_CHECK_FIELDS) {
              const v = readAtYear(f);
              if (
                (typeof v === 'string' || typeof v === 'number') &&
                !isUsGeoFieldSentinelOrBlank(f, v)
              ) {
                survivingSubEntries.push({ field: f, value: v });
              }
            }
            const flagConstraints = {
              ...(resolvedCf ? { countyFips: resolvedCf } : {}),
              ...((typeof survivingPlace === 'string' || typeof survivingPlace === 'number') &&
              !isUsGeoFieldSentinelOrBlank('place_fips', survivingPlace)
                ? { placeFips: survivingPlace }
                : {}),
              ...(survivingBlock ? { blockGeoid: survivingBlock } : {}),
              ...(survivingTract ? { tractGeoid: survivingTract } : {}),
              entries: survivingSubEntries,
            };
            for (const dependent of dependents) {
              if (!isUsGeoFlag(dependent)) {
                continue;
              }
              const flagVal = coerceGeoBoolean(readAtYear(dependent));
              if (flagVal === undefined) {
                continue;
              }
              if (
                !isUsFlagCompatibleWithConstraints(
                  dependent,
                  flagVal,
                  nextStateFips,
                  flagConstraints
                )
              ) {
                clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
              }
            }
          }
        } else if (isFirstUkParentAdd || isCompatibleUkLaSwap) {
          const ukParent = variableName as
            | 'region'
            | 'region_code'
            | 'region_code_oa'
            | 'country'
            | 'local_authority'
            | 'local_authority_code'
            | 'la_code_oa';
          const UK_SUB_SPECIFICITY: readonly string[] = [
            'oa_code',
            'lsoa_code',
            'msoa_code',
            'ward_code',
            'constituency_code',
            'constituency_code_oa',
            'brma',
            'local_authority',
            'local_authority_code',
            'la_code_oa',
            'itl3_code',
            'itl2_code',
            'itl1_code',
            'region',
            'region_code',
            'region_code_oa',
          ];
          const sameLevelAliases = new Set<string>(
            ukParent === 'local_authority' ||
              ukParent === 'local_authority_code' ||
              ukParent === 'la_code_oa'
              ? ['local_authority', 'local_authority_code', 'la_code_oa']
              : ukParent === 'region' || ukParent === 'region_code' || ukParent === 'region_code_oa'
                ? ['region', 'region_code', 'region_code_oa']
                : ['country']
          );
          const survivingUk: string[] = [];
          for (const dependent of dependents) {
            const depVal = readAtYear(dependent);
            if (depVal === null) {
              continue;
            }
            if (
              (typeof depVal === 'string' || typeof depVal === 'number') &&
              isUkFieldCompatibleWithParent(dependent, depVal, ukParent, value)
            ) {
              if (sameLevelAliases.has(dependent)) {
                if (
                  isCompatibleUkLaSwap &&
                  !areUkLaParentsIdentical(
                    dependent as 'local_authority' | 'local_authority_code' | 'la_code_oa',
                    depVal,
                    ukParent as 'local_authority' | 'local_authority_code' | 'la_code_oa',
                    value
                  )
                ) {
                  clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
                }
                continue;
              }
              survivingUk.push(dependent);
              continue;
            }
            clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
          }
          // When 2+ sub-fields straddle the newly added parent (none strictly
          // contained inside it), pairwise compatibility does not always guarantee
          // a non-empty 3-way intersection (62 LA + constituency + BRMA triples
          // across the UK are pairwise compatible yet jointly disjoint, e.g.
          // Ashford + E14001069 + Canterbury; valid triples like Croydon +
          // E14001527 + OUTER_SOUTH_LONDON must be preserved).
          if (survivingUk.length > 1) {
            const hasStrictlyContainedUk = survivingUk.some((dep) => {
              const dv = readAtYear(dep);
              return (
                (typeof dv === 'string' || typeof dv === 'number') &&
                isUkFieldStrictlyInsideParent(dep, dv, ukParent, value)
              );
            });
            const isLaParent =
              ukParent === 'local_authority' ||
              ukParent === 'local_authority_code' ||
              ukParent === 'la_code_oa';
            let jointlyCompatibleUk = !isLaParent;
            if (!hasStrictlyContainedUk && isLaParent) {
              const conField = survivingUk.find(
                (d) => d === 'constituency_code' || d === 'constituency_code_oa'
              );
              const hasBrma = survivingUk.includes('brma');
              if (conField && hasBrma) {
                jointlyCompatibleUk = isUkLaConstituencyBrmaJointlyCompatible(
                  ukParent,
                  value,
                  readAtYear(conField),
                  readAtYear('brma')
                );
              } else {
                jointlyCompatibleUk = true;
              }
            }
            if (!hasStrictlyContainedUk && !jointlyCompatibleUk) {
              const ranked = [...survivingUk].sort((a, b) => {
                const ia = UK_SUB_SPECIFICITY.indexOf(a);
                const ib = UK_SUB_SPECIFICITY.indexOf(b);
                return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
              });
              const winner = ranked[0];
              for (const dep of survivingUk) {
                if (dep !== winner) {
                  clearVariableAtYear(groupData, dep, normalizedYear, defaultScalarYear);
                }
              }
            }
          }
        } else if (isFirstCountyAdd || isCompatibleCtCountySwap) {
          const SUB_COUNTY_SPECIFICITY: readonly string[] = [
            'block_geoid',
            'tract_geoid',
            'zip_code',
            'zcta',
            'place_fips',
            'in_yonkers',
            'in_wilmington',
            'school_district',
            'congressional_district_geoid',
            'puma',
            'sldl',
            'sldu',
            'cbsa_code',
            'three_digit_zip_code',
          ];
          const survivingSubCounty: string[] = [];
          for (const dependent of dependents) {
            const depVal = readAtYear(dependent);
            if (
              depVal === null ||
              (depVal !== undefined &&
                !isUsGeoFlag(dependent) &&
                isUsGeoFieldSentinelOrBlank(dependent, depVal))
            ) {
              continue;
            }
            if (dependent === 'county' || dependent === 'county_str') {
              if (!areUsCountyCodesCompatible(namedCountyToFips(depVal), nextCompleteCounty)) {
                clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
              }
              continue;
            }
            if (dependent === 'county_fips') {
              const depCf = normalizeStateQualifiedCountyFips(
                depVal,
                existingUsStateFipsAtYear ?? nextCompleteCounty.slice(0, 2)
              );
              if (!areUsCountyCodesCompatible(depCf, nextCompleteCounty)) {
                clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
              }
              continue;
            }
            let keep = false;
            if (dependent === 'zip_code' || dependent === 'zcta') {
              keep =
                (typeof depVal === 'string' || typeof depVal === 'number') &&
                isZipCompatibleWithCounty(depVal, nextCompleteCounty, dependent === 'zip_code');
            } else if (dependent === 'block_geoid' || dependent === 'tract_geoid') {
              const normBt = normalizeBlockOrTractDep(dependent, depVal);
              keep =
                normBt !== undefined &&
                isBlockOrTractCompatibleWithCounty(normBt, nextCompleteCounty);
            } else if (dependent === 'place_fips') {
              keep =
                (typeof depVal === 'string' || typeof depVal === 'number') &&
                isPlaceCompatibleWithCounty(depVal, nextCompleteCounty);
            } else if (isUsGeoFlag(dependent) && coerceGeoBoolean(depVal) !== undefined) {
              keep = isUsFlagCompatibleWithCounty(
                dependent,
                coerceGeoBoolean(depVal)!,
                nextCompleteCounty
              );
            } else if (typeof depVal === 'string' || typeof depVal === 'number') {
              keep = isUsDistrictCompatibleWithCounty(dependent, depVal, nextCompleteCounty);
            }
            if (!keep) {
              clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
            } else if (
              !isUsGeoFlag(dependent) ||
              (isUsPartialCountyFlag(dependent) && coerceGeoBoolean(depVal) === true)
            ) {
              survivingSubCounty.push(dependent);
            }
          }
          const survivingCountyC = namedCountyToFips(readAtYear('county'));
          const survivingCountyStrC = namedCountyToFips(readAtYear('county_str'));
          if (
            survivingCountyC &&
            survivingCountyStrC &&
            !areUsCountyCodesCompatible(survivingCountyC, survivingCountyStrC)
          ) {
            clearVariableAtYear(groupData, 'county_str', normalizedYear, defaultScalarYear);
          }
          const survivingCfC = normalizeStateQualifiedCountyFips(
            readAtYear('county_fips'),
            existingUsStateFipsAtYear ?? nextCompleteCounty.slice(0, 2)
          );
          if (nextCompleteCounty.startsWith('09')) {
            const ctCountyCodes: string[] = [nextCompleteCounty];
            for (const cCode of [survivingCountyC, survivingCountyStrC, survivingCfC]) {
              if (
                cCode &&
                !ctCountyCodes.includes(cCode) &&
                areUsCountyCodesCompatible(nextCompleteCounty, cCode)
              ) {
                ctCountyCodes.push(cCode);
              }
            }
            if (survivingSubCounty.length > 0) {
              const rankedCt = [...survivingSubCounty].sort((a, b) => {
                const ia = SUB_COUNTY_SPECIFICITY.indexOf(a);
                const ib = SUB_COUNTY_SPECIFICITY.indexOf(b);
                return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
              });
              const keptEntriesCt: Array<{ field: string; value: string | number }> = [];
              const keepSetCt = new Set<string>();
              for (const dep of rankedCt) {
                const dv = readAtYear(dep);
                if (typeof dv !== 'string' && typeof dv !== 'number') {
                  keepSetCt.add(dep);
                  continue;
                }
                const cand = [...keptEntriesCt, { field: dep, value: dv }];
                if (isCtSubCountySetJointlyCompatible(ctCountyCodes, cand)) {
                  keptEntriesCt.push({ field: dep, value: dv });
                  keepSetCt.add(dep);
                }
              }
              for (const dep of survivingSubCounty) {
                if (!keepSetCt.has(dep)) {
                  clearVariableAtYear(groupData, dep, normalizedYear, defaultScalarYear);
                }
              }
            }
          } else {
            // If any surviving dependent lies strictly inside nextCompleteCounty (e.g.
            // ZIP 10708 or place 49121 inside Westchester 36119), adding the county cannot
            // shrink the existing valid block set, so preserve all compatible dependents.
            // Only when every surviving dependent straddles the county border (e.g. ZIP
            // 95941 + CD 601 across Yuba 06115) prune to the highest-specificity one.
            const countyStForContain = nextCompleteCounty.slice(0, 2);
            const hasExistingMatchingStateForCounty =
              existingUsStateFipsAtYear === countyStForContain ||
              survivingSubCounty.some((dep) => {
                const dv = readAtYear(dep);
                return (
                  (typeof dv === 'string' || typeof dv === 'number') &&
                  isFieldStrictlyInsideState(dep, dv, countyStForContain)
                );
              });
            const hasStrictlyContainedDependent = survivingSubCounty.some((dep) => {
              const rawDv = readAtYear(dep);
              const dv = isUsGeoFlag(dep) ? coerceGeoBoolean(rawDv) : rawDv;
              return (
                (typeof dv === 'string' || typeof dv === 'number' || typeof dv === 'boolean') &&
                isSubCountyStrictlyInsideCounty(
                  dep,
                  dv,
                  nextCompleteCounty,
                  hasExistingMatchingStateForCounty
                )
              );
            });
            if (!hasStrictlyContainedDependent && survivingSubCounty.length > 1) {
              const ranked = [...survivingSubCounty].sort((a, b) => {
                const ia = SUB_COUNTY_SPECIFICITY.indexOf(a);
                const ib = SUB_COUNTY_SPECIFICITY.indexOf(b);
                return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
              });
              const JOINT_DISTRICT_FIELDS = new Set([
                'congressional_district_geoid',
                'puma',
                'sldu',
                'sldl',
              ]);
              const keepSet = new Set<string>();
              if (ranked.every((dep) => JOINT_DISTRICT_FIELDS.has(dep))) {
                const keptEntries: Array<{ field: string; value: string | number }> = [];
                for (const dep of ranked) {
                  const dv = readAtYear(dep);
                  if (typeof dv !== 'string' && typeof dv !== 'number') {
                    keepSet.add(dep);
                    continue;
                  }
                  const cand = [...keptEntries, { field: dep, value: dv }];
                  if (isUsDistrictSetJointlyCompatibleInCounty(nextCompleteCounty, cand)) {
                    keptEntries.push({ field: dep, value: dv });
                    keepSet.add(dep);
                  }
                }
              } else {
                const winner = ranked[0];
                keepSet.add(winner);
                const rawWinVal = readAtYear(winner);
                const winVal = isUsGeoFlag(winner) ? coerceGeoBoolean(rawWinVal) : rawWinVal;
                const winnerStrictWithinState =
                  (typeof winVal === 'string' ||
                    typeof winVal === 'number' ||
                    typeof winVal === 'boolean') &&
                  isSubCountyStrictlyInsideCounty(winner, winVal, nextCompleteCounty, true);
                if (
                  winnerStrictWithinState &&
                  (typeof winVal === 'string' || typeof winVal === 'number')
                ) {
                  const countySt = nextCompleteCounty.slice(0, 2);
                  const keptEntries: Array<{ field: string; value: string | number }> = [
                    { field: winner, value: winVal },
                  ];
                  for (const dep of ranked.slice(1)) {
                    const dv = readAtYear(dep);
                    if (typeof dv !== 'string' && typeof dv !== 'number') {
                      continue;
                    }
                    const cand = [...keptEntries, { field: dep, value: dv }];
                    const districtSub = cand.filter((e) => JOINT_DISTRICT_FIELDS.has(e.field));
                    if (
                      isUsStateStraddlerSetJointlyCompatible(countySt, cand) &&
                      (districtSub.length < 2 ||
                        isUsDistrictSetJointlyCompatibleInCounty(nextCompleteCounty, districtSub))
                    ) {
                      keptEntries.push({ field: dep, value: dv });
                      keepSet.add(dep);
                    }
                  }
                } else if (
                  winner === 'place_fips' &&
                  (typeof winVal === 'string' || typeof winVal === 'number')
                ) {
                  const keptDistricts: Array<{ field: string; value: string | number }> = [];
                  for (const dep of ranked.slice(1)) {
                    const dv = readAtYear(dep);
                    if (typeof dv !== 'string' && typeof dv !== 'number') {
                      continue;
                    }
                    const cand = [...keptDistricts, { field: dep, value: dv }];
                    if (
                      isUsCountyPlaceDistrictSetJointlyCompatible(nextCompleteCounty, winVal, cand)
                    ) {
                      keptDistricts.push({ field: dep, value: dv });
                      keepSet.add(dep);
                    }
                  }
                } else if (JOINT_DISTRICT_FIELDS.has(winner)) {
                  if (typeof winVal === 'string' || typeof winVal === 'number') {
                    const keptEntries: Array<{ field: string; value: string | number }> = [
                      { field: winner, value: winVal },
                    ];
                    for (const dep of ranked.slice(1)) {
                      if (!JOINT_DISTRICT_FIELDS.has(dep)) {
                        continue;
                      }
                      const dv = readAtYear(dep);
                      if (typeof dv !== 'string' && typeof dv !== 'number') {
                        continue;
                      }
                      const cand = [...keptEntries, { field: dep, value: dv }];
                      if (isUsDistrictSetJointlyCompatibleInCounty(nextCompleteCounty, cand)) {
                        keptEntries.push({ field: dep, value: dv });
                        keepSet.add(dep);
                      }
                    }
                  }
                }
                if (winner === 'zip_code' && survivingSubCounty.includes('zcta')) {
                  const rawZip = readAtYear('zip_code');
                  const rawZcta = readAtYear('zcta');
                  if (
                    (typeof rawZip === 'string' || typeof rawZip === 'number') &&
                    (typeof rawZcta === 'string' || typeof rawZcta === 'number') &&
                    areUsZipAndZctaCompatible(rawZip, rawZcta, { countyFips: nextCompleteCounty })
                  ) {
                    keepSet.add('zcta');
                  }
                }
                if (winner === 'zip_code' || winner === 'zcta') {
                  const winZip = readAtYear(winner);
                  if (typeof winZip === 'string' || typeof winZip === 'number') {
                    if (survivingSubCounty.includes('place_fips')) {
                      const placeVal = readAtYear('place_fips');
                      if (
                        (typeof placeVal === 'string' || typeof placeVal === 'number') &&
                        isUsCountyZipPlaceCompatible(
                          nextCompleteCounty,
                          winZip,
                          placeVal,
                          winner === 'zip_code'
                        )
                      ) {
                        const zctaPlaceOk =
                          !keepSet.has('zcta') ||
                          winner === 'zcta' ||
                          (() => {
                            const rawZ = readAtYear('zcta');
                            return (
                              (typeof rawZ === 'string' || typeof rawZ === 'number') &&
                              isUsCountyZipPlaceCompatible(
                                nextCompleteCounty,
                                rawZ,
                                placeVal,
                                false
                              )
                            );
                          })();
                        if (zctaPlaceOk) {
                          keepSet.add('place_fips');
                        }
                      }
                    }
                    if (survivingSubCounty.includes('school_district')) {
                      const sdVal = readAtYear('school_district');
                      const keptPlaceVal = keepSet.has('place_fips')
                        ? readAtYear('place_fips')
                        : undefined;
                      const hasKeptPlace =
                        typeof keptPlaceVal === 'string' || typeof keptPlaceVal === 'number';
                      if (
                        (typeof sdVal === 'string' || typeof sdVal === 'number') &&
                        (hasKeptPlace
                          ? isUsCountyZipPlaceSchoolDistrictCompatible(
                              nextCompleteCounty,
                              winZip,
                              keptPlaceVal,
                              sdVal,
                              winner === 'zip_code'
                            )
                          : isUsCountyZipSchoolDistrictCompatible(
                              nextCompleteCounty,
                              winZip,
                              sdVal,
                              winner === 'zip_code'
                            ))
                      ) {
                        const zctaAlsoOk =
                          !keepSet.has('zcta') ||
                          winner === 'zcta' ||
                          (() => {
                            const rawZ = readAtYear('zcta');
                            return (
                              (typeof rawZ === 'string' || typeof rawZ === 'number') &&
                              (hasKeptPlace
                                ? isUsCountyZipPlaceSchoolDistrictCompatible(
                                    nextCompleteCounty,
                                    rawZ,
                                    keptPlaceVal,
                                    sdVal,
                                    false
                                  )
                                : isUsCountyZipSchoolDistrictCompatible(
                                    nextCompleteCounty,
                                    rawZ,
                                    sdVal,
                                    false
                                  ))
                            );
                          })();
                        if (zctaAlsoOk) {
                          keepSet.add('school_district');
                        }
                      }
                    }
                    if (keepSet.has('place_fips')) {
                      const keptPlaceForDist = readAtYear('place_fips');
                      if (
                        (typeof keptPlaceForDist === 'string' ||
                          typeof keptPlaceForDist === 'number') &&
                        isUsCountyPlaceDistrictSetJointlyCompatible(
                          nextCompleteCounty,
                          keptPlaceForDist,
                          [],
                          { zipOrZcta: winZip, isZipCode: winner === 'zip_code' }
                        )
                      ) {
                        const zipPlaceDistEntries: Array<{
                          field: string;
                          value: string | number;
                        }> = [];
                        if (keepSet.has('school_district')) {
                          const keptSd = readAtYear('school_district');
                          if (typeof keptSd === 'string' || typeof keptSd === 'number') {
                            zipPlaceDistEntries.push({ field: 'school_district', value: keptSd });
                          }
                        }
                        const zipDistFields = [
                          'congressional_district_geoid',
                          'puma',
                          'sldl',
                          'sldu',
                          'cbsa_code',
                        ] as const;
                        for (const df of zipDistFields) {
                          if (!survivingSubCounty.includes(df)) {
                            continue;
                          }
                          const dv = readAtYear(df);
                          if (typeof dv !== 'string' && typeof dv !== 'number') {
                            continue;
                          }
                          const cand = [...zipPlaceDistEntries, { field: df, value: dv }];
                          const okWin = isUsCountyPlaceDistrictSetJointlyCompatible(
                            nextCompleteCounty,
                            keptPlaceForDist,
                            cand,
                            { zipOrZcta: winZip, isZipCode: winner === 'zip_code' }
                          );
                          const okZcta =
                            !keepSet.has('zcta') ||
                            winner === 'zcta' ||
                            (() => {
                              const rawZ = readAtYear('zcta');
                              return (
                                (typeof rawZ === 'string' || typeof rawZ === 'number') &&
                                isUsCountyPlaceDistrictSetJointlyCompatible(
                                  nextCompleteCounty,
                                  keptPlaceForDist,
                                  cand,
                                  { zipOrZcta: rawZ, isZipCode: false }
                                )
                              );
                            })();
                          if (okWin && okZcta) {
                            zipPlaceDistEntries.push({ field: df, value: dv });
                            keepSet.add(df);
                          }
                        }
                      }
                    } else {
                      const zipDistEntries: Array<{
                        field: string;
                        value: string | number;
                      }> = [];
                      if (keepSet.has('school_district')) {
                        const keptSd = readAtYear('school_district');
                        if (typeof keptSd === 'string' || typeof keptSd === 'number') {
                          zipDistEntries.push({ field: 'school_district', value: keptSd });
                        }
                      }
                      const zipDistFields = [
                        'congressional_district_geoid',
                        'puma',
                        'sldl',
                        'sldu',
                        'cbsa_code',
                      ] as const;
                      for (const df of zipDistFields) {
                        if (!survivingSubCounty.includes(df)) {
                          continue;
                        }
                        const dv = readAtYear(df);
                        if (typeof dv !== 'string' && typeof dv !== 'number') {
                          continue;
                        }
                        const cand = [...zipDistEntries, { field: df, value: dv }];
                        const okWin = isUsCountyZipDistrictSetJointlyCompatible(
                          nextCompleteCounty,
                          winZip,
                          cand,
                          winner === 'zip_code'
                        );
                        const okZcta =
                          !keepSet.has('zcta') ||
                          winner === 'zcta' ||
                          (() => {
                            const rawZ = readAtYear('zcta');
                            return (
                              (typeof rawZ === 'string' || typeof rawZ === 'number') &&
                              isUsCountyZipDistrictSetJointlyCompatible(
                                nextCompleteCounty,
                                rawZ,
                                cand,
                                false
                              )
                            );
                          })();
                        if (okWin && okZcta) {
                          zipDistEntries.push({ field: df, value: dv });
                          keepSet.add(df);
                        }
                      }
                    }
                    for (const dep of survivingSubCounty) {
                      if (isUsPartialCountyFlag(dep)) {
                        const flagVal = coerceGeoBoolean(readAtYear(dep));
                        if (
                          flagVal !== undefined &&
                          isUsPartialFlagCompatibleWithZip(dep, flagVal, winZip)
                        ) {
                          keepSet.add(dep);
                        }
                      }
                    }
                  }
                }
              }
              for (const dep of survivingSubCounty) {
                if (!keepSet.has(dep)) {
                  clearVariableAtYear(groupData, dep, normalizedYear, defaultScalarYear);
                }
              }
            }
            // Even when a dependent lies strictly inside nextCompleteCounty, verify
            // surviving place_fips + school_district (+ zip/zcta) are jointly compatible.
            const remPlaceC = readAtYear('place_fips');
            const remSdC = readAtYear('school_district');
            if (
              (typeof remPlaceC === 'string' || typeof remPlaceC === 'number') &&
              !isUsGeoFieldSentinelOrBlank('place_fips', remPlaceC) &&
              (typeof remSdC === 'string' || typeof remSdC === 'number') &&
              !isUsGeoFieldSentinelOrBlank('school_district', remSdC)
            ) {
              const remZipC = readAtYear('zip_code');
              const remZctaC = readAtYear('zcta');
              const hasRemZip =
                (typeof remZipC === 'string' || typeof remZipC === 'number') &&
                !isUsGeoFieldSentinelOrBlank('zip_code', remZipC);
              const hasRemZcta =
                (typeof remZctaC === 'string' || typeof remZctaC === 'number') &&
                !isUsGeoFieldSentinelOrBlank('zcta', remZctaC);
              const placeSdJointOk =
                isUsCountyPlaceSchoolDistrictCompatible(nextCompleteCounty, remPlaceC, remSdC) &&
                (!hasRemZip ||
                  isUsCountyZipPlaceSchoolDistrictCompatible(
                    nextCompleteCounty,
                    remZipC,
                    remPlaceC,
                    remSdC,
                    true
                  )) &&
                (!hasRemZcta ||
                  isUsCountyZipPlaceSchoolDistrictCompatible(
                    nextCompleteCounty,
                    remZctaC,
                    remPlaceC,
                    remSdC,
                    false
                  ));
              if (!placeSdJointOk) {
                clearVariableAtYear(
                  groupData,
                  'school_district',
                  normalizedYear,
                  defaultScalarYear
                );
              }
            }
            if (
              (typeof remPlaceC === 'string' || typeof remPlaceC === 'number') &&
              !isUsGeoFieldSentinelOrBlank('place_fips', remPlaceC) &&
              isUsCountyPlaceDistrictSetJointlyCompatible(nextCompleteCounty, remPlaceC, [])
            ) {
              const remZipForJoint = readAtYear('zip_code');
              const remZctaForJoint = readAtYear('zcta');
              const hasRemZipJ =
                (typeof remZipForJoint === 'string' || typeof remZipForJoint === 'number') &&
                !isUsGeoFieldSentinelOrBlank('zip_code', remZipForJoint);
              const hasRemZctaJ =
                (typeof remZctaForJoint === 'string' || typeof remZctaForJoint === 'number') &&
                !isUsGeoFieldSentinelOrBlank('zcta', remZctaForJoint);
              const placeJointFields = [
                'school_district',
                'congressional_district_geoid',
                'puma',
                'sldl',
                'sldu',
                'cbsa_code',
              ] as const;
              const keptPlaceJoint: Array<{ field: string; value: string | number }> = [];
              for (const jf of placeJointFields) {
                const jv = readAtYear(jf);
                if (
                  (typeof jv !== 'string' && typeof jv !== 'number') ||
                  isUsGeoFieldSentinelOrBlank(jf, jv)
                ) {
                  continue;
                }
                const cand = [...keptPlaceJoint, { field: jf, value: jv }];
                const jointOk =
                  isUsCountyPlaceDistrictSetJointlyCompatible(
                    nextCompleteCounty,
                    remPlaceC,
                    cand
                  ) &&
                  (!hasRemZipJ ||
                    isUsCountyPlaceDistrictSetJointlyCompatible(
                      nextCompleteCounty,
                      remPlaceC,
                      cand,
                      { zipOrZcta: remZipForJoint, isZipCode: true }
                    )) &&
                  (!hasRemZctaJ ||
                    isUsCountyPlaceDistrictSetJointlyCompatible(
                      nextCompleteCounty,
                      remPlaceC,
                      cand,
                      { zipOrZcta: remZctaForJoint, isZipCode: false }
                    ));
                if (jointOk) {
                  keptPlaceJoint.push({ field: jf, value: jv });
                } else {
                  clearVariableAtYear(groupData, jf, normalizedYear, defaultScalarYear);
                }
              }
            } else {
              const remZipForDist = readAtYear('zip_code');
              const remZctaForDist = readAtYear('zcta');
              const hasRemZipD =
                (typeof remZipForDist === 'string' || typeof remZipForDist === 'number') &&
                !isUsGeoFieldSentinelOrBlank('zip_code', remZipForDist);
              const hasRemZctaD =
                (typeof remZctaForDist === 'string' || typeof remZctaForDist === 'number') &&
                !isUsGeoFieldSentinelOrBlank('zcta', remZctaForDist);
              if (hasRemZipD || hasRemZctaD) {
                const zipJointFields = [
                  'school_district',
                  'congressional_district_geoid',
                  'puma',
                  'sldl',
                  'sldu',
                  'cbsa_code',
                ] as const;
                const keptZipJoint: Array<{ field: string; value: string | number }> = [];
                for (const jf of zipJointFields) {
                  const jv = readAtYear(jf);
                  if (
                    (typeof jv !== 'string' && typeof jv !== 'number') ||
                    isUsGeoFieldSentinelOrBlank(jf, jv)
                  ) {
                    continue;
                  }
                  const cand = [...keptZipJoint, { field: jf, value: jv }];
                  const jointOk =
                    (!hasRemZipD ||
                      isUsCountyZipDistrictSetJointlyCompatible(
                        nextCompleteCounty,
                        remZipForDist,
                        cand,
                        true
                      )) &&
                    (!hasRemZctaD ||
                      isUsCountyZipDistrictSetJointlyCompatible(
                        nextCompleteCounty,
                        remZctaForDist,
                        cand,
                        false
                      ));
                  if (jointOk) {
                    keptZipJoint.push({ field: jf, value: jv });
                  } else {
                    clearVariableAtYear(groupData, jf, normalizedYear, defaultScalarYear);
                  }
                }
              }
            }
          }
          // Cross-check surviving US locality flags jointly against surviving
          // block, tract, place, and district constraints (e.g. sldl="090" +
          // in_yonkers=false + county_fips="36119" must clear in_yonkers=false).
          const countyStateFips = nextCompleteCounty.slice(0, 2);
          const survivingPlaceC = readAtYear('place_fips');
          const survivingBlockC = normalizeBlockOrTractDep(
            'block_geoid',
            readAtYear('block_geoid')
          );
          const survivingTractC = normalizeBlockOrTractDep(
            'tract_geoid',
            readAtYear('tract_geoid')
          );
          const survivingSubEntriesC: Array<{ field: string; value: string | number }> = [];
          for (const f of US_FLAG_CHECK_SUBSTATE_FIELDS) {
            const v = readAtYear(f);
            if (
              (typeof v === 'number' || typeof v === 'string') &&
              !isUsGeoFieldSentinelOrBlank(f, v)
            ) {
              survivingSubEntriesC.push({ field: f, value: v });
            }
          }
          const countyFlagConstraints = {
            countyFips: nextCompleteCounty,
            ...((typeof survivingPlaceC === 'string' || typeof survivingPlaceC === 'number') &&
            !isUsGeoFieldSentinelOrBlank('place_fips', survivingPlaceC)
              ? { placeFips: survivingPlaceC }
              : {}),
            ...(survivingBlockC ? { blockGeoid: survivingBlockC } : {}),
            ...(survivingTractC ? { tractGeoid: survivingTractC } : {}),
            entries: survivingSubEntriesC,
          };
          for (const dependent of dependents) {
            if (!isUsGeoFlag(dependent)) {
              continue;
            }
            const flagVal = coerceGeoBoolean(readAtYear(dependent));
            if (flagVal === undefined) {
              continue;
            }
            if (
              !isUsFlagCompatibleWithConstraints(
                dependent,
                flagVal,
                countyStateFips,
                countyFlagConstraints
              )
            ) {
              clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
            }
          }
        } else if (
          isBlankGeoParent(value, variableName) &&
          (UK_COMPATIBLE_PARENT_FIELDS.has(variableName) ||
            US_STATE_ALIAS_VARIABLES.includes(variableName) ||
            variableName === 'county_fips' ||
            variableName === 'county' ||
            variableName === 'county_str')
        ) {
          // Setting/initializing a parent geography field to null/UNKNOWN/blank preserves finer geography.
        } else {
          const shouldClear = !isCountyEdit
            ? true
            : prevCompleteCounty !== undefined &&
              nextCompleteCounty !== undefined &&
              prevCompleteCounty !== nextCompleteCounty;
          if (shouldClear) {
            const isZeroStateFipsReplace =
              variableName === 'state_fips' && isZeroStateFipsValue(value);
            const survivingMilZipVal = isZeroStateFipsReplace ? readAtYear('zip_code') : undefined;
            const survivingMilZipState = isZeroStateFipsReplace
              ? inferUsMilitaryStateFromZip(survivingMilZipVal)
              : undefined;
            const survivingMilZipPrefix = (() => {
              if (!survivingMilZipState) {
                return undefined;
              }
              const t = String(survivingMilZipVal ?? '').trim();
              const five = /^\d{5}-\d{4}$/.test(t)
                ? t.slice(0, 5)
                : /^\d{1,5}$/.test(t)
                  ? t.padStart(5, '0')
                  : undefined;
              return five ? five.slice(0, 3) : undefined;
            })();
            const survivingMilZip3Val = isZeroStateFipsReplace
              ? readAtYear('three_digit_zip_code')
              : undefined;
            const survivingMilZip3State = isZeroStateFipsReplace
              ? inferUsMilitaryStateFromZip3(survivingMilZip3Val)
              : undefined;
            const survivingMilZip3Padded = survivingMilZip3State
              ? String(survivingMilZip3Val ?? '')
                  .trim()
                  .padStart(3, '0')
              : undefined;
            const targetMilState = survivingMilZipState ?? survivingMilZip3State;
            for (const dependent of dependents) {
              if (isZeroStateFipsReplace) {
                const depValMil = readAtYear(dependent);
                if (dependent === 'zip_code' && survivingMilZipState !== undefined) {
                  continue;
                }
                if (
                  dependent === 'three_digit_zip_code' &&
                  survivingMilZip3State !== undefined &&
                  (!survivingMilZipState ||
                    (survivingMilZip3State === survivingMilZipState &&
                      (!survivingMilZipPrefix || survivingMilZip3Padded === survivingMilZipPrefix)))
                ) {
                  continue;
                }
                if (US_STATE_ALIAS_VARIABLES.includes(dependent)) {
                  const normDepState = normalizeUsStateValue(depValMil, dependent);
                  if (
                    normDepState &&
                    (normDepState === 'AA' || normDepState === 'AE' || normDepState === 'AP') &&
                    (!targetMilState || normDepState === targetMilState)
                  ) {
                    continue;
                  }
                }
              }
              if (isCountyEdit && nextCompleteCounty !== undefined) {
                const depVal = readAtYear(dependent);
                if (
                  dependent === 'county_fips' &&
                  depVal !== undefined &&
                  depVal !== null &&
                  !isUsGeoFieldSentinelOrBlank(dependent, depVal)
                ) {
                  const depCf = normalizeStateQualifiedCountyFips(
                    depVal,
                    existingUsStateFipsAtYear ?? nextCompleteCounty.slice(0, 2)
                  );
                  if (
                    isCtPlanningRegionFips(depCf) &&
                    areUsCountyCodesCompatible(depCf, nextCompleteCounty)
                  ) {
                    continue;
                  }
                }
                if (
                  (dependent === 'county' || dependent === 'county_str') &&
                  isCtPlanningRegionFips(nextCompleteCounty) &&
                  depVal !== undefined &&
                  depVal !== null &&
                  !isUsGeoFieldSentinelOrBlank(dependent, depVal) &&
                  areUsCountyCodesCompatible(namedCountyToFips(depVal), nextCompleteCounty)
                ) {
                  continue;
                }
              }
              clearVariableAtYear(groupData, dependent, normalizedYear, defaultScalarYear);
            }
            if (isCountyEdit && nextCompleteCounty !== undefined) {
              const survivingCountyE = namedCountyToFips(readAtYear('county'));
              const survivingCountyStrE = namedCountyToFips(readAtYear('county_str'));
              if (
                survivingCountyE &&
                survivingCountyStrE &&
                !areUsCountyCodesCompatible(survivingCountyE, survivingCountyStrE)
              ) {
                clearVariableAtYear(groupData, 'county_str', normalizedYear, defaultScalarYear);
              }
            }
          }
        }
      }
    }

    let nextHousehold = this.withHouseholdData(nextData, nextLastCompleteCounty);
    // Clear an orphaned state_fips=0 (Armed Forces sentinel) when replacing or clearing
    // the military postal ZIP/state context leaves no military context at this year.
    if (entityKey === 'households' && variableName !== 'state_fips') {
      const sfAtYear = nextHousehold.getGroupVariableAtYear(
        'households',
        groupKey,
        'state_fips',
        normalizedYear
      );
      if (
        isZeroStateFipsValue(sfAtYear) &&
        !nextHousehold.hasUsMilitaryPostalContextAtYear(normalizedYear, groupKey)
      ) {
        clearVariableAtYear(groupData, 'state_fips', normalizedYear, defaultScalarYear);
        nextHousehold = this.withHouseholdData(nextData, nextLastCompleteCounty);
      }
    }
    const isBlankUsParentValue =
      value === undefined ||
      value === null ||
      (typeof value === 'string' && (!value.trim() || value.trim().toUpperCase() === 'UNKNOWN'));
    const isParentGeoChange =
      entityKey === 'households' &&
      previousValue !== value &&
      !isBlankUsParentValue &&
      !existingEquivalentUsState &&
      !existingEquivalentUkParent;
    const dependentsForDrafts = isParentGeoChange
      ? DEPENDENT_GEOGRAPHY_VARIABLES[variableName]
      : undefined;
    const groupDraftPrefix = `${groupKey}:`;
    const draftsToPromote: Array<{ draftKey: string; field: string; value: string }> = [];
    for (const draftKey of Object.keys(this.invalidGeoDraftsValue)) {
      const draftVar = draftKey.startsWith(groupDraftPrefix)
        ? draftKey.slice(groupDraftPrefix.length)
        : draftKey.startsWith(':')
          ? draftKey.slice(1)
          : undefined;
      const currentDepVal =
        draftVar !== undefined
          ? nextHousehold.getGroupVariableAtYear(entityKey, groupKey, draftVar, normalizedYear)
          : undefined;
      const isBlankDepVal =
        currentDepVal === undefined || currentDepVal === null || currentDepVal === '';
      if (
        draftVar !== undefined &&
        (draftVar === variableName || (dependentsForDrafts?.includes(draftVar) && isBlankDepVal))
      ) {
        if (draftVar !== variableName && draftVar === 'county_fips') {
          const resolvedCountyDraft = nextHousehold.resolveUsCountyFipsAtYear(
            this.invalidGeoDraftsValue[draftKey],
            normalizedYear,
            groupKey
          );
          if (resolvedCountyDraft) {
            const promotedStateFips = readUsStateFipsAtYear(
              groupData,
              normalizedYear,
              defaultScalarYear
            );
            const promotedCountyValue =
              normalizeStateQualifiedCountyFips(resolvedCountyDraft, promotedStateFips) ??
              resolvedCountyDraft;
            draftsToPromote.push({
              draftKey,
              field: 'county_fips',
              value: promotedCountyValue,
            });
            continue;
          }
        }
        nextHousehold = nextHousehold.withInvalidGeoDraft(draftKey, null);
      }
    }
    for (const promo of draftsToPromote) {
      nextHousehold = nextHousehold
        .withInvalidGeoDraft(promo.draftKey, null)
        .setGroupVariableAtYear(entityKey, groupKey, promo.field, normalizedYear, promo.value);
    }
    if (
      entityKey === 'households' &&
      (variableName === 'county_fips' ||
        (US_STATE_ALIAS_VARIABLES.includes(variableName) &&
          !existingEquivalentUsState &&
          previousValue !== value)) &&
      !isBlankUsParentValue &&
      groupKey in this.invalidSpmCountyDraftsValue
    ) {
      nextHousehold = nextHousehold.withInvalidSpmCountyDraft(groupKey, null);
    }
    return nextHousehold;
  }

  hasUsMilitaryPostalContextAtYear(year: string, groupKey?: string): boolean {
    const hhGroups = this.householdData.households;
    const targetKey = groupKey ?? (hhGroups ? Object.keys(hhGroups)[0] : undefined);
    const groupData = targetKey ? hhGroups?.[targetKey] : undefined;
    if (!groupData) {
      return false;
    }
    const defaultScalarYear = this.yearValue !== null ? String(this.yearValue) : undefined;
    const readField = (field: string): unknown => {
      const raw = groupData[field];
      return isYearValueMap(raw)
        ? raw[year]
        : defaultScalarYear === undefined || defaultScalarYear === year
          ? raw
          : undefined;
    };
    for (const stateVar of US_STATE_ALIAS_VARIABLES) {
      const norm = normalizeUsStateValue(readField(stateVar), stateVar);
      if (norm === 'AA' || norm === 'AE' || norm === 'AP') {
        return true;
      }
    }
    return (
      inferUsMilitaryStateFromZip(readField('zip_code')) !== undefined ||
      inferUsMilitaryStateFromZip3(readField('three_digit_zip_code')) !== undefined
    );
  }

  resolveUsCountyFipsAtYear(
    rawCounty: string,
    year: string,
    groupKey?: string
  ): string | undefined {
    const trimmed = rawCounty.trim();
    const direct = normalizeValidUsCountyFips(trimmed);
    if (direct) {
      return direct;
    }
    if (!/^\d{1,3}$/.test(trimmed) || Number(trimmed) <= 0) {
      return undefined;
    }
    const hhGroups = this.householdData.households;
    const targetKey = groupKey ?? (hhGroups ? Object.keys(hhGroups)[0] : undefined);
    const groupData = targetKey ? hhGroups?.[targetKey] : undefined;
    if (!groupData) {
      return undefined;
    }
    const defaultScalarYear = this.yearValue !== null ? String(this.yearValue) : undefined;
    const resolved = readUsShortCountyWithSiblings(trimmed, groupData, year, defaultScalarYear);
    if (!resolved) {
      return undefined;
    }
    return this.spmValue?.geography_kind === 'county' ? resolved : trimmed;
  }

  setEntityVariableAtYear(
    entityName: string,
    entityKey: string,
    variableName: string,
    year: string,
    value: HouseholdScalar
  ): Household {
    if (entityName === 'people') {
      return this.setPersonVariableAtYear(entityKey, variableName, year, value);
    }

    return this.setGroupVariableAtYear(entityName, entityKey, variableName, year, value);
  }

  addEntityVariableIfMissingAtYear(
    entityName: string,
    entityKey: string,
    variableName: string,
    year: string,
    value: HouseholdScalar
  ): Household {
    if (entityName === 'people') {
      if (this.getEntityVariableAtYear(entityName, entityKey, variableName, year) !== undefined) {
        return this;
      }
      if (this.hasEntityInstance(entityName, entityKey)) {
        return this.setPersonVariableAtYear(entityKey, variableName, year, value);
      }

      const nextData = cloneAppHouseholdInputData(this.appInputData);
      nextData.people[entityKey] = {};
      return this.withHouseholdData(nextData).setPersonVariableAtYear(
        entityKey,
        variableName,
        year,
        value
      );
    }

    const entityGroupKey = normalizeConfiguredGroupKeyOrThrow(this.countryId, entityName);
    if (this.getGroupVariableAtYear(entityGroupKey, entityKey, variableName, year) !== undefined) {
      return this;
    }

    if (!this.hasEntityInstance(entityGroupKey, entityKey)) {
      const nextData = cloneAppHouseholdInputData(this.appInputData);
      ensureGroupCollection(nextData, entityGroupKey)[entityKey] = { members: [] };
      return this.withHouseholdData(nextData).setGroupVariableAtYear(
        entityGroupKey,
        entityKey,
        variableName,
        year,
        value
      );
    }

    return this.setGroupVariableAtYear(entityGroupKey, entityKey, variableName, year, value);
  }

  removeEntityVariable(entityName: string, entityKey: string, variableName: string): Household {
    const nextData = cloneAppHouseholdInputData(this.appInputData);

    if (entityName === 'people') {
      removeVariableFromEntityData(nextData.people[entityKey], variableName);
      let nextPersonHousehold = this.withHouseholdData(nextData);
      const personDraftKey = `${entityKey}:${variableName}`;
      if (personDraftKey in this.invalidGeoDraftsValue) {
        nextPersonHousehold = nextPersonHousehold.withInvalidGeoDraft(personDraftKey, null);
      }
      return nextPersonHousehold;
    }

    const entityGroupKey = normalizeConfiguredGroupKeyOrThrow(this.countryId, entityName);
    const groups = getGroupCollectionFromData(nextData, entityGroupKey);
    removeVariableFromEntityData(groups?.[entityKey], variableName);

    const clearOrphanedZeroStateFips = (h: Household): Household => {
      if (entityGroupKey !== 'households' || variableName === 'state_fips') {
        return h;
      }
      const isZeroSf = (v: unknown): boolean =>
        v === 0 || (typeof v === 'string' && /^\s*0+\s*$/.test(v));
      const hhDataCopy = cloneAppHouseholdInputData(h.appInputData);
      const grp = hhDataCopy.households?.[entityKey];
      const sfRaw = grp?.state_fips;
      if (!grp || sfRaw === undefined) {
        return h;
      }
      const defaultScalarYear = this.yearValue !== null ? String(this.yearValue) : undefined;
      let mutated = false;
      if (isYearValueMap(sfRaw)) {
        for (const yr of Object.keys(sfRaw)) {
          if (isZeroSf(sfRaw[yr]) && !h.hasUsMilitaryPostalContextAtYear(yr, entityKey)) {
            clearVariableAtYear(grp, 'state_fips', yr, defaultScalarYear);
            mutated = true;
          }
        }
      } else if (
        isZeroSf(sfRaw) &&
        !h.hasUsMilitaryPostalContextAtYear(defaultScalarYear ?? '', entityKey)
      ) {
        delete grp.state_fips;
        mutated = true;
      }
      return mutated ? h.withHouseholdData(hhDataCopy) : h;
    };

    if (
      entityGroupKey === 'households' &&
      (variableName === 'county_fips' ||
        variableName === 'state_name' ||
        variableName === 'state_code' ||
        variableName === 'state_code_str' ||
        variableName === 'state_fips')
    ) {
      const defaultScalarYear = this.yearValue !== null ? String(this.yearValue) : undefined;
      const beforeGroup = this.householdData.households?.[entityKey];
      const afterGroup = nextData.households?.[entityKey];
      const isRedundantUsStateRemoval =
        variableName !== 'county_fips' &&
        beforeGroup !== undefined &&
        afterGroup !== undefined &&
        readUsStateFipsAtYear(beforeGroup, defaultScalarYear, defaultScalarYear) !== undefined &&
        readUsStateFipsAtYear(beforeGroup, defaultScalarYear, defaultScalarYear) ===
          readUsStateFipsAtYear(afterGroup, defaultScalarYear, defaultScalarYear);
      const nextLastCompleteCounty: Record<string, string> = { ...this.lastCompleteCountyValue };
      if (!isRedundantUsStateRemoval) {
        const prefix = `${entityKey}:`;
        for (const key of Object.keys(nextLastCompleteCounty)) {
          if (key.startsWith(prefix)) {
            delete nextLastCompleteCounty[key];
          }
        }
      }
      let nextHousehold = this.withHouseholdData(nextData, nextLastCompleteCounty);
      for (const draftKey of [`${entityKey}:${variableName}`, `:${variableName}`]) {
        if (draftKey in this.invalidGeoDraftsValue) {
          nextHousehold = nextHousehold.withInvalidGeoDraft(draftKey, null);
        }
      }
      if (!isRedundantUsStateRemoval && entityKey in this.invalidSpmCountyDraftsValue) {
        nextHousehold = nextHousehold.withInvalidSpmCountyDraft(entityKey, null);
      }
      return clearOrphanedZeroStateFips(nextHousehold);
    }

    let fallbackHousehold = this.withHouseholdData(nextData);
    for (const draftKey of [`${entityKey}:${variableName}`, `:${variableName}`]) {
      if (draftKey in this.invalidGeoDraftsValue) {
        fallbackHousehold = fallbackHousehold.withInvalidGeoDraft(draftKey, null);
      }
    }
    return clearOrphanedZeroStateFips(fallbackHousehold);
  }

  ensureGroupInstance(entityName: string): { household: Household; groupKey: string } {
    const entityKey = normalizeConfiguredGroupKeyOrThrow(this.countryId, entityName);
    const existingName = getPreferredGroupNameFromData(this.appInputData, entityKey);
    if (existingName) {
      return { household: this, groupKey: existingName };
    }

    const groupDefinition = getGroupDefinitionByAppKey(entityKey);
    if (!groupDefinition) {
      throw new Error(`Unsupported household entity group "${entityName}"`);
    }

    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const groupCollection = ensureGroupCollection(nextData, entityKey);
    let nextIndex = 0;
    let nextName = buildGeneratedGroupName(groupDefinition.generatedKeyPrefix, nextIndex);

    while (nextName in groupCollection) {
      nextIndex += 1;
      nextName = buildGeneratedGroupName(groupDefinition.generatedKeyPrefix, nextIndex);
    }

    groupCollection[nextName] = {
      members: Object.keys(nextData.people).sort((left, right) => left.localeCompare(right)),
    };

    return { household: this.withHouseholdData(nextData), groupKey: nextName };
  }

  toAppInput(): AppHouseholdInputEnvelope {
    return {
      id: this.id,
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      label: this.label,
      year: this.year,
      householdData: this.householdData,
    };
  }

  toV1CreationPayload(): V1HouseholdCreateEnvelope {
    return buildV1CreateEnvelopeFromAppInput({
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      householdData: this.appInputData,
      label: this.label,
      year: this.year ?? inferYearFromData(this.appInputData),
    });
  }

  toPythonPackage(): PythonPackageHouseholdData {
    return buildPythonPackageHouseholdDataFromAppInput({
      countryId: this.countryId,
      householdData: this.appInputData,
      year: this.year ?? inferYearFromData(this.appInputData),
    });
  }

  toJSON(): HouseholdModelData {
    return {
      id: this.id,
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      label: this.label,
      year: this.year,
      householdData: cloneValue(this.appInputData),
    };
  }

  isEqual(other: Household): boolean {
    return deepEqual(this.toJSON(), other.toJSON());
  }

  private withHouseholdData(
    appInputData: AppHouseholdInputData,
    lastCompleteCounty: Readonly<Record<string, string>> = this.lastCompleteCountyValue
  ): Household {
    return new Household({
      id: this.id,
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      label: this.label,
      year: this.year,
      appInputData,
      lastCompleteCounty,
      invalidSpmCountyDrafts: this.invalidSpmCountyDraftsValue,
      invalidGeoDrafts: this.invalidGeoDraftsValue,
    });
  }

  private applyCountryDefaults(
    householdData: AppHouseholdInputData,
    personKey: string,
    personType: 'adult' | 'child'
  ): AppHouseholdInputData {
    getHouseholdCountryStrategy(this.countryId).applyPersonDefaults(
      householdData,
      personKey,
      personType
    );

    return householdData;
  }
}
