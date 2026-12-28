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
    'baselineDynamicId' | 'reformDynamicId' | 'customBaseline' | 'baselineName'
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
    expect(headingsOf(table)).toEqual([
      'Change',
      'Default value',
      'Baseline / After',
      'Start',
      'End',
    ]);
    expect(table).toHaveTextContent('-5%');
  });

  test('given different dynamics then each side has a column with its own value', async () => {
    renderDynamics({
      baselineDynamicId: V2_DYNAMIC_ID,
      reformDynamicId: REPLACEMENT_V2_DYNAMIC_ID,
    });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toEqual([
      'Change',
      'Default value',
      'Baseline',
      'After',
      'Start',
      'End',
    ]);
    expect(table).toHaveTextContent('-5%');
    expect(table).toHaveTextContent('-10%');
  });

  test('given a report whose baseline is not custom then there is no Baseline column, only the default and After', async () => {
    renderDynamics({
      baselineDynamicId: null,
      reformDynamicId: V2_DYNAMIC_ID,
      customBaseline: false,
    });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toEqual(['Change', 'Default value', 'After', 'Start', 'End']);
    expect(table).toHaveTextContent('-5%');
  });

  test('given a custom baseline with no dynamic then its Baseline column shows the default values plain, and After its own teal', async () => {
    renderDynamics({
      baselineDynamicId: null,
      reformDynamicId: V2_DYNAMIC_ID,
      customBaseline: true,
    });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toEqual([
      'Change',
      'Default value',
      'Baseline',
      'After',
      'Start',
      'End',
    ]);
    const [, , baselineCell, reformCell] = within(table).getAllByRole('row')[1].children;
    expect(baselineCell).toHaveTextContent('0%');
    expect(baselineCell).not.toHaveStyle({ fontWeight: typography.fontWeight.semibold });
    expect(reformCell).toHaveTextContent('-5%');
    expect(reformCell).toHaveStyle({ fontWeight: typography.fontWeight.semibold });
  });

  test('given a report that runs no reform then there is no reform column', async () => {
    renderDynamics({ baselineDynamicId: V2_DYNAMIC_ID });

    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toEqual(['Change', 'Default value', 'Baseline', 'Start', 'End']);
  });

  test('given a dynamic whose value changes in a later year then each period has its row, with its start and end', async () => {
    // Given: the income elasticity is -5% until 2027, then -10%
    const [value] = incomeElasticityOf(V2_DYNAMIC_ID, -0.05).parameter_values;
    stubDynamics({
      [BASELINE_PATH]: () =>
        jsonResponse(
          v2ItemEnvelope({
            ...incomeElasticityOf(V2_DYNAMIC_ID, -0.05),
            parameter_values: [
              { ...value, end_date: '2027-12-31T00:00:00Z' },
              {
                ...value,
                id: 'f1000000-0000-4000-8000-000000000009',
                value: -0.1,
                start_date: '2028-01-01T00:00:00Z',
              },
            ],
          })
        ),
    });

    // When
    renderDynamics({ baselineDynamicId: V2_DYNAMIC_ID, reformDynamicId: V2_DYNAMIC_ID });

    // Then
    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    const [, firstPeriod, secondPeriod] = within(table).getAllByRole('row');
    expect(firstPeriod).toHaveTextContent('-5%');
    expect(firstPeriod).toHaveTextContent('Jan 1, 2026');
    expect(secondPeriod).toHaveTextContent('-10%');
    expect(secondPeriod).toHaveTextContent('Jan 1, 2028');
  });

  test("given the baseline's name then its column has that name, as Policy changes gives it", async () => {
    // When
    renderDynamics({
      baselineDynamicId: V2_DYNAMIC_ID,
      reformDynamicId: REPLACEMENT_V2_DYNAMIC_ID,
      baselineName: 'A smaller credit',
    });

    // Then
    const table = await screen.findByRole('table', { name: 'Model assumptions' });
    expect(headingsOf(table)).toEqual([
      'Change',
      'Default value',
      'A smaller credit',
      'After',
      'Start',
      'End',
    ]);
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
