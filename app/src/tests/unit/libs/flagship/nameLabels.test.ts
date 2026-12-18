import { describe, expect, test } from 'vitest';
import { listWords, nameLabeler, namesOfList } from '@/libs/flagship/nameLabels';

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

describe('listWords', () => {
  test('given a list then it and its change read by label', () => {
    const words = listWords(VARIABLES, {
      '2009-01-01': ['ssi', 'is_tanf_non_cash_eligible', 'tanf'],
    });

    expect(words.listText(['ssi', 'tanf'])).toBe('SSI, TANF');
    expect(words.listText([])).toBe('None');
    expect(words.changeText(['ssi', 'is_tanf_non_cash_eligible', 'tanf'], ['ssi', 'tanf'])).toBe(
      'removes Eligibility for TANF non-cash benefit'
    );
  });

  test('given a list that holds a name twice then it and its change name it once', () => {
    // As the energy-efficient home improvement credits hold two of theirs.
    const currentLaw = ['ssi', 'tanf', 'tanf'];
    const words = listWords(VARIABLES, { '2009-01-01': currentLaw });

    expect.soft(words.listText(currentLaw)).toBe('SSI, TANF');
    expect.soft(words.changeText(currentLaw, ['ssi'])).toBe('removes TANF');
    expect.soft(words.changeText(['ssi'], currentLaw)).toBe('adds TANF');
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
