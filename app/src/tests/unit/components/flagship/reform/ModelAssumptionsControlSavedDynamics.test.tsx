import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { SavedDynamicNotFoundError } from '@/api/savedDynamicStore';
import ModelAssumptionsControl from '@/components/flagship/reform/ModelAssumptionsControl';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import type { DraftProvision, DraftSavedDynamic } from '@/libs/draftReform';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
  US_SUBSTITUTION_ELASTICITY,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  OTHER_SAVED_DYNAMIC_ROW_ID,
  REPLACEMENT_V2_DYNAMIC_ID,
  SAVED_DYNAMIC_ROW_ID,
  savedDynamic,
  UNNAMED_SAVED_DYNAMIC,
} from '@/tests/fixtures/api/savedDynamicMocks';
import {
  US_INCOME_ELASTICITY_NAME,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockFindMine = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({
    findMine: mockFindMine,
    create: mockCreate,
    update: mockUpdate,
  }),
}));

const DYNAMIC_PARAMETERS_PATH = '/v2/model-catalog/dynamic-parameters';

/** The income elasticity at -0.1 from this year on, as a saved dynamic is given it. */
const INCOME_ELASTICITY_AT_MINUS_POINT_ONE = {
  name: US_INCOME_ELASTICITY,
  values: [{ startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: -0.1 }],
};

/** The saved dynamic "Short-run elasticities" as the store lists it: the income elasticity at -0.05. */
const SHORT_RUN = savedDynamic();

/**
 * The control as Build holds it: the values and the saved dynamic live in
 * state the control's callbacks change. `onSavedDynamicChange` also reaches
 * the spy, so a test can see what was chosen or saved.
 */
function renderControl({
  dynamics = [],
  savedDynamic: initialSavedDynamic,
}: { dynamics?: DraftProvision[]; savedDynamic?: DraftSavedDynamic } = {}) {
  const onSavedDynamicChange = vi.fn();
  function Harness() {
    const [values, setValues] = useState<DraftProvision[]>(dynamics);
    const [chosen, setChosen] = useState<DraftSavedDynamic | undefined>(initialSavedDynamic);
    return (
      <ModelAssumptionsControl
        dynamics={values}
        year={2026}
        onSet={(dynamic, value) =>
          setValues((current) => [
            ...current.filter((entry) => entry.path !== dynamic.path),
            { ...dynamic, value, intervals: undefined },
          ])
        }
        onRemove={(path) => setValues((current) => current.filter((entry) => entry.path !== path))}
        savedDynamic={chosen}
        onSavedDynamicChange={(...changeArguments) => {
          // The spy sees exactly the arguments the control passed.
          onSavedDynamicChange(...changeArguments);
          const [next, nextDynamics] = changeArguments;
          setChosen(next);
          if (nextDynamics) {
            setValues(nextDynamics);
          }
        }}
      />
    );
  }
  render(
    <QueryClientProvider client={testQueryClient()}>
      <Harness />
    </QueryClientProvider>
  );
  return { onSavedDynamicChange };
}

async function openControl() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /Model assumptions/ }));
  const sheet = await screen.findByRole('dialog', { name: 'Model assumptions' });
  return { user, sheet };
}

/** The side sheet's list of saved dynamics, once it has loaded. */
const savedDynamicsList = (sheet: HTMLElement) =>
  within(sheet).findByRole('list', { name: 'Saved dynamics' });

describe('ModelAssumptionsControl with saved dynamics', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    stubPublicApiFetch({
      [DYNAMIC_PARAMETERS_PATH]: () =>
        jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    });
    await seedV2ModelCatalog();
    mockFindMine.mockResolvedValue([SHORT_RUN, UNNAMED_SAVED_DYNAMIC]);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given saved dynamics then the side sheet lists them by name', async () => {
    // Given
    renderControl();

    // When
    const { sheet } = await openControl();

    // Then
    const list = await savedDynamicsList(sheet);
    expect(
      within(list).getByRole('button', { name: 'Short-run elasticities' })
    ).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'Untitled dynamic' })).toBeInTheDocument();
    expect(mockFindMine).toHaveBeenCalledWith('us');
  });

  test('given no values set then choosing a saved dynamic puts its values in the side sheet', async () => {
    // Given
    const { onSavedDynamicChange } = renderControl();
    const { user, sheet } = await openControl();
    const list = await savedDynamicsList(sheet);

    // When
    await user.click(within(list).getByRole('button', { name: 'Short-run elasticities' }));

    // Then
    expect(onSavedDynamicChange).toHaveBeenCalledWith(
      { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
      [expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.05 })]
    );
    expect(
      within(sheet).getByRole('spinbutton', { name: `New value for ${US_INCOME_ELASTICITY_NAME}` })
    ).toBeInTheDocument();
  });

  test('given values set that are not saved then choosing a saved dynamic asks first, and keeping them changes nothing', async () => {
    // Given
    const { onSavedDynamicChange } = renderControl({ dynamics: [US_INCOME_ELASTICITY_SET] });
    const { user, sheet } = await openControl();
    const list = await savedDynamicsList(sheet);

    // When
    await user.click(within(list).getByRole('button', { name: 'Untitled dynamic' }));
    const question = await within(sheet).findByRole('alert');
    await user.click(within(question).getByRole('button', { name: 'Keep these values' }));

    // Then
    expect(onSavedDynamicChange).not.toHaveBeenCalled();
    expect(within(sheet).queryByRole('alert')).toBeNull();
  });

  test('given values set that are not saved then replacing them with a saved dynamic puts its values in', async () => {
    // Given
    const { onSavedDynamicChange } = renderControl({ dynamics: [US_INCOME_ELASTICITY_SET] });
    const { user, sheet } = await openControl();
    const list = await savedDynamicsList(sheet);

    // When
    await user.click(within(list).getByRole('button', { name: 'Untitled dynamic' }));
    const question = await within(sheet).findByRole('alert');
    await user.click(within(question).getByRole('button', { name: 'Replace values' }));

    // Then: the unnamed saved dynamic sets only the substitution elasticity.
    expect(onSavedDynamicChange).toHaveBeenCalledWith(
      { id: OTHER_SAVED_DYNAMIC_ROW_ID, label: '' },
      [expect.objectContaining({ path: US_SUBSTITUTION_ELASTICITY, value: 0.25 })]
    );
  });

  test('given values that differ from current law then they can be saved as a new saved dynamic under the name typed', async () => {
    // Given
    mockCreate.mockResolvedValue(
      savedDynamic({
        id: 'dy-new',
        label: 'Short-run',
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
      })
    );
    const { onSavedDynamicChange } = renderControl({ dynamics: [US_INCOME_ELASTICITY_SET] });
    const { user, sheet } = await openControl();

    // When
    await user.type(within(sheet).getByRole('textbox', { name: 'Dynamic name' }), 'Short-run');
    await user.click(within(sheet).getByRole('button', { name: 'Save dynamic' }));

    // Then
    expect(mockCreate).toHaveBeenCalledWith({
      countryId: 'us',
      label: 'Short-run',
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
    });
    // The side sheet holds the values as saved, with their dates.
    await waitFor(() =>
      expect(onSavedDynamicChange).toHaveBeenLastCalledWith({ id: 'dy-new', label: 'Short-run' }, [
        expect.objectContaining({
          path: US_INCOME_ELASTICITY,
          value: -0.1,
          intervals: INCOME_ELASTICITY_AT_MINUS_POINT_ONE.values,
        }),
      ])
    );
  });

  test('given every value at current law then there is nothing to name or save', async () => {
    // Given
    renderControl({ dynamics: [{ ...US_INCOME_ELASTICITY_SET, value: 0 }] });

    // When
    const { sheet } = await openControl();
    await savedDynamicsList(sheet);

    // Then
    expect(within(sheet).queryByRole('textbox', { name: 'Dynamic name' })).toBeNull();
    expect(within(sheet).queryByRole('button', { name: 'Save dynamic' })).toBeNull();
  });

  test('given a chosen saved dynamic with a value changed then Save changes points it at the new values', async () => {
    // Given: "Short-run elasticities" sets -0.05; the side sheet now holds -0.1.
    mockUpdate.mockResolvedValue(
      savedDynamic({
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
        dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
      })
    );
    renderControl({
      dynamics: [US_INCOME_ELASTICITY_SET],
      savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
    });
    const { user, sheet } = await openControl();
    await savedDynamicsList(sheet);

    // When
    await user.click(await within(sheet).findByRole('button', { name: 'Save changes' }));

    // Then
    expect(mockUpdate).toHaveBeenCalledWith(SAVED_DYNAMIC_ROW_ID, {
      label: 'Short-run elasticities',
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test('given a chosen saved dynamic with a value changed then Save as new dynamic keeps it and saves another', async () => {
    // Given
    mockCreate.mockResolvedValue(
      savedDynamic({ id: 'dy-new', parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE] })
    );
    const { onSavedDynamicChange } = renderControl({
      dynamics: [US_INCOME_ELASTICITY_SET],
      savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
    });
    const { user, sheet } = await openControl();
    await savedDynamicsList(sheet);

    // When
    await user.click(await within(sheet).findByRole('button', { name: 'Save as new dynamic' }));

    // Then
    expect(mockCreate).toHaveBeenCalledWith({
      countryId: 'us',
      label: 'Short-run elasticities',
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
    });
    expect(mockUpdate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(onSavedDynamicChange).toHaveBeenLastCalledWith(
        { id: 'dy-new', label: 'Short-run elasticities' },
        [
          expect.objectContaining({
            path: US_INCOME_ELASTICITY,
            intervals: INCOME_ELASTICITY_AT_MINUS_POINT_ONE.values,
          }),
        ]
      )
    );
  });

  test('given a chosen saved dynamic only renamed then Save changes renames it and makes no new dynamic', async () => {
    // Given: the side sheet holds the saved dynamic's own value, -0.05.
    mockUpdate.mockResolvedValue(savedDynamic({ label: 'Long-run elasticities' }));
    renderControl({
      dynamics: [{ ...US_INCOME_ELASTICITY_SET, value: -0.05 }],
      savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
    });
    const { user, sheet } = await openControl();
    await savedDynamicsList(sheet);
    const nameField = within(sheet).getByRole('textbox', { name: 'Dynamic name' });

    // When
    await user.clear(nameField);
    await user.type(nameField, 'Long-run elasticities');
    await user.click(within(sheet).getByRole('button', { name: 'Save changes' }));

    // Then
    expect(mockUpdate).toHaveBeenCalledWith(SAVED_DYNAMIC_ROW_ID, {
      label: 'Long-run elasticities',
    });
  });

  test('given a chosen saved dynamic that has since been deleted then Save changes saves a new one', async () => {
    // Given
    mockUpdate.mockRejectedValue(new SavedDynamicNotFoundError());
    mockCreate.mockResolvedValue(
      savedDynamic({ id: 'dy-new', parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE] })
    );
    renderControl({
      dynamics: [US_INCOME_ELASTICITY_SET],
      savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
    });
    const { user, sheet } = await openControl();
    await savedDynamicsList(sheet);

    // When
    await user.click(await within(sheet).findByRole('button', { name: 'Save changes' }));

    // Then
    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith({
        countryId: 'us',
        label: 'Short-run elasticities',
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
      })
    );
  });

  test('given another saved dynamic chosen while a save is running then the save leaves that choice as it is', async () => {
    // Given: "Save changes" on "Short-run elasticities" has not answered yet.
    let answerSave: (saved: ReturnType<typeof savedDynamic>) => void = () => undefined;
    mockUpdate.mockReturnValue(
      new Promise((resolve) => {
        answerSave = resolve;
      })
    );
    const { onSavedDynamicChange } = renderControl({
      dynamics: [US_INCOME_ELASTICITY_SET],
      savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
    });
    const { user, sheet } = await openControl();
    const list = await savedDynamicsList(sheet);
    await user.click(await within(sheet).findByRole('button', { name: 'Save changes' }));
    await user.click(within(list).getByRole('button', { name: 'Untitled dynamic' }));
    const question = await within(sheet).findByRole('alert');
    await user.click(within(question).getByRole('button', { name: 'Replace values' }));

    // When
    answerSave(savedDynamic({ parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE] }));

    // Then: the side sheet still names the saved dynamic chosen last.
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    await new Promise((settle) => setTimeout(settle, 0));
    expect(onSavedDynamicChange).toHaveBeenLastCalledWith(
      { id: OTHER_SAVED_DYNAMIC_ROW_ID, label: '' },
      [expect.objectContaining({ path: US_SUBSTITUTION_ELASTICITY, value: 0.25 })]
    );
  });

  test('given a save that fails then the side sheet says so', async () => {
    // Given
    mockCreate.mockRejectedValue(new Error('Service unavailable'));
    renderControl({ dynamics: [US_INCOME_ELASTICITY_SET] });
    const { user, sheet } = await openControl();

    // When
    await user.click(within(sheet).getByRole('button', { name: 'Save dynamic' }));

    // Then
    expect(
      await within(sheet).findByText('Could not save the dynamic. Try again.')
    ).toBeInTheDocument();
  });

  test('given a chosen saved dynamic still holding its own values then the button names it', async () => {
    // When
    renderControl({
      dynamics: [{ ...US_INCOME_ELASTICITY_SET, value: -0.05 }],
      savedDynamic: { id: SAVED_DYNAMIC_ROW_ID, label: 'Short-run elasticities' },
    });

    // Then
    expect(
      await screen.findByRole('button', { name: 'Model assumptions: Short-run elasticities' })
    ).toBeInTheDocument();
  });
});
