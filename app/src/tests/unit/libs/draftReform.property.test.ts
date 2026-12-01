import { isDeepStrictEqual } from 'node:util';
import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import {
  addDraftProvision,
  draftToReform,
  draftYear,
  getDraftReform,
  loadProvisionsIntoDraft,
  provisionAdjusts,
  provisionChanged,
  provisionIntervals,
  provisionsForYear,
  provisionsToRun,
  provisionValueInYear,
  reformToProvisions,
  resumeDraftFor,
  setDraftProvisionIntervals,
  setDraftProvisionValueFrom,
  setDraftYear,
  startDraftReform,
  updateDraftProvisionValue,
  yearReadDate,
  type DraftProvision,
} from '@/libs/draftReform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import {
  ValueIntervalCollection,
  type ValueInterval,
  type ValuesList,
} from '@/types/subIngredients/valueInterval';

const YEAR = Number(CURRENT_YEAR);
const LAST_YEAR = Number(FOREVER.slice(0, 4));
const OPTIONS = { seed: 4247, numRuns: 100 };
const DAY_MS = 86_400_000;
const STORAGE_KEY = 'pe-draft-reform';
const amount = fc.integer({ min: 1, max: 100 });
const year = fc.integer({ min: YEAR - 2, max: YEAR + 2 });
const springDay = fc.integer({ min: 1, max: 119 });
const value = fc.oneof(amount, fc.boolean(), fc.constant(null), fc.array(amount, { maxLength: 3 }));

function offsetDate(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

function interval(
  startDate: string,
  value: ValueInterval['value'],
  endDate = FOREVER
): ValueInterval {
  return { startDate, endDate, value };
}

const schedule = fc
  .uniqueArray(fc.record({ year, day: springDay, value }), { selector: (entry) => entry.year })
  .map((entries) =>
    entries
      .sort((a, b) => a.year - b.year)
      .map(({ year, day, value }) =>
        interval(offsetDate(`${year}-01-01`, day), value, `${year}-12-31`)
      )
  );

const slot = fc.integer({ min: 0, max: 2 });
const edits = fc.array(
  fc.oneof(
    fc.constant({ kind: 'start' } as const),
    fc.record({ kind: fc.constant('add' as const), slot, intervals: schedule }),
    fc.record({ kind: fc.constant('schedule' as const), slot, intervals: schedule }),
    fc.record({ kind: fc.constant('from' as const), slot, year, value }),
    fc.record({ kind: fc.constant('value' as const), slot, value }),
    fc.record({ kind: fc.constant('year' as const), year })
  ),
  { maxLength: 24 }
);

const GROWTH = {
  growth: 'current_law',
  growthStart: YEAR + 1,
  growthBase: YEAR,
  growthRoundTo: 5,
  growthRound: 'up',
} as const;

function provisionMetadata({
  baselineValue: _baseline,
  value: _value,
  intervals: _intervals,
  ...rest
}: DraftProvision) {
  return rest;
}

// The union of the schedules' boundaries partitions all dates into constant-value spans.
function expectSameDates(before: ValueInterval[], after: ValueInterval[]) {
  const original = new ValueIntervalCollection(before);
  const result = new ValueIntervalCollection(after);
  const dates = new Set(
    [...before, ...after].flatMap(({ startDate, endDate }) => [
      offsetDate(startDate, -1),
      startDate,
      endDate,
      offsetDate(endDate, 1),
    ])
  );
  for (const date of dates) {
    expect(result.getValueAtDate(date), date).toEqual(original.getValueAtDate(date));
  }
}

const lawValue = fc.oneof(value, fc.constantFrom('Infinity', '-Infinity', Infinity, -Infinity));
const law = fc.array(fc.option(lawValue, { nil: undefined }), { minLength: 4, maxLength: 4 });
const lawDay = (day: number) => offsetDate(`${CURRENT_YEAR}-01-01`, day);

function numericInfinity(value: unknown): unknown {
  return value === 'Infinity' || value === '-Infinity' ? Number(value) : value;
}

function equalInEffect(proposed: unknown, current: unknown): boolean {
  const a = numericInfinity(proposed);
  const b = numericInfinity(current);
  if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b)) {
    const scale = Math.max(1, Math.abs(a), Math.abs(b));
    return Math.abs(a - b) <= scale * 1e-9;
  }
  return isDeepStrictEqual(a, b);
}

function adjustsByDay(intervals: ValueInterval[], law: ValuesList) {
  const baseline = new ValueIntervalCollection(law);
  return intervals.some(({ startDate, endDate, value }) => {
    for (let date = startDate; date <= endDate; date = offsetDate(date, 1)) {
      if (!equalInEffect(value, baseline.getValueAtDate(date))) {
        return true;
      }
    }
    return false;
  });
}

describe.each(['us', 'uk'] as const)('%s dated draft invariants', (country) => {
  const parameter = (slot = 0): DraftProvision => ({
    path: `gov.${country}.threshold.${slot}`,
    breadcrumb: 'Eligibility threshold',
    unit: country === 'us' ? 'currency-USD' : 'currency-GBP',
    baselineValue: 0,
    value: 0,
  });

  test('given a sequence of edits then every dated provision mirrors the draft year', () => {
    fc.assert(
      fc.property(edits, (operations) => {
        localStorage.clear();
        getDraftReform();
        for (const edit of operations) {
          switch (edit.kind) {
            case 'start':
              startDraftReform(country, 'manual');
              break;
            case 'add':
              addDraftProvision(country, { ...parameter(edit.slot), intervals: edit.intervals });
              break;
            case 'schedule':
              setDraftProvisionIntervals(country, parameter(edit.slot), edit.intervals);
              break;
            case 'from': {
              const p = parameter(edit.slot);
              const existing = getDraftReform()?.provisions.find(({ path }) => path === p.path);
              setDraftProvisionValueFrom(country, existing ?? p, edit.year, edit.value);
              break;
            }
            case 'value':
              updateDraftProvisionValue(parameter(edit.slot).path, edit.value);
              break;
            case 'year':
              setDraftYear(edit.year);
              break;
          }
          const draft = getDraftReform();
          for (const p of draft?.provisions ?? []) {
            if (p.intervals?.length) {
              const scheduled = new ValueIntervalCollection(p.intervals).getValueAtDate(
                yearReadDate(draftYear(draft), country)
              );
              expect(p.value).toEqual(scheduled === undefined ? p.baselineValue : scheduled);
            }
          }
        }
      }),
      OPTIONS
    );
  });

  test('given a dated provision is added then it mirrors the draft year', () => {
    fc.assert(
      fc.property(springDay, amount, (day, value) => {
        localStorage.clear();
        const startDate = lawDay(country === 'uk' ? day : 0);
        addDraftProvision(country, { ...parameter(), intervals: [interval(startDate, value)] });
        expect(getDraftReform()!.provisions[0].value).toBe(value);
      }),
      OPTIONS
    );
  });

  test('given an explicit null interval then the mirror only falls back outside it', () => {
    localStorage.clear();
    const p = { ...parameter(), baselineValue: 10, value: null };
    const intervals = [interval(lawDay(0), null, `${YEAR}-12-31`)];

    addDraftProvision(country, { ...p, intervals });
    expect(getDraftReform()!.provisions[0]).toMatchObject({ value: null, intervals });

    setDraftYear(YEAR + 1);
    expect(getDraftReform()!.provisions[0].value).toBe(10);

    setDraftYear(YEAR);
    expect(getDraftReform()!.provisions[0].value).toBeNull();

    setDraftProvisionIntervals(country, p, intervals);
    expect(getDraftReform()!.provisions[0].value).toBeNull();
  });

  test('given a spring interval then installing it uses the country read date', () => {
    fc.assert(
      fc.property(springDay, amount, (day, value) => {
        localStorage.clear();
        const intervals = [interval(lawDay(day), value)];
        setDraftProvisionIntervals(country, parameter(), intervals);
        const original = getDraftReform()!;
        expect(original.provisions[0].value).toBe(country === 'uk' ? value : 0);
        setDraftYear(draftYear(original));
        expect(getDraftReform()).toBe(original);
      }),
      OPTIONS
    );
  });

  test('given the active year then choosing it again leaves the draft alone', () => {
    fc.assert(
      fc.property(fc.option(year, { nil: undefined }), (selectedYear) => {
        startDraftReform(country, 'manual');
        if (selectedYear !== undefined) {
          setDraftYear(selectedYear);
        }
        const original = getDraftReform()!;
        setDraftYear(draftYear(original));
        expect(getDraftReform()).toBe(original);
      }),
      OPTIONS
    );
  });

  test('given a year and new value then only that year and later years read the new value', () => {
    fc.assert(
      fc.property(year, springDay, amount, value, (cut, day, oldValue, newValue) => {
        localStorage.clear();
        const p = parameter();
        setDraftProvisionIntervals(country, p, [
          interval(offsetDate(`${cut - 2}-01-01`, day), oldValue),
        ]);
        const before = getDraftReform()!.provisions[0];
        setDraftProvisionValueFrom(country, p, cut, newValue);
        const after = getDraftReform()!.provisions[0];
        for (let year = YEAR - 4; year <= LAST_YEAR; year++) {
          expect(provisionValueInYear(after, year, country), String(year)).toEqual(
            year < cut ? provisionValueInYear(before, year, country) : newValue
          );
        }
      }),
      OPTIONS
    );
  });

  test('given a grown schedule then empty intervals reset its value and all growth fields', () => {
    fc.assert(
      fc.property(amount, year, (value, year) => {
        startDraftReform(country, 'manual');
        const p = parameter();
        setDraftProvisionIntervals(country, p, [interval(`${year}-01-01`, value)], GROWTH.growth, {
          start: GROWTH.growthStart,
          base: GROWTH.growthBase,
          roundTo: GROWTH.growthRoundTo,
          round: GROWTH.growthRound,
        });
        expect(getDraftReform()!.provisions[0]).toMatchObject(GROWTH);
        setDraftProvisionIntervals(country, p, []);
        const reset = getDraftReform()!.provisions[0];
        expect(provisionChanged(reset)).toBe(false);
        expect(reset).toEqual(p);
      }),
      OPTIONS
    );
  });

  test('given small current-law schedules then adjustment agrees with a daily scan', () => {
    fc.assert(
      fc.property(law, lawValue, lawValue, (lawValues, first, second) => {
        const currentLaw: ValuesList = {};
        lawValues.forEach((value, index) => {
          if (value !== undefined) {
            currentLaw[lawDay(index * 2)] = value;
          }
        });
        const intervals = [
          interval(lawDay(1), first, lawDay(3)),
          interval(lawDay(5), second, lawDay(8)),
        ];
        expect(provisionAdjusts({ ...parameter(), intervals }, currentLaw)).toBe(
          adjustsByDay(intervals, currentLaw)
        );
      }),
      OPTIONS
    );
  });

  test('given nearby finite values then the daily scan respects the tolerance at different scales', () => {
    fc.assert(
      fc.property(amount, fc.constantFrom(0.01, 1, 1e6), fc.boolean(), (base, scale, close) => {
        const baseline = base * scale;
        const proposed = baseline + Math.max(1, baseline) * (close ? 1e-10 : 2e-9);
        const intervals = [interval(lawDay(0), proposed, lawDay(2))];
        const currentLaw = { [lawDay(0)]: baseline };
        expect(adjustsByDay(intervals, currentLaw)).toBe(!close);
        expect(provisionAdjusts({ ...parameter(), intervals }, currentLaw)).toBe(!close);
      }),
      OPTIONS
    );
  });

  test.each([
    ['spelled infinity', 'Infinity', Infinity],
    ['spelled negative infinity', '-Infinity', -Infinity],
    ['numeric infinity', Infinity, Infinity],
    ['opposite infinity', Infinity, -Infinity],
    ['finite vs infinity', 1, Infinity],
    ['percentage', 7.65 / 100, 0.0765],
    ['equal lists', [1, 2], [1, 2]],
    ['infinity vs null in lists', [Infinity], [null]],
  ] satisfies [string, ValueInterval['value'], ValueInterval['value']][])(
    'given %s then adjustment agrees with a daily scan',
    (_label, proposed, baseline) => {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 8 }), (start) => {
          const setValue = Array.isArray(proposed) ? [...proposed] : proposed;
          const lawValue = Array.isArray(baseline) ? [...baseline] : baseline;
          const intervals = [interval(lawDay(start), setValue, lawDay(start + 2))];
          const currentLaw = { [lawDay(start)]: lawValue };
          expect(provisionAdjusts({ ...parameter(), intervals }, currentLaw)).toBe(
            adjustsByDay(intervals, currentLaw)
          );
        }),
        OPTIONS
      );
    }
  );

  test('given a report year then both projections preserve dates and are idempotent', () => {
    fc.assert(
      fc.property(year, amount, schedule, (year, value, intervals) => {
        const unchanged = parameter();
        const single = { ...parameter(1), ...GROWTH, value };
        const noOp = { ...parameter(2), intervals: [interval(lawDay(0), -1)] };
        const dated = {
          ...parameter(3),
          intervals: [...intervals, interval(`${YEAR + 3}-01-01`, value)],
        };
        const input = [unchanged, single, noOp, dated];
        const law = { [`${YEAR - 1}-01-01`]: -1 };
        const metadata: ParameterMetadataCollection = Object.fromEntries(
          input.map(({ path, breadcrumb, unit }) => [
            path,
            { parameter: path, label: breadcrumb, unit, type: 'parameter', values: law },
          ])
        );
        const forYear = (provisions: DraftProvision[]) =>
          provisionsForYear(provisions, year, () => (year >= YEAR - 1 ? -1 : undefined), country);
        const toRun = (provisions: DraftProvision[]) =>
          provisionsToRun(provisions, year, metadata, country);

        for (const [project, kept] of [
          [forYear, input],
          [toRun, [single, dated]],
        ] as const) {
          const result = project(input);
          expect(result.map(provisionMetadata)).toEqual(kept.map(provisionMetadata));
          expect(project(result)).toStrictEqual(result);
          result.forEach((p, index) => {
            const previous = kept[index];
            if (previous.intervals) {
              expect(p.intervals).toStrictEqual(previous.intervals);
            }
            expectSameDates(
              provisionChanged(previous) ? provisionIntervals(previous) : [],
              provisionChanged(p) ? provisionIntervals(p) : []
            );
          });
        }
      }),
      OPTIONS
    );
  });

  test.each([
    ['no values', fc.constant<ValueInterval[]>([])],
    ['one current value', value.map((value) => [interval(lawDay(0), value)])],
    ['one later value', value.map((value) => [interval(`${YEAR + 1}-01-01`, value)])],
    ['dated changes', schedule.filter((intervals) => intervals.length > 1)],
  ] as const)(
    'given a reform with %s then converting it preserves every date',
    (_label, values) => {
      fc.assert(
        fc.property(values, amount, (values, baselineValue) => {
          const p = { ...parameter(), baselineValue };
          const [converted] = reformToProvisions(
            {
              countryId: country,
              baseline: 'current-law',
              provenance: { source: 'manual' },
              parameters: [{ name: p.path, values }],
            },
            () => p
          );
          expectSameDates(values, provisionIntervals(converted));
        }),
        OPTIONS
      );
    }
  );

  test('given a freeze of current law then saving and reopening retains it for a run', () => {
    localStorage.clear();
    const p = { ...parameter(), baselineValue: 100, value: 100 };
    const values = { [lawDay(0)]: 100, [`${YEAR + 1}-01-01`]: 120 };
    const intervals = [interval(lawDay(0), 100)];
    const metadata: ParameterMetadataCollection = {
      [p.path]: { parameter: p.path, label: p.breadcrumb, type: 'parameter', values },
    };
    setDraftProvisionIntervals(country, p, intervals);

    const draft = getDraftReform()!;
    const stored = draftToReform(draft, () => values);
    const reopened = reformToProvisions(stored, () => p);
    const run = provisionsToRun(reopened, YEAR + 1, metadata, country);

    expect(run).toEqual([{ ...p, baselineValue: 120, intervals }]);
    expect(run).toEqual(provisionsToRun(draft.provisions, YEAR + 1, metadata, country));
  });

  test('given a finite draft then the active and set-aside entries remain plain JSON', () => {
    localStorage.clear();
    loadProvisionsIntoDraft(country, [parameter()]);
    const written = getDraftReform()!;

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(written);

    startDraftReform(country === 'us' ? 'uk' : 'us', 'manual');
    expect(JSON.parse(localStorage.getItem(`${STORAGE_KEY}:${country}`)!)).toEqual(written);
  });

  test('given non-finite and null values then a saved draft survives a fresh storage read', () => {
    const storageValues = fc.shuffledSubarray([Infinity, -Infinity, null], {
      minLength: 3,
      maxLength: 3,
    });
    fc.assert(
      fc.property(storageValues, amount, ([baselineValue, value, datedValue], day) => {
        localStorage.clear();
        const provision = {
          ...parameter(),
          baselineValue,
          value,
          intervals: [
            interval(lawDay(0), value, `${YEAR}-12-31`),
            interval(offsetDate(`${YEAR + 1}-01-01`, day), [
              datedValue,
              'Infinity',
              '\u0000Infinity',
              { '\u0000-Infinity': 'quoted "\\u0000Infinity"' },
            ]),
          ],
        };
        loadProvisionsIntoDraft(country, [provision]);
        const written = getDraftReform()!;
        expect(written.provisions).toEqual([provision]);
        const raw = localStorage.getItem(STORAGE_KEY)!;
        expect(JSON.parse(raw)).toEqual(written);
        localStorage.removeItem(STORAGE_KEY);
        expect(getDraftReform()).toBeNull();
        localStorage.setItem(STORAGE_KEY, raw);
        expect(getDraftReform()).toEqual(written);

        startDraftReform(country === 'us' ? 'uk' : 'us', 'manual');
        expect(JSON.parse(localStorage.getItem(`${STORAGE_KEY}:${country}`)!)).toEqual(written);
        expect(resumeDraftFor(country)).toEqual(written);
        expect(getDraftReform()).toEqual(written);
      }),
      OPTIONS
    );
  });
});

test('given a prefixed draft from the earlier PR head then it still opens', () => {
  localStorage.clear();
  const draft = {
    countryId: 'us',
    label: '',
    source: 'manual',
    population: { scope: 'national' },
    provisions: [
      {
        path: 'gov.us.threshold.0',
        breadcrumb: 'Eligibility threshold',
        unit: 'currency-USD',
        baselineValue: '\u0000Infinity',
        value: '\u0000-Infinity',
        intervals: [
          interval(lawDay(0), '\u0000-Infinity', `${YEAR}-12-31`),
          interval(`${YEAR + 1}-01-01`, ['\u0000\u0000Infinity', null]),
        ],
      },
    ],
  };
  localStorage.setItem(STORAGE_KEY, `v1:${JSON.stringify(draft)}`);

  expect(getDraftReform()).toEqual({
    ...draft,
    provisions: [
      {
        ...draft.provisions[0],
        baselineValue: Infinity,
        value: -Infinity,
        intervals: [
          interval(lawDay(0), -Infinity, `${YEAR}-12-31`),
          interval(`${YEAR + 1}-01-01`, ['\u0000Infinity', null]),
        ],
      },
    ],
  });
});

test.each([undefined, YEAR])(
  'given a stale UK draft then opening it repairs the mirror and selecting the active year persists it (%s)',
  (year) => {
    localStorage.clear();
    const stale = {
      countryId: 'uk',
      label: '',
      source: 'manual',
      population: { scope: 'national' },
      year,
      provisions: [
        {
          path: 'gov.uk.threshold.0',
          breadcrumb: 'Eligibility threshold',
          unit: 'currency-GBP',
          baselineValue: 10,
          value: 10,
          intervals: [interval(`${YEAR}-02-01`, 20)],
        },
      ],
    };
    const raw = JSON.stringify(stale);
    localStorage.setItem(STORAGE_KEY, raw);
    const loaded = getDraftReform()!;
    expect(loaded.provisions[0].value).toBe(20);
    expect(getDraftReform()).toBe(loaded);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);

    setDraftYear(YEAR);
    const repaired = getDraftReform()!;
    expect(repaired.provisions[0]).toEqual({ ...stale.provisions[0], value: 20 });
    expect(repaired.year).toBe(year);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(repaired);

    setDraftYear(YEAR);
    expect(getDraftReform()).toBe(repaired);
  }
);

test('given a UK report draft is imported then the mirror reads the imported report year', () => {
  localStorage.clear();
  const provision = {
    path: 'gov.uk.threshold.0',
    breadcrumb: 'Eligibility threshold',
    unit: 'currency-GBP',
    baselineValue: 10,
    value: 10,
    intervals: [interval(`${YEAR + 1}-02-01`, 20)],
  };

  loadProvisionsIntoDraft('uk', [provision], { year: YEAR + 1 });

  const draft = getDraftReform()!;
  expect(draft.provisions[0]).toEqual({ ...provision, value: 20 });
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(draft);
});

test('given malformed dated storage then it does not expose the previous cached draft', () => {
  localStorage.clear();
  const draft = startDraftReform('uk', 'manual');
  const malformed = {
    ...draft,
    year: 'invalid year',
    provisions: [{ intervals: [interval(lawDay(0), 1)] }],
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(malformed));

  expect(getDraftReform()).toBeNull();
  expect(getDraftReform()).toBeNull();
});
