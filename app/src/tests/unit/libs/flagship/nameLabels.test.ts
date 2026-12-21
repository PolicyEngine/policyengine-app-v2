import { describe, expect, test } from 'vitest';
import { blocksText, listWords, nameLabeler, namesOfList } from '@/libs/flagship/nameLabels';

/** Variables as both APIs shape them: a label, and an enum's values with theirs. */
const VARIABLES = {
  immigration_status: {
    label: 'Immigration status',
    possibleValues: [
      { value: 'CITIZEN', label: 'Citizen' },
      { value: 'DACA', label: 'Deferred Action for Childhood Arrivals' },
      { value: 'UNDOCUMENTED', label: 'Undocumented' },
    ],
  },
  // Another enum holding the same names gives them the same words.
  ssi_immigration_status: {
    label: 'SSI immigration status',
    possibleValues: [
      { value: 'CITIZEN', label: 'Citizen' },
      { value: 'DACA', label: 'Deferred Action for Childhood Arrivals' },
      { value: 'UNDOCUMENTED', label: 'Undocumented' },
    ],
  },
  state_name: {
    label: 'State',
    possibleValues: [
      { value: 'AZ', label: 'Arizona' },
      { value: 'CA', label: 'California' },
    ],
  },
  state_code: {
    label: 'State code',
    possibleValues: [
      { value: 'AZ', label: 'AZ' },
      { value: 'CA', label: 'CA' },
    ],
  },
  ssi: { label: 'SSI' },
  is_tanf_non_cash_eligible: { label: 'Eligibility for TANF non-cash benefit' },
  tanf: { label: 'TANF' },
};

describe('nameLabeler', () => {
  test('given every enum holding all the names agrees then a name reads as its enum label', () => {
    const label = nameLabeler(VARIABLES, ['DACA', 'UNDOCUMENTED']);

    expect(label('UNDOCUMENTED')).toBe('Undocumented');
    expect(label('DACA')).toBe('Deferred Action for Childhood Arrivals');
  });

  test('given the enums holding all the names disagree then a name keeps its code', () => {
    const label = nameLabeler(VARIABLES, ['AZ', 'CA']);

    expect(label('AZ')).toBe('AZ');
    expect(label('CA')).toBe('CA');
  });

  test('given no enum holds all the names then a variable reads as its own label', () => {
    const label = nameLabeler(VARIABLES, ['ssi', 'is_tanf_non_cash_eligible', 'tanf']);

    expect(label('is_tanf_non_cash_eligible')).toBe('Eligibility for TANF non-cash benefit');
  });

  test('given a name no enum holds with the others and no variable then it keeps its code', () => {
    // `CITIZEN` alone is in an enum; with `ssi` beside it no enum holds both.
    const label = nameLabeler(VARIABLES, ['CITIZEN', 'ssi', 'state_program']);

    expect(label('state_program')).toBe('state_program');
    expect(label('CITIZEN')).toBe('CITIZEN');
    expect(label('ssi')).toBe('SSI');
  });

  test('given no variables then every name keeps its code', () => {
    expect(nameLabeler(undefined, ['ssi'])('ssi')).toBe('ssi');
  });
});

describe('namesOfList', () => {
  test("given current law's dated lists and the reform's then every name counts once", () => {
    expect(
      namesOfList({ '2020-01-01': ['DACA'], '2026-01-01': ['DACA', 'TPS'] }, ['UNDOCUMENTED'], 3)
    ).toEqual(['DACA', 'TPS', 'UNDOCUMENTED']);
  });
});

describe('blocksText', () => {
  test('given lists under headings then each option has a row of its own after a dot, as hover text', () => {
    expect(
      blocksText([
        { heading: 'Removed from 2026', labels: ['SSI', 'TANF'] },
        { heading: 'Added from 2026', labels: ['State program'] },
      ])
    ).toBe('Removed from 2026\n• SSI\n• TANF\nAdded from 2026\n• State program');
  });

  test('given several lists changed over the same dates then one heading leads them, and each has its name and a colon', () => {
    expect(
      blocksText([
        { heading: 'Removed from 2026', listName: 'Birmingham', labels: ['Blount County'] },
        { heading: 'Removed from 2026', listName: 'Dothan', labels: ['Barbour County'] },
        { heading: 'Removed from 2028', listName: 'Dothan', labels: ['Dale County'] },
      ])
    ).toBe(
      [
        'Removed from 2026',
        'Birmingham:\n• Blount County',
        'Dothan:\n• Barbour County',
        'Removed from 2028',
        'Dothan:\n• Dale County',
      ].join('\n')
    );
  });

  test('given a list with no heading then its options alone, and None for an empty one', () => {
    expect(blocksText([{ labels: ['SSI', 'TANF'] }])).toBe('• SSI\n• TANF');
    expect(blocksText([{ labels: [] }])).toBe('None');
  });
});

describe('listWords', () => {
  test('given a list then it and its change read by label', () => {
    const words = listWords(VARIABLES, {
      '2009-01-01': ['ssi', 'is_tanf_non_cash_eligible', 'tanf'],
    });

    expect(words.labels(['ssi', 'tanf'])).toEqual(['SSI', 'TANF']);
    expect(words.labels([])).toEqual([]);
    expect(
      words.change(['ssi', 'is_tanf_non_cash_eligible', 'tanf'], ['ssi', 'tanf', 'state_program'])
    ).toEqual([
      { heading: 'Removed', labels: ['Eligibility for TANF non-cash benefit'] },
      { heading: 'Added', labels: ['state_program'] },
    ]);
  });

  test('given a list that keeps every name then its change is empty', () => {
    const words = listWords(VARIABLES, { '2009-01-01': ['ssi', 'tanf'] });

    expect(words.change(['ssi', 'tanf'], ['tanf', 'ssi'])).toEqual([]);
  });

  test('given a list that holds a name twice then it and its change name it once', () => {
    // As the energy-efficient home improvement credits hold two of theirs.
    const currentLaw = ['ssi', 'tanf', 'tanf'];
    const words = listWords(VARIABLES, { '2009-01-01': currentLaw });

    expect.soft(words.labels(currentLaw)).toEqual(['SSI', 'TANF']);
    expect
      .soft(words.change(currentLaw, ['ssi']))
      .toEqual([{ heading: 'Removed', labels: ['TANF'] }]);
    expect
      .soft(words.change(['ssi'], currentLaw))
      .toEqual([{ heading: 'Added', labels: ['TANF'] }]);
  });

  test("given a reform's name current law lacks then the rule reads it with current law's names", () => {
    // `CITIZEN` is no state: with it in the reform, no enum holds every name.
    const words = listWords(VARIABLES, { '2020-01-01': ['DACA', 'UNDOCUMENTED'] }, [
      'DACA',
      'UNDOCUMENTED',
      'ssi',
    ]);

    expect(words.label('UNDOCUMENTED')).toBe('UNDOCUMENTED');
    expect(words.label('ssi')).toBe('SSI');
  });
});
