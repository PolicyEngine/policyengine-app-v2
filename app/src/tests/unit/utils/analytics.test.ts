import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  householdErrorCategory,
  regionKindOf,
  subscribeToEvents,
  trackChartCsvDownloaded,
  trackChartSvgDownload,
  trackContactClicked,
  trackHouseholdAdded,
  trackHouseholdCalculated,
  trackHouseholdCalculationRetried,
  trackHouseholdOutputViewed,
  trackHouseholdPickerOpened,
  trackHouseholdRemoved,
  trackHouseholdVariableAdded,
  trackLandingPageViewed,
  trackLocalAreaMapToggled,
  trackNewsletterSignup,
  trackParameterSearchSelected,
  trackPythonCodeCopied,
  trackReportAdjusted,
  trackReportRunStarted,
  trackReportTabViewed,
  trackSimulationCompleted,
  trackToolEngaged,
} from '@/utils/analytics';

describe('analytics', () => {
  const listener = vi.fn();
  let unsubscribe: () => void;

  beforeEach(() => {
    listener.mockClear();
    unsubscribe = subscribeToEvents(listener);
  });

  afterEach(() => {
    unsubscribe();
  });

  test('given no listeners then events send nothing and nothing throws', () => {
    unsubscribe();

    expect(() =>
      trackSimulationCompleted({ calcType: 'household', countryId: 'us' })
    ).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });

  test('given an existing event then it still sends as before', () => {
    trackSimulationCompleted({ calcType: 'household', countryId: 'us' });

    expect(listener).toHaveBeenCalledWith('event', 'simulation_completed', {
      calcType: 'household',
      countryId: 'us',
    });
  });

  test('given a successful household run then no error category is sent', () => {
    trackHouseholdCalculated({
      countryId: 'uk',
      householdCount: 2,
      peopleCount: 3,
      nonDefaultInputs: 4,
      durationMs: 1234.6,
      success: true,
    });

    expect(listener).toHaveBeenCalledWith('event', 'household_calculated', {
      country_id: 'uk',
      household_count: 2,
      people_count: 3,
      non_default_inputs: 4,
      duration_ms: 1235,
      success: true,
    });
  });

  test('given a failed household run then its category is sent', () => {
    trackHouseholdCalculated({
      countryId: 'us',
      householdCount: 1,
      peopleCount: 1,
      nonDefaultInputs: 0,
      durationMs: 10,
      success: false,
      errorCategory: 'timeout',
    });

    expect(listener.mock.calls[0][2]).toMatchObject({ success: false, error_category: 'timeout' });
  });

  test('given a variable added then the source and entity are sent, not which input', () => {
    trackHouseholdVariableAdded({
      countryId: 'us',
      source: 'search',
      entity: 'group',
    });

    expect(listener).toHaveBeenCalledWith('event', 'household_variable_added', {
      country_id: 'us',
      source: 'search',
      entity: 'group',
    });
  });

  test('given a run started then the region kind is sent, not the region', () => {
    trackReportRunStarted({
      countryId: 'us',
      regionKind: regionKindOf('congressional_district/CA-12', 'us'),
      yearsInWindow: 10,
      provisionCount: 3,
      baseline: 'saved_reform',
    });

    expect(listener).toHaveBeenCalledWith('event', 'report_run_started', {
      country_id: 'us',
      region_kind: 'district',
      years_in_window: 10,
      provision_count: 3,
      baseline: 'saved_reform',
    });
  });
});

describe('regionKindOf', () => {
  test.each([
    [undefined, 'us', 'national'],
    ['', 'us', 'national'],
    ['us', 'us', 'national'],
    ['uk', 'uk', 'national'],
    ['state/ca', 'us', 'state'],
    ['congressional_district/CA-12', 'us', 'district'],
    ['place/NY-51000', 'us', 'place'],
    ['country/scotland', 'uk', 'country'],
    ['constituency/Bedford', 'uk', 'constituency'],
    ['local_authority/Bedford', 'uk', 'local_authority'],
    ['something/else', 'us', 'other'],
  ])('given %s in %s then the kind is %s', (region, countryId, kind) => {
    expect(regionKindOf(region, countryId)).toBe(kind);
  });
});

describe('householdErrorCategory', () => {
  test('given a failed fetch then the category is network', () => {
    expect(householdErrorCategory(new TypeError('Failed to fetch'))).toBe('network');
    expect(
      householdErrorCategory(new Error('Could not reach PolicyEngine.', { cause: new TypeError() }))
    ).toBe('network');
  });

  test('given a timeout then the category is timeout', () => {
    expect(householdErrorCategory(new Error('The calculation took too long.'))).toBe('timeout');
  });

  test('given a result without net income then the category is invalid_result', () => {
    expect(householdErrorCategory(new Error('The result has no net income for 2026.'))).toBe(
      'invalid_result'
    );
  });

  test('given anything else then the category is other', () => {
    expect(householdErrorCategory(new Error('Household calculation failed'))).toBe('other');
    expect(householdErrorCategory('boom')).toBe('other');
  });
});

describe('local event delivery', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given page analytics then events leave both globals untouched', () => {
    const gtag = vi.fn();
    const dataLayer = [{ event: 'existing' }];
    const push = vi.spyOn(dataLayer, 'push');
    vi.stubGlobal('gtag', gtag);
    vi.stubGlobal('dataLayer', dataLayer);

    trackContactClicked();

    expect(Reflect.get(window, 'gtag')).toBe(gtag);
    expect(gtag).not.toHaveBeenCalled();
    expect(Reflect.get(window, 'dataLayer')).toBe(dataLayer);
    expect(push).not.toHaveBeenCalled();
    expect([...dataLayer]).toEqual([{ event: 'existing' }]);
  });

  test('given a throwing listener then later listeners still receive events until removed', ({
    onTestFinished,
  }) => {
    const broken = vi.fn(() => {
      throw new Error('Listener failed');
    });
    onTestFinished(subscribeToEvents(broken));
    const listener = vi.fn();
    const unsubscribe = subscribeToEvents(listener);
    onTestFinished(unsubscribe);

    trackNewsletterSignup();
    unsubscribe();
    trackContactClicked();

    expect(broken).toHaveBeenCalledTimes(2);
    expect(listener.mock.calls).toEqual([['event', 'newsletter_signup', undefined]]);
  });

  test('given tool, page and chart actions then names and values are preserved', ({
    onTestFinished,
  }) => {
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    trackToolEngaged({ toolSlug: 'test', toolTitle: 'Test' });
    trackLandingPageViewed({ page: 'home', countryId: 'us' });
    trackContactClicked();
    trackNewsletterSignup();
    trackChartCsvDownloaded();
    trackChartSvgDownload();
    trackPythonCodeCopied();

    expect(listener.mock.calls).toEqual([
      [
        'event',
        'tool_engaged',
        { toolSlug: 'test', toolTitle: 'Test', tool_name: 'test', tool_title: 'Test' },
      ],
      ['event', 'landing_page_viewed', { page: 'home', countryId: 'us' }],
      ['event', 'contact_clicked', undefined],
      ['event', 'newsletter_signup', undefined],
      ['event', 'chart_csv_downloaded', undefined],
      ['event', 'chart_svg_downloaded', undefined],
      ['event', 'python_code_copied', undefined],
    ]);
  });

  test('given household actions then names and values are preserved', ({ onTestFinished }) => {
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    trackHouseholdAdded({ countryId: 'us', householdCount: 2 });
    trackHouseholdRemoved({ countryId: 'us', householdCount: 1 });
    trackHouseholdCalculationRetried({ countryId: 'us' });
    trackHouseholdOutputViewed({ countryId: 'us', tab: 'net_income' });
    trackHouseholdPickerOpened({ countryId: 'us', entity: 'person' });

    expect(listener.mock.calls).toEqual([
      ['event', 'household_added', { country_id: 'us', household_count: 2 }],
      ['event', 'household_removed', { country_id: 'us', household_count: 1 }],
      ['event', 'household_calculation_retried', { country_id: 'us' }],
      ['event', 'household_output_viewed', { country_id: 'us', tab: 'net_income' }],
      ['event', 'household_picker_opened', { country_id: 'us', entity: 'person' }],
    ]);
  });

  test('given report actions then names and values are preserved', ({ onTestFinished }) => {
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    trackReportTabViewed({ countryId: 'uk', tab: 'budget', regionKind: 'national' });
    trackReportAdjusted({
      countryId: 'uk',
      regionKind: 'country',
      valuesChanged: true,
      yearsChanged: false,
      regionChanged: true,
      provisionsRemoved: 2,
      renamed: false,
    });
    trackLocalAreaMapToggled({ countryId: 'uk', area: 'constituencies' });
    trackParameterSearchSelected({
      countryId: 'uk',
      rank: 2,
      isBreakdown: false,
      inFolder: true,
      queryLength: 4,
    });

    expect(listener.mock.calls).toEqual([
      ['event', 'report_tab_viewed', { country_id: 'uk', tab: 'budget', region_kind: 'national' }],
      [
        'event',
        'report_adjusted',
        {
          country_id: 'uk',
          region_kind: 'country',
          values_changed: true,
          years_changed: false,
          region_changed: true,
          provisions_removed: 2,
          renamed: false,
        },
      ],
      ['event', 'local_area_map_toggled', { country_id: 'uk', area: 'constituencies' }],
      [
        'event',
        'parameter_search_selected',
        { country_id: 'uk', rank: 2, is_breakdown: false, in_folder: true, query_length: 4 },
      ],
    ]);
  });
});
