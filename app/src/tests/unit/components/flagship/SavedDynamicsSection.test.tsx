import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import SavedDynamicsSection from '@/components/flagship/SavedDynamicsSection';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  OTHER_SAVED_DYNAMIC_ROW_ID,
  SAVED_DYNAMIC_ROW_ID,
  savedDynamic,
  UNNAMED_SAVED_DYNAMIC,
} from '@/tests/fixtures/api/savedDynamicMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockFindMine = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({
    findMine: mockFindMine,
    update: mockUpdate,
    delete: mockDelete,
  }),
}));

const DYNAMIC_PARAMETERS_PATH = '/v2/model-catalog/dynamic-parameters';

function renderSection(query = '') {
  return renderWithCountry(
    <QueryClientProvider client={testQueryClient()}>
      <SavedDynamicsSection query={query} />
    </QueryClientProvider>,
    'us',
    '/us/reforms?filter=yours'
  );
}

/** The list entry for a saved dynamic, by the name it shows. */
const entryNamed = (name: string) => screen.findByRole('listitem', { name });

/** Opens the entry's rename dialog, as the saved households' list opens its own. */
async function openRename(user: ReturnType<typeof userEvent.setup>, entry: HTMLElement) {
  await user.click(within(entry).getByRole('button', { name: 'Rename' }));
  const dialog = await screen.findByRole('dialog', { name: 'Rename dynamic' });
  return { dialog, nameField: within(dialog).getByRole('textbox', { name: 'Dynamic name' }) };
}

describe('SavedDynamicsSection', () => {
  beforeEach(async () => {
    stubPublicApiFetch({
      [DYNAMIC_PARAMETERS_PATH]: () =>
        jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    });
    await seedV2ModelCatalog();
    mockFindMine.mockReset();
    mockUpdate.mockReset();
    mockDelete.mockReset();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given saved dynamics then each lists its name and the dynamic parameters it sets', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic(), UNNAMED_SAVED_DYNAMIC]);

    // When
    renderSection();

    // Then
    expect(await screen.findByRole('heading', { name: 'Dynamics' })).toBeInTheDocument();
    const named = await entryNamed('Short-run elasticities');
    expect(await within(named).findByText('Income elasticity of labor supply')).toBeInTheDocument();
    const unnamed = await entryNamed('Untitled dynamic');
    expect(
      await within(unnamed).findByText('Substitution elasticity of labor supply')
    ).toBeInTheDocument();
    expect(mockFindMine).toHaveBeenCalledWith('us');
  });

  test('given a saved dynamic whose values could not be read then it says so', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic({ parameters: [], parametersUnavailable: true })]);

    // When
    renderSection();

    // Then
    const entry = await entryNamed('Short-run elasticities');
    expect(within(entry).getByText('Values could not be loaded')).toBeInTheDocument();
  });

  test('given no saved dynamics then the section is not drawn', async () => {
    // Given
    mockFindMine.mockResolvedValue([]);
    const queryClient = testQueryClient();

    // When
    const { container } = renderWithCountry(
      <QueryClientProvider client={queryClient}>
        <SavedDynamicsSection query="" />
      </QueryClientProvider>,
      'us'
    );

    // Then: once the list is read, nothing is drawn for it.
    await waitFor(() => expect(mockFindMine).toHaveBeenCalled());
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(container).toBeEmptyDOMElement();
  });

  test('given the list is still loading then the section is not drawn', () => {
    // Given
    mockFindMine.mockReturnValue(new Promise(() => {}));

    // When
    const { container } = renderSection();

    // Then
    expect(container).toBeEmptyDOMElement();
  });

  test('given the list fails to load then trying again reads it again', async () => {
    // Given
    const user = userEvent.setup();
    mockFindMine
      .mockRejectedValueOnce(new Error('Service unavailable'))
      .mockResolvedValue([savedDynamic()]);
    renderSection();
    await screen.findByText('Could not load your dynamics');
    // The only way to try again, so the section is drawn for it.
    expect(screen.getByRole('heading', { name: 'Dynamics' })).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(await entryNamed('Short-run elasticities')).toBeInTheDocument();
  });

  test('given a new name in the rename dialog then the saved dynamic is renamed and the list read again', async () => {
    // Given
    const user = userEvent.setup();
    mockFindMine.mockResolvedValue([savedDynamic()]);
    mockUpdate.mockResolvedValue(savedDynamic({ label: 'Long-run elasticities' }));
    renderSection();
    const entry = await entryNamed('Short-run elasticities');

    // When
    const { dialog, nameField } = await openRename(user, entry);
    await user.clear(nameField);
    await user.type(nameField, 'Long-run elasticities');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));

    // Then
    expect(mockUpdate).toHaveBeenCalledWith(SAVED_DYNAMIC_ROW_ID, {
      label: 'Long-run elasticities',
    });
    await waitFor(() => expect(mockFindMine).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('given a name past 100 characters, as the saved dynamics store keeps up to 255, then it is renamed', async () => {
    // Given
    const user = userEvent.setup();
    const longName = 'Elasticities '.repeat(12).trim();
    mockFindMine.mockResolvedValue([savedDynamic()]);
    mockUpdate.mockResolvedValue(savedDynamic({ label: longName }));
    renderSection();
    const entry = await entryNamed('Short-run elasticities');

    // When
    const { dialog, nameField } = await openRename(user, entry);
    await user.clear(nameField);
    await user.click(nameField);
    await user.paste(longName);
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));

    // Then
    expect(mockUpdate).toHaveBeenCalledWith(SAVED_DYNAMIC_ROW_ID, { label: longName });
  });

  test("given a rename that finishes after another dynamic's rename opened then that dialog stays open", async () => {
    // Given
    const user = userEvent.setup();
    let answerRename: () => void = () => {};
    mockFindMine.mockResolvedValue([
      savedDynamic(),
      savedDynamic({ id: OTHER_SAVED_DYNAMIC_ROW_ID, label: 'Long-run elasticities' }),
    ]);
    mockUpdate.mockImplementation(
      () =>
        new Promise((resolve) => {
          answerRename = () => resolve(savedDynamic({ label: 'Medium-run elasticities' }));
        })
    );
    renderSection();
    const { dialog, nameField } = await openRename(
      user,
      await entryNamed('Short-run elasticities')
    );
    await user.clear(nameField);
    await user.type(nameField, 'Medium-run elasticities');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));
    // Cancel waits for the rename; Escape closes the dialog meanwhile.
    await user.keyboard('{Escape}');

    // When
    const other = await openRename(user, await entryNamed('Long-run elasticities'));
    answerRename();

    // Then
    await waitFor(() => expect(mockFindMine).toHaveBeenCalledTimes(2));
    expect(other.dialog).toBeInTheDocument();
    expect(other.nameField).toHaveValue('Long-run elasticities');
  });

  test('given an emptied name in the rename dialog then it cannot be renamed', async () => {
    // Given
    const user = userEvent.setup();
    mockFindMine.mockResolvedValue([savedDynamic()]);
    renderSection();
    const entry = await entryNamed('Short-run elasticities');

    // When
    const { dialog, nameField } = await openRename(user, entry);
    await user.clear(nameField);

    // Then
    expect(within(dialog).getByRole('button', { name: 'Rename' })).toBeDisabled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test('given a rename that fails then the dialog stays open and says why', async () => {
    // Given
    const user = userEvent.setup();
    mockFindMine.mockResolvedValue([savedDynamic()]);
    mockUpdate.mockRejectedValue(new Error('Service unavailable'));
    renderSection();
    const entry = await entryNamed('Short-run elasticities');

    // When
    const { dialog, nameField } = await openRename(user, entry);
    await user.type(nameField, ' (old)');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));

    // Then
    expect(await within(dialog).findByText('Service unavailable')).toBeInTheDocument();
    expect(nameField).toHaveValue('Short-run elasticities (old)');
  });

  test('given a delete that fails then it says which dynamic and why, and keeps it', async () => {
    // Given
    const user = userEvent.setup();
    mockFindMine.mockResolvedValue([savedDynamic()]);
    mockDelete.mockRejectedValue(new Error('Service unavailable'));
    renderSection();
    const entry = await entryNamed('Short-run elasticities');

    // When
    await user.click(within(entry).getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete dynamic' }));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '“Short-run elasticities” could not be deleted. Service unavailable'
    );
    expect(screen.getByRole('listitem', { name: 'Short-run elasticities' })).toBeInTheDocument();
  });

  test('given a confirmed delete then the saved dynamic is deleted and the list read again', async () => {
    // Given
    const user = userEvent.setup();
    mockFindMine.mockResolvedValue([savedDynamic(), UNNAMED_SAVED_DYNAMIC]);
    mockDelete.mockResolvedValue(undefined);
    renderSection();
    const entry = await entryNamed('Untitled dynamic');

    // When
    await user.click(within(entry).getByRole('button', { name: 'Delete' }));
    // The question names the dynamic and says nothing more.
    expect(
      await screen.findByRole('alertdialog', { name: 'Delete “Untitled dynamic”?' })
    ).toHaveAccessibleDescription('Delete “Untitled dynamic”?');
    await user.click(screen.getByRole('button', { name: 'Delete dynamic' }));

    // Then
    expect(mockDelete).toHaveBeenCalledWith(OTHER_SAVED_DYNAMIC_ROW_ID);
    await waitFor(() => expect(mockFindMine).toHaveBeenCalledTimes(2));
  });

  test('given a search then only saved dynamics whose name or dynamic parameters match are listed', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic(), UNNAMED_SAVED_DYNAMIC]);

    // When
    renderSection('substitution');

    // Then
    expect(await entryNamed('Untitled dynamic')).toBeInTheDocument();
    expect(screen.queryByRole('listitem', { name: 'Short-run elasticities' })).toBeNull();
  });
});
