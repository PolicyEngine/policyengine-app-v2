import { useId } from 'react';
import { Input, Label, Stack, Text } from '@/components/ui';
import type { Household } from '@/models/Household';
import {
  getModelMetadataError,
  offersSPMGeographyChoice,
  type SPMModelMetadata,
} from '@/utils/spmSelection';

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
        className="tw:w-full tw:rounded-md tw:border tw:border-input tw:bg-background tw:p-sm"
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
        households.map((group) => {
          const county = household.getGroupVariableAtYear(
            'households',
            group.key,
            'county_fips',
            year
          );
          const countyId = `${id}-${group.key}`;
          return (
            <Stack key={group.key} gap="xs">
              <Label htmlFor={countyId}>
                {/* The household's key only tells one from another. */}
                County FIPS code{households.length > 1 && ` (${group.key})`}
              </Label>
              <Input
                id={countyId}
                value={county === undefined || county === null ? '' : String(county)}
                inputMode="numeric"
                maxLength={5}
                placeholder="Five digits, for example 06037"
                disabled={disabled || isReadOnly || unavailable}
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
              />
            </Stack>
          );
        })}
    </Stack>
  );
}
