import { afterEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { rerunSettings } from '@/libs/flagship/reportRerun';
import { requestsTo, stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { V2_ECONOMY_REPORT_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';

describe('rerunSettings before the switch (V3_API_ROUTES v1)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a record naming a v2 report then the v2 report routes are not asked', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();
    const record: FlagshipReportRecord = {
      id: 'lfr-v2record',
      countryId: 'us',
      apiReportId: '615',
      reportId: V2_ECONOMY_REPORT_ID,
      title: 'Bigger CTC',
      sourceNote: null,
      provisions: [],
      year: '2026',
      createdAt: '2026-10-01T00:00:00Z',
      reformId: null,
    };

    // When
    await rerunSettings('us', record);

    // Then
    expect(requestsTo(fetchStub, '/v2/reports')).toHaveLength(0);
    expect(requestsTo(fetchStub, '/us/report/615')).toHaveLength(1);
  });
});
