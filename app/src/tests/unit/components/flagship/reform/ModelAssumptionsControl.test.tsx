import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ModelAssumptionsControl from '@/components/flagship/reform/ModelAssumptionsControl';
import { colors } from '@/designTokens';
import type { DraftProvision } from '@/libs/draftReform';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
  US_MARGINAL_RATE_DELTA,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const DYNAMIC_PARAMETERS_PATH = '/v2/model-catalog/dynamic-parameters';
const INCOME_ELASTICITY_NAME =
  'Labor supply responses → Elasticities → Income elasticity of labor supply';
const MARGINAL_RATE_DELTA_NAME = 'Marginal tax rate earnings increase';

const INCOME_ELASTICITY_SET: DraftProvision = {
  path: US_INCOME_ELASTICITY,
  breadcrumb: INCOME_ELASTICITY_NAME,
  unit: '/1',
  baselineValue: 0,
  value: -0.05,
};

function renderControl(dynamics: DraftProvision[] = []) {
  const onSet = vi.fn();
  const onRemove = vi.fn();
  render(
    <QueryClientProvider client={testQueryClient()}>
      <ModelAssumptionsControl dynamics={dynamics} year={2026} onSet={onSet} onRemove={onRemove} />
    </QueryClientProvider>
  );
  return { onSet, onRemove };
}

async function openControl() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /Model assumptions/ }));
  const sheet = await screen.findByRole('dialog', { name: 'Model assumptions' });
  return { user, sheet };
}

describe('ModelAssumptionsControl', () => {
  beforeEach(async () => {
    stubPublicApiFetch({
      [DYNAMIC_PARAMETERS_PATH]: () =>
        jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    });
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given no dynamics set then the button reads Default under its Model assumptions label', () => {
    renderControl();

    const button = screen.getByRole('button', { name: 'Model assumptions: Default' });
    expect(within(button).getByText('Model assumptions')).toHaveStyle({
      color: colors.text.tertiary,
    });
    expect(within(button).getByText('Default')).toBeInTheDocument();
  });

  test('given dynamics set then the button counts them', () => {
    renderControl([INCOME_ELASTICITY_SET]);

    expect(
      screen.getByRole('button', { name: 'Model assumptions: 1 changed' })
    ).toBeInTheDocument();
  });

  test("given the control then its button is boxed like the run's other settings, its icon in the label's gray", () => {
    renderControl();

    const button = screen.getByRole('button', { name: /^Model assumptions/ });
    expect(button).toHaveClass('tw:h-11', 'tw:bg-white', 'tw:border-input', 'tw:shadow-xs');
    const [icon] = button.getElementsByTagName('svg');
    expect(icon.parentElement).toHaveStyle({ color: colors.text.tertiary });
  });

  test('given the side sheet opened then it sets its width on wider screens', async () => {
    // Given
    renderControl();

    // When
    const { sheet } = await openControl();

    // Then: a named size such as max-w-md reads the app's spacing scale (12px), not a width.
    expect(sheet).toHaveClass('tw:sm:max-w-[28rem]');
    expect(sheet.className).not.toMatch(/tw:sm:max-w-(xs|sm|md|lg|xl)(\s|$)/);
  });

  test('given dynamics set then the sheet lists each by its name below the top folder, with its value', async () => {
    // Given
    renderControl([INCOME_ELASTICITY_SET]);

    // When
    const { sheet } = await openControl();

    // Then
    expect(await within(sheet).findByText(INCOME_ELASTICITY_NAME)).toBeInTheDocument();
    expect(
      within(sheet).getByRole('spinbutton', { name: `New value for ${INCOME_ELASTICITY_NAME}` })
    ).toBeInTheDocument();
  });

  test('given a search result picked then it is set at current law', async () => {
    // Given
    const { onSet } = renderControl();
    const { user, sheet } = await openControl();

    // When
    await user.type(
      within(sheet).getByRole('textbox', { name: 'Search model assumptions' }),
      'marginal'
    );
    await user.click(
      await within(sheet).findByRole('button', { name: `Add ${MARGINAL_RATE_DELTA_NAME}` })
    );

    // Then
    expect(onSet).toHaveBeenCalledWith(
      expect.objectContaining({ path: US_MARGINAL_RATE_DELTA, baselineValue: 1000 }),
      1000
    );
  });

  test('given a set dynamic parameter removed then it is passed on', async () => {
    // Given
    const { onRemove } = renderControl([INCOME_ELASTICITY_SET]);
    const { user, sheet } = await openControl();

    // When
    await user.click(
      await within(sheet).findByRole('button', { name: `Remove ${INCOME_ELASTICITY_NAME}` })
    );

    // Then
    expect(onRemove).toHaveBeenCalledWith(US_INCOME_ELASTICITY);
  });

  test('given the category failed to load then the sheet says so', async () => {
    // Given
    stubPublicApiFetch({
      [DYNAMIC_PARAMETERS_PATH]: () => jsonResponse({ status: 'error', message: 'down' }, 503),
    });
    renderControl();

    // When
    const { sheet } = await openControl();

    // Then
    await waitFor(() =>
      expect(within(sheet).getByText('Could not load the model assumptions')).toBeInTheDocument()
    );
  });
});
