import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import SaveHouseholdForm from '@/components/flagship/household/SaveHouseholdForm';
import metadataReducer from '@/reducers/metadataReducer';
import {
  EDITED_FAMILY_HOUSEHOLD,
  FAMILY_HOUSEHOLD,
  FAMILY_HOUSEHOLD_AS_STORED,
  FAMILY_LABEL,
  FAMILY_TRACT_GEOID,
  FAMILY_WITH_TRACT_HOUSEHOLD,
  RETIRED_LABEL,
  routeRequests,
  SAVED_FAMILY,
  SAVED_FAMILY_WITH_NUMERIC_TRACT,
  SAVED_FAMILY_WITH_ZERO_TRACT,
  SAVED_HOUSEHOLD_IDS,
  SAVED_HOUSEHOLD_YEAR,
  storedV2HouseholdItem,
  UK_HOME_LABEL,
  UK_HOME_ROW,
  userHouseholdItem,
  V2_HOUSEHOLD_IDS,
  v2HouseholdItem,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  createTestApiContext,
  errorResponse,
  itemResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  singleParentWithAdultDependant,
  UK_METADATA_WITH_CLAIMANT_ROLES,
  ukBuilderMetadata,
} from '@/tests/fixtures/models/builderClaimantRolesMocks';
import type { MetadataState } from '@/types/metadata';

const mockSavedWork = vi.fn();
vi.mock('@/hooks/useFlagshipStores', () => ({
  useV3SavedWork: () => mockSavedWork(),
}));

function signedInSession() {
  const { fetchMock, context } = createTestApiContext('us');
  mockSavedWork.mockReturnValue({ account: context, scope: 'account:test' });
  return fetchMock;
}

function renderForm(props: Partial<React.ComponentProps<typeof SaveHouseholdForm>> = {}) {
  const onSaved = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <SaveHouseholdForm household={FAMILY_HOUSEHOLD} onSaved={onSaved} {...props} />
    </QueryClientProvider>
  );
  return { onSaved };
}

const routedPaths = (requests: { method: string; path: string }[]) =>
  requests.map((request) => `${request.method} ${request.path}`);

describe('SaveHouseholdForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('given UK model information that loads after a save then the form still says it is saved, with nothing left to save', async () => {
    // Given
    const user = userEvent.setup();
    const { fetchMock, context } = createTestApiContext('uk');
    mockSavedWork.mockReturnValue({ account: context, scope: 'account:test' });
    routeRequests(fetchMock, {
      'POST /v2/households': (request) =>
        itemResponse(storedV2HouseholdItem(request.body, V2_HOUSEHOLD_IDS.UK_HOME), 201),
      'POST /v2/user-households': () => itemResponse(UK_HOME_ROW, 201),
    });
    const household = singleParentWithAdultDependant();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const formWith = (modelMetadata: MetadataState) => (
      <Provider
        store={configureStore({
          reducer: { metadata: metadataReducer },
          preloadedState: { metadata: modelMetadata },
        })}
      >
        <QueryClientProvider client={queryClient}>
          <SaveHouseholdForm household={household} />
        </QueryClientProvider>
      </Provider>
    );
    const view = render(formWith(metadataReducer(undefined, { type: 'test/init' })), 'uk');
    await user.type(screen.getByRole('textbox', { name: 'Household label' }), UK_HOME_LABEL);
    await user.click(screen.getByRole('button', { name: 'Save household' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Saved');

    // When
    view.rerender(formWith(ukBuilderMetadata(UK_METADATA_WITH_CLAIMANT_ROLES)));

    // Then
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  test('given a label then the household is saved with it', async () => {
    const user = userEvent.setup();
    const requests = routeRequests(signedInSession(), {
      'POST /v2/households': () =>
        itemResponse(v2HouseholdItem(FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.FAMILY), 201),
      'POST /v2/user-households': () => itemResponse(userHouseholdItem(), 201),
    });
    const { onSaved } = renderForm();

    await user.type(screen.getByRole('textbox', { name: 'Household label' }), FAMILY_LABEL);
    await user.click(screen.getByRole('button', { name: 'Save household' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(routedPaths(requests)).toEqual(['POST /v2/households', 'POST /v2/user-households']);
    expect(requests[1].body.name).toBe(FAMILY_LABEL);
    expect(onSaved.mock.calls[0][0]).toMatchObject({ id: SAVED_HOUSEHOLD_IDS.FAMILY });
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  test('given a new household saved by a caller that does not pass it back then the form edits it from then on', async () => {
    const user = userEvent.setup();
    const requests = routeRequests(signedInSession(), {
      'POST /v2/households': () =>
        itemResponse(v2HouseholdItem(FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.FAMILY), 201),
      'POST /v2/user-households': () => itemResponse(userHouseholdItem(), 201),
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SaveHouseholdForm household={FAMILY_HOUSEHOLD} />
      </QueryClientProvider>
    );

    await user.type(screen.getByRole('textbox', { name: 'Household label' }), FAMILY_LABEL);
    await user.click(screen.getByRole('button', { name: 'Save household' }));

    expect(await screen.findByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(routedPaths(requests)).toEqual(['POST /v2/households', 'POST /v2/user-households']);
  });

  test('given the household edited after a save then it no longer says it is saved', async () => {
    const user = userEvent.setup();
    routeRequests(signedInSession(), {
      'POST /v2/households': () =>
        itemResponse(v2HouseholdItem(FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.FAMILY), 201),
      'POST /v2/user-households': () => itemResponse(userHouseholdItem(), 201),
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const formFor = (household: typeof FAMILY_HOUSEHOLD) => (
      <QueryClientProvider client={queryClient}>
        <SaveHouseholdForm household={household} />
      </QueryClientProvider>
    );
    const view = render(formFor(FAMILY_HOUSEHOLD));
    await user.type(screen.getByRole('textbox', { name: 'Household label' }), FAMILY_LABEL);
    await user.click(screen.getByRole('button', { name: 'Save household' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Saved');

    view.rerender(formFor(EDITED_FAMILY_HOUSEHOLD));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('given an edited saved household then the edit is stored and the saved household points at it, keeping its id', async () => {
    const user = userEvent.setup();
    const requests = routeRequests(signedInSession(), {
      'POST /v2/households': () =>
        itemResponse(v2HouseholdItem(EDITED_FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.EDITED_FAMILY), 201),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })),
    });
    const { onSaved } = renderForm({ household: EDITED_FAMILY_HOUSEHOLD, saved: SAVED_FAMILY });

    expect(screen.getByRole('textbox', { name: 'Household label' })).toHaveValue(FAMILY_LABEL);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(routedPaths(requests)).toEqual([
      'POST /v2/households',
      `PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`,
    ]);
    expect(requests[1].body).toEqual({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY });
    expect(onSaved.mock.calls[0][0]).toMatchObject({
      id: SAVED_HOUSEHOLD_IDS.FAMILY,
      householdId: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
    });
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  test('given an edited saved household and a new label then one request saves both', async () => {
    const user = userEvent.setup();
    const requests = routeRequests(signedInSession(), {
      'POST /v2/households': () =>
        itemResponse(v2HouseholdItem(EDITED_FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.EDITED_FAMILY), 201),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(
          userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY, name: RETIRED_LABEL })
        ),
    });
    const { onSaved } = renderForm({ household: EDITED_FAMILY_HOUSEHOLD, saved: SAVED_FAMILY });

    const label = screen.getByRole('textbox', { name: 'Household label' });
    await user.clear(label);
    await user.type(label, RETIRED_LABEL);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(requests[1].body).toEqual({
      household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY,
      name: RETIRED_LABEL,
    });
    expect(onSaved.mock.calls[0][0]).toMatchObject({ label: RETIRED_LABEL });
  });

  test('given the saved household cannot be pointed at the edit then it says the changes were not saved', async () => {
    const user = userEvent.setup();
    routeRequests(signedInSession(), {
      'POST /v2/households': () =>
        itemResponse(v2HouseholdItem(EDITED_FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.EDITED_FAMILY), 201),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        errorResponse(503, 'Saved work is temporarily unavailable.'),
    });
    const { onSaved } = renderForm({ household: EDITED_FAMILY_HOUSEHOLD, saved: SAVED_FAMILY });

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your changes were not saved: Saved work is temporarily unavailable.'
    );
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('given only a new label for a saved household then only its name changes', async () => {
    const user = userEvent.setup();
    const requests = routeRequests(signedInSession(), {
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ name: RETIRED_LABEL })),
    });
    const { onSaved } = renderForm({ household: SAVED_FAMILY.household, saved: SAVED_FAMILY });

    const label = screen.getByRole('textbox', { name: 'Household label' });
    await user.clear(label);
    await user.type(label, RETIRED_LABEL);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(routedPaths(requests)).toEqual([
      `PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`,
    ]);
    expect(onSaved.mock.calls[0][0]).toMatchObject({
      id: SAVED_HOUSEHOLD_IDS.FAMILY,
      label: RETIRED_LABEL,
    });
  });

  test('given a saved household that holds its tract GEOID as 0 and only a new label then only its name changes', async () => {
    const user = userEvent.setup();
    const requests = routeRequests(signedInSession(), {
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ name: RETIRED_LABEL })),
    });
    const { onSaved } = renderForm({
      household: SAVED_FAMILY_WITH_ZERO_TRACT.household,
      saved: SAVED_FAMILY_WITH_ZERO_TRACT,
    });

    const label = screen.getByRole('textbox', { name: 'Household label' });
    await user.clear(label);
    await user.type(label, RETIRED_LABEL);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(routedPaths(requests)).toEqual([
      `PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`,
    ]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  test('given a saved household that holds its tract GEOID as a number and is unedited then there is nothing to save, as on main', () => {
    signedInSession();
    renderForm({
      household: SAVED_FAMILY_WITH_NUMERIC_TRACT.household,
      saved: SAVED_FAMILY_WITH_NUMERIC_TRACT,
    });

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  test('given a saved household unchanged then there is nothing to save', () => {
    signedInSession();
    renderForm({ household: SAVED_FAMILY.household, saved: SAVED_FAMILY });

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  test('given the builder household and the same household as stored then there is nothing to save', () => {
    signedInSession();
    renderForm({
      household: FAMILY_HOUSEHOLD,
      saved: { ...SAVED_FAMILY, household: FAMILY_HOUSEHOLD_AS_STORED },
    });

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  test('given a saved household that holds its tract GEOID as a number and the reader corrects it to its code then the correction is saved', async () => {
    const user = userEvent.setup();
    const requests = routeRequests(signedInSession(), {
      'POST /v2/households': (request) =>
        itemResponse(storedV2HouseholdItem(request.body, V2_HOUSEHOLD_IDS.EDITED_FAMILY), 201),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })),
    });
    const { onSaved } = renderForm({
      household: FAMILY_WITH_TRACT_HOUSEHOLD,
      saved: SAVED_FAMILY_WITH_NUMERIC_TRACT,
    });

    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toBeEnabled();
    await user.click(save);

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(routedPaths(requests)).toEqual([
      'POST /v2/households',
      `PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`,
    ]);
    expect(requests[0].body.household_data.household[0].values.tract_geoid).toEqual({
      [SAVED_HOUSEHOLD_YEAR]: FAMILY_TRACT_GEOID,
    });
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  test('given a saved household stored with its tract GEOID as a number and only its earnings edited then the save sends the code and says it is saved', async () => {
    const user = userEvent.setup();
    const requests = routeRequests(signedInSession(), {
      'POST /v2/households': (request) =>
        itemResponse(storedV2HouseholdItem(request.body, V2_HOUSEHOLD_IDS.EDITED_FAMILY), 201),
      [`PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () =>
        itemResponse(userHouseholdItem({ household_id: V2_HOUSEHOLD_IDS.EDITED_FAMILY })),
    });
    // The reader edits only earnings, so the draft still holds the GEOID as the number.
    const edited = SAVED_FAMILY_WITH_NUMERIC_TRACT.household.setPersonVariableAtYear(
      'you',
      'employment_income',
      SAVED_HOUSEHOLD_YEAR,
      65000
    );
    const { onSaved } = renderForm({ household: edited, saved: SAVED_FAMILY_WITH_NUMERIC_TRACT });

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(routedPaths(requests)).toEqual([
      'POST /v2/households',
      `PATCH /v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`,
    ]);
    expect(requests[0].body.household_data.household[0].values.tract_geoid).toEqual({
      [SAVED_HOUSEHOLD_YEAR]: FAMILY_TRACT_GEOID,
    });
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  test('given a failed save then it says why, and nothing is reported saved', async () => {
    const user = userEvent.setup();
    routeRequests(signedInSession(), {
      'POST /v2/households': () => errorResponse(503, 'V2 household persistence is unavailable'),
    });
    const { onSaved } = renderForm();

    await user.click(screen.getByRole('button', { name: 'Save household' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'V2 household persistence is unavailable'
    );
    expect(onSaved).not.toHaveBeenCalled();
  });

  test('given no accounts then it says saved households are not available, with nothing to press', () => {
    mockSavedWork.mockReturnValue({ account: null, scope: 'browser' });
    renderForm();

    expect(screen.getByText('Saved households are not available here.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save household' })).not.toBeInTheDocument();
  });
});
