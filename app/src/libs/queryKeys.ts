export const policyAssociationKeys = {
  all: ['policy-associations'] as const,
  byUser: (userId: string, countryId?: string) =>
    countryId
      ? ([...policyAssociationKeys.all, 'user_id', userId, 'country', countryId] as const)
      : ([...policyAssociationKeys.all, 'user_id', userId] as const),
  byPolicy: (policyId: string) => [...policyAssociationKeys.all, 'policy_id', policyId] as const,
  specific: (userId: string, policyId: string, countryId?: string) =>
    countryId
      ? ([
          ...policyAssociationKeys.all,
          'specific',
          userId,
          policyId,
          'country',
          countryId,
        ] as const)
      : ([...policyAssociationKeys.all, 'specific', userId, policyId] as const),
};

export const householdAssociationKeys = {
  all: ['household-associations'] as const,
  byUser: (userId: string, countryId?: string) =>
    countryId
      ? ([...householdAssociationKeys.all, 'user_id', userId, 'country', countryId] as const)
      : ([...householdAssociationKeys.all, 'user_id', userId] as const),
  byHousehold: (householdId: string) =>
    [...householdAssociationKeys.all, 'household_id', householdId] as const,
  specific: (userId: string, householdId: string, countryId?: string) =>
    countryId
      ? ([
          ...householdAssociationKeys.all,
          'specific',
          userId,
          householdId,
          'country',
          countryId,
        ] as const)
      : ([...householdAssociationKeys.all, 'specific', userId, householdId] as const),
};

export const simulationAssociationKeys = {
  all: ['simulation-associations'] as const,
  byUser: (userId: string, countryId?: string) =>
    countryId
      ? ([...simulationAssociationKeys.all, 'user_id', userId, 'country', countryId] as const)
      : ([...simulationAssociationKeys.all, 'user_id', userId] as const),
  bySimulation: (simulationId: string) =>
    [...simulationAssociationKeys.all, 'simulation_id', simulationId] as const,
  specific: (userId: string, simulationId: string) =>
    [...simulationAssociationKeys.all, 'specific', userId, simulationId] as const,
};

export const reportAssociationKeys = {
  all: ['report-associations'] as const,
  byUser: (userId: string, countryId?: string) =>
    countryId
      ? ([...reportAssociationKeys.all, 'user_id', userId, 'country', countryId] as const)
      : ([...reportAssociationKeys.all, 'user_id', userId] as const),
  byReport: (reportId: string) => [...reportAssociationKeys.all, 'report_id', reportId] as const,
  specific: (userId: string, reportId: string) =>
    [...reportAssociationKeys.all, 'specific', userId, reportId] as const,
  byUserReportId: (userReportId: string) =>
    [...reportAssociationKeys.all, 'user_report_id', userReportId] as const,
};

// Keep your existing keys unchanged
export const policyKeys = {
  all: ['policies'] as const,
  byId: (policyId: string) => [...policyKeys.all, 'policy_id', policyId] as const,
  byUser: (userId: string) => [...policyKeys.all, 'user_id', userId] as const,
};

/**
 * A v1 policy as `GET /{country}/policy/{id}` returns it, per country:
 * its raw parameter map and the parameters the model no longer has. Saved
 * reforms and v3 reports read policies through it, once each.
 */
export const v1PolicyKey = (countryId: string, policyId: string) =>
  ['v1-policy', countryId, policyId] as const;

/** How long a fetched v1 policy stays cached without a reader. */
export const V1_POLICY_GC_TIME = 30 * 60 * 1000;

/** A v2 policy (`GET /v2/policies/{id}`), per country. */
export const v2PolicyKey = (countryId: string, policyId: string) =>
  ['v2-policy', countryId, policyId] as const;

/** How long a fetched v2 policy stays cached without a reader. */
export const V2_POLICY_GC_TIME = 30 * 60 * 1000;

/** An API v2 dynamic (`GET /v2/dynamics/{id}`), per country. */
export const v2DynamicKey = (countryId: string, dynamicId: string) =>
  ['v2-dynamic', countryId, dynamicId] as const;

/**
 * A v1 household as `GET /{country}/household/{id}` returns it, per country.
 * The admin page's saved household panel reads households through it.
 */
export const v1HouseholdKey = (countryId: string, householdId: string) =>
  ['v1-household', countryId, householdId] as const;

/** How long a fetched v1 household stays cached without a reader. */
export const V1_HOUSEHOLD_GC_TIME = 30 * 60 * 1000;

export const householdKeys = {
  all: ['households'] as const,
  byId: (householdId: string) => [...householdKeys.all, 'household_id', householdId] as const,
  byUser: (userId: string) => [...householdKeys.all, 'user_id', userId] as const,
};

export const geographicAssociationKeys = {
  all: ['geographic-associations'] as const,
  byUser: (userId: string, countryId?: string) =>
    countryId
      ? ([...geographicAssociationKeys.all, 'user', userId, 'country', countryId] as const)
      : ([...geographicAssociationKeys.all, 'user', userId] as const),
  byGeography: (geographyId: string) =>
    [...geographicAssociationKeys.all, 'geography', geographyId] as const,
  specific: (userId: string, geographyId: string) =>
    [...geographicAssociationKeys.all, 'user', userId, 'geography', geographyId] as const,
};

export const simulationKeys = {
  all: ['simulations'] as const,
  byId: (simulationId: string) => [...simulationKeys.all, 'simulation_id', simulationId] as const,
  byUser: (userId: string) => [...simulationKeys.all, 'user_id', userId] as const,
};

export const reportKeys = {
  all: ['reports'] as const,
  byId: (reportId: string) => [...reportKeys.all, 'report_id', reportId] as const,
  byUser: (userId: string) => [...reportKeys.all, 'user_id', userId] as const,
};

export const regionKeys = {
  all: ['regions'] as const,
  byCountry: (countryId: string) => [...regionKeys.all, 'country', countryId] as const,
};

export const calculationKeys = {
  all: ['calculations'] as const,
  byReportId: (reportId: string) => ['calculations', 'report', reportId] as const,
  bySimulationId: (simId: string) => ['calculations', 'simulation', simId] as const,
};

export const householdVariationKeys = {
  all: ['household-variations'] as const,
  byParams: (
    householdId: string,
    policyId: string,
    year: string,
    countryId: string,
    personName = ''
  ) =>
    [
      ...householdVariationKeys.all,
      'household',
      householdId,
      'policy',
      policyId,
      'year',
      year,
      'country',
      countryId,
      'person',
      personName,
    ] as const,
};

/**
 * The Public API's admin user routes, per signed-in session (`subject`), so
 * another account signing in on the same browser never reads them.
 */
export const adminUserKeys = {
  all: (subject: string | null) => ['admin-users', subject] as const,
  /** Every search's key starts with this. */
  searches: (subject: string | null) => [...adminUserKeys.all(subject), 'search'] as const,
  search: (subject: string | null, email: string) =>
    [...adminUserKeys.searches(subject), email] as const,
  user: (subject: string | null, userId: string) =>
    [...adminUserKeys.all(subject), 'user', userId] as const,
  typeChanges: (subject: string | null, userId: string) =>
    [...adminUserKeys.all(subject), 'user-type-changes', userId] as const,
  /** Not under `user`, so a change of the user's type never cancels or overwrites it. */
  savedItems: (subject: string | null, userId: string) =>
    [...adminUserKeys.all(subject), 'saved-items', userId] as const,
};

/**
 * Stored v2 households (`/v2/households`), per country. Stored households
 * never change, so the household run that stores one and the variation
 * charts that read it share one entry.
 */
export const v2StoredHouseholdKeys = {
  all: ['v2-stored-household'] as const,
  byId: (countryId: string, householdId: string) =>
    [...v2StoredHouseholdKeys.all, countryId, householdId] as const,
};

/**
 * A household report's run calculated across earnings (a stored extra
 * calculation of both sides), with the variables it calculates: the
 * Household tab's background variation and both variation charts read it
 * under one key; a variable picked on Varying earnings that the variation
 * lacks has its own.
 */
export const v2HouseholdVariationKeys = {
  all: ['v2-household-variation'] as const,
  /**
   * A household report's run calculated across its head's earnings, both
   * sides, with these variables at each point: one stored extra
   * calculation of the run.
   */
  byRun: (
    countryId: string,
    reportId: string,
    runId: string,
    year: string,
    personName: string | null,
    variables: readonly string[]
  ) =>
    [
      ...v2HouseholdVariationKeys.all,
      countryId,
      reportId,
      runId,
      year,
      personName ?? '',
      variables,
    ] as const,
  /** A household report's run calculated again for more variables, the household as entered (no axes). */
  pointByRun: (countryId: string, reportId: string, runId: string, variables: readonly string[]) =>
    [...v2HouseholdVariationKeys.all, 'point', countryId, reportId, runId, variables] as const,
};
