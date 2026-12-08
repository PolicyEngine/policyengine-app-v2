import { type CountryId } from '@/libs/countries';
import type { Household as HouseholdModel } from '@/models/Household';
import { RootState } from '@/store';
import { getSPMSelectionError, type SPMModelMetadata } from './spmSelection';

/**
 * Validation result type
 */
export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  code: string;
  message: string;
  field?: string;
}

export interface ValidationWarning {
  code: string;
  message: string;
  field?: string;
}

/**
 * Variable metadata structure based on the provided format
 */
export interface VariableMetadata {
  entity: string; // Could be any entity type, not limited to specific ones
  valueType: 'float' | 'int' | 'bool' | 'string';
  definitionPeriod: 'year' | 'month' | 'day' | 'eternity';
  name: string;
  label: string;
  unit?: string;
  isInputVariable: boolean;
  defaultValue: any;
}

type CountryValidationStrategy = (
  household: HouseholdModel,
  errors: ValidationError[],
  warnings: ValidationWarning[]
) => void;

const COUNTRY_VALIDATION_STRATEGIES: Partial<Record<CountryId, CountryValidationStrategy>> = {
  us: (household, errors, warnings) =>
    HouseholdValidation.validateUSHousehold(household, errors, warnings),
  uk: (household, errors) => HouseholdValidation.validateUKHousehold(household, errors),
};

/**
 * Validation utilities for Household structures
 * Generic structural validation with country-specific strategy extensions
 * TODO: Determine how many of these utils we need; were unexpectedly built by AI,
 * but could be useful down the road; not thoroughly tested
 */
export const HouseholdValidation = {
  /**
   * Validate a household for a specific country
   * @param year - Year to validate against (required - should come from report context)
   */
  validateForCountry(
    household: HouseholdModel,
    countryId: CountryId,
    year: string
  ): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // Check if country matches
    if (household.countryId !== countryId) {
      errors.push({
        code: 'COUNTRY_MISMATCH',
        message: `Household country ${household.countryId} does not match expected ${countryId}`,
        field: 'countryId',
      });
    }

    // Generic validation with report year
    this.validateGenericHousehold(household, errors, warnings, year, countryId);

    const strategy = COUNTRY_VALIDATION_STRATEGIES[countryId];
    strategy?.(household, errors, warnings);

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  },

  /**
   * Generic household validation applicable to all countries
   * @param year - Year to validate against (required - should come from report context)
   */
  validateGenericHousehold(
    household: HouseholdModel,
    errors: ValidationError[],
    warnings: ValidationWarning[],
    year: string,
    countryId: CountryId = household.countryId
  ): void {
    // Check that all people have required fields based on metadata
    const currentYear = year;

    household.personNames.forEach((personId) => {
      // Only validate age if it's expected to exist (this would come from metadata)
      if (household.getPersonVariableAtYear(personId, 'age', currentYear) === undefined) {
        warnings.push({
          code: 'MISSING_AGE',
          message: `Person ${personId} is missing age for year ${currentYear}`,
          field: `people.${personId}.age`,
        });
      }
    });

    household.getUnexpectedGroupCollections(countryId).forEach((entityName) => {
      warnings.push({
        code: 'UNEXPECTED_GROUP_COLLECTION',
        message: `Group collection ${entityName} is not used for ${countryId.toUpperCase()} households`,
        field: entityName,
      });
    });

    // Check that country-configured group entities have valid structure.
    household.getConfiguredGroupCollections(countryId).forEach(({ entityName, groups }) => {
      Object.entries(groups).forEach(([groupKey, group]) => {
        if (!Array.isArray(group.members)) {
          errors.push({
            code: 'INVALID_GROUP_STRUCTURE',
            message: `Group ${groupKey} in ${entityName} must have a members array`,
            field: `${entityName}.${groupKey}.members`,
          });
        }
      });
    });
  },

  /**
   * US-specific validation
   */
  validateUSHousehold(
    household: HouseholdModel,
    errors: ValidationError[],
    warnings: ValidationWarning[]
  ): void {
    // Check for US-specific entities if they exist
    if (household.hasGroupCollection('taxUnits')) {
      // Must have at least one tax unit if there are people
      if (household.personCount > 0 && household.getGroupCount('taxUnits') === 0) {
        warnings.push({
          code: 'NO_TAX_UNITS',
          message: 'US households with people typically have at least one tax unit',
          field: 'taxUnits',
        });
      }

      // Check that all people are in a tax unit
      household.getPeopleNotInGroupCollection('taxUnits').forEach((personId) => {
        warnings.push({
          code: 'PERSON_NOT_IN_TAX_UNIT',
          message: `Person ${personId} is not assigned to any tax unit`,
          field: `people.${personId}`,
        });
      });
    }

    // Validate marital units if they exist
    // Marital units can have 1 member (single) or 2 members (married couple)
    if (household.hasGroupCollection('maritalUnits')) {
      household.getGroupsWithMemberCountOutside('maritalUnits', 1, 2).forEach((unit) => {
        errors.push({
          code: 'INVALID_MARITAL_UNIT',
          message: `Marital unit ${unit.key} must have 1 or 2 members`,
          field: `maritalUnits.${unit.key}`,
        });
      });
    }
  },

  /**
   * UK-specific validation
   */
  validateUKHousehold(household: HouseholdModel, errors: ValidationError[]): void {
    // Check for UK-specific entities if they exist
    if (household.hasGroupCollection('benunits')) {
      // UK-specific validation rules for benefit units
      household.getGroupsWithMemberCountOutside('benunits', 1).forEach((unit) => {
        errors.push({
          code: 'EMPTY_BENUNIT',
          message: `Benefit unit ${unit.key} has no members`,
          field: `benunits.${unit.key}`,
        });
      });
    }
  },

  /**
   * Check if a variable can be added to a specific entity
   */
  canAddVariable(entityType: string, metadata?: VariableMetadata): boolean {
    // If metadata is provided, check entity type matches
    if (metadata && metadata.entity !== entityType) {
      return false;
    }

    // Check if the entity type exists or can be created
    // All entity types are allowed in the flexible structure
    return true;
  },

  /**
   * Validate a variable value
   */
  validateVariableValue(value: any, metadata: VariableMetadata): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // Type checking
    switch (metadata.valueType) {
      case 'float':
      case 'int':
        if (typeof value !== 'number') {
          errors.push({
            code: 'INVALID_TYPE',
            message: `Variable ${metadata.name} must be a number`,
            field: metadata.name,
          });
        }
        if (metadata.valueType === 'int' && !Number.isInteger(value)) {
          errors.push({
            code: 'NOT_INTEGER',
            message: `Variable ${metadata.name} must be an integer`,
            field: metadata.name,
          });
        }
        break;

      case 'bool':
        if (typeof value !== 'boolean') {
          errors.push({
            code: 'INVALID_TYPE',
            message: `Variable ${metadata.name} must be a boolean`,
            field: metadata.name,
          });
        }
        break;

      case 'string':
        if (typeof value !== 'string') {
          errors.push({
            code: 'INVALID_TYPE',
            message: `Variable ${metadata.name} must be a string`,
            field: metadata.name,
          });
        }
        break;
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  },

  /**
   * Check if household structure is complete enough for simulation
   * @param year - Year to validate against (required - should come from report context)
   */
  isReadyForSimulation(
    household: HouseholdModel,
    countryId: CountryId,
    year: string,
    metadata?: SPMModelMetadata
  ): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    const spmError = getSPMSelectionError(household, year, metadata);
    if (spmError) {
      errors.push({ code: 'SPM_SELECTION_REQUIRED', message: spmError, field: 'spm' });
    } else if (household.hasInvalidGeoDraft()) {
      errors.push({
        code: 'INVALID_GEOGRAPHY_INPUT',
        message: 'Fix invalid geography inputs before calculating.',
        field: 'geography',
      });
    }

    // Must have at least one person
    if (household.personCount === 0) {
      errors.push({
        code: 'NO_PEOPLE',
        message: 'Household must have at least one person for simulation',
        field: 'people',
      });
    }

    // Validate structure
    const structureValidation = this.validateForCountry(household, countryId, year);
    errors.push(...structureValidation.errors);
    warnings.push(...structureValidation.warnings);

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  },

  /**
   * Get variable metadata from Redux state
   * This is a helper that would need access to the Redux store
   */
  getVariableMetadata(state: RootState, name: string): VariableMetadata | undefined {
    // Access metadata from Redux state
    // This assumes metadata is stored in state.metadata.variables or similar
    const variables = state.metadata?.variables;
    if (!variables) {
      return undefined;
    }

    const variable = variables[name];
    if (!variable) {
      return undefined;
    }

    return {
      entity: variable.entity,
      valueType: variable.valueType as any,
      definitionPeriod: variable.definitionPeriod as any,
      name: variable.name,
      label: variable.label,
      unit: variable.unit,
      isInputVariable: variable.isInputVariable,
      defaultValue: variable.defaultValue,
    };
  },
};
