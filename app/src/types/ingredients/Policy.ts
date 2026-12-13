import { countryIds } from '@/libs/countries';
import { Parameter } from '@/types/subIngredients/parameter';

/**
 * A saved or draft policy.
 */
export interface Policy {
  id?: string;
  countryId?: (typeof countryIds)[number];
  apiVersion?: string;
  parameters?: Parameter[];
  /** Paths missing from the model, according to the API or metadata. These block new runs. */
  missingParameters?: string[];
  label?: string | null;
  isCreated?: boolean;
}
