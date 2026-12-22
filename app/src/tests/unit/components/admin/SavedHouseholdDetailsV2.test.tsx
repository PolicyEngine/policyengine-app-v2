import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import SavedHouseholdDetails from '@/components/admin/SavedHouseholdDetails';
import { Dialog, DialogContent } from '@/components/ui';
import type { AdminSavedHousehold } from '@/hooks/useAdminSavedHousehold';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  EDITED_FAMILY_HOUSEHOLD,
  V2_HOUSEHOLD_IDS,
  v2HouseholdItem,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  SAVED_TARGET_IDS,
  savedHousehold,
  V1_HOUSEHOLD_JSON,
} from '@/tests/fixtures/api/v2AdminUserSavedItemsMocks';
import { seedV2ModelCatalog, v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** App v3 on API v2's routes: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const V1_HOUSEHOLD_PATH = `/us/household/${SAVED_TARGET_IDS.V1_HOUSEHOLD}`;
const V2_HOUSEHOLD_PATH = `/v2/households/${V2_HOUSEHOLD_IDS.EDITED_FAMILY}`;

const apiV1Household = () =>
  jsonResponse({
    status: 'ok',
    message: null,
    result: {
      id: SAVED_TARGET_IDS.V1_HOUSEHOLD,
      country_id: 'us',
      label: null,
      api_version: '1.0.0',
      household_json: V1_HOUSEHOLD_JSON,
      household_hash: 'hash',
    },
  });

const apiV2Household = () =>
  jsonResponse(
    v2ItemEnvelope(v2HouseholdItem(EDITED_FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.EDITED_FAMILY))
  );

function openHousehold(household: AdminSavedHousehold) {
  render(
    <Dialog open>
      <DialogContent>
        <SavedHouseholdDetails household={household} />
      </DialogContent>
    </Dialog>,
    { wrapper: v3Wrapper() }
  );
}

/** One person's inputs, as the text of each row's cells. */
async function inputsOf(person: string): Promise<string[][]> {
  const table = await screen.findByRole('table', { name: person });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent ?? '')
    );
}

describe("a saved household in the admin page's dialog, with V3_API_ROUTES at v2", () => {
  let fetchStub: ReturnType<typeof stubPublicApiFetch>;

  beforeEach(async () => {
    fetchStub = stubPublicApiFetch({
      [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
      [V1_HOUSEHOLD_PATH]: apiV1Household,
      [V2_HOUSEHOLD_PATH]: apiV2Household,
    });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    cleanup();
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given nothing has loaded the model's variables then the dialog loads them and shows each input with its unit", async () => {
    // When
    openHousehold(savedHousehold({ legacy_household_id: SAVED_TARGET_IDS.V1_HOUSEHOLD }));

    // Then
    await waitFor(async () =>
      expect(await inputsOf('You')).toEqual([
        ['Age', '40'],
        ['Employment income', '$50,000'],
      ])
    );
  });

  test('given the variables fail to load then the household shows by its stored values', async () => {
    // Given
    fetchStub = stubPublicApiFetch({
      [VARIABLES_PATH]: () => jsonResponse({ status: 'error', message: 'Unavailable' }, 503),
      [V1_HOUSEHOLD_PATH]: apiV1Household,
    });

    // When
    openHousehold(savedHousehold({ legacy_household_id: SAVED_TARGET_IDS.V1_HOUSEHOLD }));

    // Then
    expect(await inputsOf('You')).toEqual([
      ['Age', '40'],
      ['Employment income', '50000'],
    ]);
  });

  test('given a UK household then the day it was saved is written as the UK writes dates', async () => {
    // When
    openHousehold(
      savedHousehold({ country_id: 'uk', household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })
    );

    // Then: saved on 12 October 2026, as the household's own country writes it.
    expect(await screen.findByText(/saved 12 Oct 2026/i)).toBeInTheDocument();
  });

  test('given a household stored on API v2 then the dialog reads it from API v2 and shows its inputs', async () => {
    // When
    openHousehold(savedHousehold({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY }));

    // Then
    await waitFor(async () =>
      expect(await inputsOf('You')).toContainEqual(['Employment income', '$65,000'])
    );
    expect(requestsTo(fetchStub, V2_HOUSEHOLD_PATH)).toHaveLength(1);
  });

  test('given a row that names both households then its API v1 household is read, not its API v2 one', async () => {
    // When
    openHousehold(
      savedHousehold({
        household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
        legacy_household_id: SAVED_TARGET_IDS.V1_HOUSEHOLD,
      })
    );

    // Then
    await waitFor(async () =>
      expect(await inputsOf('You')).toContainEqual(['Employment income', '$50,000'])
    );
    expect(requestsTo(fetchStub, V2_HOUSEHOLD_PATH)).toEqual([]);
  });
});
