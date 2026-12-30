import { describe, expect, test } from 'vitest';
import {
  parseReportMeta,
  parseReportRecord,
  readableReports,
  REPORT_SCHEMA_VERSION,
  ReportSchemaError,
  stampReportMeta,
  stampReportRecord,
  unwrapReport,
} from '@/libs/flagship/reportSchema';
import { REPORT_GROWTH_SETTINGS } from '@/tests/fixtures/libs/flagship/reportGrowthSettingsMocks';
import {
  CTC_PROVISION,
  CURRENT_SCHEMA_VERSION,
  currentMeta,
  currentRecord,
  GROWING_PROVISION,
  historicMeta,
  historicRecords,
  malformedMeta,
  malformedRecords,
  recordFromNewerVersion,
  recordWithDamagedPin,
  recordWithoutUserId,
  sparseMeta,
  sparseMetaExpected,
} from '@/tests/fixtures/libs/flagship/reportSchemaMocks';

/** What a stored value reads back as after a trip through localStorage. */
function throughStorage(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

describe('REPORT_SCHEMA_VERSION', () => {
  test('given the current schema then writes stamp version 2', () => {
    expect(REPORT_SCHEMA_VERSION).toBe(CURRENT_SCHEMA_VERSION);
  });
});

describe('parseReportMeta', () => {
  test.each(historicMeta)(
    'given unversioned meta from %s then it reads as today',
    (_n, stored, expected) => {
      const result = parseReportMeta(throughStorage(stored));

      expect(result).toEqual({ ok: true, value: expected });
    }
  );

  test('given sparse unversioned meta then the defaults fill what it lacks', () => {
    expect(parseReportMeta(sparseMeta)).toEqual({ ok: true, value: sparseMetaExpected });
  });

  test('given meta written today then it round trips unchanged', () => {
    const stored = throughStorage(stampReportMeta(currentMeta));

    expect(parseReportMeta(stored)).toEqual({ ok: true, value: currentMeta });
  });

  test('given meta that kept a copy of its changes then the copy is dropped on read', () => {
    const result = parseReportMeta(
      throughStorage({ ...currentMeta, provisions: [GROWING_PROVISION] })
    );

    expect(result).toEqual({ ok: true, value: currentMeta });
  });

  test('given meta with fields no version wrote then they are dropped', () => {
    const result = parseReportMeta({ ...currentMeta, stray: 'value' });

    expect(result.ok && result.value).not.toHaveProperty('stray');
  });

  test.each(malformedMeta)(
    'given meta with %s then it reads as a typed error',
    (_name, stored, code, field) => {
      const result = parseReportMeta(stored);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBeInstanceOf(ReportSchemaError);
        expect(result.error.code).toBe(code);
        expect(result.error.field).toBe(field);
      }
    }
  );

  test.each([undefined, 0, true, {}, { provisions: [null] }, { provisions: [{ path: 1 }] }])(
    'given %j then parsing answers instead of throwing',
    (stored) => {
      expect(() => parseReportMeta(stored)).not.toThrow();
    }
  );
});

describe('parseReportRecord', () => {
  test.each(historicRecords)(
    'given a record from %s then it reads as today',
    (_name, stored, expected) => {
      expect(parseReportRecord(throughStorage(stored))).toEqual({ ok: true, value: expected });
    }
  );

  test('given a record with the shared user id then the id is gone', () => {
    const result = parseReportRecord(historicRecords[0][1]);

    expect(result.ok && result.value).not.toHaveProperty('userId');
  });

  test('given a record written today then it round trips unchanged', () => {
    const stored = throughStorage(stampReportRecord(currentRecord));

    expect(parseReportRecord(stored)).toEqual({ ok: true, value: currentRecord });
  });

  test('given a record that kept a copy of its changes then the growth settings in it are kept and the rest is dropped on read', () => {
    const stored = throughStorage({
      ...stampReportRecord(currentRecord),
      provisions: [CTC_PROVISION, GROWING_PROVISION],
    });

    expect(parseReportRecord(stored)).toEqual({
      ok: true,
      value: {
        ...currentRecord,
        growthSettings: {
          [GROWING_PROVISION.path]: {
            growth: GROWING_PROVISION.growth,
            growthStart: GROWING_PROVISION.growthStart,
            growthBase: GROWING_PROVISION.growthBase,
            growthRoundTo: GROWING_PROVISION.growthRoundTo,
            growthRound: GROWING_PROVISION.growthRound,
          },
        },
      },
    });
  });

  test('given a record with the growth settings of its indexed changes then they round trip unchanged', () => {
    const record = { ...currentRecord, growthSettings: REPORT_GROWTH_SETTINGS };
    const stored = throughStorage(stampReportRecord(record));

    expect(parseReportRecord(stored)).toEqual({ ok: true, value: record });
  });

  test('given a damaged growth setting then the record reads without it, keeping the others', () => {
    const stored = throughStorage({
      ...stampReportRecord(currentRecord),
      growthSettings: {
        ...REPORT_GROWTH_SETTINGS,
        'gov.irs.credits.ctc.amount.base[0].amount': {
          growth: 'gov.bls.cpi.cpi_u',
          growthRound: 'sideways',
        },
      },
    });

    expect(parseReportRecord(stored)).toEqual({
      ok: true,
      value: { ...currentRecord, growthSettings: REPORT_GROWTH_SETTINGS },
    });
  });

  test('given a growth setting whose rounding step is not positive then the record reads without it, keeping the others', () => {
    const stored = throughStorage({
      ...stampReportRecord(currentRecord),
      growthSettings: {
        ...REPORT_GROWTH_SETTINGS,
        'gov.irs.credits.ctc.amount.base[0].amount': { growth: 'current_law', growthRoundTo: 0 },
        'gov.irs.credits.eitc.max[0].amount': { growth: 'current_law', growthRoundTo: -50 },
      },
    });

    expect(parseReportRecord(stored)).toEqual({
      ok: true,
      value: { ...currentRecord, growthSettings: REPORT_GROWTH_SETTINGS },
    });
  });

  test('given a damaged validation pin then the record reads without it', () => {
    const result = parseReportRecord(recordWithDamagedPin);

    expect(result).toEqual({ ok: true, value: { ...currentRecord, validation: null } });
  });

  test.each(malformedRecords)(
    'given a record with %s then it reads as a typed error',
    (_name, stored, code, field) => {
      const result = parseReportRecord(stored);

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe(code);
        expect(result.error.field).toBe(field);
      }
    }
  );

  test('given a record a newer version saved then it is not read as this version', () => {
    const result = parseReportRecord(recordFromNewerVersion);

    expect(result.ok ? null : result.error.code).toBe('newer-version');
  });
});

describe('parseReportRecord and the account fields', () => {
  test('given a budget window and a compared reform then both read back unchanged', () => {
    const withAccountFields = {
      ...currentRecord,
      budgetWindowYears: 10,
      baselineReformId: 'b5c4d3e2-1f0a-4b9c-8d7e-6f5a4b3c2d1e',
    };

    expect(parseReportRecord(stampReportRecord(withAccountFields))).toEqual({
      ok: true,
      value: withAccountFields,
    });
  });

  test.each([1, 0, 'ten', 2.5])(
    'given a damaged budget window (%s) then it reads as none rather than failing',
    (budgetWindowYears) => {
      const result = parseReportRecord({ ...currentRecord, budgetWindowYears });

      expect(result).toEqual({ ok: true, value: { ...currentRecord, budgetWindowYears: null } });
    }
  );

  test.each([true, false])(
    'given a row whose owner chooses its current run (%s) then it reads back unchanged',
    (ownerChoosesRun) => {
      const withFlag = { ...currentRecord, ownerChoosesRun };

      expect(parseReportRecord(stampReportRecord(withFlag))).toEqual({
        ok: true,
        value: withFlag,
      });
    }
  );

  test.each(['yes', 1])(
    'given a damaged ownerChoosesRun (%s) then it reads as a typed error on that field',
    (ownerChoosesRun) => {
      const result = parseReportRecord({ ...currentRecord, ownerChoosesRun });

      expect(result.ok ? null : [result.error.code, result.error.field]).toEqual([
        'invalid-field',
        'ownerChoosesRun',
      ]);
    }
  );

  test.each([true, false])(
    'given a record whose owner archived it (%s) then it reads back unchanged',
    (archived) => {
      const withFlag = { ...currentRecord, archived };

      expect(parseReportRecord(stampReportRecord(withFlag))).toEqual({
        ok: true,
        value: withFlag,
      });
    }
  );

  test('given a record stored before archiving existed then it reads as not archived, at the same version', () => {
    const result = parseReportRecord(stampReportRecord(currentRecord));

    expect(result.ok && result.value.archived).toBeFalsy();
    expect(REPORT_SCHEMA_VERSION).toBe(2);
  });

  test.each(['yes', 1])(
    'given a damaged archived (%s) then it reads as a typed error on that field',
    (archived) => {
      const result = parseReportRecord({ ...currentRecord, archived });

      expect(result.ok ? null : [result.error.code, result.error.field]).toEqual([
        'invalid-field',
        'archived',
      ]);
    }
  );

  test('given a record without a year then it reads, as account rows leave the year to the report', () => {
    const { year: _year, ...withoutYear } = currentRecord;

    expect(parseReportRecord(withoutYear)).toEqual({ ok: true, value: withoutYear });
  });
});

describe('unwrapReport and readableReports', () => {
  test('given an unreadable record then unwrapping throws its ReportSchemaError', () => {
    expect(() => unwrapReport(parseReportRecord({ ...recordWithoutUserId, id: 7 }))).toThrow(
      ReportSchemaError
    );
  });

  test('given readable and unreadable records then only the readable are kept, in order', () => {
    const results = [recordWithoutUserId, 'junk', recordFromNewerVersion].map(parseReportRecord);

    expect(readableReports(results)).toEqual([currentRecord]);
  });
});

describe('parseReportRecord and the v2 report fields', () => {
  const V2_REPORT_ID = '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const V2_BUDGET_WINDOW_ID = '7a2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e';

  test('given a record of a v2 report then it reads back, with no v1 report', () => {
    const v2Record = { ...currentRecord, apiReportId: null, reportId: V2_REPORT_ID };

    expect(parseReportRecord(throughStorage(stampReportRecord(v2Record)))).toEqual({
      ok: true,
      value: v2Record,
    });
  });

  test("given a record that kept its budget window's report apart then that field is dropped", () => {
    const v2Record = { ...currentRecord, apiReportId: null, reportId: V2_REPORT_ID };

    const result = parseReportRecord(
      throughStorage({ ...stampReportRecord(v2Record), budgetWindowReportId: V2_BUDGET_WINDOW_ID })
    );

    expect(result).toEqual({ ok: true, value: v2Record });
  });

  test('given a record naming neither report then it reads as a typed error on apiReportId', () => {
    const result = parseReportRecord({ ...currentRecord, apiReportId: undefined });

    expect(result.ok ? null : [result.error.code, result.error.field]).toEqual([
      'invalid-field',
      'apiReportId',
    ]);
  });

  test('given a record of a v1 report then it reads without the v2 fields, as before', () => {
    const result = parseReportRecord(stampReportRecord(currentRecord));

    expect(result.ok && result.value).not.toHaveProperty('reportId');
  });
});
