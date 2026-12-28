import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import ReportAdjustPanel from '@/components/flagship/ReportAdjustPanel';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { colors } from '@/designTokens';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import { takeAssumptionsPanelRequest } from '@/libs/flagship/assumptionsPanelRequest';
import { SAVED_DYNAMIC_NAME_MAX_LENGTH } from '@/libs/flagship/draftLabels';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  REPLACEMENT_V2_DYNAMIC_ID,
  SAVED_DYNAMIC_ROW_ID,
  savedDynamic,
  V2_DYNAMIC_ID,
} from '@/tests/fixtures/api/savedDynamicMocks';
import { expectEachAfterThePrevious } from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import {
  loadedUsModelAssumptions,
  loadingModelAssumptions,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The dynamics category: loaded unless a test says otherwise. */
const mockModelAssumptions = vi.hoisted(() => ({ loading: false }));
vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () =>
    mockModelAssumptions.loading ? loadingModelAssumptions() : loadedUsModelAssumptions(),
}));

const mockRun = vi.fn();
const mockFindMine = vi.fn();
const mockCreate = vi.fn();

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindMine, create: mockCreate }),
}));

const mockFindMineDynamics = vi.fn();
const mockCreateDynamic = vi.fn();
const mockUpdateDynamic = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({
    findMine: mockFindMineDynamics,
    create: mockCreateDynamic,
    update: mockUpdateDynamic,
  }),
}));

/** The income elasticity at -0.1 from this year on: what a save of the report's value holds. */
const INCOME_ELASTICITY_AT_MINUS_POINT_ONE = {
  name: US_INCOME_ELASTICITY,
  values: [{ startDate: `${CURRENT_YEAR}-01-01`, endDate: FOREVER, value: -0.1 }],
};

const mockPush = vi.fn();

vi.mock('@/contexts/NavigationContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/contexts/NavigationContext')>()),
  useAppNavigate: () => ({ push: mockPush, replace: vi.fn(), back: vi.fn() }),
}));

const INCOME_ELASTICITY_LABEL = 'Income elasticity of labor supply';

const CTC_PROVISION: RunReportProvision = {
  path: 'gov.irs.credits.ctc.amount.base[0].amount',
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2500,
};

async function renderPanel(
  provisions: RunReportProvision[],
  dynamics?: RunReportProvision[],
  {
    dynamicsUnknown,
    ownRecordUnknown,
  }: {
    dynamicsUnknown?: boolean;
    /** The read of the reader's own record of the report hasn't answered, or failed. */
    ownRecordUnknown?: boolean;
  } = {}
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ReportAdjustPanel
        title="CTC expansion"
        sourceNote="Hand-built"
        provisions={provisions}
        dynamics={dynamics}
        dynamicsUnknown={dynamicsUnknown}
        ownRecordUnknown={ownRecordUnknown}
        year="2026"
      />
    </QueryClientProvider>
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /open modify reform/i }));
  return user;
}

/** Types a name for the report's model assumptions in their "Assumptions name" field. */
async function typeAssumptionsName(user: ReturnType<typeof userEvent.setup>, name: string) {
  const section = screen.getByRole('region', { name: 'Model assumptions' });
  await user.type(within(section).getByRole('textbox', { name: 'Assumptions name' }), name);
}

/** Changes the child tax credit's value, so the panel has something to recompute. */
async function changeCreditValue(user: ReturnType<typeof userEvent.setup>) {
  const input = screen.getByLabelText(/^new value for maximum credit per child/i);
  await user.clear(input);
  await user.type(input, '3000');
}

describe('ReportAdjustPanel with v3 on the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockModelAssumptions.loading = false;
    clearDraftReform();
    mockFindMine.mockResolvedValue([]);
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
    mockFindMineDynamics.mockResolvedValue([]);
    mockCreateDynamic.mockResolvedValue(
      savedDynamic({
        id: 'dy-new',
        label: null,
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
      })
    );
  });

  test("given the report's dynamic then the panel's Model assumptions section lists its values as the reform's changes are listed", async () => {
    // When
    await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // Then
    const section = screen.getByRole('region', { name: 'Model assumptions' });
    expect(within(section).getByText(INCOME_ELASTICITY_LABEL)).toBeInTheDocument();
    expect(
      within(section).getByRole('spinbutton', { name: `New value for ${INCOME_ELASTICITY_LABEL}` })
    ).toBeInTheDocument();
    expect(
      within(section).getByRole('button', { name: `Remove ${INCOME_ELASTICITY_LABEL}` })
    ).toBeInTheDocument();
    // Its rows show which differ from their default values; its header doesn't count them.
    expect(within(section).queryByText(/\d changed/)).not.toBeInTheDocument();
  });

  test("given model assumptions then their name box is the same as the reform's, but for its words and its length limit", async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    /** The field as drawn, less what each says and how long a name it takes. */
    const drawn = (name: string) => {
      const field = screen.getByRole('textbox', { name }).closest('label')!.cloneNode(true);
      const label = field as HTMLElement;
      const box = label.querySelector('input')!;
      label.querySelector('span')!.textContent = '';
      for (const attribute of ['value', 'placeholder', 'maxlength']) {
        box.removeAttribute(attribute);
      }
      return label.outerHTML;
    };

    // Then
    expect(drawn('Assumptions name')).toBe(drawn('Reform name'));
    const reformName = screen.getByRole('textbox', { name: 'Reform name' });
    const assumptionsName = screen.getByRole('textbox', { name: 'Assumptions name' });
    expect(reformName).not.toHaveAttribute('maxlength');
    expect(assumptionsName).toHaveAttribute('maxlength', String(SAVED_DYNAMIC_NAME_MAX_LENGTH));
    expect(assumptionsName).toHaveAttribute('placeholder', 'Untitled assumptions');

    // And each changes its own name.
    await user.type(assumptionsName, 'CBO');
    await user.type(reformName, ' again');
    expect(assumptionsName).toHaveValue('CBO');
    expect(reformName).toHaveValue('CTC expansion again');
  });

  test("given an assumption whose value differs from the model's own then the section shows that as the default value, as the reform's rows show their current law", async () => {
    // When
    await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // Then
    const section = screen.getByRole('region', { name: 'Model assumptions' });
    expect(
      within(section).getByRole('columnheader', { name: 'Default value' })
    ).toBeInTheDocument();
    const box = within(section).getByLabelText(`New value for ${INCOME_ELASTICITY_LABEL}`);
    const row = box.closest('[role="row"]') as HTMLElement;
    expect(within(row).getAllByRole('cell')[0]).toHaveTextContent(/^0/);
    expect(within(section).queryByText('Current law')).not.toBeInTheDocument();
    // The reform's rows give theirs in Build's Current law column.
    const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
    expect(within(adjustParameters).getByText('Current law')).toBeInTheDocument();
    expect(within(adjustParameters).getByText('$2,000')).toBeInTheDocument();
  });

  test("given model assumptions then their rows are the reform's own, under Assumption, Default value, New value and Effective", async () => {
    // When
    await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // Then
    const rowsIn = (section: string) =>
      within(screen.getByRole('region', { name: section })).getAllByRole('row');
    const headingsOf = (row: HTMLElement) =>
      within(row)
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent);
    const [reformHeadings, reformRow] = rowsIn('Adjust parameters');
    const [assumptionHeadings, assumptionRow] = rowsIn('Adjust assumptions');
    expect(headingsOf(reformHeadings)).toEqual([
      'Parameter',
      'Current law',
      'New value',
      'Effective',
    ]);
    expect(headingsOf(assumptionHeadings)).toEqual([
      'Assumption',
      'Default value',
      'New value',
      'Effective',
    ]);
    // Only the words differ: the same columns, spacing and borders.
    for (const [assumption, reform] of [
      [assumptionHeadings, reformHeadings],
      [assumptionRow, reformRow],
    ]) {
      expect(assumption.className).toBe(reform.className);
      expect(assumption.getAttribute('style')).toBe(reform.getAttribute('style'));
    }
  });

  test('given the Model assumptions section collapsed then its rows hide', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    const section = screen.getByRole('region', { name: 'Model assumptions' });

    // When
    await user.click(within(section).getByRole('button', { name: /^Collapse model assumptions/ }));

    // Then
    expect(within(section).queryByText(INCOME_ELASTICITY_LABEL)).not.toBeInTheDocument();
  });

  test('given a report with no model assumptions then Add model assumptions takes the reform to Build, asking for the assumptions panel', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION]);

    // When
    await user.click(screen.getByRole('button', { name: 'Add model assumptions' }));

    // Then
    expect(mockPush).toHaveBeenCalledWith('/us/build');
    expect(getDraftReform()?.provisions.map((provision) => provision.path)).toEqual([
      CTC_PROVISION.path,
    ]);
    expect(takeAssumptionsPanelRequest()).toBe(true);
  });

  test('given a report with model assumptions then the order is Modify reform’s fields, its Adjust parameters subsection, the Model assumptions section with its name and its Adjust assumptions subsection, then Save and Edit in Build last', async () => {
    // When
    await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // Then
    const assumptions = screen.getByRole('region', { name: 'Model assumptions' });
    const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
    const adjustAssumptions = screen.getByRole('region', { name: 'Adjust assumptions' });
    const assumptionValue = within(adjustAssumptions).getByRole('spinbutton', {
      name: `New value for ${INCOME_ELASTICITY_LABEL}`,
    });
    const save = screen.getByRole('button', { name: 'Save' });
    const editInBuild = screen.getByRole('button', { name: /edit in build/i });
    expectEachAfterThePrevious([
      screen.getByRole('button', { name: /^Years?: / }),
      within(adjustParameters).getByText('Adjust parameters'),
      within(adjustParameters).getByLabelText(/^new value for maximum credit per child/i),
      screen.getByRole('button', { name: 'Collapse model assumptions' }),
      within(assumptions).getByLabelText('Assumptions name'),
      within(adjustAssumptions).getByText('Adjust assumptions'),
      assumptionValue,
      save,
      editInBuild,
    ]);
    expect(assumptions).toContainElement(adjustAssumptions);
    expect(adjustAssumptions).not.toContainElement(
      within(assumptions).getByLabelText('Assumptions name')
    );
    expect(adjustParameters).not.toContainElement(assumptions);
    expect(assumptions).not.toContainElement(save);
    expect(within(adjustParameters).queryByText(INCOME_ELASTICITY_LABEL)).not.toBeInTheDocument();
    expect(
      within(adjustParameters).getByLabelText(/^new value for maximum credit per child/i)
    ).toHaveValue(2500);
    expect(screen.queryByRole('button', { name: 'Add model assumptions' })).not.toBeInTheDocument();
  });

  test('given a report with model assumptions then nothing closes their Adjust assumptions subsection, whose title names it for screen readers only, as Adjust parameters’ does, and its restore button sits there', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    const adjustAssumptions = screen.getByRole('region', { name: 'Adjust assumptions' });

    // Then
    expect(screen.queryByRole('button', { name: /adjust assumptions/i })).not.toBeInTheDocument();
    const heading = within(adjustAssumptions).getByText('Adjust assumptions');
    expect(heading.closest('button')).toBeNull();
    expect(heading).toHaveClass('tw:sr-only');
    const reformHeading = within(
      screen.getByRole('region', { name: 'Adjust parameters' })
    ).getByText('Adjust parameters');
    expect(heading.outerHTML.replace(/ id="[^"]*"|Adjust \w+/g, '')).toBe(
      reformHeading.outerHTML.replace(/ id="[^"]*"|Adjust \w+/g, '')
    );

    // When
    await user.click(
      within(adjustAssumptions).getByRole('button', { name: `Remove ${INCOME_ELASTICITY_LABEL}` })
    );

    // Then
    expect(
      within(adjustAssumptions).getByRole('button', { name: 'Restore 1 removed assumption' })
    ).toBeInTheDocument();
  });

  test('given Model assumptions then their borders are the reform rows’: an inset one under their name and the subsection’s under the rows, and given them closed the section’s', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    const modelAssumptions = screen.getByRole('region', { name: 'Model assumptions' });
    const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
    const adjustAssumptions = () => screen.getByRole('region', { name: 'Adjust assumptions' });
    const border = `1px solid ${colors.border.light}`;
    expect(adjustParameters).toHaveStyle({ borderBottom: border });
    expect(adjustAssumptions()).toHaveStyle({ borderBottom: border });
    expect(modelAssumptions).not.toHaveStyle({ borderBottom: border });
    // One border separates the assumptions' name from their rows, inset as the
    // one between the reform's fields and its rows.
    const dividerAbove = adjustAssumptions().previousElementSibling as HTMLElement;
    expect(dividerAbove).toHaveStyle({ borderTop: border });
    expect(dividerAbove.outerHTML).toBe(adjustParameters.previousElementSibling?.outerHTML);
    expect(adjustAssumptions()).not.toHaveStyle({ borderTop: border });

    // When
    await user.click(screen.getByRole('button', { name: 'Collapse model assumptions' }));

    // Then
    expect(modelAssumptions).toHaveStyle({ borderBottom: border });

    // When: ending in the restore button
    await user.click(screen.getByRole('button', { name: 'Expand model assumptions' }));
    await user.click(screen.getByRole('button', { name: `Remove ${INCOME_ELASTICITY_LABEL}` }));

    // Then
    expect(adjustAssumptions()).toHaveStyle({ borderBottom: border });
    expect(modelAssumptions).not.toHaveStyle({ borderBottom: border });
  });

  test('given the Model assumptions heading then its resting background is a class, so its hover background shows (found by E9 · 3)', async () => {
    // When
    await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // Then: an inline background would override the hover class
    const heading = screen.getByRole('button', { name: 'Collapse model assumptions' });
    expect(heading).toHaveClass('tw:bg-transparent', 'tw:hover:bg-gray-100');
    expect(heading.style.background).toBe('');
  });

  test('given the rows still loading then Adjust parameters and Adjust assumptions each draw the border under their placeholders', async () => {
    // Given
    mockModelAssumptions.loading = true;

    // When
    await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // Then: the rows' own headings stand over them, and a screen reader hears what loads
    expect(screen.queryByLabelText(/^new value for/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole('status', { name: 'Loading parameter names' })).toHaveLength(2);
    for (const [section, baseline] of [
      ['Adjust parameters', 'Current law'],
      ['Model assumptions', 'Default value'],
    ]) {
      const rows = within(screen.getByRole('region', { name: section }));
      expect(rows.getByRole('columnheader', { name: baseline })).toBeInTheDocument();
    }
    const border = { borderBottom: `1px solid ${colors.border.light}` };
    expect(screen.getByRole('region', { name: 'Adjust parameters' })).toHaveStyle(border);
    expect(screen.getByRole('region', { name: 'Adjust assumptions' })).toHaveStyle(border);
    // Open, the section leaves it to its subsection, as Modify reform does.
    expect(screen.getByRole('region', { name: 'Model assumptions' })).not.toHaveStyle(border);
  });

  test('given a report with no model assumptions then Add model assumptions is a full-width secondary button in its own part, after Adjust parameters and before Save and Edit in Build (audit 74, visual review)', async () => {
    // When
    await renderPanel([CTC_PROVISION]);

    // Then
    const button = screen.getByRole('button', { name: 'Add model assumptions' });
    const adjustParameters = screen.getByRole('region', { name: 'Adjust parameters' });
    expect(adjustParameters).not.toContainElement(button);
    expectEachAfterThePrevious([
      screen.getByRole('button', { name: /^Years?: / }),
      within(adjustParameters).getByText('Adjust parameters'),
      within(adjustParameters).getByLabelText(/^new value for maximum credit per child/i),
      button,
      screen.getByRole('button', { name: 'Save' }),
      screen.getByRole('button', { name: /edit in build/i }),
    ]);
    // Its own part: the block holds the button alone, apart from the name, population and years.
    const box = button.parentElement!;
    expect(box.parentElement).toHaveTextContent(/^Add model assumptions$/);
    expect(box).toHaveClass('tw:w-full', 'tw:h-11');
    expect(box).toHaveAttribute('data-variant', 'secondary');
  });

  test('given an assumption removed then a recompute runs without it, and it can be restored', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    const section = screen.getByRole('region', { name: 'Model assumptions' });
    await user.click(
      within(section).getByRole('button', { name: `Remove ${INCOME_ELASTICITY_LABEL}` })
    );
    expect(within(section).queryByText(INCOME_ELASTICITY_LABEL)).not.toBeInTheDocument();

    // When
    await user.click(within(section).getByRole('button', { name: 'Restore 1 removed assumption' }));

    // Then
    expect(within(section).getByText(INCOME_ELASTICITY_LABEL)).toBeInTheDocument();
  });

  test('given dynamics with no saved dynamic holding their values then a recompute saves them and runs with that dynamic', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // When
    await changeCreditValue(user);
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).toHaveBeenCalledWith({
      countryId: 'us',
      label: null,
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
    });
    expect(mockRun.mock.calls[0][5].dynamicId).toBe(V2_DYNAMIC_ID);
  });

  test('given a saved dynamic with the same values then a recompute uses it and saves none', async () => {
    // Given
    mockFindMineDynamics.mockResolvedValue([
      savedDynamic({
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
        dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
      }),
    ]);
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // When
    await changeCreditValue(user);
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).not.toHaveBeenCalled();
    expect(mockRun.mock.calls[0][5].dynamicId).toBe(REPLACEMENT_V2_DYNAMIC_ID);
  });

  test('given the dynamic cannot be saved then nothing is recomputed and the panel says so', async () => {
    // Given
    mockCreateDynamic.mockRejectedValue(new Error('Service unavailable'));
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);

    // When
    await changeCreditValue(user);
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    expect(
      await screen.findByText('Could not save the model assumptions. Try again.')
    ).toBeInTheDocument();
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given a name typed for the model assumptions then Edit in Build takes it to the draft with their values', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    const section = screen.getByRole('region', { name: 'Model assumptions' });
    await user.type(
      within(section).getByRole('textbox', { name: 'Assumptions name' }),
      'Labour supply'
    );

    // When
    await user.click(screen.getByRole('button', { name: /edit in build/i }));

    // Then
    const draft = getDraftReform();
    expect(draft?.savedDynamic).toEqual({ label: 'Labour supply' });
    expect(draft?.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
    ]);
  });

  test('given a name typed for the model assumptions then Save saves them under it and runs nothing', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    await typeAssumptionsName(user, 'Labour supply');

    // When
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Then
    await waitFor(() =>
      expect(mockCreateDynamic).toHaveBeenCalledWith(
        expect.objectContaining({ label: 'Labour supply' })
      )
    );
    expect(mockRun).not.toHaveBeenCalled();
    expect(mockFindMine).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test("given the dynamics' name saved then the field keeps it and the button is disabled again", async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    await typeAssumptionsName(user, 'Labour supply');

    // When
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Then
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    expect(
      within(screen.getByRole('region', { name: 'Model assumptions' })).getByRole('textbox', {
        name: 'Assumptions name',
      })
    ).toHaveValue('Labour supply');
    expect(mockCreateDynamic).toHaveBeenCalledTimes(1);
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given a name typed for model assumptions whose values are all the defaults then Save says there is nothing to save, and the name is not kept as saved', async () => {
    // Given: the report's elasticity is the model's own default
    const user = await renderPanel([CTC_PROVISION], [{ ...US_INCOME_ELASTICITY_SET, value: 0 }]);
    await typeAssumptionsName(user, 'Labour supply');

    // When
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Then
    expect(
      await screen.findByText(
        'These are all the default values, so there is nothing to save under this name.'
      )
    ).toBeInTheDocument();
    expect(mockCreateDynamic).not.toHaveBeenCalled();
    expect(mockUpdateDynamic).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(mockRun).not.toHaveBeenCalled();
  });

  test("given the report's dynamics could not be read and a name typed for the model assumptions then Save stays disabled and saves nothing", async () => {
    // Given: the reform's policy sets an elasticity, but the report's own dynamic could not be read
    const user = await renderPanel([CTC_PROVISION, US_INCOME_ELASTICITY_SET], undefined, {
      dynamicsUnknown: true,
    });

    // When
    await typeAssumptionsName(user, 'Labour supply');

    // Then: the elasticity alone is not the report's dynamics
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(mockFindMineDynamics).not.toHaveBeenCalled();
    expect(mockCreateDynamic).not.toHaveBeenCalled();
  });

  test("given the read of the reader's own record not answered and both names typed then Save waits for it and saves nothing", async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET], {
      ownRecordUnknown: true,
    });
    const reformName = screen.getByRole('textbox', { name: 'Reform name' });
    await user.clear(reformName);
    await user.type(reformName, 'Bigger CTC');

    // When
    await typeAssumptionsName(user, 'Labour supply');

    // Then: the report's name would be left unsaved, so neither is saved yet
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(mockCreateDynamic).not.toHaveBeenCalled();
    expect(mockRun).not.toHaveBeenCalled();
  });

  test("given an assumption's value changed and a name typed then Create new report saves them under the name and runs with them", async () => {
    // Given
    mockCreateDynamic.mockResolvedValue(
      savedDynamic({
        id: 'dy-new',
        label: 'Labour supply',
        parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
        dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
      })
    );
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    await typeAssumptionsName(user, 'Labour supply');
    const input = within(screen.getByRole('region', { name: 'Model assumptions' })).getByRole(
      'spinbutton',
      { name: `New value for ${INCOME_ELASTICITY_LABEL}` }
    );
    await user.clear(input);
    await user.type(input, '-20');

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(mockCreateDynamic).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Labour supply' })
    );
    expect(mockRun.mock.calls[0][5].dynamicId).toBe(REPLACEMENT_V2_DYNAMIC_ID);
    expect(mockRun.mock.calls[0][5].dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.2 }),
    ]);
  });

  test('given a name typed and unnamed saved model assumptions with the same values then Save names those and runs nothing', async () => {
    // Given: "Create new report" saved the report's values unnamed.
    const unnamed = savedDynamic({
      label: null,
      parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE],
      dynamicId: REPLACEMENT_V2_DYNAMIC_ID,
    });
    mockFindMineDynamics.mockResolvedValue([unnamed]);
    mockUpdateDynamic.mockResolvedValue({ ...unnamed, label: 'Labour supply' });
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    await typeAssumptionsName(user, 'Labour supply');

    // When
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Then
    await waitFor(() =>
      expect(mockUpdateDynamic).toHaveBeenCalledWith(SAVED_DYNAMIC_ROW_ID, {
        label: 'Labour supply',
      })
    );
    expect(mockCreateDynamic).not.toHaveBeenCalled();
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given a name typed and saved model assumptions with the same values under another name then Save saves new ones under the typed name and runs nothing', async () => {
    // Given
    mockFindMineDynamics.mockResolvedValue([
      savedDynamic({ parameters: [INCOME_ELASTICITY_AT_MINUS_POINT_ONE] }),
    ]);
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    await typeAssumptionsName(user, 'Labour supply');

    // When
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Then
    await waitFor(() =>
      expect(mockCreateDynamic).toHaveBeenCalledWith(
        expect.objectContaining({ label: 'Labour supply' })
      )
    );
    expect(mockUpdateDynamic).not.toHaveBeenCalled();
    expect(mockRun).not.toHaveBeenCalled();
  });

  test("given a report's reform holding a dynamic parameter then the panel moves it into its Model assumptions section", async () => {
    // When: a report run before the switch, its policy setting an elasticity.
    await renderPanel([CTC_PROVISION, US_INCOME_ELASTICITY_SET]);

    // Then: listed with the assumptions, not the reform's changes.
    const section = screen.getByRole('region', { name: 'Model assumptions' });
    expect(
      within(section).getByRole('spinbutton', { name: `New value for ${INCOME_ELASTICITY_LABEL}` })
    ).toBeInTheDocument();
    expect(screen.getAllByLabelText(`New value for ${INCOME_ELASTICITY_LABEL}`)).toHaveLength(1);
    expect(screen.getByText('1 provision')).toBeInTheDocument();
  });

  test("given an assumption's value changed in the panel then a recompute passes it to the run apart from the reform", async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION], [US_INCOME_ELASTICITY_SET]);
    const input = within(screen.getByRole('region', { name: 'Model assumptions' })).getByRole(
      'spinbutton',
      { name: `New value for ${INCOME_ELASTICITY_LABEL}` }
    );
    await user.clear(input);
    await user.type(input, '-20');

    // When
    await user.click(screen.getByRole('button', { name: 'Create new report' }));

    // Then: a rate typed as a percentage.
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const [, , provisions, , , options] = mockRun.mock.calls[0];
    expect(provisions.map((provision: RunReportProvision) => provision.path)).toEqual([
      CTC_PROVISION.path,
    ]);
    expect(options.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.2 }),
    ]);
  });

  test("given Edit in Build then the panel's dynamics go into the draft's dynamics", async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION, US_INCOME_ELASTICITY_SET]);

    // When
    await user.click(screen.getByRole('button', { name: /edit in build/i }));

    // Then
    const draft = getDraftReform();
    expect(draft?.provisions.map((provision) => provision.path)).toEqual([CTC_PROVISION.path]);
    expect(draft?.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
    ]);
  });

  test("given the dynamics category is still loading then the report's changes can be neither edited nor taken to Build", async () => {
    // Given: which of the report's changes are dynamic is not known yet.
    mockModelAssumptions.loading = true;

    // When
    await renderPanel([CTC_PROVISION, US_INCOME_ELASTICITY_SET]);

    // Then: no value to change, so nothing to recompute, and nothing to take.
    expect(screen.queryAllByLabelText(/^new value for/i)).toEqual([]);
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
  });
});
