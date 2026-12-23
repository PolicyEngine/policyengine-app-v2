import { useId, useMemo, useState } from 'react';
import { IconHome } from '@tabler/icons-react';
import CopyHouseholdIntoYearDialog from '@/components/flagship/household/CopyHouseholdIntoYearDialog';
import HouseholdBuilderPanel from '@/components/flagship/household/HouseholdBuilderPanel';
import HouseholdNameInput from '@/components/flagship/household/HouseholdNameInput';
import SavedHouseholdChoice, {
  type PickedSavedHousehold,
} from '@/components/flagship/household/SavedHouseholdChoice';
import SavedHouseholdPicker from '@/components/flagship/household/SavedHouseholdPicker';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useSavedHouseholds } from '@/hooks/useSavedHouseholds';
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
import type { AssociationCountryId } from '@/types/v2User';

const SMALL_TEXT = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

/**
 * Build's household section, under the reform while the run is on "A
 * household": the household's name, "Add a saved household", and the
 * household builder. Every change goes to the draft, which the run bar
 * runs as a household report.
 *
 * API v2 calculates a household report in the household's own year, so a
 * household set up for another year than the report's is copied into it
 * first: the section asks, with the dialog the economy report's Household
 * tab uses, when such a household comes in (picked, or kept in the draft)
 * and when the report's year changes. Until it is copied the builder edits
 * it in its own year, and the run bar's "Save and run" stays off; Cancel
 * says so, with "Ask again". A household that cannot be copied says why.
 */
export default function HouseholdPanel({ draft }: { draft: DraftReform }) {
  return (
    <V3VariablesGate label="Loading the household builder" heading={<PanelHeading />}>
      <HouseholdSection draft={draft} />
    </V3VariablesGate>
  );
}

function PanelHeading({ id }: { id?: string }) {
  return (
    <h2
      id={id}
      style={{
        margin: 0,
        fontSize: typography.fontSize.lg,
        fontWeight: typography.fontWeight.semibold,
        fontFamily: typography.fontFamily.primary,
        color: colors.text.primary,
      }}
    >
      Household
    </h2>
  );
}

function HouseholdSection({ draft }: { draft: DraftReform }) {
  const titleId = useId();
  const countryId = draft.countryId;
  const year = String(draftYear(draft));
  const population = draft.population;
  const household = useMemo(() => draftHousehold(draft), [draft]);
  const { savedHouseholds } = useSavedHouseholds();
  const [picking, setPicking] = useState(false);
  // Each pick asks again, even of the saved household already in the draft.
  const [picks, setPicks] = useState(0);
  // The household and year the reader declined to copy (Cancel): the
  // section asks again once either changes, or from "Ask again".
  const askKey = [draft.startedAt, population.savedHouseholdId ?? '', year, picks].join('|');
  const [declinedKey, setDeclinedKey] = useState<string | null>(null);
  // A copy the household editor refused, with its reason.
  const [copyFailure, setCopyFailure] = useState<{ key: string; message: string } | null>(null);

  if (!household) {
    return null;
  }
  const name = population.householdName ?? '';
  const inYear = householdMatchesReportYear(household, year);
  const setUpYear = householdSetUpYear(household);
  const refusal = inYear ? null : householdCopyRefusal(household, year);
  const failure = copyFailure?.key === askKey ? copyFailure.message : null;
  const declined = declinedKey === askKey;
  const asking = !inYear && !refusal && !failure && !declined;
  // Until it is copied, the builder edits the household in its own year,
  // so an edit adds no second year.
  const builderYear = inYear ? year : (setUpYear ?? year);

  const change = (next: Household) =>
    setDraftPopulation({ ...population, scope: 'household', household: next.toJSON() });
  const rename = (next: string) =>
    setDraftPopulation({
      ...population,
      scope: 'household',
      householdName: next === UNTITLED_HOUSEHOLD ? '' : next,
    });
  const pick = (picked: PickedSavedHousehold) => {
    const saved = savedHouseholds.find((listed) => listed.id === picked.id);
    if (!saved || saved.unavailable) {
      return;
    }
    setPicking(false);
    setPicks((count) => count + 1);
    setDraftHousehold(countryId, {
      household: saved.household.toJSON(),
      name: saved.label ?? '',
      savedHouseholdId: saved.id,
    });
  };
  const copy = () => {
    try {
      setDraftHousehold(countryId, {
        household: copyHouseholdToYear(household, year).toJSON(),
        name,
        savedHouseholdId: population.savedHouseholdId,
      });
    } catch (error) {
      setCopyFailure({
        key: askKey,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  return (
    <section
      aria-labelledby={titleId}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}
    >
      <header style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
        <PanelHeading id={titleId} />
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <HouseholdNameInput
            name={name || UNTITLED_HOUSEHOLD}
            fallbackName={UNTITLED_HOUSEHOLD}
            onRename={rename}
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          aria-expanded={picking}
          onClick={() => setPicking((open) => !open)}
        >
          <IconHome size={16} aria-hidden />
          Add a saved household
        </Button>
      </header>

      {picking && (
        <SavedHouseholdChoice
          Picker={SavedHouseholdPicker}
          countryId={countryId as AssociationCountryId}
          year={year}
          onSelect={pick}
          onClose={() => setPicking(false)}
        />
      )}

      {!inYear && (refusal || failure) && (
        <Text role="alert" style={{ ...SMALL_TEXT, color: colors.error }}>
          {refusal ?? failure}
        </Text>
      )}
      {!inYear && !refusal && !failure && declined && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
          <Text style={SMALL_TEXT}>
            {`This household is set up for ${setUpYear ?? 'another year'}. Copy it into ${year} to run the report.`}
          </Text>
          <Button size="sm" variant="ghost" onClick={() => setDeclinedKey(null)}>
            Ask again
          </Button>
        </div>
      )}

      <HouseholdBuilderPanel
        household={household}
        countryId={countryId}
        year={builderYear}
        onChange={change}
      />

      {asking && (
        <CopyHouseholdIntoYearDialog
          open
          householdName={name || UNTITLED_HOUSEHOLD}
          // Null only for a household with no default year and no inputs by
          // year, which app v3 never makes.
          householdYear={setUpYear ?? 'another year'}
          reportYear={year}
          onConfirm={copy}
          onCancel={() => setDeclinedKey(askKey)}
        />
      )}
    </section>
  );
}
