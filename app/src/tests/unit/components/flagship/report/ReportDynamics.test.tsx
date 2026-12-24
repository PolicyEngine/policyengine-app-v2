import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ReportDynamics from '@/components/flagship/report/ReportDynamics';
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
    'baselineDynamicId' | 'reformDynamicId'
  >
) {
  const Wrapper = v3Wrapper();
  return render(
    <Wrapper>
      <ReportDynamics countryId="us" year="2026" {...dynamics} />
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

  test('given a report that runs no reform then there is no reform column', async () => {
    renderDynamics({ baselineDynamicId: V2_DYNAMIC_ID });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toContain('Baseline');
    expect(headingsOf(table).join(' ')).not.toContain('Reform');
  });

  test('given a card then the values are drawn in that card, which holds the title', async () => {
    // Given
    const titledCard = ({ title, children }: { title: string; children: React.ReactNode }) => (
      <section aria-label={`Card: ${title}`}>{children}</section>
    );
    const Wrapper = v3Wrapper();

    // When
    render(
      <Wrapper>
        <ReportDynamics
          countryId="us"
          year="2026"
          baselineDynamicId={V2_DYNAMIC_ID}
          card={titledCard}
        />
      </Wrapper>
    );

    // Then
    const card = await screen.findByRole('region', { name: 'Card: Model assumptions' });
    expect((await within(card).findAllByText('-5%')).length).toBeGreaterThan(0);
    expect(headingsOf(within(card).getByRole('table'))).toContain('Default value');
    expect(
      within(card).queryByRole('heading', { name: 'Model assumptions' })
    ).not.toBeInTheDocument();
  });

  test('given a card and no dynamic on either side then nothing shows', () => {
    // Given
    const titledCard = ({ title, children }: { title: string; children: React.ReactNode }) => (
      <section aria-label={`Card: ${title}`}>{children}</section>
    );
    const Wrapper = v3Wrapper();

    // When
    const { container } = render(
      <Wrapper>
        <ReportDynamics
          countryId="us"
          year="2026"
          baselineDynamicId={null}
          reformDynamicId={null}
          card={titledCard}
        />
      </Wrapper>
    );

    // Then
    expect(within(container).queryByRole('region')).not.toBeInTheDocument();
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
