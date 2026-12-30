import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import CopyHouseholdIntoYearDialog from '@/components/flagship/household/CopyHouseholdIntoYearDialog';
import HouseholdBuilderPanel from '@/components/flagship/household/HouseholdBuilderPanel';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  draftHousehold,
  draftYear,
  setDraftHousehold,
  setDraftPopulation,
  type DraftReform,
} from '@/libs/draftReform';
import {
  copyHouseholdToYear,
  householdCopyRefusal,
  householdMatchesReportYear,
  householdSetUpYear,
} from '@/libs/flagship/copyHouseholdToYear';
import { UNTITLED_HOUSEHOLD } from '@/libs/flagship/draftLabels';
import type { Household } from '@/models/Household';
import DraftSection, { SECTION_BOX } from './DraftSection';

const SMALL_TEXT = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

const HOUSEHOLD_NAME_MAX_LENGTH = 60;

/**
 * Build's household section, under the reform while the run is on one
 * household: the frame the reform's section has (DraftSection), which
 * names the household, over the household builder. It starts open for a
 * new household, which is described here, and closed for a saved one,
 * which already is. Every change goes to the draft, which the run bar
 * runs as a household report.
 *
 * API v2 calculates a household report in the household's own year, so a
 * household set up for another year than the report's is copied into it
 * first: the section asks, with the dialog the economy report's Household
 * tab uses, when such a household comes in (chosen, or kept in the draft)
 * and when the report's year changes. Until it is copied the builder edits
 * it in its own year, and the run bar's report buttons stay off; Cancel
 * says so, with "Ask again". A household that cannot be copied says why.
 * While the draft is being saved the question waits.
 * All of this shows whether the section is open or closed.
 */
export default function HouseholdPanel({
  draft,
  choices = 0,
  saving = false,
}: {
  draft: DraftReform;
  /**
   * How many times a household has been chosen in the Population menu:
   * each choice opens or closes the section, and asks about the year,
   * afresh, even one of the household already in the draft.
   */
  choices?: number;
  /**
   * The draft is being saved, or its report started, and the page is
   * locked. The question about the year is drawn over the page, where the
   * lock doesn't reach, and copying changes the draft the save took.
   */
  saving?: boolean;
}) {
  // Open or closed as the reader leaves it, until a household is chosen or
  // the draft is another one. A run that saves the household leaves it too.
  const { startedAt, population } = draft;
  const householdKey = [startedAt, choices].join('|');
  const [open, setOpen] = useState(!population.savedHouseholdId);
  const [openedFor, setOpenedFor] = useState(householdKey);
  if (openedFor !== householdKey) {
    setOpenedFor(householdKey);
    setOpen(!population.savedHouseholdId);
  }
  if (!population.household) {
    return null;
  }

  return (
    <HouseholdDescriptionSection
      name={population.householdName ?? ''}
      onRename={(householdName) =>
        setDraftPopulation({ ...population, scope: 'household', householdName })
      }
      open={open}
      onToggle={() => setOpen((current) => !current)}
    >
      <HouseholdSection draft={draft} choices={choices} open={open} saving={saving} />
    </HouseholdDescriptionSection>
  );
}

/**
 * The section a household is described in, in Build and on a new
 * household's page: the frame the reform's section has, which names the
 * household ("Household: Untitled household" until it is named), over what
 * it holds once the model's variables have loaded.
 */
export function HouseholdDescriptionSection({
  name,
  onRename,
  open,
  onToggle,
  children,
}: {
  name: string;
  onRename: (name: string) => void;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <DraftSection
      title="Household"
      open={open}
      onToggle={onToggle}
      naming={{
        name,
        onRename,
        prompt: UNTITLED_HOUSEHOLD,
        placeholder: 'Name your household',
        inputLabel: 'Household name',
        renameLabel: 'Rename the household',
        maxLength: HOUSEHOLD_NAME_MAX_LENGTH,
      }}
    >
      <V3VariablesGate label="Loading the household builder">{children}</V3VariablesGate>
    </DraftSection>
  );
}

/** The household builder, boxed as the reform's table and the model assumptions' are. */
export function HouseholdBuilderBox(props: ComponentProps<typeof HouseholdBuilderPanel>) {
  return (
    <div style={{ ...SECTION_BOX, padding: `${spacing.lg} ${spacing.lg} ${spacing.sm}` }}>
      <HouseholdBuilderPanel {...props} />
    </div>
  );
}

/**
 * Whether the draft's household was replaced by another one. A change in the
 * builder keeps its saved household's ID, and a run that saves it changes
 * only the ID: either way it is still the same household.
 */
function isAnotherHousehold(
  before: DraftReform['population'],
  after: DraftReform['population']
): boolean {
  return (
    before.savedHouseholdId !== after.savedHouseholdId &&
    JSON.stringify(before.household) !== JSON.stringify(after.household)
  );
}

/** Why the household isn't in the report's year yet, with the way back to the question. */
function NotCopiedMessage({
  message,
  failed = false,
  onAskAgain,
}: {
  message: string;
  /** The copy was tried and refused, not turned down. */
  failed?: boolean;
  onAskAgain: () => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
      <Text
        role={failed ? 'alert' : undefined}
        style={failed ? { ...SMALL_TEXT, color: colors.error } : SMALL_TEXT}
      >
        {message}
      </Text>
      <Button size="sm" variant="ghost" onClick={onAskAgain}>
        Ask again
      </Button>
    </div>
  );
}

/** What the section holds under its header: the year's messages and the builder. */
function HouseholdSection({
  draft,
  choices,
  open,
  saving,
}: {
  draft: DraftReform;
  choices: number;
  open: boolean;
  saving: boolean;
}) {
  const countryId = draft.countryId;
  const year = String(draftYear(draft));
  const population = draft.population;
  const household = useMemo(() => draftHousehold(draft), [draft]);
  // Whether the reader declined to copy the household (Cancel), and why
  // the household editor refused a copy. Both hold for one household in
  // one report year: the section asks again whenever the draft or the
  // report's year changes, even back to a year asked about before, when a
  // household is chosen, here or in another tab, and from "Ask again".
  const askKey = [draft.startedAt, year, choices].join('|');
  const [declined, setDeclined] = useState(false);
  const [copyFailure, setCopyFailure] = useState<string | null>(null);
  const [asked, setAsked] = useState({ askKey, population });
  if (asked.askKey !== askKey || asked.population !== population) {
    setAsked({ askKey, population });
    if (asked.askKey !== askKey || isAnotherHousehold(asked.population, population)) {
      setDeclined(false);
      setCopyFailure(null);
    }
  }

  if (!household) {
    return null;
  }
  const name = population.householdName ?? '';
  const inYear = householdMatchesReportYear(household, year);
  const setUpYear = householdSetUpYear(household);
  const refusal = inYear ? null : householdCopyRefusal(household, year);
  const failure = copyFailure;
  const asking = !inYear && !refusal && !failure && !declined && !saving;
  // Until it is copied, the builder edits the household in its own year,
  // so an edit adds no second year.
  const builderYear = inYear ? year : (setUpYear ?? year);

  const change = (next: Household) =>
    setDraftPopulation({
      ...population,
      scope: 'household',
      household: next.toJSON(),
      householdEdited: true,
    });
  const copy = () => {
    try {
      setDraftHousehold(countryId, {
        household: copyHouseholdToYear(household, year).toJSON(),
        name,
        savedHouseholdId: population.savedHouseholdId,
        edited: population.householdEdited,
      });
    } catch (error) {
      setCopyFailure(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <>
      {!inYear && refusal && (
        <Text role="alert" style={{ ...SMALL_TEXT, color: colors.error }}>
          {refusal}
        </Text>
      )}
      {/* A refused copy can be asked for again once the household is changed (an age set, say). */}
      {!inYear && !refusal && failure && (
        <NotCopiedMessage failed message={failure} onAskAgain={() => setCopyFailure(null)} />
      )}
      {!inYear && !refusal && !failure && declined && (
        <NotCopiedMessage
          message={`This household is set up for ${setUpYear ?? 'another year'}. Copy it into ${year} to create a report.`}
          onAskAgain={() => setDeclined(false)}
        />
      )}

      {open && (
        <HouseholdBuilderBox
          household={household}
          countryId={countryId}
          year={builderYear}
          onChange={change}
        />
      )}

      {asking && (
        <CopyHouseholdIntoYearDialog
          open
          householdName={name.trim() || UNTITLED_HOUSEHOLD}
          // Null only for a household with no default year and no inputs by
          // year, which app v3 never makes.
          householdYear={setUpYear ?? 'another year'}
          reportYear={year}
          onConfirm={copy}
          onCancel={() => setDeclined(true)}
        />
      )}
    </>
  );
}
