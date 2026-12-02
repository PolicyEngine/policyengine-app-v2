import { createElement, type ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { CountryProvider } from '@/contexts/CountryContext';
import { useReportValidationSnapshot } from '@/hooks/useReportValidationSnapshot';
import { AuthContext } from '@/libs/auth/AuthContext';
import { snapshotFromLive, type LiveValidation } from '@/libs/flagship/reportValidation';
import {
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import { mockCalibrationMatches } from '@/tests/fixtures/libs/flagship/calibrationMatchingMocks';
import { NEWER_RELEASE_ID } from '@/tests/fixtures/libs/flagship/reportValidationMocks';

/** A store standing in for the account's, for one test; this browser's otherwise. */
const mockStoreOverride: { current: unknown } = { current: null };

vi.mock('@/api/flagshipReportStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/flagshipReportStore')>();
  return {
    ...actual,
    getFlagshipReportStore: () =>
      mockStoreOverride.current ?? new actual.LocalStorageFlagshipReportStore(),
  };
});

const API_REPORT_ID = '4512';
/** The v1 report a saved report was moved onto. */
const NEW_RUN_REPORT_ID = '4513';

/** An account report's link: its row's ID. */
const REPORT_ROW_ID = '44444444-4444-4444-8444-444444444444';

/** That row, as the account's store reads it, before any pin. */
const ACCOUNT_ROW = {
  id: REPORT_ROW_ID,
  countryId: 'us',
  apiReportId: API_REPORT_ID,
  title: 'CTC to $2,500',
  sourceNote: null,
  provisions: [],
  createdAt: '2026-10-14T09:00:00Z',
};

const settledLive: LiveValidation = {
  calibration: mockCalibrationMatches,
  programs: ['ctc_refund'],
};

/** A signed-in session in the US, which has an account: a UUID link is a saved report's ID. */
function AccountSession({ children }: { children: ReactNode }) {
  return createElement(
    CountryProvider,
    { value: 'us' },
    createElement(AuthContext.Provider, { value: signedInAuthValue() }, children)
  );
}

async function createRecord() {
  return new LocalStorageFlagshipReportStore().create({
    countryId: 'us',
    apiReportId: API_REPORT_ID,
    title: 'CTC to $2,500',
    sourceNote: null,
    provisions: [],
    year: '2026',
  });
}

describe('useReportValidationSnapshot', () => {
  beforeEach(() => {
    localStorage.clear();
    mockStoreOverride.current = null;
  });

  test('given its link moved onto a new run then the record is read again and the new run pinned', async () => {
    // Given: an account report's link, its row pinned for the run it had
    const reportRowId = REPORT_ROW_ID;
    const row = ACCOUNT_ROW;
    const oldRunPin = snapshotFromLive({
      ...settledLive,
      calibration: { ...mockCalibrationMatches, releaseId: NEWER_RELEASE_ID },
    });
    const store = {
      findById: vi.fn().mockResolvedValue({ ...row, validation: oldRunPin }),
      findByApiReportId: vi.fn(),
      saveValidation: vi.fn(async (_id: string, pin: unknown) => ({ ...row, validation: pin })),
    };
    mockStoreOverride.current = store;
    const { result, rerender } = renderHook(
      ({ runId }: { runId: string }) =>
        useReportValidationSnapshot(reportRowId, settledLive, null, runId),
      { initialProps: { runId: API_REPORT_ID }, wrapper: AccountSession }
    );
    await waitFor(() => expect(result.current.snapshot).toEqual(oldRunPin));

    // When: the same row now points at a new run, with no pin yet
    store.findById.mockResolvedValue({ ...row, apiReportId: NEW_RUN_REPORT_ID, validation: null });
    rerender({ runId: NEW_RUN_REPORT_ID });

    // Then
    await waitFor(() => expect(store.saveValidation).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(result.current.snapshot?.calibration?.releaseId).toBe(mockCalibrationMatches.releaseId)
    );
  });

  test('given its run named only once the report loads then the record is read once and pinned once', async () => {
    // Given: checks that settle before the page knows which run it shows
    const store = {
      findById: vi.fn().mockResolvedValue({ ...ACCOUNT_ROW, validation: null }),
      findByApiReportId: vi.fn(),
      saveValidation: vi.fn(async (_id: string, pin: unknown) => ({
        ...ACCOUNT_ROW,
        validation: pin,
      })),
    };
    mockStoreOverride.current = store;
    const { rerender } = renderHook(
      ({ runId }: { runId?: string }) =>
        useReportValidationSnapshot(REPORT_ROW_ID, settledLive, null, runId),
      { initialProps: { runId: undefined as string | undefined }, wrapper: AccountSession }
    );
    await waitFor(() => expect(store.saveValidation).toHaveBeenCalledTimes(1));

    // When: the report loads
    rerender({ runId: API_REPORT_ID });
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Then: its first run is not a new one
    expect(store.findById).toHaveBeenCalledTimes(1);
    expect(store.saveValidation).toHaveBeenCalledTimes(1);
  });

  test('given a record and settled checks then the live validation is pinned once', async () => {
    const record = await createRecord();

    const { result, rerender } = renderHook(
      ({ live }: { live: LiveValidation }) => useReportValidationSnapshot(API_REPORT_ID, live),
      { initialProps: { live: settledLive } }
    );

    await waitFor(() => expect(result.current.snapshot).not.toBeNull());
    expect(result.current.snapshot?.calibration?.releaseId).toBe(mockCalibrationMatches.releaseId);
    expect(result.current.drift).toEqual([]);

    const stored = await new LocalStorageFlagshipReportStore().findById(record.id);
    expect(stored?.validation?.scorecard).toEqual({ programs: ['ctc_refund'] });

    // A newer release arriving later is reported as drift, not re-pinned.
    rerender({
      live: {
        ...settledLive,
        calibration: { ...mockCalibrationMatches, releaseId: NEWER_RELEASE_ID },
      },
    });
    await waitFor(() => expect(result.current.drift).toHaveLength(1));
    const afterwards = await new LocalStorageFlagshipReportStore().findById(record.id);
    expect(afterwards?.validation?.calibration?.releaseId).toBe(mockCalibrationMatches.releaseId);
  });

  test('given checks still loading then nothing is pinned yet', async () => {
    const record = await createRecord();

    const { result } = renderHook(() =>
      useReportValidationSnapshot(API_REPORT_ID, { calibration: undefined, programs: [] })
    );

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.snapshot).toBeNull();
    const stored = await new LocalStorageFlagshipReportStore().findById(record.id);
    // No pin reads as null, the report schema's default.
    expect(stored?.validation).toBeNull();
  });

  test('given no store record for the report then nothing is pinned', async () => {
    const { result } = renderHook(() => useReportValidationSnapshot(API_REPORT_ID, settledLive));

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.snapshot).toBeNull();
  });

  test("given a report someone else ran then the owner's pin shows and nothing is pinned", async () => {
    // Given: no record in this session, and the shared report's pin
    const ownersPin = snapshotFromLive({
      ...settledLive,
      calibration: { ...mockCalibrationMatches, releaseId: NEWER_RELEASE_ID },
    });

    // When
    const { result } = renderHook(() =>
      useReportValidationSnapshot(API_REPORT_ID, settledLive, ownersPin)
    );

    // Then: the drift is measured against the owner's pin
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.snapshot).toEqual(ownersPin);
    expect(result.current.drift).toHaveLength(1);
    expect(await new LocalStorageFlagshipReportStore().findMine()).toEqual([]);
  });

  test("given a v2 report's link and run without an account then the browser record of that run is pinned", async () => {
    // Given: two records of one report, the newer one of another run
    const browserStore = new LocalStorageFlagshipReportStore();
    const recordOfRun = await browserStore.create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
      title: 'First run',
      sourceNote: null,
      provisions: [],
      year: '2026',
    });
    const recordOfOtherRun = await browserStore.create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_OTHER_REPORT_RUN_ID,
      title: 'Second run',
      sourceNote: null,
      provisions: [],
      year: '2026',
    });

    // When
    renderHook(() =>
      useReportValidationSnapshot(V2_ECONOMY_REPORT_ID, settledLive, null, V2_REPORT_RUN_ID)
    );

    // Then
    await waitFor(async () =>
      expect((await browserStore.findById(recordOfRun.id))?.validation).not.toBeNull()
    );
    expect((await browserStore.findById(recordOfOtherRun.id))?.validation).toBeNull();
  });
});
