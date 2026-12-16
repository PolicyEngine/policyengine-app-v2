import { useId } from 'react';
import { Label, Stack, Text } from '@/components/ui';
import { countiesOfState, useUSCounties } from '@/libs/usCounties';
import type { Household } from '@/models/Household';
import {
  getModelMetadataError,
  offersSPMGeographyChoice,
  type SPMModelMetadata,
} from '@/utils/spmSelection';

const SELECT_CLASSES = 'tw:w-full tw:rounded-md tw:border tw:border-input tw:bg-background tw:p-sm';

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
      <select
        id={id}
        className={SELECT_CLASSES}
        value={selection?.geography_kind ?? ''}
        disabled={disabled || isReadOnly || unavailable}
        onChange={(event) => {
          const kind = event.target.value;
          if (kind === 'national' || kind === 'county') {
            const { geography_id: _area, ...settings } = selection ?? {};
            onChange(household.withSPM({ ...settings, geography_kind: kind }));
          }
        }}
      >
        <option value="" disabled>
          Choose a threshold
        </option>
        <option value="national">National threshold</option>
        <option value="county">Local threshold for your county</option>
        {selection?.geography_kind === 'metro' && (
          <option value="metro">Local threshold for SPM area {selection.geography_id}</option>
        )}
      </select>
      {unavailable && (
        <Text size="sm" role="alert">
          This version of the model can&apos;t use these thresholds.
        </Text>
      )}
      {selection?.geography_kind === 'county' &&
        households.map((group, index) => {
          // The household's State field lists its counties; the choice writes the
          // chosen county's FIPS code, which the model's local thresholds read.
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
          const stateCounties = counties ? countiesOfState(counties, stateCode) : [];
          // A county outside the state (the state changed since) is not chosen.
          const chosen = stateCounties.find(({ fips }) => fips === String(county ?? ''));
          const countyId = `${id}-county-${index}`;
          return (
            <Stack key={group.key} gap="xs">
              <Label htmlFor={countyId}>
                {/* The household's key only tells one from another. */}
                County{households.length > 1 && ` (${group.key})`}
              </Label>
              <select
                id={countyId}
                className={SELECT_CLASSES}
                value={chosen?.fips ?? ''}
                disabled={
                  disabled || isReadOnly || unavailable || !stateCode || stateCounties.length === 0
                }
                onChange={(event) =>
                  onChange(
                    household.setGroupVariableAtYear(
                      'households',
                      group.key,
                      'county_fips',
                      year,
                      event.target.value
                    )
                  )
                }
              >
                <option value="" disabled>
                  {!stateCode
                    ? 'Choose your state first'
                    : countiesFailed
                      ? 'No counties loaded'
                      : !counties
                        ? 'Loading counties…'
                        : stateCounties.length === 0
                          ? 'No counties listed for this state'
                          : 'Choose a county'}
                </option>
                {stateCounties.map(({ fips, name }) => (
                  <option key={fips} value={fips}>
                    {name}
                  </option>
                ))}
              </select>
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
