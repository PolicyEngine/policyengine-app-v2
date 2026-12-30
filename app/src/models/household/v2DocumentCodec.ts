import type { CountryId } from '@/libs/countries';
import { Household } from '@/models/Household';
import type {
  V1HouseholdCreateEnvelope,
  V1HouseholdData,
  V1HouseholdGroupData,
  V1HouseholdPersonData,
} from '@/models/household/v1Types';
import type { HouseholdCalculationData } from '@/types/calculation/household';
import type { SPMSelection } from '@/types/spm';
import type {
  V2HouseholdCreateBody,
  V2HouseholdDocument,
  V2HouseholdEntityRecord,
  V2HouseholdItem,
  V2HouseholdPersonRecord,
  V2UKHouseholdDocument,
  V2USHouseholdDocument,
} from '@/types/v2Households';
import { isAssociationCountry } from '@/types/v2User';

/**
 * The app's household model to and from API v1's v2 household
 * document (`/v2/households`).
 *
 * The document is built exactly as API v1 translates a v1
 * household (`translate_legacy_household`): people and each collection's
 * groups take ids in name order ("person-1", "tax_unit-2"), each keeps its
 * v1 name as `source_name`, each group's members become every person's
 * `memberships`, and the SPM settings move onto the document. So a
 * household v3 saves is the same stored household as the dual-write copy
 * of the identical v1 household: API v1 deduplicates them.
 */

/** A v2 document's collections of groups: every key but its people and its SPM settings. */
type V2GroupCollection = Exclude<
  keyof V2USHouseholdDocument | keyof V2UKHouseholdDocument,
  'people' | 'spm'
>;

/** A v1 household's collections of groups: every key but its people. */
type V1GroupCollection = Exclude<keyof V1HouseholdData, 'people'>;

/** Either country's v2 document, collection by collection: a UK document has no tax units. */
type V2DocumentCollections = Partial<Record<V2GroupCollection, V2HouseholdEntityRecord[]>>;

/** Each country's v2 collections, beside the v1 collection each comes from. */
const COLLECTIONS: Record<
  'us' | 'uk',
  ReadonlyArray<readonly [v2Name: V2GroupCollection, v1Name: V1GroupCollection]>
> = {
  us: [
    ['household', 'households'],
    ['family', 'families'],
    ['tax_unit', 'tax_units'],
    ['spm_unit', 'spm_units'],
    ['marital_unit', 'marital_units'],
  ],
  uk: [
    ['household', 'households'],
    ['benunit', 'benunits'],
  ],
};

/** A group of a collection, as a person "is not in any …": "marital unit". */
const COLLECTION_NOUNS: Record<V2GroupCollection, string> = {
  household: 'household',
  family: 'family',
  tax_unit: 'tax unit',
  spm_unit: 'SPM unit',
  marital_unit: 'marital unit',
  benunit: 'benefit unit',
};

/** A household that cannot be written as, or read from, a v2 document. */
export class V2HouseholdDocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'V2HouseholdDocumentError';
  }
}

function collectionsFor(countryId: string) {
  if (!isAssociationCountry(countryId)) {
    throw new V2HouseholdDocumentError(`v2 households are not available for ${countryId}.`);
  }
  return COLLECTIONS[countryId];
}

/**
 * Ids in name order, as API v1 gives them (Python's `sorted`,
 * which orders by code point, as JavaScript's default sort does).
 */
function stableIds(kind: string, names: string[]): Map<string, string> {
  return new Map([...names].sort().map((name, index) => [name, `${kind}-${index + 1}`]));
}

/** A v1 household's data as a v2 document. */
export function v2DocumentFromV1Data(
  countryId: string,
  data: V1HouseholdData,
  spm?: SPMSelection
): V2HouseholdDocument {
  const collections = collectionsFor(countryId);
  const people = data.people ?? {};
  const personNames = Object.keys(people);
  const personIds = stableIds('person', personNames);
  const memberships = new Map<string, Record<string, string>>(
    personNames.map((name) => [name, {}])
  );
  const groupsByCollection: V2DocumentCollections = {};

  for (const [collection, v1Name] of collections) {
    const groups: Record<string, V1HouseholdGroupData> = data[v1Name] ?? {};
    const groupIds = stableIds(collection, Object.keys(groups));
    groupsByCollection[collection] = [...groupIds.keys()].map(
      (groupName): V2HouseholdEntityRecord => {
        const { members, ...values } = groups[groupName];
        for (const member of members ?? []) {
          const personMemberships = memberships.get(member);
          if (!personMemberships) {
            throw new V2HouseholdDocumentError(
              `${groupName} names ${member}, who is not a person.`
            );
          }
          const previous = personMemberships[collection];
          if (previous && previous !== groupIds.get(groupName)) {
            throw new V2HouseholdDocumentError(
              `${member} is in more than one ${COLLECTION_NOUNS[collection]}.`
            );
          }
          personMemberships[collection] = groupIds.get(groupName)!;
        }
        return { id: groupIds.get(groupName)!, source_name: groupName, values };
      }
    );
  }

  const personRecords = [...personIds.keys()].map((name): V2HouseholdPersonRecord => {
    const personMemberships = memberships.get(name)!;
    for (const [collection] of collections) {
      if (!personMemberships[collection]) {
        throw new V2HouseholdDocumentError(
          `${name} is not in any ${COLLECTION_NOUNS[collection]}.`
        );
      }
    }
    return {
      id: personIds.get(name)!,
      source_name: name,
      values: { ...people[name] },
      memberships: personMemberships,
    };
  });
  // The country's collections, as `collectionsFor` lists them, then its people and SPM settings.
  return {
    ...groupsByCollection,
    people: personRecords,
    ...(countryId === 'us' && spm ? { spm } : {}),
  } as V2HouseholdDocument;
}

/**
 * The names of a v2 document's people (each record's v1 name, else its
 * id) in the order it lists them, which is the order a calculation of the
 * stored household takes them in.
 */
export function storedPersonNames(document: V2HouseholdDocument): string[] {
  return document.people.map((person) => person.source_name ?? person.id);
}

/** A v2 document as a v1 household's data, named by each record's v1 name (else its id). */
export function v1DataFromV2Document(
  countryId: string,
  document: V2HouseholdDocument
): { data: V1HouseholdData; spm?: SPMSelection } {
  const collections = collectionsFor(countryId);
  const groupsByCollection: V2DocumentCollections = document;
  const nameOf = (record: V2HouseholdEntityRecord) => record.source_name ?? record.id;
  // People in the household builder's order ("you", "your partner", then
  // dependants), not the document's name order.
  const personByName = new Map(document.people.map((person) => [nameOf(person), person]));
  const people = Household.sortPersonNames([...personByName.keys()]).map(
    (name) => personByName.get(name)!
  );
  // Values are passed through as stored: each is keyed by period, as in a v1 household.
  const data: V1HouseholdData = {
    people: Object.fromEntries(
      people.map((person) => [nameOf(person), { ...person.values } as V1HouseholdPersonData])
    ),
  };
  for (const [collection, v1Name] of collections) {
    const groups = groupsByCollection[collection] ?? [];
    data[v1Name] = Object.fromEntries(
      groups.map((group) => [
        nameOf(group),
        {
          members: people
            .filter((person) => person.memberships[collection] === group.id)
            .map(nameOf),
          ...group.values,
        } as V1HouseholdGroupData,
      ])
    );
  }
  const spm = 'spm' in document ? document.spm : undefined;
  return { data, ...(spm ? { spm } : {}) };
}

/**
 * A household as `/v2/household-calculations` calculated it, named as the
 * v1 household routes name it: the calculation answers with the situation
 * the country model took, whose people and groups are named by their
 * record IDs ("person-1"), so each takes its record's v1 name (else its
 * ID) from the stored document, and so does each group's list of members.
 * Collections the document does not hold (such as axes) pass through.
 */
export function householdDataFromV2Calculation(
  countryId: string,
  document: V2HouseholdDocument,
  situation: Record<string, unknown>
): HouseholdCalculationData {
  const collections = collectionsFor(countryId);
  const nameOf = (record: V2HouseholdEntityRecord) => record.source_name ?? record.id;
  const personNames = new Map(document.people.map((person) => [person.id, nameOf(person)]));
  const personName = (id: string) => {
    const name = personNames.get(id);
    if (name === undefined) {
      throw new V2HouseholdDocumentError(`The calculation names ${id}, who is not a person.`);
    }
    return name;
  };
  const groupsByCollection: V2DocumentCollections = document;
  const renamed: Record<string, unknown> = { ...situation };
  const people = (situation.people ?? {}) as Record<string, unknown>;
  renamed.people = Object.fromEntries(
    Object.entries(people).map(([id, values]) => [personName(id), values])
  );
  for (const [collection, v1Name] of collections) {
    const groups = situation[v1Name] as Record<string, Record<string, unknown>> | undefined;
    if (!groups) {
      continue;
    }
    const groupNames = new Map(
      (groupsByCollection[collection] ?? []).map((group) => [group.id, nameOf(group)])
    );
    renamed[v1Name] = Object.fromEntries(
      Object.entries(groups).map(([id, group]) => {
        const name = groupNames.get(id);
        if (name === undefined) {
          throw new V2HouseholdDocumentError(
            `The calculation names ${id}, which is not a ${COLLECTION_NOUNS[collection]} of the household.`
          );
        }
        const members = Array.isArray(group.members) ? group.members.map(String) : [];
        return [name, { ...group, members: members.map(personName) }];
      })
    );
  }
  return renamed as unknown as HouseholdCalculationData;
}

/** What `POST /v2/households` takes for a household: its content, in its year, without its label. */
export function householdToV2CreateBody(household: Household): V2HouseholdCreateBody {
  return v2CreateBodyFromV1Payload(household.toV1CreationPayload(), household.year);
}

/**
 * What `POST /v2/households` takes for a household as it is sent in its v1
 * form (which may carry more than the household model, such as a UK
 * household's claimant and partner roles), in the household's year.
 */
export function v2CreateBodyFromV1Payload(
  payload: V1HouseholdCreateEnvelope,
  year: number | null
): V2HouseholdCreateBody {
  const countryId = payload.country_id;
  collectionsFor(countryId);
  if (year === null || !Number.isInteger(year)) {
    throw new V2HouseholdDocumentError('The household has no year to save it in.');
  }
  return {
    country_id: countryId as V2HouseholdCreateBody['country_id'],
    default_year: year,
    household_data: v2DocumentFromV1Data(countryId, payload.data, payload.spm),
  };
}

/** JSON with every object's keys sorted, so the order keys were set in never reads as a change. */
function sortedKeyJson(value: unknown): string {
  return JSON.stringify(value, (_key, nested) =>
    nested && typeof nested === 'object' && !Array.isArray(nested)
      ? Object.fromEntries(
          Object.keys(nested)
            .sort()
            .map((name) => [name, (nested as Record<string, unknown>)[name]])
        )
      : nested
  );
}

/**
 * A household as `POST /v2/households` takes it, except that each geography
 * id stays as the household holds it instead of becoming the code saving
 * sends. It never refuses a geography id, so a household that holds one as 0
 * can still be compared.
 */
function createBodyAsHeld(household: Household): V2HouseholdCreateBody {
  return v2CreateBodyFromV1Payload(
    household.toV1CreationPayload({ geographyIdsAsHeld: true }),
    household.year
  );
}

/**
 * Whether the first household has no content to save over the second, a
 * stored household, whatever their ids, labels and the order of their
 * people, groups and inputs. It has none when it holds the stored
 * household's values, geography ids included, so an unedited household needs
 * no saving even when saving would send one of its geography ids as a code
 * or could not send it. It also has none when saving it, as
 * `POST /v2/households` takes it, would store the stored household as that
 * household holds its values. A household that v2 cannot store at all, such
 * as one with a person in no marital unit, compares as changed, as on main.
 * A household read back from API v1 lists its groups in name order, so it
 * can differ in order alone from the same household as the builder holds it.
 */
export function haveSameStoredContent(first: Household, second: Household): boolean {
  try {
    // The stored household keeps each geography id as it holds it, not as
    // the code saving sends: one stored as a number, before ids were sent
    // as codes, differs from its code, so correcting it can be saved.
    const stored = sortedKeyJson(createBodyAsHeld(second));
    return (
      sortedKeyJson(createBodyAsHeld(first)) === stored ||
      sortedKeyJson(householdToV2CreateBody(first)) === stored
    );
  } catch {
    // A household that cannot be stored is compared as changed; saving it says why.
    return false;
  }
}

/**
 * Whether the two households hold the same content to save: the same
 * values, or values that `POST /v2/households` would store the same,
 * whatever their ids, labels and the order of their people, groups and
 * inputs. Unlike `haveSameStoredContent`, it encodes both, so a geography id
 * held as a number and its code compare the same: saving either sends the
 * code.
 */
export function wouldStoreSameContent(first: Household, second: Household): boolean {
  try {
    return (
      sortedKeyJson(createBodyAsHeld(first)) === sortedKeyJson(createBodyAsHeld(second)) ||
      sortedKeyJson(householdToV2CreateBody(first)) ===
        sortedKeyJson(householdToV2CreateBody(second))
    );
  } catch {
    // A household that cannot be stored is compared as changed; saving it says why.
    return false;
  }
}

/**
 * A stored v2 household as the app's household model, with the stored id,
 * in the stored default year: not the latest year its values name, which
 * differs for inputs in several years, and which values without a year
 * do not give.
 */
export function householdFromV2Item(item: V2HouseholdItem): Household {
  const { data, spm } = v1DataFromV2Document(item.country_id, item.household_data);
  const household = Household.fromV1CreationPayload(
    { country_id: item.country_id as CountryId, data, ...(spm ? { spm } : {}) },
    { id: item.id }
  );
  return Household.fromAppInput({ ...household.toJSON(), year: item.default_year });
}
