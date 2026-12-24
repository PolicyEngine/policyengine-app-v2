import type { DraftProvision } from '@/libs/draftReform';
import { Household } from '@/models/Household';
import {
  FAMILY_HOUSEHOLD,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_IDS,
  SAVED_HOUSEHOLD_YEAR,
  TWO_YEAR_FAMILY_HOUSEHOLD,
} from '@/tests/fixtures/api/savedHouseholdMocks';

/** Build's draft in a test: the US, with a reform and a dynamic already in it. */
export const DRAFT_HOUSEHOLD_COUNTRY = 'us' as const;

/** A change to the child tax credit, as Build holds it. */
export const CTC_DRAFT_PROVISION: DraftProvision = {
  path: 'gov.irs.credits.ctc.amount.base',
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 3000,
};

/** A labour supply response among the draft's dynamics. */
export const INCOME_ELASTICITY_DRAFT_DYNAMIC: DraftProvision = {
  path: 'gov.simulation.labor_supply_responses.elasticities.income',
  breadcrumb: 'Labour supply responses → Income elasticity',
  unit: null,
  baselineValue: 0,
  value: -0.05,
};

/** A new household, as Build's section starts one. */
export const NEW_DRAFT_HOUSEHOLD = Household.starter('us', SAVED_HOUSEHOLD_YEAR);

/** The name typed for the household in Build's section. */
export const DRAFT_HOUSEHOLD_NAME = 'Our family in Build';

/**
 * The family with its inputs in the saved households' year but its default
 * year (`Household.year`) the year before: API v2 would calculate it in
 * that earlier year, so a report in the inputs' year needs it copied.
 */
export const FAMILY_WITH_EARLIER_DEFAULT_YEAR = Household.fromAppInput({
  ...FAMILY_HOUSEHOLD.toJSON(),
  year: Number(SAVED_HOUSEHOLD_YEAR) - 1,
});

/**
 * A household with no age for "you": API v2 could copy it into another
 * year (`householdCopyRefusal` lets it through), but the editor's
 * `copyHouseholdToYear` refuses it.
 */
export const HOUSEHOLD_WITHOUT_AN_AGE = Household.fromAppInput({
  countryId: 'us',
  year: Number(SAVED_HOUSEHOLD_YEAR),
  householdData: {
    people: { you: { employment_income: { [SAVED_HOUSEHOLD_YEAR]: 30000 } } },
  },
});

/** HOUSEHOLD_WITHOUT_AN_AGE once the reader sets an age for "you" in the builder. */
export const HOUSEHOLD_WITH_THE_AGE_SET = Household.fromAppInput({
  countryId: 'us',
  year: Number(SAVED_HOUSEHOLD_YEAR),
  householdData: {
    people: {
      you: {
        age: { [SAVED_HOUSEHOLD_YEAR]: 40 },
        employment_income: { [SAVED_HOUSEHOLD_YEAR]: 30000 },
      },
    },
  },
});

/** What `copyHouseholdToYear` says of HOUSEHOLD_WITHOUT_AN_AGE. */
export const NO_AGE_COPY_REFUSAL =
  'This household structure does not identify a calculation year supported by this editor. Re-create the household for the selected year in the household builder before running it.';

/** The saved family, picked in Build's section. */
export const PICKED_FAMILY = {
  household: FAMILY_HOUSEHOLD.toJSON(),
  name: 'Our family',
  savedHouseholdId: SAVED_HOUSEHOLD_IDS.FAMILY,
};

/** A saved household with inputs in two years: no report year can take a copy of it. */
export const SAVED_TWO_YEAR_FAMILY = {
  ...SAVED_FAMILY,
  id: '99999999-9999-4999-8999-999999999999',
  label: 'Two years of earnings',
  household: TWO_YEAR_FAMILY_HOUSEHOLD,
};

/** What the list of saved households says of SAVED_TWO_YEAR_FAMILY, in SAVED_HOUSEHOLD_YEAR. */
export const TWO_YEAR_COPY_REFUSAL = `Has inputs for more than one year, so it can't be copied into ${SAVED_HOUSEHOLD_YEAR}`;

/** The new household after the reader sets earnings in the builder: nothing saved holds it. */
export const EDITED_NEW_HOUSEHOLD = NEW_DRAFT_HOUSEHOLD.setPersonVariableAtYear(
  'you',
  'employment_income',
  SAVED_HOUSEHOLD_YEAR,
  30000
);

/** What Build asks before another household replaces one whose values are not saved. */
export const REPLACE_HOUSEHOLD_QUESTION = (next: string) =>
  `The household described in this draft is not saved. Replace it with ${next}?`;
