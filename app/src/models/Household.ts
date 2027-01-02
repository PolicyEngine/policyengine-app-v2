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
  flattenForYear,
  inferYearFromData,
  isYearValueMap,
  normalizeCountryId,
  wrapForYear,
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
  year: string
): HouseholdScalar | undefined {
  if (!isYearValueMap(value)) {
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

function setYearValue(
  target: Record<string, HouseholdFieldValue | string[]>,
  variableName: string,
  year: string,
  value: HouseholdScalar
): void {
  const existing = target[variableName];
  target[variableName] = {
    ...(isYearValueMap(existing) ? existing : {}),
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

/**
 * A value as it is sent for the year: a year's own value, or a value without a year, which is sent
 * for the household's default year (see buildV1FieldValueFromAppInput).
 */
function getYearValueAsSent(
  value: HouseholdFieldValue | string[] | undefined,
  year: string,
  defaultYear: number | null
): HouseholdScalar | undefined {
  if (value === undefined || Array.isArray(value)) {
    return undefined;
  }

  if (isYearValueMap(value)) {
    return value[year];
  }

  return defaultYear === null || String(defaultYear) === year ? value : undefined;
}

/** Removes a year's value, or a value without a year; the variable goes when no value is left. */
function removeYearValue(
  entityData: Record<string, HouseholdFieldValue | string[]> | undefined,
  variableName: string,
  year: string
): void {
  const existing = entityData?.[variableName];
  if (entityData && isYearValueMap(existing)) {
    const { [year]: _removed, ...otherYears } = existing;
    if (Object.keys(otherYears).length > 0) {
      entityData[variableName] = otherYears;
      return;
    }
  }

  removeVariableFromEntityData(entityData, variableName);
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

  private constructor(args: {
    id: string;
    countryId: CountryId;
    label?: string | null;
    year?: number | null;
    appInputData: AppHouseholdInputData;
    spm?: SPMSelection;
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
  }

  get spm(): SPMSelection | undefined {
    return this.spmValue ? cloneValue(this.spmValue) : undefined;
  }

  withSPM(spm: SPMSelection | undefined): Household {
    return Household.fromAppInput({ ...this.toJSON(), spm });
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
    return getYearValue(this.appInputData.people[personName]?.[variableName], year);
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
    return getYearValue(groups?.[groupKey]?.[variableName], year);
  }

  /** The group's value as it is sent for the year, held by year or without one. */
  getGroupVariableAsSent(
    entityName: string,
    groupKey: string,
    variableName: string,
    year: string
  ): HouseholdScalar | undefined {
    const groups = getGroupCollectionFromData(this.appInputData, entityName);
    return getYearValueAsSent(
      groups?.[groupKey]?.[variableName],
      year,
      this.year ?? inferYearFromData(this.appInputData)
    );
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

    setYearValue(person, variableName, normalizeYear(year), value);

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

    const group = groups[groupKey];
    const existing = group[variableName];
    const isStateOrRegion =
      (this.countryId === 'us' && variableName === 'state_name') ||
      (this.countryId === 'uk' && variableName === 'region');
    if (entityKey === 'households' && isStateOrRegion && typeof existing === 'string') {
      const defaultYear = this.year ?? inferYearFromData(this.appInputData);
      // Dating a plain place must not add a second input year and prevent copying.
      if (
        defaultYear !== null &&
        String(defaultYear) !== year &&
        Object.values(this.appInputData).some((collection) =>
          Object.values<AppHouseholdInputPerson | AppHouseholdInputGroup>(collection ?? {}).some(
            (entity) => Object.values(entity).some((v) => isYearValueMap(v) && defaultYear in v)
          )
        )
      ) {
        group[variableName] = { [defaultYear]: existing };
      }
    }
    setYearValue(group, variableName, normalizeYear(year), value);

    return this.withHouseholdData(nextData);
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
      return this.withHouseholdData(nextData);
    }

    const entityGroupKey = normalizeConfiguredGroupKeyOrThrow(this.countryId, entityName);
    const groups = getGroupCollectionFromData(nextData, entityGroupKey);
    removeVariableFromEntityData(groups?.[entityKey], variableName);

    return this.withHouseholdData(nextData);
  }

  /** Removes the variables' values for one year, as sent; their values for other years stay. */
  removeGroupVariablesAtYear(
    entityName: string,
    groupKey: string,
    variableNames: readonly string[],
    year: string
  ): Household {
    const heldNames = variableNames.filter(
      (name) => this.getGroupVariableAsSent(entityName, groupKey, name, year) !== undefined
    );
    if (heldNames.length === 0) {
      return this;
    }

    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const group = getGroupCollectionFromData(nextData, entityName)?.[groupKey];
    for (const name of heldNames) {
      removeYearValue(group, name, year);
    }

    return this.withHouseholdData(nextData);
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

  toV1CreationPayload({ geographyIdsAsHeld = false } = {}): V1HouseholdCreateEnvelope {
    return buildV1CreateEnvelopeFromAppInput({
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      householdData: this.appInputData,
      label: this.label,
      year: this.year ?? inferYearFromData(this.appInputData),
      geographyIdsAsHeld,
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

  /**
   * The household with a value in the year for every input: an input without one takes the value
   * it holds in every year, or its latest. For reading a household whose inputs Build didn't set,
   * never for saving or calculating it.
   */
  withEveryInputInYear(year: string): Household {
    const nextData = cloneAppHouseholdInputData(this.appInputData);
    const setInputsInYear = (
      entity: AppHouseholdInputPerson | AppHouseholdInputGroup,
      metaKeys: Set<string>
    ) => {
      for (const [variableName, value] of Object.entries(entity)) {
        if (!metaKeys.has(variableName) && value !== undefined && !Array.isArray(value)) {
          entity[variableName] = wrapForYear(flattenForYear(value, Number(year)), Number(year));
        }
      }
    };

    const { people, ...groupCollections } = nextData;
    Object.values(people).forEach((person) => setInputsInYear(person, PERSON_META_KEYS));
    Object.values(groupCollections)
      .flatMap((groups) => Object.values(groups ?? {}))
      .forEach((group) => setInputsInYear(group, GROUP_META_KEYS));
    return this.withHouseholdData(nextData);
  }

  private withHouseholdData(appInputData: AppHouseholdInputData): Household {
    return new Household({
      id: this.id,
      countryId: this.countryId,
      ...(this.spm ? { spm: this.spm } : {}),
      label: this.label,
      year: this.year,
      appInputData,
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
