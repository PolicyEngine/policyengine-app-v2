import { useId } from 'react';
import {
  Label,
  SearchableSelect,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Stack,
  Text,
} from '@/components/ui';
import { countyChoices, US_STATE_NAMES, useUSCounties } from '@/libs/usCounties';
import type { Household } from '@/models/Household';
import {
  getModelMetadataError,
  offersSPMGeographyChoice,
  type SPMModelMetadata,
} from '@/utils/spmSelection';

/** Both lists are the shared drop-down list, at most 320 px wide. */
const LIST_WIDTH = 'tw:max-w-80';

interface Props {
  household: Household;
  year: string;
  metadata?: SPMModelMetadata;
  onChange: (household: Household) => void;
  disabled?: boolean;
  isReadOnly?: boolean;
}

export default function SPMGeographyChoice({
  household,
  year,
  metadata,
  onChange,
  disabled,
  isReadOnly,
}: Props) {
  const id = useId();
  // The county lists load only once local thresholds are chosen.
  const { counties, failed: countiesFailed } = useUSCounties(
    household.countryId === 'us' && household.spm?.geography_kind === 'county'
  );
  const metadataError = getModelMetadataError(household.countryId, metadata);
  if (metadataError) {
    return (
      <Text size="sm" role="status">
        {metadataError}
      </Text>
    );
  }
  if (!offersSPMGeographyChoice(household, metadata)) {
    return null;
  }

  const selection = household.spm;
  const unavailable = metadata?.spm?.available !== true;
  const households = household.getGroups('households');
  return (
    <Stack gap="sm">
      <Label htmlFor={id}>Supplemental Poverty Measure (SPM) geography</Label>
      <Text size="sm" c="dimmed">
        The Supplemental Poverty Measure counts a household as in poverty when its resources are
        below a monetary threshold. Use the national threshold, or one adjusted for housing costs in
        your county. Your choice affects poverty results and some benefits.
      </Text>
      <Select
        value={selection?.geography_kind ?? ''}
        disabled={disabled || isReadOnly || unavailable}
        onValueChange={(kind) => {
          if (kind === 'national' || kind === 'county') {
            const { geography_id: _area, ...settings } = selection ?? {};
            onChange(household.withSPM({ ...settings, geography_kind: kind }));
          }
        }}
      >
        <SelectTrigger id={id} className={LIST_WIDTH}>
          <SelectValue placeholder="Select" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="national">National threshold</SelectItem>
          <SelectItem value="county">Local threshold for your county</SelectItem>
          {selection?.geography_kind === 'metro' && (
            <SelectItem value="metro">
              Local threshold for SPM area {selection.geography_id}
            </SelectItem>
          )}
        </SelectContent>
      </Select>
      {unavailable && (
        <Text size="sm" role="alert">
          This version of the model can&apos;t use these thresholds.
        </Text>
      )}
      {selection?.geography_kind === 'county' &&
        households.map((group, index) => {
          // With a State, the list holds that state's counties; without one,
          // every county, named with its state, and choosing one sets the
          // State too. It writes the chosen county's FIPS code, which the
          // model's local thresholds read.
          const state = household.getGroupVariableAtYear(
            'households',
            group.key,
            'state_name',
            year
          );
          const stateCode = typeof state === 'string' && state ? state : null;
          const county = household.getGroupVariableAtYear(
            'households',
            group.key,
            'county_fips',
            year
          );
          const choices = counties ? countyChoices(counties, stateCode) : [];
          // A county outside the state (the state changed since) is not chosen.
          const chosen = choices.find(({ fips }) => fips === String(county ?? ''));
          const countyId = `${id}-county-${index}`;
          return (
            <Stack key={group.key} gap="xs">
              <Label htmlFor={countyId}>
                {/* The household's key only tells one from another. */}
                County{households.length > 1 && ` (${group.key})`}
              </Label>
              <SearchableSelect
                id={countyId}
                className={LIST_WIDTH}
                value={chosen?.fips ?? ''}
                // The search also finds a county by its state's code or name.
                options={choices.map(({ fips, label, state: countyState }) => ({
                  value: fips,
                  label,
                  keywords: [countyState, US_STATE_NAMES[countyState] ?? countyState],
                }))}
                searchPlaceholder="Search counties"
                emptyMessage={
                  choices.length === 0 ? 'No counties listed for this state' : 'No matching county'
                }
                disabled={disabled || isReadOnly || unavailable || !counties}
                onValueChange={(fips) => {
                  const picked = choices.find((choice) => choice.fips === fips);
                  let next = household.setGroupVariableAtYear(
                    'households',
                    group.key,
                    'county_fips',
                    year,
                    fips
                  );
                  if (!stateCode && picked) {
                    next = next.setGroupVariableAtYear(
                      'households',
                      group.key,
                      'state_name',
                      year,
                      picked.state
                    );
                  }
                  onChange(next);
                }}
              />
            </Stack>
          );
        })}
      {selection?.geography_kind === 'county' && countiesFailed && (
        <Text size="sm" role="alert">
          The list of counties could not be loaded. Reload the page to try again.
        </Text>
      )}
    </Stack>
  );
}
