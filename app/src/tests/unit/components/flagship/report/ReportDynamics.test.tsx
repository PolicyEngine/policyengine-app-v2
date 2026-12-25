import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ReportDynamics from '@/components/flagship/report/ReportDynamics';
import { typography } from '@/designTokens';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
  US_INCOME_ELASTICITY,
  US_INCOME_ELASTICITY_ID,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2ErrorBody, v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  REPLACEMENT_V2_DYNAMIC_ID,
  V2_DYNAMIC_ID,
  v2DynamicItem,
} from '@/tests/fixtures/api/savedDynamicMocks';
import { seedV2ModelCatalog, v3Wrapper } from '@/tests/fixtures/hooks/v3MetadataWrapper';

vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const BASELINE_PATH = `/v2/dynamics/${V2_DYNAMIC_ID}`;
const REFORM_PATH = `/v2/dynamics/${REPLACEMENT_V2_DYNAMIC_ID}`;

/** A dynamic that sets the income elasticity alone. */
const incomeElasticityOf = (dynamicId: string, value: number) =>
  v2DynamicItem(dynamicId, [
    { parameterId: US_INCOME_ELASTICITY_ID, parameterName: US_INCOME_ELASTICITY, value },
  ]);

function stubDynamics(handlers: Record<string, RouteHandler> = {}) {
  return stubPublicApiFetch({
    '/v2/model-catalog/dynamic-parameters': () =>
      jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    [BASELINE_PATH]: () => jsonResponse(v2ItemEnvelope(incomeElasticityOf(V2_DYNAMIC_ID, -0.05))),
    [REFORM_PATH]: () =>
      jsonResponse(v2ItemEnvelope(incomeElasticityOf(REPLACEMENT_V2_DYNAMIC_ID, -0.1))),
    ...handlers,
  });
}

function renderDynamics(
  dynamics: Pick<
    React.ComponentProps<typeof ReportDynamics>,
    'baselineDynamicId' | 'reformDynamicId' | 'customBaseline'
  >
) {
  const Wrapper = v3Wrapper();
  return render(
    <Wrapper>
      <ReportDynamics countryId="us" year="2026" {...dynamics} />
    </Wrapper>
  );
}

/** A card that names itself after its title, standing in for a page's card. */
function TitledCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <section aria-label={`Card: ${title}`}>{children}</section>;
}

function renderDynamicsInCard(
  dynamics: Pick<
    React.ComponentProps<typeof ReportDynamics>,
    'baselineDynamicId' | 'reformDynamicId'
  >
) {
  const Wrapper = v3Wrapper();
  return render(
    <Wrapper>
      <ReportDynamics countryId="us" year="2026" {...dynamics} card={TitledCard} />
    </Wrapper>
  );
}

const headingsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole('columnheader')
    .map((heading) => heading.textContent);

describe('ReportDynamics', () => {
  beforeEach(async () => {
    stubDynamics();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given the same dynamic on both sides then one column holds its value, beside the default', async () => {
    renderDynamics({ baselineDynamicId: V2_DYNAMIC_ID, reformDynamicId: V2_DYNAMIC_ID });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(screen.getByRole('heading', { name: 'Model assumptions' })).toBeInTheDocument();
    expect(headingsOf(table)).toEqual(
      expect.arrayContaining(['Default value', 'Baseline / Reform'])
    );
    expect(table).toHaveTextContent('-5%');
  });

  test('given different dynamics then each side has a column with its own value', async () => {
    renderDynamics({
      baselineDynamicId: V2_DYNAMIC_ID,
      reformDynamicId: REPLACEMENT_V2_DYNAMIC_ID,
    });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toEqual(
      expect.arrayContaining(['Default value', 'Baseline', 'Reform'])
    );
    expect(table).toHaveTextContent('-5%');
    expect(table).toHaveTextContent('-10%');
  });

  test('given a report whose baseline is not custom then there is no Baseline column, only the default and Reform', async () => {
    renderDynamics({
      baselineDynamicId: null,
      reformDynamicId: V2_DYNAMIC_ID,
      customBaseline: false,
    });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toEqual(['Change', 'Default value', 'Reform']);
    expect(table).toHaveTextContent('-5%');
  });

  test('given a custom baseline with no dynamic then its Baseline column shows the default values plain, and Reform its own teal', async () => {
    renderDynamics({
      baselineDynamicId: null,
      reformDynamicId: V2_DYNAMIC_ID,
      customBaseline: true,
    });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toEqual(['Change', 'Default value', 'Baseline', 'Reform']);
    const [, , baselineCell, reformCell] = within(table).getAllByRole('row')[1].children;
    expect(baselineCell).toHaveTextContent('0%');
    expect(baselineCell).not.toHaveStyle({ fontWeight: typography.fontWeight.semibold });
    expect(reformCell).toHaveTextContent('-5%');
    expect(reformCell).toHaveStyle({ fontWeight: typography.fontWeight.semibold });
  });

  test('given a report that runs no reform then there is no reform column', async () => {
    renderDynamics({ baselineDynamicId: V2_DYNAMIC_ID });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toContain('Baseline');
    expect(headingsOf(table).join(' ')).not.toContain('Reform');
  });

  describe('in a card', () => {
    test('given a card then the values are drawn in that card, which holds the title', async () => {
      // When
      renderDynamicsInCard({ baselineDynamicId: V2_DYNAMIC_ID });

      // Then
      const card = await screen.findByRole('region', { name: 'Card: Model assumptions' });
      const table = await within(card).findByRole('table', { name: 'Model assumptions' });
      expect(table).toHaveTextContent('-5%');
      expect(headingsOf(table)).toContain('Default value');
      expect(
        within(card).queryByRole('heading', { name: 'Model assumptions' })
      ).not.toBeInTheDocument();
    });

    test('given a card and no dynamic on either side then nothing shows', () => {
      // When
      const { container } = renderDynamicsInCard({
        baselineDynamicId: null,
        reformDynamicId: null,
      });

      // Then
      expect(within(container).queryByRole('region')).not.toBeInTheDocument();
    });

    test('given a card while the dynamics load then the card says they are loading', async () => {
      // Given
      stubDynamics({ [BASELINE_PATH]: () => new Promise<Response>(() => {}) });

      // When
      renderDynamicsInCard({ baselineDynamicId: V2_DYNAMIC_ID });

      // Then
      const card = await screen.findByRole('region', { name: 'Card: Model assumptions' });
      const message = within(card).getByText("Loading the report's dynamics");
      expect(message.closest('[role="status"]')).not.toBeNull();
      expect(within(card).queryByRole('table')).not.toBeInTheDocument();
    });

    test('given a card and a dynamic that could not be read then the card says so, and "Try again" reads it again', async () => {
      // Given
      let answered = false;
      const fetchStub = stubDynamics({
        [BASELINE_PATH]: () =>
          answered
            ? jsonResponse(v2ItemEnvelope(incomeElasticityOf(V2_DYNAMIC_ID, -0.05)))
            : jsonResponse(v2ErrorBody('Service unavailable'), 503),
      });
      renderDynamicsInCard({ baselineDynamicId: V2_DYNAMIC_ID });
      const card = await screen.findByRole('region', { name: 'Card: Model assumptions' });
      expect(
        await within(card).findByText("The report's dynamics could not be loaded")
      ).toBeInTheDocument();
      const failedReads = requestsTo(fetchStub, BASELINE_PATH).length;

      // When
      answered = true;
      await userEvent.click(within(card).getByRole('button', { name: 'Try again' }));

      // Then
      expect(
        await within(card).findByRole('table', { name: 'Model assumptions' })
      ).toHaveTextContent('-5%');
      expect(requestsTo(fetchStub, BASELINE_PATH)).toHaveLength(failedReads + 1);
    });

    test('given a card and a dynamic that sets no values then the card says so', async () => {
      // Given
      stubDynamics({
        [BASELINE_PATH]: () => jsonResponse(v2ItemEnvelope(v2DynamicItem(V2_DYNAMIC_ID, []))),
      });

      // When
      renderDynamicsInCard({ baselineDynamicId: V2_DYNAMIC_ID });

      // Then
      const card = await screen.findByRole('region', { name: 'Card: Model assumptions' });
      expect(
        await within(card).findByText("The report's dynamics set no values")
      ).toBeInTheDocument();
    });
  });

  test('given no dynamic on either side then nothing shows', () => {
    const { container } = renderDynamics({ baselineDynamicId: null, reformDynamicId: null });

    expect(within(container).queryByText('Model assumptions')).not.toBeInTheDocument();
    expect(within(container).queryByRole('table')).not.toBeInTheDocument();
  });

  test('given a dynamic that could not be read then "Try again" reads it again', async () => {
    let answered = false;
    const fetchStub = stubDynamics({
      [REFORM_PATH]: () =>
        answered
          ? jsonResponse(v2ItemEnvelope(incomeElasticityOf(REPLACEMENT_V2_DYNAMIC_ID, -0.1)))
          : jsonResponse(v2ErrorBody('Service unavailable'), 503),
    });
    renderDynamics({
      baselineDynamicId: V2_DYNAMIC_ID,
      reformDynamicId: REPLACEMENT_V2_DYNAMIC_ID,
    });
    const tryAgain = await screen.findByRole('button', { name: 'Try again' });
    const failedReads = requestsTo(fetchStub, REFORM_PATH).length;

    answered = true;
    await userEvent.click(tryAgain);

    expect(await screen.findByRole('table', { name: 'Model assumptions' })).toHaveTextContent(
      '-10%'
    );
    expect(requestsTo(fetchStub, REFORM_PATH)).toHaveLength(failedReads + 1);
    expect(requestsTo(fetchStub, BASELINE_PATH)).toHaveLength(1);
  });
});
