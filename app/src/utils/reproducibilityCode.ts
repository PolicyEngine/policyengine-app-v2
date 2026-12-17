/**
 * Utility functions for generating Python code that reproduces
 * PolicyEngine simulation results.
 *
 * Ported from policyengine-app v1:
 * https://github.com/PolicyEngine/policyengine-app/blob/main/src/data/reformDefinitionCode.js
 */

import { CURRENT_YEAR, MICROCOSM_US_DEFAULT_DATASET_URI } from '@/constants';
import type { Household } from '@/models/Household';
import {
  addVariationAxesToPythonPackageHouseholdData,
  cleanPythonPackageHouseholdNullValuesForYear,
} from '@/models/household/pythonPackageCodec';
import type { PythonPackageHouseholdSituation } from '@/models/household/pythonPackageTypes';
import type { SPMProvenance, SPMSelection } from '@/types/spm';

// Default year fallback - use the app's current year constant
const DEFAULT_YEAR = parseInt(CURRENT_YEAR, 10);

type PolicyData = { baseline: { data: any }; reform: { data: any } };

export interface HouseholdReproduction {
  role: 'baseline' | 'reform';
  household: Household | null;
  policy: Record<string, any> | null;
  spmConfig?: SPMSelection;
  spmProvenance?: SPMProvenance;
  policyengineVersion?: string | null;
  modelVersion?: string | null;
}

// These distributions own the calculation runtime and canonical SPM formulas.
// Country releases can allow a range of core versions, so pin the returned receipt.
const SPM_RUNTIME_PACKAGES = ['policyengine-core', 'spm-calculator'] as const;

// Maps region prefixes (from metadata) to HuggingFace subfolder names.
// Note: place/ is NOT included — places use the parent state's dataset + filtering.
const US_REGION_PREFIX_TO_FOLDER: Record<string, string> = {
  'state/': 'states',
  'congressional_district/': 'districts',
};

function normalizeDatasetUrlForReproducibility(countryId: string, datasetName: string): string {
  if (countryId === 'uk') {
    return datasetName.replace(
      'hf://policyengine/policyengine-uk-data-private/',
      'hf://policyengine/policyengine-uk-data/'
    );
  }
  return datasetName;
}

/**
 * Build a HuggingFace dataset URL for a US national-level dataset.
 *
 * A fully-qualified URI (e.g. the exact `hf://...` the backend ran against) is
 * returned verbatim. For a bare US national dataset name, emit the certified
 * `populace-us` URI rather than a legacy `policyengine-us-data/{name}_{year}.h5`
 * path: that repo is deprecated/archived and policyengine.py no longer resolves
 * it as the default, so a copied snippet must point at the certified dataset.
 * Ported from policyengine-app v1 PR #2846.
 */
function getDatasetUrl(countryId: string, datasetName: string): string | null {
  if (datasetName.includes('://')) {
    return normalizeDatasetUrlForReproducibility(countryId, datasetName);
  }

  if (countryId === 'us') {
    return MICROCOSM_US_DEFAULT_DATASET_URI;
  }
  return null;
}

/**
 * Build a HuggingFace dataset URL for a US sub-national region.
 * Region values from metadata always use the pattern: "prefix/code"
 *   - "state/ca" → states/CA.h5
 *   - "congressional_district/CA-01" → districts/CA-01.h5
 * Note: place/ regions are handled separately via getPlaceStateDatasetUrl.
 *
 * These `policyengine-us-data/{states,districts}/*.h5` paths are the geography-
 * scoped fallback used only when a non-default subnational dataset is selected.
 * They intentionally still reference the legacy repo pending Microcosm geo scoping;
 * see policyengine-app-v2#1079. Default state/CD runs already use national Microcosm
 * scoping via getScopedUsRegionImplementationCode, so they do not hit this path.
 */
function getSubnationalDatasetUrl(region: string): string | null {
  for (const [prefix, folder] of Object.entries(US_REGION_PREFIX_TO_FOLDER)) {
    if (region.startsWith(prefix)) {
      const code = region.slice(prefix.length);
      const filename = folder === 'states' ? code.toUpperCase() : code;
      return `hf://policyengine/policyengine-us-data/${folder}/${filename}.h5`;
    }
  }

  return null;
}

function isDefaultUsScopedRegion(
  countryId: string,
  region: string,
  dataset: string | null,
  isDefaultDataset: boolean
): boolean {
  const isResolvedMicrocosmDefault =
    countryId === 'us' &&
    typeof dataset === 'string' &&
    dataset.includes('policyengine/populace-us');
  return (
    countryId === 'us' &&
    (region.startsWith('state/') || region.startsWith('congressional_district/')) &&
    (!dataset || isDefaultDataset || isResolvedMicrocosmDefault)
  );
}

/**
 * For place/ regions, get the parent state's dataset URL.
 * "place/NJ-57000" → states/NJ.h5
 *
 * Places load the parent state's `policyengine-us-data` H5 and filter by
 * place_fips because the certified Microcosm export does not yet carry place
 * geography. This legacy reference is deliberately retained pending Microcosm
 * place scoping; see policyengine-app-v2#1079.
 */
function getPlaceStateDatasetUrl(region: string): string | null {
  if (!region.startsWith('place/')) {
    return null;
  }
  const code = region.slice('place/'.length);
  const stateCode = code.split('-')[0];
  return `hf://policyengine/policyengine-us-data/states/${stateCode.toUpperCase()}.h5`;
}

/**
 * Extract the FIPS code from a place region string.
 * "place/NJ-57000" → "57000"
 */
function getPlaceFips(region: string): string | null {
  if (!region.startsWith('place/')) {
    return null;
  }
  const code = region.slice('place/'.length);
  const parts = code.split('-');
  return parts.length > 1 ? parts[1] : null;
}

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
 * Given a standard "policy" object, get all individual values for both the baseline and reform policies
 */
function getAllPolicyValues(policy: { baseline: { data: any }; reform: { data: any } }): any[] {
  const { baseline, reform } = policy;
  let valueSettings: any[] = [];

  for (const p of [baseline, reform]) {
    const values = Object.values(p.data);
    valueSettings = valueSettings.concat(values);
  }

  const output = valueSettings.reduce((accu: any[], item: any) => {
    return accu.concat(...Object.values(item));
  }, []);

  return output;
}

/**
 * Generate header code with imports
 */
function getHeaderCode(
  type: 'household' | 'policy',
  countryId: string,
  policy: { baseline: { data: any }; reform: { data: any } },
  region: string,
  dataset: string | null,
  isDefaultDataset: boolean,
  policyengineVersion: string | null
): string[] {
  const lines: string[] = [];
  const packageName = countryId === 'uk' ? 'policyengine_uk' : 'policyengine_us';
  const policyengineExtra = countryId === 'uk' ? 'uk' : 'us';
  const usesScopedRegion =
    type === 'policy' && isDefaultUsScopedRegion(countryId, region, dataset, isDefaultDataset);

  if (policyengineVersion) {
    lines.push(`%pip install "policyengine[${policyengineExtra}]==${policyengineVersion}"`, '');
  }

  // Add lines depending upon type of block
  if (type === 'household') {
    lines.push(`from ${packageName} import Simulation`);
  } else if (usesScopedRegion) {
    lines.push('import policyengine as pe');
    lines.push('from policyengine.core import Simulation');
  } else {
    lines.push(`from ${packageName} import Microsimulation`);
  }

  // If either baseline or reform is custom, add the following Python imports
  if (
    !usesScopedRegion &&
    (Object.keys(policy.reform.data).length > 0 || Object.keys(policy.baseline.data).length > 0)
  ) {
    lines.push('from policyengine_core.reforms import Reform');
  }

  // If either baseline or reform contains Infinity or -Infinity, add numpy import
  const allValues = getAllPolicyValues(policy);
  if (allValues.some((value) => [Infinity, -Infinity, 'Infinity', '-Infinity'].includes(value))) {
    lines.push('import numpy as np');
  }

  // Place-level filtering requires pandas
  if (type === 'policy' && region.startsWith('place/')) {
    lines.push('import pandas as pd');
  }

  return lines;
}

/**
 * Generate baseline policy code
 */
function getBaselineCode(
  policy: { baseline: { data: any }; reform: { data: any } },
  countryId: string
): string[] {
  if (!policy?.baseline?.data || Object.keys(policy.baseline.data).length === 0) {
    return [];
  }
  let jsonStr = serializePolicyData(policy.baseline.data);
  jsonStr = sanitizeStringToPython(jsonStr);
  const lines = [''].concat(jsonStr.split('\n'));
  lines[1] = `baseline = Reform.from_dict(${lines[1]}`;
  lines[lines.length - 1] = `${lines[lines.length - 1]}, country_id="${countryId}")`;
  return lines;
}

/**
 * Generate reform policy code
 */
function getReformCode(policy: PolicyData, countryId: string): string[] {
  if (!policy?.baseline?.data || Object.keys(policy.reform.data).length === 0) {
    return [];
  }
  let jsonStr = serializePolicyData(policy.reform.data);
  jsonStr = sanitizeStringToPython(jsonStr);
  const lines = [''].concat(jsonStr.split('\n'));
  lines[1] = `reform = Reform.from_dict(${lines[1]}`;
  lines[lines.length - 1] = `${lines[lines.length - 1]}, country_id="${countryId}")`;
  return lines;
}

function getPolicyDictCode(policyData: Record<string, any>, variableName: string): string[] {
  if (Object.keys(policyData).length === 0) {
    return [];
  }
  let jsonStr = serializePolicyData(policyData);
  jsonStr = sanitizeStringToPython(jsonStr);
  const lines = [''].concat(jsonStr.split('\n'));
  lines[1] = `${variableName} = ${lines[1]}`;
  return lines;
}

function buildHouseholdSituation(
  household: Household | null,
  year: number,
  earningVariation: boolean
): PythonPackageHouseholdSituation {
  const householdInput = household?.toPythonPackage() ?? { people: {} };
  const situation = cleanPythonPackageHouseholdNullValuesForYear(householdInput, year);

  if (earningVariation && Object.keys(situation.people).length > 0) {
    return addVariationAxesToPythonPackageHouseholdData(situation, String(year));
  }

  return situation;
}

/**
 * Generate situation code for household simulation
 */
function getSituationCode(
  type: 'household' | 'policy',
  policy: PolicyData,
  countryId: string,
  year: number,
  household: Household | null,
  earningVariation: boolean,
  role: 'baseline' | 'reform' = 'reform',
  spmConfig: SPMSelection | undefined = household?.spm
): string[] {
  if (type !== 'household') {
    return [];
  }

  const householdSituation = buildHouseholdSituation(household, year, earningVariation);

  let householdJson = JSON.stringify(householdSituation, null, 2);
  householdJson = sanitizeStringToPython(householdJson, false);

  const lines: string[] = ['', '', `situation = ${householdJson}`, '', 'simulation = Simulation('];

  if (Object.keys(policy[role].data).length) {
    lines.push(`    reform=${role},`);
  }

  if (spmConfig) {
    const spm = Object.entries(spmConfig)
      .filter(([, value]) => value !== undefined)
      .map(
        ([key, value]) =>
          `${JSON.stringify(key)}: ${value === null ? 'None' : JSON.stringify(value)}`
      )
      .join(', ');
    lines.push(`    spm={${spm}},`);
  }

  lines.push(
    '    situation=situation,',
    ')',
    '',
    `output = simulation.calculate("household_net_income", ${year})`,
    'print(output)'
  );

  if (countryId === 'us' && spmConfig) {
    lines.push(
      '',
      '# Calculate SPM outputs before reading the receipt.',
      'spm_variables = [',
      '    "spm_unit_spm_threshold",',
      '    "spm_unit_spm_threshold_housing_portion",',
      '    "spm_unit_net_income",',
      '    "spm_unit_is_in_spm_poverty",',
      ']',
      'for variable in spm_variables:',
      `    print(variable, simulation.calculate(variable, ${year}))`,
      'print("spm_config", simulation.spm_config)',
      'print("spm_provenance", simulation.spm_provenance())'
    );
  }

  return lines;
}

export function getHouseholdReproductionUnavailableReason(
  countryId: string,
  reproduction: HouseholdReproduction,
  year: number | null
): string | null {
  if (!reproduction.household || reproduction.policy === null) {
    return "Load this simulation's household and policy to generate its code.";
  }
  if (!year || !Number.isInteger(year)) {
    return 'This report has no saved calculation year. Exact reproduction is unavailable.';
  }
  if (!reproduction.modelVersion) {
    return 'This simulation has no resolved model version. Complete its calculation to save the version needed for exact reproduction. Older reports may need to be calculated again.';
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
      return 'This simulation has no matching resolved SPM settings and receipt. Complete its calculation to save the artifact identity needed for exact reproduction.';
    }
    const runtimeVersions = spmProvenance.runtime_versions;
    const missingPackages = SPM_RUNTIME_PACKAGES.filter((name) => !runtimeVersions?.[name]);
    if (missingPackages.length > 0) {
      return `This simulation has no recorded version for ${missingPackages.join(' and ')}. Exact reproduction is unavailable until its calculation saves these runtime versions.`;
    }
    const recordedModelVersion = runtimeVersions[`policyengine-${countryId}`];
    const recordedWrapperVersion = runtimeVersions.policyengine;
    if (
      (recordedModelVersion && recordedModelVersion !== reproduction.modelVersion) ||
      (recordedWrapperVersion &&
        reproduction.policyengineVersion &&
        recordedWrapperVersion !== reproduction.policyengineVersion)
    ) {
      return 'This simulation has conflicting package versions in its calculation metadata and SPM receipt. Exact reproduction is unavailable until they agree.';
    }
  }
  return null;
}

/** The household results a reproduction's DataFrame holds: each is in the US and UK models. */
const DATAFRAME_HOUSEHOLD_VARIABLES = [
  'household_net_income',
  'household_market_income',
  'household_tax',
  'household_benefits',
] as const;

/**
 * Code that puts the simulation's results in a pandas DataFrame, for
 * charts and further analysis (issue #1095). A point calculation gives one
 * row per result; an earnings variation gives one row per earnings level,
 * with the household's earnings beside its results.
 */
function getDataFrameCode(year: number, earningVariation: boolean): string[] {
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
      `        "value": [float(simulation.calculate(variable, ${year}).sum()) for variable in variables],`,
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
    'df = pd.DataFrame(',
    '    {',
    `        "employment_income": simulation.calculate("employment_income", ${year}, map_to="household"),`,
    ...DATAFRAME_HOUSEHOLD_VARIABLES.map(
      (name) => `        "${name}": simulation.calculate("${name}", ${year}),`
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

/** Each block runs in its own notebook so different resolved versions stay isolated. */
export function getHouseholdReproducibilityCode(
  countryId: string,
  reproduction: HouseholdReproduction,
  year: number | null,
  { earningVariation = false, includeDataFrame = false }: HouseholdReproductionOptions = {}
): string[] {
  const { role, household, policy, policyengineVersion, modelVersion, spmConfig } = reproduction;
  if (getHouseholdReproductionUnavailableReason(countryId, reproduction, year)) {
    return [];
  }
  const policies = {
    baseline: { data: role === 'baseline' ? policy : {} },
    reform: { data: role === 'reform' ? policy : {} },
  };
  const imports = getHeaderCode('household', countryId, policies, countryId, null, true, null);
  const installRow = getPackageInstallCode(
    countryId,
    policyengineVersion,
    modelVersion,
    countryId === 'us' && spmConfig
      ? SPM_RUNTIME_PACKAGES.map(
          (packageName) =>
            `${packageName}==${reproduction.spmProvenance!.runtime_versions[packageName]}`
        )
      : []
  );
  const header = installRow ? [installRow, '', ...imports] : imports;
  return [
    `# ${role === 'baseline' ? 'Baseline' : 'Reform'} ${earningVariation ? 'earning variation' : 'point calculation'}`,
    '# Run this block in a fresh Python notebook.',
    ...header,
    ...(role === 'baseline'
      ? getBaselineCode(policies, countryId)
      : getReformCode(policies, countryId)),
    ...getSituationCode(
      'household',
      policies,
      countryId,
      year!,
      household,
      earningVariation,
      role,
      spmConfig
    ),
    ...(includeDataFrame ? getDataFrameCode(year!, earningVariation) : []),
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
}

/** The last day a value without an end date runs to: the simulation service's `OPEN_ENDED_STOP`. */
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
 * Each value is kept as API v2 returns it.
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
    (reform[stored.parameter_name] ??= {})[`${startDay}.${stopDay}`] = stored.value;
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
  // counts the federal employer payroll taxes, which are person outputs that
  // `configure_budgetary_impact_variables` adds.
  {
    fromVersion: '6.29.0',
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

/** The variables added to both UK simulations, which its budget figure totals (the service's `configure_budget_total_variables`). */
const UK_BUDGET_EXTRA_VARIABLES_CODE = [
  '    for simulation in (baseline, reformed):',
  '        add_extra_variables(',
  '            simulation,',
  '            {',
  '                "household": ["gov_tax", "other_public_spending_budget_change"],',
  '                "person": ["lifetime_isa_bonus"],',
  '            },',
  '        )',
];

/** A sum of `change(...)` terms, written on one row, or one per row when there are several. */
function getChangeSumCode(name: string, terms: readonly [string, string][]): string[] {
  const calls = terms.map(
    ([entity, variable]) => `change(baseline, reformed, "${entity}", "${variable}")`
  );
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
  const { countryId, regionCode, years, stateRevenue } = reproduction;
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
  const taxTerms: [string, string][] = isUK
    ? [['household', 'gov_tax']]
    : usBudgetTaxVariables(reproduction.policyengineVersion!, usTaxTable)!.map((term) => [
        term.entity,
        term.variable,
      ]);
  // The person outputs a US run's tax terms read aren't in .py's default US
  // output, so the code asks for them before the simulations run.
  const configuresPersonOutputs = !isUK && taxTerms.some(([entity]) => entity === 'person');
  const benefitTerms: [string, string][] = isUK
    ? [
        ['household', 'household_benefits'],
        ['person', 'lifetime_isa_bonus'],
        ['household', 'other_public_spending_budget_change'],
      ]
    : [['household', 'household_benefits']];
  const simulationCode = (name: string, side: 'baseline' | 'reform') => [
    `    ${name} = Simulation(`,
    '        dataset=dataset,',
    `        tax_benefit_model_version=${country}.model,`,
    `        policy={**${side}_policy, **${side}_dynamic},`,
    ...(scoped ? ['        scoping_strategy=region.scoping_strategy,'] : []),
    '    )',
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
  return [
    '# Run this block in a fresh Python notebook.',
    getPackageInstallCode(
      countryId,
      reproduction.policyengineVersion,
      reproduction.countryPackageVersion
    )!,
    'import policyengine as pe',
    'from policyengine.core import Simulation',
    ...(reportsStateRevenue
      ? ['from policyengine.outputs import ChangeAggregate, ChangeAggregateType']
      : []),
    ...(isUK ? ['from policyengine.outputs.extra_variables import add_extra_variables'] : []),
    ...(configuresPersonOutputs
      ? [
          'from policyengine.tax_benefit_models.us.analysis import configure_budgetary_impact_variables',
        ]
      : []),
    ...(usesInfinity ? ['import numpy as np'] : []),
    '',
    ...getSideReformCode('baseline', baseline.policy, baseline.dynamic),
    '',
    ...getSideReformCode('reform', reform.policy, reform.dynamic),
    ...(scoped ? ['', `region = ${country}.model.get_region(${JSON.stringify(regionCode)})`] : []),
    '',
    '',
    'def change(baseline, reformed, entity, variable):',
    '    """The weighted total of the reform\'s values minus the baseline\'s."""',
    '    reformed_values = getattr(reformed.output_dataset.data, entity)[variable]',
    '    baseline_values = getattr(baseline.output_dataset.data, entity)[variable]',
    '    return float((reformed_values - baseline_values).sum())',
    '',
    '',
    ...(window ? ['total_budgetary_impact = 0'] : []),
    ...(window && reportsStateRevenue ? ['total_state_revenue_change = 0'] : []),
    `for year in [${years.join(', ')}]:`,
    `    datasets = ${country}.ensure_datasets(years=[year], datasets=[${JSON.stringify(reproduction.datasetName)}])`,
    '    dataset = next(iter(datasets.values()))',
    ...simulationCode('baseline', 'baseline'),
    ...simulationCode('reformed', 'reform'),
    ...(isUK ? UK_BUDGET_EXTRA_VARIABLES_CODE : []),
    ...(configuresPersonOutputs
      ? ['    configure_budgetary_impact_variables(baseline, reformed)']
      : []),
    '    baseline.ensure()',
    '    reformed.ensure()',
    ...getChangeSumCode('tax_revenue_change', taxTerms),
    ...getChangeSumCode('benefit_spending_change', benefitTerms),
    ...(window
      ? [
          '    budgetary_impact = tax_revenue_change - benefit_spending_change',
          '    total_budgetary_impact += budgetary_impact',
          '    print(year, "budgetary impact:", round(budgetary_impact))',
        ]
      : [
          '    print(year, "budgetary impact:", round(tax_revenue_change - benefit_spending_change))',
        ]),
    ...stateRevenueCode,
    ...(window
      ? [
          'print("Total budgetary impact:", round(total_budgetary_impact))',
          ...(reportsStateRevenue
            ? ['print("Total state revenue change:", round(total_state_revenue_change))']
            : []),
        ]
      : []),
  ];
}

/**
 * Generate implementation code for policy/microsimulation
 */
function getImplementationCode(
  type: 'household' | 'policy',
  region: string,
  countryId: string,
  timePeriod: number,
  policy: { baseline: { data: any }; reform: { data: any } },
  dataset: string | null,
  isDefaultDataset: boolean
): string[] {
  if (type !== 'policy') {
    return [];
  }

  const hasBaseline = Object.keys(policy?.baseline?.data || {}).length > 0;
  const hasReform = Object.keys(policy?.reform?.data || {}).length > 0;

  const isNational = region === countryId;
  const year = timePeriod || DEFAULT_YEAR;
  const resolvedDatasetUrl =
    dataset && !isDefaultDataset ? getDatasetUrl(countryId, dataset) : null;

  if (isDefaultUsScopedRegion(countryId, region, dataset, isDefaultDataset)) {
    return getScopedUsRegionImplementationCode(region, year, hasBaseline, hasReform);
  }

  // Place regions use state dataset + place_fips filtering
  if (countryId === 'us' && region.startsWith('place/')) {
    return getPlaceImplementationCode(region, year, hasBaseline, hasReform, resolvedDatasetUrl);
  }

  let datasetText = '';

  if (countryId === 'us' && !isNational) {
    // Prefer an explicitly resolved dataset URL when the backend pinned one.
    datasetText = resolvedDatasetUrl || getSubnationalDatasetUrl(region) || '';
  } else if (resolvedDatasetUrl) {
    // Non-default dataset explicitly selected: include the dataset URL
    datasetText = resolvedDatasetUrl;
  }
  // Default dataset or no dataset: omit dataset= (matches API behavior)

  const datasetSpecifier = datasetText ? `dataset="${datasetText}"` : '';

  const baselineSpecifier = hasBaseline ? 'reform=baseline' : '';
  const baselineComma = hasBaseline && datasetText ? ', ' : '';

  const reformSpecifier = hasReform ? 'reform=reform' : '';
  const reformComma = hasReform && datasetText ? ', ' : '';

  return [
    '',
    '',
    `baseline = Microsimulation(${baselineSpecifier}${baselineComma}${datasetSpecifier})`,
    `reformed = Microsimulation(${reformSpecifier}${reformComma}${datasetSpecifier})`,
    `baseline_income = baseline.calculate("household_net_income", period=${year})`,
    `reformed_income = reformed.calculate("household_net_income", period=${year})`,
    'difference_income = reformed_income - baseline_income',
  ];
}

function getScopedUsRegionImplementationCode(
  region: string,
  year: number,
  hasBaseline: boolean,
  hasReform: boolean
): string[] {
  const baselinePolicyArg = hasBaseline ? '    policy=baseline_policy,' : '';
  const reformPolicyArg = hasReform ? '    policy=reform_policy,' : '';

  return [
    '',
    '',
    `datasets = pe.us.ensure_datasets(years=[${year}])`,
    'dataset = next(iter(datasets.values()))',
    `region = pe.us.model.region_registry.get("${region}")`,
    '',
    'baseline = Simulation(',
    '    dataset=dataset,',
    '    tax_benefit_model_version=pe.us.model,',
    baselinePolicyArg,
    '    scoping_strategy=region.scoping_strategy,',
    ')',
    'reformed = Simulation(',
    '    dataset=dataset,',
    '    tax_benefit_model_version=pe.us.model,',
    reformPolicyArg,
    '    scoping_strategy=region.scoping_strategy,',
    ')',
    'baseline.ensure()',
    'reformed.ensure()',
    'baseline_income = baseline.output_dataset.data.household["household_net_income"]',
    'reformed_income = reformed.output_dataset.data.household["household_net_income"]',
    'difference_income = reformed_income - baseline_income',
  ].filter((line) => line !== '');
}

/**
 * Generate place-level implementation code.
 * Places use the parent state's dataset and filter by place_fips,
 * matching the policyengine package's _filter_us_simulation_by_place().
 */
function getPlaceImplementationCode(
  region: string,
  year: number,
  hasBaseline: boolean,
  hasReform: boolean,
  datasetUrl: string | null = null
): string[] {
  const stateDatasetUrl = datasetUrl || getPlaceStateDatasetUrl(region) || '';
  const placeFips = getPlaceFips(region) || '';

  const baselineReformArg = hasBaseline ? ', reform=baseline' : '';
  const reformReformArg = hasReform ? ', reform=reform' : '';

  return [
    '',
    '',
    '# Load state-level dataset',
    `sim = Microsimulation(dataset="${stateDatasetUrl}")`,
    '',
    `# Filter to place (FIPS ${placeFips})`,
    'hh_place_fips = sim.calculate("place_fips").values',
    'hh_ids = sim.calculate("household_id").values',
    `matching_ids = set(hh_ids[(hh_place_fips == "${placeFips}") | (hh_place_fips == b"${placeFips}")])`,
    'person_hh_ids = sim.calculate("household_id", map_to="person").values',
    'person_mask = pd.Series(person_hh_ids).isin(matching_ids)',
    'subset_df = sim.to_input_dataframe().loc[person_mask]',
    '',
    '# Run simulations on filtered data',
    `baseline = Microsimulation(dataset=subset_df${baselineReformArg})`,
    `reformed = Microsimulation(dataset=subset_df${reformReformArg})`,
    `baseline_income = baseline.calculate("household_net_income", period=${year})`,
    `reformed_income = reformed.calculate("household_net_income", period=${year})`,
    'difference_income = reformed_income - baseline_income',
  ];
}

/**
 * Main function to generate the reproducibility code block
 * Ported directly from v1's getReproducibilityCodeBlock
 */
export function getReproducibilityCodeBlock(
  type: 'household' | 'policy',
  countryId: string,
  policy: PolicyData,
  region: string,
  year: number,
  dataset: string | null = null,
  household: Household | null = null,
  earningVariation: boolean = false,
  isDefaultDataset: boolean = true,
  policyengineVersion: string | null = null
): string[] {
  const usesScopedRegion =
    type === 'policy' && isDefaultUsScopedRegion(countryId, region, dataset, isDefaultDataset);
  return [
    ...getHeaderCode(
      type,
      countryId,
      policy,
      region,
      dataset,
      isDefaultDataset,
      policyengineVersion
    ),
    ...(usesScopedRegion
      ? getPolicyDictCode(policy.baseline.data, 'baseline_policy')
      : getBaselineCode(policy, countryId)),
    ...(usesScopedRegion
      ? getPolicyDictCode(policy.reform.data, 'reform_policy')
      : getReformCode(policy, countryId)),
    ...getSituationCode(type, policy, countryId, year, household, earningVariation),
    ...getImplementationCode(type, region, countryId, year, policy, dataset, isDefaultDataset),
  ];
}

/**
 * Convert v2 Policy[] to v1 policy format for reproducibility code
 * v1 format: { baseline: { data: {...} }, reform: { data: {...} } }
 */
export function convertPoliciesToV1Format(policies?: any[]): {
  baseline: { data: Record<string, any> };
  reform: { data: Record<string, any> };
} {
  const result = {
    baseline: { data: {} as Record<string, any> },
    reform: { data: {} as Record<string, any> },
  };

  if (!policies || policies.length === 0) {
    return result;
  }

  // First policy is baseline, second (if exists) is reform
  const baselinePolicy = policies[0];
  const reformPolicy = policies.length > 1 ? policies[1] : null;

  // Convert baseline parameters
  if (baselinePolicy?.parameters) {
    for (const param of baselinePolicy.parameters) {
      const paramData: Record<string, any> = {};
      for (const interval of param.values || []) {
        const key = `${interval.startDate}.${interval.endDate}`;
        paramData[key] = interval.value;
      }
      if (Object.keys(paramData).length > 0) {
        result.baseline.data[param.name] = paramData;
      }
    }
  }

  // Convert reform parameters
  if (reformPolicy?.parameters) {
    for (const param of reformPolicy.parameters) {
      const paramData: Record<string, any> = {};
      for (const interval of param.values || []) {
        const key = `${interval.startDate}.${interval.endDate}`;
        paramData[key] = interval.value;
      }
      if (Object.keys(paramData).length > 0) {
        result.reform.data[param.name] = paramData;
      }
    }
  }

  return result;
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
