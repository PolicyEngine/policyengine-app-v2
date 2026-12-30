import { useSelector } from 'react-redux';
import HouseholdInputsTable from '@/components/flagship/household/HouseholdInputsTable';
import { householdSummary } from '@/components/flagship/household/savedHouseholdDisplay';
import { savedOn } from '@/components/flagship/SavedReformView';
import { useAdminSavedHousehold, type AdminSavedHousehold } from '@/hooks/useAdminSavedHousehold';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3VariablesInBackground } from '@/hooks/useV3Variables';
import { isCountryId } from '@/libs/countries';
import type { RootState } from '@/store';
import {
  OtherCountryNote,
  SavedItemHeader,
  SavedItemLoading,
  SavedItemReadError,
} from './AdminSavedItemDialog';

/**
 * One of a user's saved households in the admin page's dialog, read only, as
 * the household's own page shows it: its name, who it describes and when it
 * was saved, then its inputs. Labels, units and options come from the page's
 * country's model, so a household saved in another country shows its inputs
 * by their names in the model, and says so. On API v2 the model's variables
 * load in the background once the dialog opens; until they are in, and if
 * they fail to load, the inputs show the same way.
 */
export default function SavedHouseholdDetails({ household }: { household: AdminSavedHousehold }) {
  useV3VariablesInBackground();
  const countryId = useCurrentCountry();
  const pageVariables = useSelector((state: RootState) => state.metadata.variables);
  const inThisCountry = household.country_id === countryId;
  const variables = inThisCountry ? pageVariables : undefined;
  // Written as the household's own country writes dates, as a saved policy's is.
  const householdCountry = isCountryId(household.country_id) ? household.country_id : countryId;
  const saved = savedOn(household.created_at, householdCountry);
  const read = useAdminSavedHousehold(household);
  return (
    <>
      <SavedItemHeader
        name={household.name}
        summary={
          read.data
            ? `${householdSummary(read.data, householdCountry, variables)} · saved ${saved}`
            : `Saved ${saved}`
        }
      />
      {!inThisCountry && (
        <OtherCountryNote
          subject="household"
          itemCountryId={household.country_id}
          pageCountryId={countryId}
          shownAs="its inputs show without their labels, units or option names"
        />
      )}
      {read.error ? (
        <SavedItemReadError
          subject="household"
          error={read.error}
          onRetry={() => void read.refetch()}
        />
      ) : read.data === undefined ? (
        <SavedItemLoading subject="household" />
      ) : (
        <HouseholdInputsTable household={read.data} variables={variables} />
      )}
    </>
  );
}
