import { countryIds } from '@/libs/countries';
import { Parameter } from '@/types/subIngredients/parameter';

/**
 * A user's saved dynamic: a name for a set of dynamic-parameter values
 * (`gov.simulation`, the US's top-level `simulation` and the UK's
 * `gov.dynamic`), kept as reforms are. The values are an API v2 dynamic
 * (`/v2/dynamics`), which never changes once stored, so changing them
 * points the saved dynamic at another one. With accounts it is a
 * `/v2/user-dynamics` row; without, it is kept in this browser. It carries
 * no user identifier: its owner comes from the session (see
 * hooks/useFlagshipStores).
 */
export interface SavedDynamic {
  id?: string;
  countryId: (typeof countryIds)[number];
  label?: string | null;
  /** The API v2 dynamic it names: its `/v2/dynamics` UUID. */
  dynamicId?: string | null;
  /** The dynamic's values, one entry per dynamic parameter. */
  parameters: Parameter[];
  /**
   * Set when the dynamic's values could not be read. `parameters` is then
   * empty and must not be shown, run, matched or saved as its values.
   */
  parametersUnavailable?: boolean;
  /**
   * Set when its owner archived it: it leaves the library's "Dynamics" list
   * for the "Archived" section, and Build neither offers nor reuses it by
   * itself. Absent means not archived.
   */
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
}
