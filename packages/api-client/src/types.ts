/** The countries the dashboard API serves. */
export type Country = "us" | "uk";

/** A household in PolicyEngine's situation format. */
export type Household = Record<string, unknown>;

/**
 * Parameter changes, keyed by parameter path, each mapping a period such as
 * "2026-01-01.2100-12-31" to a value.
 */
export type PolicyParameters = Record<string, unknown>;

export interface HouseholdCalculationRequest {
  readonly country: Country;
  readonly household: Household;
  /** Parameter changes to apply; current law when omitted. */
  readonly policy?: PolicyParameters;
}

/** A comparison of a reform with a baseline across a region's economy. */
export interface EconomyComparisonRequest {
  readonly country: Country;
  /**
   * API v2's code for the region: "us", "uk", or a part of the country such
   * as "state/mo".
   */
  readonly region: string;
  /** A four-digit year. */
  readonly year: number | string;
  /**
   * The reform's parameter changes, at least one. An infinite value is the
   * text "Infinity" or "-Infinity": JSON has no infinite number.
   */
  readonly reform: PolicyParameters;
  /** The baseline's parameter changes; current law when omitted or empty. */
  readonly baseline?: PolicyParameters;
}

/**
 * Every answer from the dashboard API, except the start of an economy
 * comparison's and the parameter search file.
 */
export interface DashboardApiAnswer<Result = unknown> {
  readonly status: "ok" | "error" | "computing";
  readonly message: string | null;
  readonly result: Result | null;
  /** Further fields, if the dashboard API adds any. */
  readonly [field: string]: unknown;
}

export interface RequestOptions {
  readonly signal?: AbortSignal;
}

export interface EconomyComparisonPollOptions extends RequestOptions {
  /**
   * How long to wait between reads while the comparison is computing, and
   * after a gateway failure with no Retry-After; also the shortest wait
   * after a 429, if longer than a second. A finite number, 0 or more, or
   * compareEconomy rejects with RangeError.
   */
  readonly intervalMilliseconds?: number;
  /**
   * How long after the call to keep polling before giving up: a number, 0
   * or more, or Infinity, or compareEconomy rejects with RangeError.
   */
  readonly timeoutMilliseconds?: number;
  /** Called with each "computing" answer, for progress displays. */
  readonly onProgress?: (answer: DashboardApiAnswer) => void;
}

/** A parameter's value under current law, from one date until another. */
export interface CatalogDatedValue {
  /** ISO text, such as "2025-10-01T00:00:00Z". */
  readonly start_date: string;
  /** ISO text, or null when the value has no end yet. */
  readonly end_date: string | null;
  readonly value: unknown;
}

/** A variable the model computes or takes as input. */
export interface CatalogVariable {
  readonly id: string;
  readonly name: string;
  readonly label: string | null;
  /** Such as "person", "tax_unit" or "household". */
  readonly entity: string;
  readonly description: string | null;
  readonly data_type: string | null;
  readonly possible_values: readonly string[] | null;
  readonly default_value: unknown;
  /** The variables summed into this one. */
  readonly adds: readonly string[] | null;
  /** The variables subtracted from this one. */
  readonly subtracts: readonly string[] | null;
  readonly is_input_variable: boolean | null;
  readonly hidden_input: boolean | null;
  readonly module_name: string | null;
  /**
   * The parameter that gives `adds`, when the model takes the list from one;
   * `part_parameter_values` has that parameter's values.
   */
  readonly adds_parameter_path: string | null;
  /** The same for `subtracts`. */
  readonly subtracts_parameter_path: string | null;
  /** The values of a variable that has a fixed set of them. */
  readonly enum_values:
    | readonly {
        readonly value: string;
        readonly label: string | number | boolean | null;
      }[]
    | null;
  /** Such as "currency-USD" or "/1". */
  readonly unit: string | null;
  /** "year", "month", "day" or "eternity". */
  readonly definition_period: string | null;
}

/** Every variable of a country's model, sorted by name as API v2's database sorts text, not as JavaScript's sort() does. */
export interface CatalogVariables {
  readonly policyengine_version: string;
  readonly catalog_format: number | null;
  readonly variables: readonly CatalogVariable[];
  /** By parameter: the values that variables' parameter paths refer to. */
  readonly part_parameter_values: Readonly<
    Record<string, readonly CatalogDatedValue[]>
  >;
}

/** A parameter with its values under current law, in date order. */
export interface CatalogParameter {
  readonly id: string;
  /** Its path, such as "gov.irs.credits.ctc.amount.base[0].amount". */
  readonly name: string;
  readonly label: string | null;
  readonly description: string | null;
  readonly data_type: string | null;
  readonly unit: string | null;
  /** The period its value is for, such as "month"; null when none is given. */
  readonly period: string | null;
  /** Whether a reform of an economy may change it. */
  readonly economy: boolean | null;
  /** Whether a reform of a household may change it. */
  readonly household: boolean | null;
  readonly values: readonly CatalogDatedValue[];
}

/** A folder or a parameter directly in a folder of parameters. */
export interface CatalogParameterChild {
  readonly path: string;
  readonly label: string;
  /** "node" for a folder. */
  readonly type: "node" | "parameter";
  /** How many items are directly in a folder; null for a parameter. */
  readonly child_count: number | null;
  /**
   * How many logical parameters a folder holds, as the model explorer's folder
   * cards count them; null for a parameter. A bracket schedule, or a parameter
   * broken down by household size or by a code in capitals such as a region,
   * is one logical parameter, whose path leaves out the bracket and the
   * breakdown. A folder counts the logical parameters whose path is the folder
   * itself or below it, and a folder that holds only parts of one logical
   * parameter above it, such as one region of a breakdown, counts 1.
   * Parameters whose name contains ".abolition" aren't counted.
   */
  readonly logical_parameter_count: number | null;
  /** A folder's description; a parameter's own is in `parameter`. */
  readonly description: string | null;
  /** A parameter without its values; null for a folder. */
  readonly parameter: Omit<CatalogParameter, "values"> | null;
}

/** The parameters that a request named, sorted by name as API v2's database sorts text, not as JavaScript's sort() does. */
export interface CatalogParameters {
  readonly policyengine_version: string;
  readonly catalog_format: number | null;
  readonly parameters: readonly CatalogParameter[];
  /** By path: the label of each folder above the parameters. */
  readonly node_labels: Readonly<Record<string, string | null>>;
  /** The names that the model has no parameter for. */
  readonly missing_names: readonly string[];
}

/** Every dynamic parameter of a country's model, sorted by name as API v2's database sorts text, not as JavaScript's sort() does. */
export interface CatalogDynamicParameters {
  readonly policyengine_version: string;
  readonly catalog_format: number | null;
  readonly parameters: readonly CatalogParameter[];
  /** By path: the label of each folder above the parameters. */
  readonly node_labels: Readonly<Record<string, string | null>>;
  /** By path, with the keys of node_labels: each folder's description, or null when it has none. */
  readonly node_descriptions: Readonly<Record<string, string | null>>;
}

/**
 * Format 2 of the file that a search of policy parameters reads. It lists the
 * parameters under "gov", and the folders there that have a label.
 */
export interface ParameterSearchFile {
  readonly format: 2;
  readonly country_id: string;
  readonly policyengine_version: string;
  /**
   * The parameters that app v3 lets a reform change: those whose economy or
   * household flag is true, apart from those under "gov.abolitions" and those
   * whose name contains "taxsim" or "pycache".
   */
  readonly parameters: readonly {
    readonly path: string;
    readonly label: string | null;
    readonly unit: string | null;
    readonly description: string | null;
    /** Whether app v3 can edit its earliest value, such as a number. */
    readonly editable: boolean;
    /** Only when that changes: the ISO dates from which it does. */
    readonly editable_changes?: readonly {
      readonly start_date: string;
      readonly editable: boolean;
    }[];
  }[];
  /** Every other parameter under "gov", by label only. */
  readonly other_parameters: readonly {
    readonly path: string;
    readonly label: string | null;
  }[];
  /** The folders that have a label: most have none. */
  readonly nodes: readonly {
    readonly path: string;
    readonly label: string;
  }[];
}
