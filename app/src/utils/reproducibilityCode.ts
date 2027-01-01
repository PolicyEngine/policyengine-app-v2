import type { PolicyEngineBundle } from '@/api/societyWideCalculation';
import type { Household } from '@/models/Household';
import type { HouseholdScalar } from '@/models/household/appTypes';
import {
  addVariationAxesToPythonPackageHouseholdData,
  cleanPythonPackageHouseholdNullValuesForYear,
  getPythonPackageVariationPersonKey,
} from '@/models/household/pythonPackageCodec';
import type {
  PythonPackageHouseholdData,
  PythonPackageHouseholdSituation,
  PythonPackageHouseholdVariationAxis,
} from '@/models/household/pythonPackageTypes';
import type { SPMProvenance, SPMSelection } from '@/types/spm';
import { releaseText } from '@/utils/executionBundle';

function releaseComment(bundle?: PolicyEngineBundle, economy = false): string[] {
  const release = releaseText(bundle, { usesDataset: economy }).replace(/[\r\n]+/g, ' ');
  if (!release) {
    return [];
  }
  return [
    `# Recorded release: ${release}`,
    ...(economy ? ['# The dataset is selected by name. Its revision is not pinned.'] : []),
  ];
}

export interface HouseholdReproduction {
  policyengineBundle?: PolicyEngineBundle;
  role: 'baseline' | 'reform';
  household: Household | null;
  /** The side's policy values; null until they are read. */
  policy: ReformDict | null;
  /** The side's dynamic values; left out, the side has none. */
  dynamic?: ReformDict;
  spmConfig?: SPMSelection;
  spmProvenance?: SPMProvenance;
  policyengineVersion?: string | null;
  modelVersion?: string | null;
  /** The names of the household's people in the order its calculation took them. */
  personOrder?: readonly string[];
}

// These distributions own the calculation runtime and canonical SPM formulas.
// Country releases can allow a range of core versions, so pin the returned receipt.
const SPM_RUNTIME_PACKAGES = ['policyengine-core', 'spm-calculator'] as const;

/**
 * Utility function to sanitize a string and ensure that it's valid Python;
 * currently converts JS 'null', 'true', 'false', '"Infinity"', and '"-Infinity"' to Python
 */
export function sanitizeStringToPython(str: string, convertInfinity: boolean = true): string {
  return str.replace(/"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b/g, (token, offset) => {
    if (token.startsWith('"')) {
      // The API serializes unbounded policy values as strings. Object keys and
      // all other strings must retain their original spelling.
      const isKey = /^\s*:/.test(str.slice(offset + token.length));
      if (convertInfinity && !isKey && token === '"Infinity"') {
        return 'np.inf';
      }
      if (convertInfinity && !isKey && token === '"-Infinity"') {
        return '-np.inf';
      }
      return token;
    }
    return token === 'true' ? 'True' : token === 'false' ? 'False' : 'None';
  });
}

function serializePolicyData(data: Record<string, any>): string {
  return JSON.stringify(
    data,
    (_key, value) => (typeof value === 'number' && !Number.isFinite(value) ? String(value) : value),
    2
  );
}

/**
 * The first .py release with each part of `calculate_household` that the
 * household code uses, read from .py's release tags: the function itself
 * (US and UK, with `reform`), its `axes`, the US `spm` settings, and US
 * lists of groups.
 */
const CALCULATE_HOUSEHOLD_RELEASES: Record<
  'FUNCTION' | 'AXES' | 'US_SPM' | 'US_GROUP_LISTS',
  readonly [number, number, number]
> = {
  FUNCTION: [4, 1, 0],
  AXES: [4, 19, 0],
  US_SPM: [6, 0, 0],
  US_GROUP_LISTS: [6, 16, 2],
};

/** A kind of group: its argument to `calculate_household`, its name in a reason, and whether it takes a list. */
interface CalculateHouseholdGroupKind {
  argument: string;
  name: string;
  takesList: boolean;
}

/**
 * Each country's kinds of group, by their key in a stored household, in the
 * order the call passes them. The US household, and the UK benefit unit and
 * household, take one mapping at every release: one group holding everyone.
 */
const CALCULATE_HOUSEHOLD_GROUP_KINDS: Readonly<
  Record<string, Readonly<Record<string, CalculateHouseholdGroupKind>>>
> = {
  us: {
    marital_units: { argument: 'marital_unit', name: 'marital unit', takesList: true },
    families: { argument: 'family', name: 'family', takesList: true },
    spm_units: { argument: 'spm_unit', name: 'SPM unit', takesList: true },
    tax_units: { argument: 'tax_unit', name: 'tax unit', takesList: true },
    households: { argument: 'household', name: 'household', takesList: false },
  },
  uk: {
    benunits: { argument: 'benunit', name: 'benefit unit', takesList: false },
    households: { argument: 'household', name: 'household', takesList: false },
  },
};

export const HOUSEHOLD_REPRODUCTION_REASONS = {
  NO_VERSION:
    "This simulation records no policyengine.py version that can be read, so its code can't tell which household calculation to call. Exact reproduction is unavailable.",
  NO_FUNCTION: (version: string) =>
    `This simulation ran on policyengine.py ${version}, which has no household calculation (calculate_household). Exact reproduction is unavailable.`,
  NO_AXES: (version: string) =>
    `This simulation ran on policyengine.py ${version}, whose household calculation can't vary earnings. Turn off "Include earning variation" to see its code.`,
  NO_SPM: (version: string) =>
    `This simulation ran on policyengine.py ${version}, whose household calculation takes no SPM settings. Exact reproduction is unavailable.`,
  NO_PEOPLE: 'This household has no people, so there is nothing to calculate.',
  OTHER_PERIOD: (year: number) =>
    `This household holds inputs for periods other than ${year}, and policyengine.py's household calculation takes inputs for the calculated year only. Exact reproduction is unavailable.`,
  ONE_GROUP: (groupName: string) =>
    `This household's people aren't all in one ${groupName}, and policyengine.py's household calculation takes one ${groupName} holding everyone. Exact reproduction is unavailable.`,
  ONE_GROUP_ON_RELEASE: (groupName: string, version: string) =>
    `This household's people aren't all in one ${groupName}, and policyengine.py ${version}, which this simulation ran on, takes one ${groupName} holding everyone. Exact reproduction is unavailable.`,
  GROUP_MEMBERSHIP: (groupName: string) =>
    `Someone in this household is in no ${groupName}, or in more than one, and policyengine.py's household calculation needs each person in exactly one. Exact reproduction is unavailable.`,
  UNKNOWN_MEMBER: (groupName: string) =>
    `A ${groupName} of this household names someone who isn't among its people. Exact reproduction is unavailable.`,
  UNKNOWN_GROUP: (groupKey: string) =>
    `This household has groups (${groupKey}) that policyengine.py's household calculation for this country doesn't take. Exact reproduction is unavailable.`,
  UNKNOWN_COUNTRY:
    'policyengine.py has no household calculation for this country. Exact reproduction is unavailable.',
} as const;

/** One person of a `calculate_household` call: their name in the stored household, and their inputs for the year. */
export interface HouseholdCalculationPerson {
  name: string;
  inputs: Record<string, HouseholdScalar>;
}

/** One group of a list: its name in the stored household, its people (indexes into `people`) and its inputs. */
export interface HouseholdCalculationGroup {
  name: string;
  members: number[];
  inputs: Record<string, HouseholdScalar>;
}

/**
 * One group argument of a `calculate_household` call (`marital_unit`,
 * `household`, `benunit`...): one mapping of inputs, for one group holding
 * everyone, or a list of groups.
 */
export type HouseholdCalculationGroupArgument =
  | { argument: string; form: 'mapping'; inputs: Record<string, HouseholdScalar> }
  | { argument: string; form: 'list'; groups: HouseholdCalculationGroup[] };

/** The household's arguments to .py's `calculate_household`, besides `year`, `reform` and `spm`. */
export interface HouseholdCalculationArguments {
  people: HouseholdCalculationPerson[];
  groups: HouseholdCalculationGroupArgument[];
  axes?: PythonPackageHouseholdVariationAxis[][];
}

type HouseholdCalculationPlan =
  | { arguments: HouseholdCalculationArguments; reason: null }
  | { arguments: null; reason: string };

const unavailable = (reason: string): HouseholdCalculationPlan => ({ arguments: null, reason });

/**
 * Inputs the simulation service removes from a household before it
 * calculates (its `DEPRECATED_VARIABLES`): the country models no longer
 * have them, and `calculate_household` refuses names its model lacks.
 */
const INPUTS_THE_SERVICE_REMOVES = new Set([
  'medical_out_of_pocket_expenses',
  'uc_has_limited_capability_for_work',
]);

/**
 * An entity's inputs for the year: each variable's value in it, with the
 * values left out that are none and the inputs the simulation service
 * removes. Null when the entity holds a value for another period, which
 * `calculate_household` can't take.
 */
function inputsForYear(
  entity: Readonly<Record<string, unknown>>,
  year: number
): Record<string, HouseholdScalar> | null {
  const inputs: Record<string, HouseholdScalar> = {};
  for (const [variable, values] of Object.entries(entity)) {
    if (
      variable === 'members' ||
      values === undefined ||
      INPUTS_THE_SERVICE_REMOVES.has(variable)
    ) {
      continue;
    }
    if (values === null || typeof values !== 'object' || Array.isArray(values)) {
      return null;
    }
    for (const [period, value] of Object.entries(values as Record<string, HouseholdScalar>)) {
      if (value === null) {
        continue;
      }
      if (period !== String(year)) {
        return null;
      }
      inputs[variable] = value;
    }
  }
  return inputs;
}

/**
 * A stored household situation as the arguments of .py's
 * `calculate_household` at the run's release, calculating what the
 * simulation service calculates: `people` in the situation's order (the
 * order the calculation took them in, `buildHouseholdSituation`), each with
 * their inputs for the year, without values that are none or inputs the
 * service removes; groups no one belongs to left out; each kind of group as one
 * mapping of inputs when one group holds everyone (left out when it sets
 * nothing, which is the same to .py), else as a list of groups, each naming
 * its `members` by their index into `people`; and the situation's `axes`.
 * Or the reason the release can't take the household: no readable .py
 * version, a release before the function or before its `axes`, a value for
 * another period, or groups the release's function can't take (on a kind
 * that takes one mapping, or a US kind before 6.16.2, people split into
 * several groups or left out; on one that takes a list, a person in no
 * group or in two).
 */
export function householdCalculationArguments({
  countryId,
  situation,
  year,
  policyengineVersion,
}: {
  countryId: string;
  situation: PythonPackageHouseholdSituation;
  year: number;
  policyengineVersion: string | null | undefined;
}): HouseholdCalculationPlan {
  const release = policyengineVersion ? versionNumbers(policyengineVersion) : null;
  if (!policyengineVersion || !release) {
    return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.NO_VERSION);
  }
  if (versionBefore(release, CALCULATE_HOUSEHOLD_RELEASES.FUNCTION)) {
    return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.NO_FUNCTION(policyengineVersion));
  }
  const kinds = CALCULATE_HOUSEHOLD_GROUP_KINDS[countryId];
  if (!kinds) {
    return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.UNKNOWN_COUNTRY);
  }
  if (situation.axes && versionBefore(release, CALCULATE_HOUSEHOLD_RELEASES.AXES)) {
    return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.NO_AXES(policyengineVersion));
  }
  const personNames = Object.keys(situation.people);
  if (!personNames.length) {
    return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.NO_PEOPLE);
  }
  const people: HouseholdCalculationPerson[] = [];
  for (const name of personNames) {
    const inputs = inputsForYear(situation.people[name], year);
    if (!inputs) {
      return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.OTHER_PERIOD(year));
    }
    people.push({ name, inputs });
  }
  const otherKind = Object.keys(situation).find(
    (key) => key !== 'people' && key !== 'axes' && !(key in kinds)
  );
  if (otherKind) {
    return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.UNKNOWN_GROUP(otherKind));
  }
  const groups: HouseholdCalculationGroupArgument[] = [];
  for (const [key, kind] of Object.entries(kinds)) {
    const stored = Object.entries(situation[key as keyof PythonPackageHouseholdData] ?? {}) as [
      string,
      Record<string, unknown>,
    ][];
    if (!stored.length) {
      continue;
    }
    const kindGroups: HouseholdCalculationGroup[] = [];
    for (const [name, group] of stored) {
      const memberNames = Array.isArray(group.members) ? (group.members as string[]) : [];
      // A group no one belongs to changes no one's result, and .py refuses it.
      if (!memberNames.length) {
        continue;
      }
      const members = memberNames.map((member) => personNames.indexOf(member));
      if (members.includes(-1)) {
        return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.UNKNOWN_MEMBER(kind.name));
      }
      const inputs = inputsForYear(group, year);
      if (!inputs) {
        return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.OTHER_PERIOD(year));
      }
      kindGroups.push({ name, members, inputs });
    }
    const memberships = kindGroups.flatMap((group) => group.members);
    const eachPersonOnce = people.every(
      (_person, index) => memberships.filter((member) => member === index).length === 1
    );
    if (kindGroups.length === 1 && eachPersonOnce) {
      const { inputs } = kindGroups[0];
      if (Object.keys(inputs).length) {
        groups.push({ argument: kind.argument, form: 'mapping', inputs });
      }
      continue;
    }
    if (!kind.takesList) {
      return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.ONE_GROUP(kind.name));
    }
    if (versionBefore(release, CALCULATE_HOUSEHOLD_RELEASES.US_GROUP_LISTS)) {
      return unavailable(
        HOUSEHOLD_REPRODUCTION_REASONS.ONE_GROUP_ON_RELEASE(kind.name, policyengineVersion)
      );
    }
    if (!eachPersonOnce) {
      return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.GROUP_MEMBERSHIP(kind.name));
    }
    groups.push({ argument: kind.argument, form: 'list', groups: kindGroups });
  }
  return {
    reason: null,
    arguments: { people, groups, ...(situation.axes ? { axes: situation.axes } : {}) },
  };
}

/**
 * The situation with its people in `personOrder`, the order the
 * calculation took them in; anyone it doesn't name follows, in the
 * situation's own order.
 */
function inPersonOrder(
  situation: PythonPackageHouseholdSituation,
  personOrder: readonly string[] | undefined
): PythonPackageHouseholdSituation {
  if (!personOrder) {
    return situation;
  }
  const names = Object.keys(situation.people);
  const placeOf = (name: string) => {
    const place = personOrder.indexOf(name);
    return place === -1 ? personOrder.length + names.indexOf(name) : place;
  };
  const ordered = [...names].sort((first, second) => placeOf(first) - placeOf(second));
  return {
    ...situation,
    people: Object.fromEntries(ordered.map((name) => [name, situation.people[name]])),
  };
}

/**
 * The household's situation for the year, its people in the order its
 * calculation took them in, with the earning variation's axis when there
 * is one. The axis varies "you", else the first person, and names them by
 * their place among the people when they aren't first (.py varies the
 * first person of an axis without one). The page's earnings chart varies
 * the head of household (`getHeadOfHouseholdPersonName`), which is "you"
 * in a household the app builds; for a household without "you" the two
 * can vary different people.
 */
function buildHouseholdSituation(
  household: Household,
  year: number,
  earningVariation: boolean,
  personOrder: readonly string[] | undefined
): PythonPackageHouseholdSituation {
  const situation = inPersonOrder(
    cleanPythonPackageHouseholdNullValuesForYear(household.toPythonPackage(), year),
    personOrder
  );
  const names = Object.keys(situation.people);
  if (!earningVariation || names.length === 0) {
    return situation;
  }
  const varied = addVariationAxesToPythonPackageHouseholdData(situation, String(year));
  const place = names.indexOf(getPythonPackageVariationPersonKey(situation));
  if (place <= 0) {
    return varied;
  }
  return {
    ...varied,
    axes: varied.axes.map((group) => group.map((axis) => ({ ...axis, index: place }))),
  };
}

/**
 * A reproduction's `calculate_household` arguments, built from its household
 * once, or the reason it has no code: the household or policy not read, no
 * year, no resolved versions, SPM settings without their matching receipt
 * and runtime versions, a household the run's .py release can't take
 * (`householdCalculationArguments`), or SPM settings on a release whose
 * function takes none.
 */
function householdReproductionPlan(
  countryId: string,
  reproduction: HouseholdReproduction,
  year: number | null,
  earningVariation: boolean
): HouseholdCalculationPlan {
  if (!reproduction.household || reproduction.policy === null) {
    return unavailable("Load this simulation's household and policy to generate its code.");
  }
  if (!year || !Number.isInteger(year)) {
    return unavailable(
      'This report has no saved calculation year. Exact reproduction is unavailable.'
    );
  }
  if (!reproduction.modelVersion) {
    return unavailable(
      'This simulation has no resolved model version. Complete its calculation to save the version needed for exact reproduction. Older reports may need to be calculated again.'
    );
  }
  const { spmConfig, spmProvenance } = reproduction;
  if (countryId === 'us' && (reproduction.household.spm || spmConfig || spmProvenance)) {
    if (
      !spmProvenance ||
      !spmConfig?.forecast_content_sha256 ||
      !spmConfig.scenario ||
      spmConfig.forecast_content_sha256 !== spmProvenance?.forecast_sha256 ||
      spmConfig.scenario !== spmProvenance.scenario ||
      spmConfig.geography_kind !== spmProvenance.geography_kind
    ) {
      return unavailable(
        'This simulation has no matching resolved SPM settings and receipt. Complete its calculation to save the artifact identity needed for exact reproduction.'
      );
    }
    const runtimeVersions = spmProvenance.runtime_versions;
    const missingPackages = SPM_RUNTIME_PACKAGES.filter((name) => !runtimeVersions?.[name]);
    if (missingPackages.length > 0) {
      return unavailable(
        `This simulation has no recorded version for ${missingPackages.join(' and ')}. Exact reproduction is unavailable until its calculation saves these runtime versions.`
      );
    }
    const recordedModelVersion = runtimeVersions[`policyengine-${countryId}`];
    const recordedWrapperVersion = runtimeVersions.policyengine;
    if (
      (recordedModelVersion && recordedModelVersion !== reproduction.modelVersion) ||
      (recordedWrapperVersion &&
        reproduction.policyengineVersion &&
        recordedWrapperVersion !== reproduction.policyengineVersion)
    ) {
      return unavailable(
        'This simulation has conflicting package versions in its calculation metadata and SPM receipt. Exact reproduction is unavailable until they agree.'
      );
    }
  }
  const plan = householdCalculationArguments({
    countryId,
    situation: buildHouseholdSituation(
      reproduction.household,
      year,
      earningVariation,
      reproduction.personOrder
    ),
    year,
    policyengineVersion: reproduction.policyengineVersion,
  });
  if (
    plan.reason === null &&
    countryId === 'us' &&
    spmConfig &&
    versionBefore(
      versionNumbers(reproduction.policyengineVersion!)!,
      CALCULATE_HOUSEHOLD_RELEASES.US_SPM
    )
  ) {
    return unavailable(HOUSEHOLD_REPRODUCTION_REASONS.NO_SPM(reproduction.policyengineVersion!));
  }
  return plan;
}

/** Why a reproduction has no code (`householdReproductionPlan`), or none when it has. */
export function getHouseholdReproductionUnavailableReason(
  countryId: string,
  reproduction: HouseholdReproduction,
  year: number | null,
  { earningVariation = false }: Pick<HouseholdReproductionOptions, 'earningVariation'> = {}
): string | null {
  return householdReproductionPlan(countryId, reproduction, year, earningVariation).reason;
}

/** A value as a Python literal on one row: a household's input, a group's members, the axes or the SPM settings. */
function inlinePythonLiteral(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(inlinePythonLiteral).join(', ')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}: ${inlinePythonLiteral(item)}`).join(', ')}}`;
  }
  return sanitizeStringToPython(JSON.stringify(value) ?? 'null', false);
}

/**
 * A mapping of the call, indented by `indent` after `opening` (`household=`,
 * or nothing in a list), one key a row, with the stored name of its person
 * or group as a comment.
 */
function mappingCode(
  indent: string,
  opening: string,
  entries: Readonly<Record<string, unknown>>,
  name?: string
): string[] {
  const comment = name === undefined ? '' : `  # ${name.replace(/[\r\n]+/g, ' ')}`;
  const rows = Object.entries(entries);
  if (!rows.length) {
    return [`${indent}${opening}{},${comment}`];
  }
  return [
    `${indent}${opening}{${comment}`,
    ...rows.map(
      ([key, value]) => `${indent}    ${JSON.stringify(key)}: ${inlinePythonLiteral(value)},`
    ),
    `${indent}},`,
  ];
}

/** The household's arguments of the call: its people, then each group argument. */
function calculationArgumentsCode({ people, groups }: HouseholdCalculationArguments): string[] {
  return [
    '    people=[',
    ...people.flatMap((person) => mappingCode('        ', '', person.inputs, person.name)),
    '    ],',
    ...groups.flatMap((group) =>
      group.form === 'mapping'
        ? mappingCode('    ', `${group.argument}=`, group.inputs)
        : [
            `    ${group.argument}=[`,
            ...group.groups.flatMap((member) =>
              mappingCode(
                '        ',
                '',
                { members: member.members, ...member.inputs },
                member.name
              )
            ),
            '    ],',
          ]
    ),
  ];
}

/** The household results a reproduction's DataFrame holds: each is in the US and UK models. */
const DATAFRAME_HOUSEHOLD_VARIABLES = [
  'household_net_income',
  'household_market_income',
  'household_tax',
  'household_benefits',
] as const;

/**
 * Code that puts the calculation's results in a pandas DataFrame, for
 * charts and further analysis (issue #1095). A point calculation gives one
 * row per result; an earnings variation gives one row per earnings level,
 * with the household's earnings, its people's added up, beside its results.
 */
function getDataFrameCode(earningVariation: boolean): string[] {
  if (!earningVariation) {
    const variables = DATAFRAME_HOUSEHOLD_VARIABLES.map((name) => `"${name}"`).join(', ');
    return [
      '',
      '# The household results as a pandas DataFrame, for charts and analysis.',
      'import pandas as pd',
      '',
      `variables = [${variables}]`,
      'df = pd.DataFrame(',
      '    {',
      '        "variable": variables,',
      '        "value": [result.household[variable] for variable in variables],',
      '    }',
      ')',
      'print(df)',
    ];
  }
  return [
    '',
    '# The results at each earnings level as a pandas DataFrame, ready to chart.',
    'import pandas as pd',
    '',
    "# The household's earnings at each level: its people's earnings added up.",
    'employment_income = [sum(levels) for levels in zip(*(person["employment_income"] for person in result.person))]',
    'df = pd.DataFrame(',
    '    {',
    '        "employment_income": employment_income,',
    ...DATAFRAME_HOUSEHOLD_VARIABLES.map(
      (name) => `        "${name}": result.household["${name}"],`
    ),
    '    }',
    ')',
    'print(df)',
  ];
}

/** What a household reproduction block covers beyond the household at its own earnings. */
export interface HouseholdReproductionOptions {
  /** Calculates the household across a range of the first adult's earnings. */
  earningVariation?: boolean;
  /** Ends the block with code that puts its results in a pandas DataFrame. */
  includeDataFrame?: boolean;
}

/**
 * The `%pip install` row of a block: .py with the country's extra, the
 * country package, then each of `extraPins` (`name==version`), each quoted.
 * None when there is nothing to pin.
 */
export function getPackageInstallCode(
  countryId: string,
  policyengineVersion: string | null | undefined,
  countryPackageVersion: string | null | undefined,
  extraPins: readonly string[] = []
): string | null {
  const pins = [
    ...(policyengineVersion
      ? [`policyengine[${countryId === 'uk' ? 'uk' : 'us'}]==${policyengineVersion}`]
      : []),
    ...(countryPackageVersion ? [`policyengine-${countryId}==${countryPackageVersion}`] : []),
    ...extraPins,
  ];
  return pins.length ? `%pip install ${pins.map((pin) => `"${pin}"`).join(' ')}` : null;
}

/**
 * Python code that calculates one side of a household report as the
 * simulation service did, with .py's own household calculation
 * (`pe.us.calculate_household` or `pe.uk.calculate_household`): the side's
 * policy and dynamic, given together as its reform, the household's
 * arguments (`householdCalculationArguments`), the year, the earning
 * variation's axes and the SPM settings, pinned to the versions its run
 * recorded. It prints the household's net income, and with SPM settings the
 * SPM unit's results and the settings and receipt .py used. Each block runs
 * in its own notebook, so different resolved versions stay apart. None when
 * the side can't be reproduced (`getHouseholdReproductionUnavailableReason`).
 */
export function getHouseholdReproducibilityCode(
  countryId: string,
  reproduction: HouseholdReproduction,
  year: number | null,
  { earningVariation = false, includeDataFrame = false }: HouseholdReproductionOptions = {}
): string[] {
  const plan = householdReproductionPlan(countryId, reproduction, year, earningVariation);
  if (plan.reason !== null) {
    return [];
  }
  const callArguments = plan.arguments;
  const { role, spmConfig } = reproduction;
  const policy = reproduction.policy!;
  const dynamic = reproduction.dynamic ?? {};
  const setsValues = Object.keys(policy).length > 0 || Object.keys(dynamic).length > 0;
  const passesSpm = countryId === 'us' && !!spmConfig;
  const installRow = getPackageInstallCode(
    countryId,
    reproduction.policyengineVersion,
    reproduction.modelVersion,
    passesSpm
      ? SPM_RUNTIME_PACKAGES.map(
          (packageName) =>
            `${packageName}==${reproduction.spmProvenance!.runtime_versions[packageName]}`
        )
      : []
  );
  return [
    `# ${role === 'baseline' ? 'Baseline' : 'Reform'} ${earningVariation ? 'earning variation' : 'point calculation'}`,
    '# Run this block in a fresh Python notebook.',
    installRow!,
    ...releaseComment(reproduction.policyengineBundle),
    '',
    'import policyengine as pe',
    ...(holdsInfiniteValue(policy) || holdsInfiniteValue(dynamic) ? ['import numpy as np'] : []),
    ...(setsValues ? ['', ...getSideReformCode(role, policy, dynamic)] : []),
    '',
    `result = pe.${countryId}.calculate_household(`,
    ...calculationArgumentsCode(callArguments),
    `    year=${year},`,
    ...(setsValues ? [`    reform={**${role}_policy, **${role}_dynamic},`] : []),
    ...(callArguments.axes ? [`    axes=${inlinePythonLiteral(callArguments.axes)},`] : []),
    ...(passesSpm ? [`    spm=${inlinePythonLiteral(spmConfig)},`] : []),
    ')',
    'print(result.household.household_net_income)',
    ...(passesSpm
      ? [
          "# The SPM unit's results, then the SPM settings and receipt the calculation used.",
          'print(result.spm_unit)',
          'print(result.provenance)',
        ]
      : []),
    ...(includeDataFrame ? getDataFrameCode(earningVariation) : []),
  ];
}

/**
 * A policy's or dynamic's values as .py takes them, and as the simulation
 * service applies them: each parameter's values by `start.stop` period.
 */
export type ReformDict = Record<string, Record<string, unknown>>;

/** One value a stored API v2 policy or dynamic sets (its `parameter_values`). */
export interface StoredParameterValue {
  parameter_name: string;
  value: unknown;
  start_date: string;
  end_date: string | null;
  /** How the value grows after its start, as the policy stores it. */
  indexing?: unknown;
}

/** A value as .py takes it: with its `indexing`, when it has one. */
const printedValue = (value: unknown, indexing: unknown): unknown =>
  indexing ? { value, indexing } : value;

/**
 * The last day a value without an end date runs to: the simulation service's
 * `OPEN_ENDED_STOP`. Every core version reads it, as not every one reads `onward`.
 */
const OPEN_ENDED_STOP_DAY = '2200-12-31';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A stored date's moment, read as UTC when the text names no offset. */
function utcMoment(text: string): number {
  const namesOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(text);
  return Date.parse(namesOffset || dateOnly ? text : `${text}Z`);
}

/** A moment's day in UTC, as `YYYY-MM-DD`. */
function utcDay(moment: number): string {
  return new Date(moment).toISOString().slice(0, 10);
}

/**
 * A stored policy's or dynamic's values (`parameter_values` of `GET
 * /v2/policies/{id}` or `GET /v2/dynamics/{id}`) with the periods the
 * simulation service gives them when it runs a report. This repeats the
 * service's rule (`_period` and `_reform_from_values` in the simulation
 * service's `policy_reform.py`), which its tests pin case by case, as these
 * do: the values in order of parameter name, then start; each date read as
 * its UTC day; a value with an end date runs to it; one without stops the
 * day before the same parameter's next later start, or else at the end of
 * 2200; and a value whose period would end before it starts is left out.
 * Each value is kept as API v2 returns it, with its `indexing` when it has one.
 */
export function reformDictFromV2Values(values: readonly StoredParameterValue[]): ReformDict {
  const ordered = values
    .map((stored) => ({ stored, start: utcMoment(stored.start_date) }))
    .sort((first, second) =>
      first.stored.parameter_name === second.stored.parameter_name
        ? first.start - second.start
        : first.stored.parameter_name < second.stored.parameter_name
          ? -1
          : 1
    );
  const reform: ReformDict = {};
  ordered.forEach(({ stored, start }, position) => {
    const nextStart = ordered
      .slice(position + 1)
      .find(
        (later) => later.stored.parameter_name === stored.parameter_name && later.start > start
      )?.start;
    const startDay = utcDay(start);
    let stopDay: string;
    if (stored.end_date !== null) {
      stopDay = utcDay(utcMoment(stored.end_date));
    } else {
      stopDay = nextStart === undefined ? OPEN_ENDED_STOP_DAY : utcDay(nextStart - DAY_MS);
      if (stopDay < startDay) {
        return;
      }
    }
    (reform[stored.parameter_name] ??= {})[`${startDay}.${stopDay}`] = printedValue(
      stored.value,
      stored.indexing
    );
  });
  return reform;
}

/** A Python row assigning a dictionary, `{}` when empty, as the household code prints a policy. */
function getDictAssignmentCode(variableName: string, values: Record<string, unknown>): string[] {
  const lines = sanitizeStringToPython(serializePolicyData(values)).split('\n');
  lines[0] = `${variableName} = ${lines[0]}`;
  return lines;
}

/**
 * One side's policy and dynamic, as `<side>_policy` and `<side>_dynamic`.
 * An infinite value is `np.inf`: the caller imports numpy.
 */
export function getSideReformCode(
  side: 'baseline' | 'reform',
  policy: ReformDict,
  dynamic: ReformDict
): string[] {
  return [
    ...getDictAssignmentCode(`${side}_policy`, policy),
    ...getDictAssignmentCode(`${side}_dynamic`, dynamic),
  ];
}

/** The values one side of an economy report runs with. */
export interface EconomyReproductionSide {
  policy: ReformDict;
  dynamic: ReformDict;
}

/** What an API v2 economy report's code is built from: the report and the run the page shows. */
export interface EconomyReproduction {
  policyengineBundle?: PolicyEngineBundle;
  currentLawOnly?: boolean;
  includeDataFrame?: boolean;
  countryId: string;
  /** The report's `region_code`; none or the country's own code is the whole country. */
  regionCode: string | null;
  /** The report's `dataset_name`: the dataset both simulations ran on. */
  datasetName: string | null;
  /** Each year the code calculates: the report's, or every year of its budget window. */
  years: readonly number[];
  /** The run's `policyengine_version`. */
  policyengineVersion: string | null;
  /** The run's `country_package_version`. */
  countryPackageVersion: string | null;
  /** The report's `options`. */
  options: Readonly<Record<string, unknown>>;
  /** Each side's values; none until its policy and dynamic are read. */
  baseline: EconomyReproductionSide | null;
  reform: EconomyReproductionSide | null;
  /** The page's overview leads with state revenue (`leadsWithStateRevenue`). */
  stateRevenue: boolean;
}

/** A variable whose change counts towards a US run's tax revenue, and the entity whose table holds it. */
export interface UsBudgetTaxTerm {
  entity: string;
  variable: string;
}

/** From which .py version on a US run's budget figure counts these tax terms. */
export interface UsBudgetTaxVariablesEntry {
  fromVersion: string;
  terms: readonly UsBudgetTaxTerm[];
}

/**
 * The variables whose changes are the tax side of a US run's budget figure,
 * each with its entity, by the .py version the run used, in version order.
 * Each entry holds from its version until the next entry's.
 */
export const US_BUDGET_TAX_VARIABLES: readonly UsBudgetTaxVariablesEntry[] = [
  { fromVersion: '0.0.0', terms: [{ entity: 'household', variable: 'household_tax' }] },
  // From this release on, the simulation service's US tax revenue change also
  // counts the federal employer payroll taxes.
  {
    fromVersion: '6.28.9',
    terms: [
      { entity: 'household', variable: 'household_tax' },
      { entity: 'person', variable: 'employer_social_security_tax' },
      { entity: 'person', variable: 'employer_medicare_tax' },
      { entity: 'person', variable: 'employer_federal_unemployment_tax' },
    ],
  },
];

/** A version as three numbers, or none when it isn't three numbers. */
function versionNumbers(version: string): [number, number, number] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Whether `version` comes before `other`, both three numbers. */
function versionBefore(
  version: readonly [number, number, number],
  other: readonly [number, number, number]
): boolean {
  for (let index = 0; index < 3; index += 1) {
    if (version[index] !== other[index]) {
      return version[index] < other[index];
    }
  }
  return false;
}

/**
 * The tax terms of a US run's budget figure: those of the last entry of
 * `table` whose `fromVersion` is at or before the run's .py version,
 * compared as three numbers. None when the version isn't three numbers.
 */
export function usBudgetTaxVariables(
  policyengineVersion: string,
  table: readonly UsBudgetTaxVariablesEntry[] = US_BUDGET_TAX_VARIABLES
): readonly UsBudgetTaxTerm[] | null {
  const runVersion = versionNumbers(policyengineVersion);
  if (!runVersion) {
    return null;
  }
  let terms: readonly UsBudgetTaxTerm[] = [];
  for (const entry of table) {
    const entryVersion = versionNumbers(entry.fromVersion);
    if (entryVersion && !versionBefore(runVersion, entryVersion)) {
      terms = entry.terms;
    }
  }
  return terms;
}

/**
 * The first .py version whose UK runs were calculated with today's UK budget
 * figure: the simulation service changed it while API v1 ran on 6.20.4, and
 * its 6.20.5 worker was built after the change.
 */
const UK_CURRENT_BUDGET_FROM_VERSION: readonly [number, number, number] = [6, 20, 5];

export const ECONOMY_REPRODUCTION_REASONS = {
  NO_YEAR: 'This report has no saved calculation year. Exact reproduction is unavailable.',
  NO_VERSIONS:
    "This report's run records no package versions, so code for it can't pin the packages it ran with.",
  NOT_LOADED:
    "This report's policies and dynamics haven't loaded yet, so its code can't be written.",
  NO_DATASET: "This report names no dataset, so code for it can't load the data it ran on.",
  SPM: 'This report ran with SPM settings, and its run records no SPM receipt or runtime versions, so exact reproduction is unavailable.',
  UK_EARLIER_BUDGET:
    'This UK report may have been calculated before the simulation service changed how it adds up the UK budget figure, so code for it might print a different figure.',
  US_UNREADABLE_VERSION:
    "This report's .py version can't be read, so code for it might print a different figure.",
} as const;

/** Why an economy report's run can't be reproduced in code, or none when it can. */
export function getEconomyReproductionUnavailableReason(
  reproduction: EconomyReproduction
): string | null {
  const { countryId, policyengineVersion, countryPackageVersion } = reproduction;
  if (!reproduction.years.length) {
    return ECONOMY_REPRODUCTION_REASONS.NO_YEAR;
  }
  if (!policyengineVersion || !countryPackageVersion) {
    return ECONOMY_REPRODUCTION_REASONS.NO_VERSIONS;
  }
  if (!reproduction.baseline || !reproduction.reform) {
    return ECONOMY_REPRODUCTION_REASONS.NOT_LOADED;
  }
  if (!reproduction.datasetName) {
    return ECONOMY_REPRODUCTION_REASONS.NO_DATASET;
  }
  const spm = reproduction.options.spm;
  if (spm !== undefined && spm !== null) {
    return ECONOMY_REPRODUCTION_REASONS.SPM;
  }
  if (countryId === 'uk') {
    const runVersion = versionNumbers(policyengineVersion);
    if (!runVersion || versionBefore(runVersion, UK_CURRENT_BUDGET_FROM_VERSION)) {
      return ECONOMY_REPRODUCTION_REASONS.UK_EARLIER_BUDGET;
    }
  } else if (!versionNumbers(policyengineVersion)) {
    return ECONOMY_REPRODUCTION_REASONS.US_UNREADABLE_VERSION;
  }
  return null;
}

/** Whether a policy's or dynamic's values hold an infinite value, which the code writes as `np.inf`. */
function holdsInfiniteValue(value: unknown): boolean {
  if (value === Infinity || value === -Infinity || value === 'Infinity' || value === '-Infinity') {
    return true;
  }
  if (value && typeof value === 'object') {
    return Object.values(value).some(holdsInfiniteValue);
  }
  return false;
}

/**
 * The variables a UK run's budget figure totals that .py doesn't calculate by
 * default, by entity (the service's `configure_budget_total_variables`).
 */
const UK_BUDGET_EXTRA_VARIABLES: Readonly<Record<string, readonly string[]>> = {
  household: ['gov_tax', 'other_public_spending_budget_change'],
  person: ['lifetime_isa_bonus'],
};

/**
 * The tax variables of a US run's budget figure that .py doesn't calculate by
 * default, by entity: those on the person. The household ones are default outputs.
 */
function getUsBudgetExtraVariables(
  taxTerms: readonly UsBudgetTaxTerm[]
): Readonly<Record<string, readonly string[]>> {
  const personVariables = taxTerms
    .filter(({ entity }) => entity === 'person')
    .map(({ variable }) => variable);
  return personVariables.length ? { person: personVariables } : {};
}

/** A sum of `change(...)` calls, written on one row, or one per row when there are several. */
function getChangeSumCode(name: string, variables: readonly string[]): string[] {
  const calls = variables.map((variable) => `change(baseline, reformed, "${variable}")`);
  if (calls.length === 1) {
    return [`    ${name} = ${calls[0]}`];
  }
  return [
    `    ${name} = (`,
    ...calls.map((call, index) => `        ${index ? '+ ' : ''}${call}`),
    '    )',
  ];
}

/**
 * Python code that calculates an API v2 economy report as the simulation
 * service did: each side's policy and dynamic, the region and dataset, and
 * for each year the budgetary impact `build_budgetary_impact` computes (and
 * the state revenue change, where the page leads with it), with the
 * window's totals for more than one year. The code pins the run's .py and
 * country package versions. None when the run can't be reproduced
 * (`getEconomyReproductionUnavailableReason`). A US run's tax variables come
 * from `usTaxTable` by its .py version.
 */
export function getEconomyReproducibilityCode(
  reproduction: EconomyReproduction,
  usTaxTable: readonly UsBudgetTaxVariablesEntry[] = US_BUDGET_TAX_VARIABLES
): string[] {
  if (getEconomyReproductionUnavailableReason(reproduction)) {
    return [];
  }
  const { countryId, regionCode, years, stateRevenue, includeDataFrame } = reproduction;
  const baseline = reproduction.baseline!;
  const reform = reproduction.reform!;
  const isUK = countryId === 'uk';
  const country = `pe.${isUK ? 'uk' : 'us'}`;
  const scoped = !!regionCode && regionCode !== countryId;
  const window = years.length > 1;
  const reportsStateRevenue = stateRevenue && !isUK;
  const usesInfinity = [baseline, reform].some(
    (side) => holdsInfiniteValue(side.policy) || holdsInfiniteValue(side.dynamic)
  );
  const usTaxTerms = isUK
    ? []
    : usBudgetTaxVariables(reproduction.policyengineVersion!, usTaxTable)!;
  const taxVariables = isUK ? ['gov_tax'] : usTaxTerms.map(({ variable }) => variable);
  const benefitVariables = isUK
    ? ['household_benefits', 'lifetime_isa_bonus', 'other_public_spending_budget_change']
    : ['household_benefits'];
  const extraVariables = isUK ? UK_BUDGET_EXTRA_VARIABLES : getUsBudgetExtraVariables(usTaxTerms);
  const asksForExtraVariables =
    !reproduction.currentLawOnly && Object.keys(extraVariables).length > 0;
  const simulationCode = (name: string, side: 'baseline' | 'reform') => [
    `    ${name} = pe.Simulation(`,
    '        dataset=dataset,',
    `        tax_benefit_model_version=${country}.model,`,
    `        policy={**${side}_policy, **${side}_dynamic},`,
    ...(scoped ? ['        scoping_strategy=region.scoping_strategy,'] : []),
    ...(asksForExtraVariables ? ['        extra_variables=extra_variables,'] : []),
    '    )',
  ];
  const yearLoop = [
    `for year in [${years.join(', ')}]:`,
    `    datasets = ${country}.ensure_datasets(years=[year], datasets=[${JSON.stringify(reproduction.datasetName)}])`,
    '    dataset = next(iter(datasets.values()))',
    ...simulationCode('baseline', 'baseline'),
  ];
  const stateRevenueCode = reportsStateRevenue
    ? [
        '    state_revenue = ChangeAggregate(',
        '        baseline_simulation=baseline,',
        '        reform_simulation=reformed,',
        '        variable="household_state_income_tax",',
        '        entity="household",',
        '        aggregate_type=ChangeAggregateType.SUM,',
        '    )',
        '    state_revenue.run()',
        '    state_revenue_change = state_revenue.result',
        ...(window ? ['    total_state_revenue_change += state_revenue_change'] : []),
        `    # The overview's "Annual state revenue loss" (when negative), "gain" or "change".`,
        '    print(year, "state revenue change:", round(state_revenue_change))',
      ]
    : [];
  const setup = [
    '# Run this block in a fresh Python notebook.',
    getPackageInstallCode(
      countryId,
      reproduction.policyengineVersion,
      reproduction.countryPackageVersion
    )!,
    ...releaseComment(reproduction.policyengineBundle, true),
    'import policyengine as pe',
    reproduction.currentLawOnly
      ? 'from policyengine.outputs import Aggregate, AggregateType'
      : 'from policyengine.outputs import ChangeAggregate, ChangeAggregateType',
    ...(usesInfinity ? ['import numpy as np'] : []),
    '',
    ...getSideReformCode('baseline', baseline.policy, baseline.dynamic),
    '',
    ...(reproduction.currentLawOnly
      ? []
      : getSideReformCode('reform', reform.policy, reform.dynamic)),
    ...(asksForExtraVariables
      ? [
          '',
          "# Variables the budgetary impact adds up that policyengine.py doesn't calculate by default.",
          ...`extra_variables = ${JSON.stringify(extraVariables, null, 2)}`.split('\n'),
        ]
      : []),
    ...(scoped ? ['', `region = ${country}.model.get_region(${JSON.stringify(regionCode)})`] : []),
    '',
  ];

  if (reproduction.currentLawOnly) {
    return [
      ...setup,
      ...yearLoop,
      '    baseline.ensure()',
      '    income = Aggregate(',
      '        simulation=baseline,',
      '        variable="household_net_income",',
      '        entity="household",',
      '        aggregate_type=AggregateType.SUM,',
      '    )',
      '    income.run()',
      '    print(year, "total household net income:", income.result)',
    ];
  }

  return [
    ...setup,
    '',
    'def change(baseline, reformed, variable):',
    '    """The weighted total of the reform\'s values minus the baseline\'s."""',
    '    aggregate = ChangeAggregate(',
    '        baseline_simulation=baseline,',
    '        reform_simulation=reformed,',
    '        variable=variable,',
    '        aggregate_type=ChangeAggregateType.SUM,',
    '    )',
    '    aggregate.run()',
    '    return aggregate.result',
    '',
    '',
    ...(includeDataFrame ? ['import pandas as pd', '', 'rows = []'] : []),
    ...(window ? ['total_budgetary_impact = 0'] : []),
    ...(window && reportsStateRevenue ? ['total_state_revenue_change = 0'] : []),
    ...yearLoop,
    ...simulationCode('reformed', 'reform'),
    '    baseline.ensure()',
    '    reformed.ensure()',
    ...getChangeSumCode('tax_revenue_change', taxVariables),
    ...getChangeSumCode('benefit_spending_change', benefitVariables),
    ...(window || includeDataFrame
      ? [
          '    budgetary_impact = tax_revenue_change - benefit_spending_change',
          ...(window ? ['    total_budgetary_impact += budgetary_impact'] : []),
          '    print(year, "budgetary impact:", round(budgetary_impact))',
        ]
      : [
          '    print(year, "budgetary impact:", round(tax_revenue_change - benefit_spending_change))',
        ]),
    ...stateRevenueCode,
    ...(includeDataFrame
      ? [
          '    rows.append({',
          '        "year": year,',
          '        "tax_revenue_change": tax_revenue_change,',
          '        "benefit_spending_change": benefit_spending_change,',
          '        "budgetary_impact": budgetary_impact,',
          ...(reportsStateRevenue ? ['        "state_revenue_change": state_revenue_change,'] : []),
          '    })',
        ]
      : []),
    ...(window
      ? [
          'print("Total budgetary impact:", round(total_budgetary_impact))',
          ...(reportsStateRevenue
            ? ['print("Total state revenue change:", round(total_state_revenue_change))']
            : []),
        ]
      : []),
    ...(includeDataFrame
      ? [
          '',
          'df = pd.DataFrame(rows)',
          '# Chart annual impacts with df.plot.bar(x="year", y="budgetary_impact")',
          'df',
        ]
      : []),
  ];
}

/**
 * Get Google Colab link for the country
 */
export function getColabLink(countryId: string): string | null {
  if (countryId === 'uk') {
    return 'https://colab.research.google.com/drive/16h6v-EAYk5n4qZ4krXbmFG4_oKAaflo9#scrollTo=TBTIupkjIThF';
  }
  if (countryId === 'us') {
    return 'https://colab.research.google.com/drive/1hqA9a2LrNj2leJ9YtXXC3xyaCXQ7mwUW?usp=sharing';
  }
  return null;
}
