/**
 * VariableInput - Renders the appropriate input control based on variable metadata
 *
 * Dynamically selects NumberInput, Select, Switch, or TextInput based on valueType.
 * Uses VariableResolver for entity-aware value getting/setting.
 */

import { useEffect, useRef, useState } from 'react';
import { IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Text,
} from '@/components/ui';
import { isValidUsCdGeoid, isValidUsStateFips } from '@/data/geoCompatibility';
import { colors, typography } from '@/designTokens';
import { coerceGeoBoolean, Household as HouseholdModel } from '@/models/Household';
import { getInputFormattingProps } from '@/utils/householdValues';
import { coerceByValueType } from '@/utils/valueCoercion';
import { getNormalizedVariableMetadata } from '@/utils/variableMetadata';
import {
  GEOGRAPHY_PICKER_INPUT_VARIABLES,
  getValue,
  setValue,
  VariableInfo,
} from '@/utils/VariableResolver';

export interface VariableInputProps {
  variable: VariableInfo;
  household: HouseholdModel;
  metadata: any;
  year: string;
  entityName?: string; // Required for person-level variables
  onChange: (newHousehold: HouseholdModel) => void;
  disabled?: boolean;
  /**
   * A whole-number input takes digits only and steps up and down, by
   * button or arrow key; off, it takes any number, as before.
   */
  wholeNumbers?: boolean;
  /** The input's name for its step buttons, when its label is shown elsewhere. */
  stepLabel?: string;
  /**
   * The input's accessible name, when its label is shown elsewhere and not
   * tied to it. Unset, the input has none of its own, as before.
   */
  ariaLabel?: string;
}

export default function VariableInput({
  variable,
  household,
  metadata,
  year,
  entityName,
  onChange,
  disabled = false,
  wholeNumbers = false,
  stepLabel,
  ariaLabel,
}: VariableInputProps) {
  const resolvedVariable = {
    ...variable,
    ...getNormalizedVariableMetadata(metadata?.variables?.[variable.name]),
    label:
      variable.label !== undefined
        ? variable.label
        : metadata?.variables?.[variable.name]?.label || '',
  };
  const currentValue = getValue(household, resolvedVariable.name, metadata, year, entityName);
  const numericFormatting = getInputFormattingProps(resolvedVariable);
  // A whole-number input shows a whole amount without cents ("45,000", not
  // "45,000.00"); cents typed in still show.
  const displayFormatting =
    wholeNumbers && numericFormatting.decimalScale
      ? { ...numericFormatting, decimalScale: undefined }
      : numericFormatting;
  const isPercentage = resolvedVariable.unit === '/1';
  const isGeoInput =
    GEOGRAPHY_PICKER_INPUT_VARIABLES.has(resolvedVariable.name) ||
    resolvedVariable.name === 'state_name' ||
    resolvedVariable.name === 'block_geoid' ||
    resolvedVariable.name === 'oa_code';
  const isGeoIntInput = isGeoInput && resolvedVariable.valueType === 'int';
  const parsedCurrentNumericValue =
    typeof currentValue === 'number'
      ? currentValue
      : typeof currentValue === 'string' && currentValue.trim() !== ''
        ? parseNumericInput(currentValue)
        : null;
  const isUnsetNumericValue =
    currentValue === null ||
    (isGeoInput && typeof currentValue === 'string' && currentValue.trim() === '');
  const rawNumericValue =
    parsedCurrentNumericValue !== null
      ? parsedCurrentNumericValue
      : typeof resolvedVariable.defaultValue === 'number'
        ? resolvedVariable.defaultValue
        : 0;
  const textValue = currentValue?.toString() || '';
  const editableNumericValue = isPercentage ? rawNumericValue * 100 : rawNumericValue;
  const effectiveEntityName =
    entityName ??
    (resolvedVariable.entity === 'household' || resolvedVariable.entity === 'households'
      ? (Object.keys(household.householdData.households ?? {})[0] ?? '')
      : '');
  const geoDraftKey = `${effectiveEntityName}:${resolvedVariable.name}`;
  const persistedGeoDraft = isGeoInput ? household.getInvalidGeoDraft(geoDraftKey) : undefined;
  const persistedNumericCheck =
    isGeoIntInput && persistedGeoDraft !== undefined
      ? validateGeoIntDraft(resolvedVariable.name, persistedGeoDraft, household, year, entityName)
      : null;
  const persistedNumericError = persistedNumericCheck?.error ?? null;
  const persistedTextCheck =
    isGeoInput &&
    resolvedVariable.valueType !== 'float' &&
    resolvedVariable.valueType !== 'int' &&
    persistedGeoDraft !== undefined
      ? validateGeoTextDraft(resolvedVariable.name, persistedGeoDraft, household, year, entityName)
      : null;
  const persistedTextError = persistedTextCheck?.error ?? null;

  const [isEditingNumericValue, setIsEditingNumericValue] = useState(false);
  const [numericInputValue, setNumericInputValue] = useState(
    persistedGeoDraft !== undefined
      ? persistedGeoDraft
      : isUnsetNumericValue
        ? ''
        : formatNumericDisplay(editableNumericValue, displayFormatting)
  );
  const [numericInputError, setNumericInputError] = useState<string | null>(persistedNumericError);
  const [isEditingTextValue, setIsEditingTextValue] = useState(false);
  const [textInputValue, setTextInputValue] = useState(
    persistedGeoDraft !== undefined ? persistedGeoDraft : textValue
  );
  const [textInputError, setTextInputError] = useState<string | null>(persistedTextError);

  const handleChange = (value: any) => {
    const baseHousehold =
      household.getInvalidGeoDraft(geoDraftKey) !== undefined
        ? household.withInvalidGeoDraft(geoDraftKey, null)
        : household;
    const newHousehold = setValue(baseHousehold, variable.name, value, metadata, year, entityName);
    onChange(newHousehold);
  };

  const prevHouseholdRef = useRef(household);
  const householdChanged = prevHouseholdRef.current !== household;

  useEffect(() => {
    prevHouseholdRef.current = household;
  }, [household]);

  useEffect(() => {
    if (resolvedVariable.valueType !== 'float' && resolvedVariable.valueType !== 'int') {
      return;
    }

    if (!isEditingNumericValue) {
      if (persistedGeoDraft !== undefined) {
        if (persistedNumericCheck && persistedNumericCheck.error === null) {
          setNumericInputError(null);
          if (persistedNumericCheck.parsed !== null) {
            setNumericInputValue(
              formatNumericDisplay(persistedNumericCheck.parsed, displayFormatting)
            );
            if (typeof currentValue === 'number' && persistedNumericCheck.parsed === currentValue) {
              onChange(household.withInvalidGeoDraft(geoDraftKey, null));
            } else {
              handleChange(persistedNumericCheck.parsed);
            }
          } else {
            onChange(household.withInvalidGeoDraft(geoDraftKey, null));
          }
        } else {
          setNumericInputValue(persistedGeoDraft);
          setNumericInputError(persistedNumericError);
        }
      } else if (householdChanged || !numericInputError) {
        setNumericInputError(null);
        setNumericInputValue(
          isUnsetNumericValue ? '' : formatNumericDisplay(editableNumericValue, displayFormatting)
        );
      }
    }
  }, [
    editableNumericValue,
    householdChanged,
    isEditingNumericValue,
    isUnsetNumericValue,
    numericInputError,
    persistedGeoDraft,
    persistedNumericError,
    displayFormatting,
    resolvedVariable.valueType,
  ]);

  useEffect(() => {
    if (resolvedVariable.valueType === 'float' || resolvedVariable.valueType === 'int') {
      return;
    }

    if (!isEditingTextValue) {
      if (persistedGeoDraft !== undefined) {
        if (persistedTextCheck && persistedTextCheck.error === null) {
          setTextInputError(null);
          setTextInputValue(persistedTextCheck.normalized);
          if (persistedTextCheck.normalized === textValue) {
            onChange(household.withInvalidGeoDraft(geoDraftKey, null));
          } else {
            handleChange(persistedTextCheck.normalized);
          }
        } else {
          setTextInputValue(persistedGeoDraft);
          setTextInputError(persistedTextError);
        }
      } else if (householdChanged || !textInputError) {
        setTextInputError(null);
        setTextInputValue(textValue);
      }
    }
  }, [
    householdChanged,
    isEditingTextValue,
    persistedGeoDraft,
    persistedTextError,
    resolvedVariable.valueType,
    textInputError,
    textValue,
  ]);

  const stepsWholeNumbers = wholeNumbers && resolvedVariable.valueType === 'int' && !isGeoInput;

  const handleNumericInputChange = (nextValue: string) => {
    // A whole number has no decimal point to type.
    if (numericInputError) {
      setNumericInputError(null);
    }
    setNumericInputValue(stepsWholeNumbers ? nextValue.replace(/[^\d-]/g, '') : nextValue);
  };

  // One more or one less, never below zero.
  const stepBy = (delta: number) => {
    const next = Math.max(0, Math.round(rawNumericValue) + delta);
    if (next !== rawNumericValue) {
      handleChange(next);
    }
  };

  const commitNumericInputValue = () => {
    const rawTrimmed = numericInputValue.trim();
    if (isGeoIntInput) {
      if (rawTrimmed === '') {
        setIsEditingNumericValue(false);
        setNumericInputError(null);
        setNumericInputValue('');
        if (currentValue !== null) {
          handleChange(null);
        } else if (household.getInvalidGeoDraft(geoDraftKey) !== undefined) {
          onChange(household.withInvalidGeoDraft(geoDraftKey, null));
        }
        return;
      }
      const intCheck = validateGeoIntDraft(
        resolvedVariable.name,
        rawTrimmed,
        household,
        year,
        entityName
      );
      if (intCheck.error !== null || intCheck.parsed === null) {
        setIsEditingNumericValue(false);
        setNumericInputError(intCheck.error ?? 'Enter a valid whole-number geography identifier.');
        onChange(household.withInvalidGeoDraft(geoDraftKey, rawTrimmed));
        return;
      }
      const parsedInt = intCheck.parsed;
      setNumericInputError(null);
      setIsEditingNumericValue(false);
      setNumericInputValue(formatNumericDisplay(parsedInt, displayFormatting));
      if (typeof currentValue === 'number' && parsedInt === currentValue) {
        if (household.getInvalidGeoDraft(geoDraftKey) !== undefined) {
          onChange(household.withInvalidGeoDraft(geoDraftKey, null));
        }
        return;
      }
      handleChange(parsedInt);
      return;
    }
    const cleanedNumericInput = numericInputValue.replace(/,/g, '').trim();
    const isClearedNumericInput = cleanedNumericInput === '';
    if (isClearedNumericInput && (isUnsetNumericValue || isGeoInput)) {
      setIsEditingNumericValue(false);
      setNumericInputError(null);
      setNumericInputValue('');
      if (currentValue !== null) {
        handleChange(null);
      }
      return;
    }
    const parsedValue = isClearedNumericInput ? 0 : parseNumericInput(numericInputValue);
    if (parsedValue === null) {
      setIsEditingNumericValue(false);
      setNumericInputValue(
        isUnsetNumericValue ? '' : formatNumericDisplay(editableNumericValue, displayFormatting)
      );
      return;
    }

    const normalizedValue = isPercentage ? parsedValue / 100 : parsedValue;
    const coercedValue = coerceByValueType(normalizedValue, resolvedVariable.valueType);

    setIsEditingNumericValue(false);
    setNumericInputValue(formatNumericDisplay(parsedValue, displayFormatting));

    if (isClearedNumericInput && currentValue === 0) {
      return;
    }

    if (!isClearedNumericInput && !isUnsetNumericValue && coercedValue === rawNumericValue) {
      return;
    }

    handleChange(coercedValue);
  };

  const commitTextInputValue = () => {
    setIsEditingTextValue(false);

    let committedValue = textInputValue;
    if (isGeoInput) {
      const trimmedText = textInputValue.trim();
      if (trimmedText === '') {
        setTextInputError(null);
        committedValue = '';
      } else {
        const textCheck = validateGeoTextDraft(
          resolvedVariable.name,
          trimmedText,
          household,
          year,
          entityName
        );
        if (textCheck.error !== null) {
          setTextInputError(textCheck.error);
          onChange(household.withInvalidGeoDraft(geoDraftKey, trimmedText));
          return;
        }
        setTextInputError(null);
        committedValue = textCheck.normalized;
      }
    } else {
      setTextInputError(null);
    }

    if (committedValue === textValue) {
      if (household.getInvalidGeoDraft(geoDraftKey) !== undefined) {
        onChange(household.withInvalidGeoDraft(geoDraftKey, null));
      }
      return;
    }

    setTextInputValue(committedValue);
    handleChange(committedValue);
  };

  // Render based on valueType
  switch (resolvedVariable.valueType) {
    // Note: Same pattern in ValueInputBox.tsx - extract to shared component if reused again
    case 'bool': {
      if (isGeoInput || currentValue === null) {
        const coercedBool = coerceGeoBoolean(currentValue);
        const selectValue =
          coercedBool === true ? 'true' : coercedBool === false ? 'false' : '__unset__';
        return (
          <div>
            <Select
              value={selectValue}
              onValueChange={(val) =>
                handleChange(val === 'true' ? true : val === 'false' ? false : null)
              }
              disabled={disabled}
            >
              <SelectTrigger aria-label={ariaLabel}>
                <SelectValue placeholder="Auto (unset)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__unset__">Auto (unset)</SelectItem>
                <SelectItem value="true">True</SelectItem>
                <SelectItem value="false">False</SelectItem>
              </SelectContent>
            </Select>
          </div>
        );
      }
      const isChecked = Boolean(currentValue);
      return (
        <div className="tw:flex tw:items-center tw:gap-1 tw:justify-start">
          <Text
            size="sm"
            style={{
              color: isChecked ? colors.gray[600] : colors.gray[900],
              fontWeight: isChecked ? typography.fontWeight.normal : typography.fontWeight.semibold,
            }}
          >
            False
          </Text>
          <Switch
            checked={isChecked}
            onCheckedChange={(checked) => handleChange(checked)}
            disabled={disabled}
            aria-label={ariaLabel}
          />
          <Text
            size="sm"
            style={{
              color: isChecked ? colors.gray[900] : colors.gray[600],
              fontWeight: isChecked ? typography.fontWeight.semibold : typography.fontWeight.normal,
            }}
          >
            True
          </Text>
        </div>
      );
    }

    case 'Enum':
      if (resolvedVariable.possibleValues && resolvedVariable.possibleValues.length > 0) {
        return (
          <div>
            <Select
              value={currentValue?.toString() || ''}
              onValueChange={(val) => handleChange(val)}
              disabled={disabled}
            >
              <SelectTrigger aria-label={ariaLabel}>
                <SelectValue placeholder={`Select ${resolvedVariable.label}`} />
              </SelectTrigger>
              <SelectContent>
                {resolvedVariable.possibleValues.map((pv: { value: string; label: string }) => (
                  <SelectItem key={pv.value} value={pv.value}>
                    {pv.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      }
      // Fall through to text input if no possibleValues
      return (
        <div>
          <Input
            value={currentValue?.toString() || ''}
            onChange={(e) => handleChange(e.currentTarget.value)}
            placeholder={`Enter ${resolvedVariable.label}`}
            aria-label={ariaLabel}
            disabled={disabled}
          />
        </div>
      );

    case 'float':
    case 'int':
      return (
        <div>
          <div className="tw:relative">
            {numericFormatting.prefix && (
              <span
                className="tw:absolute tw:left-3 tw:top-1/2 tw:-translate-y-1/2 tw:text-sm tw:text-gray-500"
                aria-hidden="true"
              >
                {numericFormatting.prefix}
              </span>
            )}
            <Input
              type="text"
              inputMode={resolvedVariable.valueType === 'int' ? 'numeric' : 'decimal'}
              value={numericInputValue}
              onFocus={() => {
                setIsEditingNumericValue(true);
                if (!numericInputError) {
                  setNumericInputValue(
                    isUnsetNumericValue ? '' : toEditableNumericString(editableNumericValue)
                  );
                }
              }}
              onBlur={commitNumericInputValue}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                } else if (stepsWholeNumbers && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                  e.preventDefault();
                  e.currentTarget.blur();
                  stepBy(e.key === 'ArrowUp' ? 1 : -1);
                }
              }}
              onChange={(e) => handleNumericInputChange(e.currentTarget.value)}
              placeholder={`Enter ${resolvedVariable.label}`}
              aria-label={ariaLabel}
              aria-invalid={numericInputError ? true : undefined}
              disabled={disabled}
              className={[
                numericFormatting.prefix ? 'tw:pl-8' : '',
                numericFormatting.suffix ? 'tw:pr-10' : '',
                stepsWholeNumbers ? 'tw:pr-8' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
            {stepsWholeNumbers && (
              <WholeNumberStepper
                label={stepLabel || resolvedVariable.label}
                onStep={stepBy}
                canDecrease={rawNumericValue > 0}
                disabled={disabled}
              />
            )}
            {numericFormatting.suffix && (
              <span
                className="tw:absolute tw:right-3 tw:top-1/2 tw:-translate-y-1/2 tw:text-sm tw:text-gray-500"
                aria-hidden="true"
              >
                {numericFormatting.suffix}
              </span>
            )}
          </div>
          {numericInputError && (
            <p role="alert" className="tw:mt-1 tw:text-xs tw:text-red-600">
              {numericInputError}
            </p>
          )}
        </div>
      );

    case 'str':
    default:
      return (
        <div>
          <Input
            value={textInputValue}
            onFocus={() => setIsEditingTextValue(true)}
            onBlur={commitTextInputValue}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onChange={(e) => {
              if (textInputError) {
                setTextInputError(null);
              }
              setTextInputValue(e.currentTarget.value);
            }}
            placeholder={`Enter ${resolvedVariable.label}`}
            aria-label={ariaLabel}
            aria-invalid={textInputError ? true : undefined}
            disabled={disabled}
          />
          {textInputError && (
            <p role="alert" className="tw:mt-1 tw:text-xs tw:text-red-600">
              {textInputError}
            </p>
          )}
        </div>
      );
  }
}

/** Up and down buttons inside a whole-number input's right edge. */
export function WholeNumberStepper({
  label,
  onStep,
  canDecrease,
  canIncrease = true,
  disabled,
}: {
  label: string;
  onStep: (delta: number) => void;
  canDecrease: boolean;
  canIncrease?: boolean;
  disabled?: boolean;
}) {
  const button =
    'tw:flex tw:h-1/2 tw:w-6 tw:cursor-pointer tw:items-center tw:justify-center tw:text-gray-500 tw:hover:bg-gray-100 tw:hover:text-gray-800 tw:disabled:cursor-not-allowed tw:disabled:opacity-40';
  return (
    <div className="tw:absolute tw:top-px tw:right-px tw:bottom-px tw:flex tw:flex-col tw:overflow-hidden tw:rounded-r-[inherit] tw:border-l tw:border-gray-200">
      <button
        type="button"
        aria-label={`Increase ${label}`}
        className={button}
        // Keeps a typed value from committing over the step.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onStep(1)}
        disabled={disabled || !canIncrease}
      >
        <IconChevronUp size={12} aria-hidden />
      </button>
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        className={`${button} tw:border-t tw:border-gray-200`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onStep(-1)}
        disabled={disabled || !canDecrease}
      >
        <IconChevronDown size={12} aria-hidden />
      </button>
    </div>
  );
}

function validateGeoIntDraft(
  variableName: string,
  rawTrimmed: string,
  household: HouseholdModel,
  year: string,
  entityName?: string
): { parsed: number | null; error: string | null } {
  if (!/^\d+$/.test(rawTrimmed)) {
    return { parsed: null, error: 'Enter a valid whole-number geography identifier.' };
  }
  const parsedInt = Number(rawTrimmed);
  if (!Number.isSafeInteger(parsedInt)) {
    return { parsed: null, error: 'Enter a valid whole-number geography identifier.' };
  }
  if (variableName === 'state_fips') {
    const hasMilitaryPostalContext = household.hasUsMilitaryPostalContextAtYear(year, entityName);
    if (!isValidUsStateFips(parsedInt, hasMilitaryPostalContext)) {
      return { parsed: null, error: 'Enter a valid US state or territory FIPS code.' };
    }
  }
  if (variableName === 'congressional_district_geoid' && !isValidUsCdGeoid(parsedInt)) {
    return { parsed: null, error: 'Enter a valid US congressional district GEOID.' };
  }
  return { parsed: parsedInt, error: null };
}

const UK_ONS_CODE_GEO_FIELDS = new Set([
  'oa_code',
  'lsoa_code',
  'msoa_code',
  'ward_code',
  'constituency_code',
  'local_authority_code',
  'la_code_oa',
  'region_code',
  'region_code_oa',
]);

function validateGeoTextDraft(
  variableName: string,
  trimmed: string,
  household: HouseholdModel,
  year: string,
  entityName?: string
): { normalized: string; error: string | null } {
  if (variableName === 'county_fips') {
    const normalizedCounty = household.resolveUsCountyFipsAtYear(trimmed, year, entityName);
    if (!normalizedCounty) {
      return { normalized: trimmed, error: 'Enter a valid US county FIPS code.' };
    }
    return { normalized: normalizedCounty, error: null };
  }
  if (variableName === 'zip_code' || variableName === 'zcta') {
    if (trimmed.toUpperCase() === 'UNKNOWN') {
      return { normalized: trimmed, error: null };
    }
    const zip5 = /^\d{5}-\d{4}$/.test(trimmed) ? trimmed.slice(0, 5) : trimmed;
    if (!/^\d{1,5}$/.test(zip5) || Number(zip5) <= 0) {
      return { normalized: trimmed, error: 'Enter a valid US 5-digit ZIP or ZCTA code.' };
    }
    return { normalized: trimmed, error: null };
  }
  if (variableName === 'three_digit_zip_code') {
    if (trimmed.toUpperCase() === 'UNKNOWN') {
      return { normalized: trimmed, error: null };
    }
    if (!/^\d{1,3}$/.test(trimmed) || Number(trimmed) <= 0) {
      return { normalized: trimmed, error: 'Enter a valid 3-digit ZIP code prefix.' };
    }
    return { normalized: trimmed, error: null };
  }
  if (variableName === 'block_geoid') {
    if (!/^\d{15}$/.test(trimmed) || Number(trimmed) <= 0) {
      return { normalized: trimmed, error: 'Enter a valid 15-digit Census block GEOID.' };
    }
    return { normalized: trimmed, error: null };
  }
  if (variableName === 'tract_geoid') {
    if (!/^\d{11}$/.test(trimmed) || Number(trimmed) <= 0) {
      return { normalized: trimmed, error: 'Enter a valid 11-digit Census tract GEOID.' };
    }
    return { normalized: trimmed, error: null };
  }
  if (variableName === 'place_fips') {
    if (!/^\d{1,5}$/.test(trimmed) && !/^\d{7}$/.test(trimmed)) {
      return { normalized: trimmed, error: 'Enter a valid US place FIPS code.' };
    }
    return { normalized: trimmed, error: null };
  }
  if (variableName === 'puma') {
    if (!/^\d{1,5}$/.test(trimmed) && !/^\d{7}$/.test(trimmed)) {
      return { normalized: trimmed, error: 'Enter a valid US PUMA code.' };
    }
    return { normalized: trimmed, error: null };
  }
  if (variableName === 'cbsa_code') {
    if (!/^\d{1,5}$/.test(trimmed)) {
      return { normalized: trimmed, error: 'Enter a valid US CBSA code.' };
    }
    return { normalized: trimmed, error: null };
  }
  if (variableName === 'school_district') {
    if (!/^\d{7}$/.test(trimmed)) {
      return { normalized: trimmed, error: 'Enter a valid 7-digit NCES school district code.' };
    }
    return { normalized: trimmed, error: null };
  }
  if (variableName === 'sldu' || variableName === 'sldl') {
    const upper = trimmed.toUpperCase();
    if (!/^[A-Z0-9]{3}$/.test(upper)) {
      return { normalized: trimmed, error: 'Enter a valid 3-character legislative district code.' };
    }
    return { normalized: upper, error: null };
  }
  if (UK_ONS_CODE_GEO_FIELDS.has(variableName)) {
    const upper = trimmed.toUpperCase();
    if (!/^[ENSW]\d{8}$/.test(upper)) {
      return { normalized: trimmed, error: 'Enter a valid 9-character UK ONS geography code.' };
    }
    return { normalized: upper, error: null };
  }
  return { normalized: trimmed, error: null };
}

function parseNumericInput(value: string): number | null {
  const cleanedValue = value.replace(/,/g, '').trim();

  if (!cleanedValue || cleanedValue === '-' || cleanedValue === '.' || cleanedValue === '-.') {
    return null;
  }

  const parsedValue = Number(cleanedValue);
  return Number.isNaN(parsedValue) ? null : parsedValue;
}

function toEditableNumericString(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }

  return value.toString();
}

function formatNumericDisplay(
  value: number,
  formatting: ReturnType<typeof getInputFormattingProps>
): string {
  if (!Number.isFinite(value)) {
    return '0';
  }

  return new Intl.NumberFormat(undefined, {
    useGrouping: true,
    minimumFractionDigits: formatting.decimalScale ?? 0,
    maximumFractionDigits: formatting.decimalScale ?? 2,
  }).format(value);
}
