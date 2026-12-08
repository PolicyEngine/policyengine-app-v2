import { useId, useRef, useState } from 'react';
import { Input, Label, Stack, Text } from '@/components/ui';
import { normalizeValidUsCountyFips } from '@/data/geoCompatibility';
import type { Household } from '@/models/Household';
import { getModelMetadataError, type SPMModelMetadata } from '@/utils/spmSelection';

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
  const [countyDrafts, setCountyDrafts] = useState<Record<string, string>>({});
  const [countyErrors, setCountyErrors] = useState<Record<string, string | null>>({});
  const [trackedHousehold, setTrackedHousehold] = useState<Household>(household);
  const lastEmittedHouseholdRef = useRef<Household | null>(null);
  if (household !== trackedHousehold) {
    setTrackedHousehold(household);
    if (household !== lastEmittedHouseholdRef.current) {
      setCountyDrafts({});
      setCountyErrors({});
    }
  }
  const emitChange = (next: Household) => {
    lastEmittedHouseholdRef.current = next;
    onChange(next);
  };
  const metadataError = getModelMetadataError(household.countryId, metadata);
  if (metadataError) {
    return (
      <Text size="sm" role="status">
        {metadataError}
      </Text>
    );
  }
  if (household.countryId !== 'us' || (!metadata?.spm?.available && !household.spm)) {
    return null;
  }

  const selection = household.spm;
  const unavailable = metadata?.spm?.available !== true;
  return (
    <Stack gap="sm">
      <Label htmlFor={id}>Supplemental Poverty Measure geography</Label>
      <Text size="sm" c="dimmed">
        Choose national poverty thresholds or local thresholds for your county. A state alone does
        not identify a local SPM area. This choice affects poverty measures and related benefit
        calculations.
      </Text>
      <select
        id={id}
        className="tw:w-full tw:rounded-md tw:border tw:border-input tw:bg-background tw:p-sm"
        value={selection?.geography_kind ?? ''}
        disabled={disabled || isReadOnly || unavailable}
        onChange={(event) => {
          const kind = event.target.value;
          if (kind === 'national' || kind === 'county') {
            setCountyDrafts({});
            setCountyErrors({});
            const { geography_id: _area, ...settings } = selection ?? {};
            emitChange(household.withSPM({ ...settings, geography_kind: kind }));
          }
        }}
      >
        <option value="" disabled>
          Choose SPM geography
        </option>
        <option value="national">National thresholds</option>
        <option value="county">Local thresholds by county</option>
        {selection?.geography_kind === 'metro' && (
          <option value="metro">SPM area: {selection.geography_id}</option>
        )}
      </select>
      {unavailable && (
        <Text size="sm" role="alert">
          These SPM settings require a certified model release.
        </Text>
      )}
      {selection?.geography_kind === 'county' &&
        household.getGroups('households').map((group) => {
          const county = household.getGroupVariableAtYear(
            'households',
            group.key,
            'county_fips',
            year
          );
          const storedCountyStr = county === undefined || county === null ? '' : String(county);
          const invalidDraft = household.getInvalidSpmCountyDraft(group.key);
          const displayCounty =
            group.key in countyDrafts
              ? countyDrafts[group.key]
              : invalidDraft !== undefined
                ? invalidDraft
                : storedCountyStr;
          const countyError =
            group.key in countyErrors
              ? countyErrors[group.key]
              : invalidDraft !== undefined && invalidDraft.trim() !== ''
                ? 'Enter a valid five-digit US county FIPS code.'
                : null;
          const countyId = `${id}-${group.key}`;
          return (
            <Stack key={group.key} gap="xs">
              <Label htmlFor={countyId}>County FIPS code ({group.key})</Label>
              <Input
                id={countyId}
                value={displayCounty}
                inputMode="numeric"
                maxLength={5}
                placeholder="Five digits, including leading zeros"
                disabled={disabled || isReadOnly || unavailable}
                aria-invalid={Boolean(countyError)}
                onChange={(event) => {
                  const nextVal = event.target.value;
                  const trimmed = nextVal.trim();
                  if (trimmed === '') {
                    setCountyDrafts((prev) => {
                      const next = { ...prev };
                      delete next[group.key];
                      return next;
                    });
                    setCountyErrors((prev) => ({ ...prev, [group.key]: null }));
                    emitChange(
                      household
                        .withInvalidSpmCountyDraft(group.key, null)
                        .setGroupVariableAtYear('households', group.key, 'county_fips', year, '')
                    );
                    return;
                  }
                  if (/^\d{5}$/.test(trimmed)) {
                    const validCounty = normalizeValidUsCountyFips(trimmed);
                    if (validCounty) {
                      setCountyDrafts((prev) => {
                        const next = { ...prev };
                        delete next[group.key];
                        return next;
                      });
                      setCountyErrors((prev) => ({ ...prev, [group.key]: null }));
                      emitChange(
                        household
                          .withInvalidSpmCountyDraft(group.key, null)
                          .setGroupVariableAtYear(
                            'households',
                            group.key,
                            'county_fips',
                            year,
                            validCounty
                          )
                      );
                    } else {
                      setCountyDrafts((prev) => ({ ...prev, [group.key]: nextVal }));
                      setCountyErrors((prev) => ({
                        ...prev,
                        [group.key]: 'Enter a valid five-digit US county FIPS code.',
                      }));
                      emitChange(household.withInvalidSpmCountyDraft(group.key, nextVal));
                    }
                    return;
                  }
                  setCountyDrafts((prev) => ({ ...prev, [group.key]: nextVal }));
                  if (/[^\d]/.test(trimmed)) {
                    setCountyErrors((prev) => ({
                      ...prev,
                      [group.key]: 'Enter a valid five-digit US county FIPS code.',
                    }));
                  } else {
                    setCountyErrors((prev) => ({ ...prev, [group.key]: null }));
                  }
                  emitChange(household.withInvalidSpmCountyDraft(group.key, nextVal));
                }}
                onBlur={() => {
                  const trimmed = displayCounty.trim();
                  if (
                    trimmed !== '' &&
                    (!/^\d{5}$/.test(trimmed) || !normalizeValidUsCountyFips(trimmed))
                  ) {
                    setCountyErrors((prev) => ({
                      ...prev,
                      [group.key]: 'Enter a valid five-digit US county FIPS code.',
                    }));
                    if (household.getInvalidSpmCountyDraft(group.key) !== displayCounty) {
                      emitChange(household.withInvalidSpmCountyDraft(group.key, displayCounty));
                    }
                  }
                }}
              />
              {countyError && (
                <Text size="sm" role="alert">
                  {countyError}
                </Text>
              )}
            </Stack>
          );
        })}
    </Stack>
  );
}
