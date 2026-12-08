import { useState } from 'react';
import { fireEvent, render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import SPMGeographyChoice from '@/components/household/SPMGeographyChoice';
import SPMMethodologyFootnote from '@/components/household/SPMMethodologyFootnote';
import { Household } from '@/models/Household';
import {
  NATIONAL_SPM,
  RESOLVED_CANONICAL_METADATA,
  RESOLVED_LEGACY_METADATA,
  SPM_RECEIPT,
  SPM_TEST_YEAR,
  stateOnlyHousehold,
} from '@/tests/fixtures/spm/spmMocks';
import { getSPMSelectionError } from '@/utils/spmSelection';

function Choice() {
  const [household, setHousehold] = useState(stateOnlyHousehold);
  return (
    <SPMGeographyChoice
      household={household}
      year={SPM_TEST_YEAR}
      metadata={RESOLVED_CANONICAL_METADATA}
      onChange={setHousehold}
    />
  );
}

describe('SPM geography choice', () => {
  test.each([
    ['pending', { ...RESOLVED_CANONICAL_METADATA, loading: true }, /Wait for model information/],
    ['failed', { ...RESOLVED_CANONICAL_METADATA, error: 'Network error' }, /Reload the page/],
    [
      'different country',
      { ...RESOLVED_CANONICAL_METADATA, currentCountry: 'uk' },
      /Wait for model information/,
    ],
  ] as const)(
    'given %s metadata then stale choices cannot be edited',
    (_name, metadata, message) => {
      render(
        <SPMGeographyChoice
          household={stateOnlyHousehold().withSPM(NATIONAL_SPM)}
          year={SPM_TEST_YEAR}
          metadata={metadata}
          onChange={vi.fn()}
        />
      );
      expect(screen.getByRole('status')).toHaveTextContent(message);
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    }
  );

  test('given a state-only household then national thresholds require a visible selection', async () => {
    const user = userEvent.setup();
    render(<Choice />);
    const select = screen.getByRole('combobox', { name: 'Supplemental Poverty Measure geography' });
    expect(select).toHaveValue('');
    await user.selectOptions(select, 'national');
    expect(select).toHaveValue('national');
    expect(screen.queryByLabelText(/County FIPS code/)).not.toBeInTheDocument();
  });

  test('given local selection then users supply their own county FIPS input', async () => {
    const user = userEvent.setup();
    render(<Choice />);
    await user.selectOptions(screen.getByRole('combobox'), 'county');
    const county = screen.getByRole('textbox', { name: /County FIPS code/ });
    expect(county).toHaveValue('');
    await user.type(county, '06037');
    expect(county).toHaveValue('06037');
  });

  test('given legacy metadata or UK then canonical selection is not offered', () => {
    const { rerender } = render(
      <SPMGeographyChoice
        household={stateOnlyHousehold()}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_LEGACY_METADATA}
        onChange={vi.fn()}
      />
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    rerender(
      <SPMGeographyChoice
        household={Household.starter('uk', SPM_TEST_YEAR)}
        year={SPM_TEST_YEAR}
        metadata={{ ...RESOLVED_CANONICAL_METADATA, currentCountry: 'uk' }}
        onChange={vi.fn()}
      />
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  test('given a receipt then methodology shows the returned provenance', () => {
    render(
      <SPMMethodologyFootnote
        output={[
          {
            countryId: 'us',
            householdData: { people: {} },
            spmConfig: NATIONAL_SPM,
            spmProvenance: SPM_RECEIPT,
          },
        ]}
      />
    );
    expect(screen.getByText('Supplemental Poverty Measure methodology')).toBeInTheDocument();
    expect(screen.getByText(/Forecast: test-canonical-forecast/)).toBeInTheDocument();
    expect(screen.getByText(/"forecast_sha256"/)).toHaveTextContent(SPM_RECEIPT.forecast_sha256);
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  test('Round 63 P1 #15 & Round 64 P1 #1/#2: local SPM county field rejects 99999 and 6037, preserves in_yonkers=false, and blocks readiness', () => {
    const initial = Household.starter('us', SPM_TEST_YEAR)
      .withSPM({ geography_kind: 'county' })
      .setGroupVariableAtYear('households', 'your household', 'county_fips', SPM_TEST_YEAR, '36119')
      .setGroupVariableAtYear('households', 'your household', 'in_yonkers', SPM_TEST_YEAR, false);
    let latest = initial;
    const onChange = vi.fn((next: Household) => {
      latest = next;
    });

    render(
      <SPMGeographyChoice
        household={initial}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );

    const countyInput = screen.getByRole('textbox', { name: /County FIPS code/ });
    fireEvent.change(countyInput, { target: { value: '99999' } });
    expect(countyInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid five-digit US county FIPS/i);
    expect(latest.householdData.households?.['your household'].county_fips).toEqual({
      [SPM_TEST_YEAR]: '36119',
    });
    expect(latest.householdData.households?.['your household'].in_yonkers).toEqual({
      [SPM_TEST_YEAR]: false,
    });
    expect(getSPMSelectionError(latest, SPM_TEST_YEAR, RESOLVED_CANONICAL_METADATA)).toMatch(
      /valid five-digit county FIPS/i
    );

    fireEvent.change(countyInput, { target: { value: '6037' } });
    fireEvent.blur(countyInput);
    expect(countyInput).toHaveAttribute('aria-invalid', 'true');
    expect(latest.householdData.households?.['your household'].county_fips).toEqual({
      [SPM_TEST_YEAR]: '36119',
    });
    expect(getSPMSelectionError(latest, SPM_TEST_YEAR, RESOLVED_CANONICAL_METADATA)).toMatch(
      /valid five-digit county FIPS/i
    );

    const numericCountyDirect = initial.setGroupVariableAtYear(
      'households',
      'your household',
      'county_fips',
      SPM_TEST_YEAR,
      6037
    );
    expect(
      getSPMSelectionError(numericCountyDirect, SPM_TEST_YEAR, RESOLVED_CANONICAL_METADATA)
    ).toMatch(/valid five-digit county FIPS/i);

    const invalidDirect = initial.setGroupVariableAtYear(
      'households',
      'your household',
      'county_fips',
      SPM_TEST_YEAR,
      '99999'
    );
    expect(getSPMSelectionError(invalidDirect, SPM_TEST_YEAR, RESOLVED_CANONICAL_METADATA)).toMatch(
      /valid five-digit county FIPS/i
    );
  });

  test('Round 65 P1 #5: switching to National and back to County discards uncommitted invalid county draft', async () => {
    const user = userEvent.setup();
    function StatefulCountyChoice() {
      const [household, setHousehold] = useState(() =>
        Household.starter('us', SPM_TEST_YEAR)
          .withSPM({ geography_kind: 'county' })
          .setGroupVariableAtYear(
            'households',
            'your household',
            'county_fips',
            SPM_TEST_YEAR,
            '36119'
          )
      );
      return (
        <SPMGeographyChoice
          household={household}
          year={SPM_TEST_YEAR}
          metadata={RESOLVED_CANONICAL_METADATA}
          onChange={setHousehold}
        />
      );
    }

    render(<StatefulCountyChoice />);
    const countyInput = screen.getByRole('textbox', { name: /County FIPS code/ });
    fireEvent.change(countyInput, { target: { value: '99999' } });
    expect(countyInput).toHaveValue('99999');
    expect(countyInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid five-digit US county FIPS/i);

    const select = screen.getByRole('combobox', { name: 'Supplemental Poverty Measure geography' });
    await user.selectOptions(select, 'national');
    expect(screen.queryByRole('textbox', { name: /County FIPS code/ })).not.toBeInTheDocument();

    await user.selectOptions(select, 'county');
    const reopenedCountyInput = screen.getByRole('textbox', { name: /County FIPS code/ });
    expect(reopenedCountyInput).toHaveValue('36119');
    expect(reopenedCountyInput).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('Round 66 P1 #3: opening another saved County SPM household clears invalid draft from previous household', () => {
    const householdA = Household.starter('us', SPM_TEST_YEAR)
      .withSPM({ geography_kind: 'county' })
      .setGroupVariableAtYear(
        'households',
        'your household',
        'county_fips',
        SPM_TEST_YEAR,
        '36119'
      );
    const householdB = Household.fromDraft({
      id: 'saved-b',
      countryId: 'us',
      year: Number(SPM_TEST_YEAR),
      spm: { geography_kind: 'county' },
      householdData: {
        people: { you: { age: { [SPM_TEST_YEAR]: 35 } } },
        households: {
          'your household': {
            members: ['you'],
            county_fips: { [SPM_TEST_YEAR]: '36061' },
          },
        },
        taxUnits: { 'your tax unit': { members: ['you'] } },
        families: { 'your family': { members: ['you'] } },
        spmUnits: { 'your SPM unit': { members: ['you'] } },
        maritalUnits: { 'your marital unit': { members: ['you'] } },
      },
    });

    let latest = householdA;
    const onChange = vi.fn((next: Household) => {
      latest = next;
    });
    const { rerender } = render(
      <SPMGeographyChoice
        household={householdA}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );

    const inputA = screen.getByRole('textbox', { name: /County FIPS code/ });
    fireEvent.change(inputA, { target: { value: '99999' } });
    expect(inputA).toHaveValue('99999');
    expect(inputA).toHaveAttribute('aria-invalid', 'true');

    latest = householdB;
    onChange.mockClear();
    rerender(
      <SPMGeographyChoice
        household={householdB}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );

    const inputB = screen.getByRole('textbox', { name: /County FIPS code/ });
    expect(inputB).toHaveValue('36061');
    expect(inputB).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.focus(inputB);
    fireEvent.blur(inputB);
    expect(onChange).not.toHaveBeenCalled();
    expect(latest.hasInvalidSpmCountyDraft()).toBe(false);
  });

  test('Round 67 P1 #2: unrelated income edit keeps SPM error visible while editing county_fips clears stale draft', () => {
    const start = Household.starter('us', SPM_TEST_YEAR)
      .withSPM({ geography_kind: 'county' })
      .setGroupVariableAtYear(
        'households',
        'your household',
        'county_fips',
        SPM_TEST_YEAR,
        '06037'
      );
    let latest = start;
    const onChange = vi.fn((next: Household) => {
      latest = next;
    });
    const { rerender } = render(
      <SPMGeographyChoice
        household={start}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );

    const input = screen.getByRole('textbox', { name: /County FIPS code/ });
    fireEvent.change(input, { target: { value: '99999' } });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid five-digit US county FIPS/i);

    // Unrelated income edit on the same household keeps the invalid draft AND error visible.
    const afterIncome = latest.setPersonVariableAtYear(
      'you',
      'employment_income',
      SPM_TEST_YEAR,
      50000
    );
    rerender(
      <SPMGeographyChoice
        household={afterIncome}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );
    const inputAfterIncome = screen.getByRole('textbox', { name: /County FIPS code/ });
    expect(inputAfterIncome).toHaveValue('99999');
    expect(inputAfterIncome).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid five-digit US county FIPS/i);

    // Editing the separate household county_fips field clears the stale invalid draft and unblocks the form.
    const afterCountyEdit = afterIncome.setGroupVariableAtYear(
      'households',
      'your household',
      'county_fips',
      SPM_TEST_YEAR,
      '06001'
    );
    rerender(
      <SPMGeographyChoice
        household={afterCountyEdit}
        year={SPM_TEST_YEAR}
        metadata={RESOLVED_CANONICAL_METADATA}
        onChange={onChange}
      />
    );
    const inputAfterCounty = screen.getByRole('textbox', { name: /County FIPS code/ });
    expect(inputAfterCounty).toHaveValue('06001');
    expect(inputAfterCounty).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(afterCountyEdit.hasInvalidSpmCountyDraft()).toBe(false);
  });
});
