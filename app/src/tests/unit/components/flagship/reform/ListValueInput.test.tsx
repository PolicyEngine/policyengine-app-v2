import { useState } from 'react';
import { render, screen, userEvent } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ValueInput from '@/components/flagship/reform/ValueInput';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { seedMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import type { ValuesList } from '@/types/subIngredients/valueInterval';

/** SNAP's categorical eligibility programs, as current law lists them. */
const SNAP_PROGRAMS = ['ssi', 'is_tanf_non_cash_eligible', 'tanf'];

/** The variables' labels, as the model's metadata gives them. */
const VARIABLES = {
  ssi: { label: 'SSI' },
  is_tanf_non_cash_eligible: { label: 'Eligibility for TANF non-cash benefit' },
  tanf: { label: 'TANF' },
};

/** Categorical eligibility as metadata sends it: no unit, one list of variable names. */
const categoricalEligibility = (values: ValuesList = { '2009-01-01': SNAP_PROGRAMS }) =>
  ({
    parameter: 'gov.usda.snap.categorical_eligibility',
    label: 'categorical eligibility',
    type: 'parameter',
    unit: null,
    values,
  }) as unknown as ParameterMetadata;

function Harness({
  param = categoricalEligibility(),
  initial = SNAP_PROGRAMS,
  original,
  listNames,
  onCommit,
}: {
  param?: ParameterMetadata;
  initial?: string[];
  original?: string[];
  listNames?: string[];
  onCommit: (value: unknown) => void;
}) {
  const [value, setValue] = useState<unknown>(initial);
  return (
    <ValueInput
      param={param}
      value={value}
      baseline={SNAP_PROGRAMS}
      original={original}
      listNames={listNames}
      onChange={(next) => {
        setValue(next);
        onCommit(next);
      }}
    />
  );
}

const seedVariables = () =>
  seedMetadata({
    countryId: 'us',
    parameters: {},
    variables: VARIABLES,
    regions: [],
    firstYear: 2025,
    lastYear: 2035,
  });

describe('ValueInput for a list of names', () => {
  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a list with no unit then it is a checklist of its names, not a number box', () => {
    seedVariables();
    render(<Harness onCommit={vi.fn()} />);

    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    // A variable reads by its label, with its name beside it.
    expect(screen.getByRole('checkbox', { name: /^SSI\s*ssi$/ })).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: /Eligibility for TANF non-cash benefit/ })
    ).toBeChecked();
  });

  test('given TANF non-cash eligibility is unticked then the value drops it and keeps the order', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    seedVariables();
    render(<Harness onCommit={onCommit} />);

    await user.click(
      screen.getByRole('checkbox', { name: /Eligibility for TANF non-cash benefit/ })
    );

    // USDA's proposed rule: SNAP no longer counts TANF-funded non-cash benefits.
    expect(onCommit).toHaveBeenLastCalledWith(['ssi', 'tanf']);
  });

  test('given an unticked name is ticked again then current law comes back exactly', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    seedVariables();
    render(<Harness initial={['ssi', 'tanf']} onCommit={onCommit} />);

    const nonCash = screen.getByRole('checkbox', {
      name: /Eligibility for TANF non-cash benefit/,
    });
    expect(nonCash).not.toBeChecked();
    await user.click(nonCash);

    expect(onCommit).toHaveBeenLastCalledWith(SNAP_PROGRAMS);
  });

  test("given a saved name current law doesn't list is unticked then it is offered again after the row reopens", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const saved = ['ssi', 'tanf', 'state_program'];
    const { unmount } = render(<Harness initial={saved} original={saved} onCommit={onCommit} />);

    await user.click(screen.getByRole('checkbox', { name: /state_program$/ }));
    expect(onCommit).toHaveBeenLastCalledWith(['ssi', 'tanf']);

    // The row closes and opens again, on the value as it now stands.
    unmount();
    render(<Harness initial={['ssi', 'tanf']} original={saved} onCommit={onCommit} />);
    const restored = screen.getByRole('checkbox', { name: /state_program$/ });
    expect(restored).not.toBeChecked();
    await user.click(restored);

    expect(onCommit).toHaveBeenLastCalledWith(saved);
  });

  test('given one name is left then it cannot be unticked, since the model reads [] as none', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness initial={['tanf']} onCommit={onCommit} />);

    const tanf = screen.getByRole('checkbox', { name: /tanf$/ });
    expect(tanf).toBeDisabled();
    expect(screen.getByText(/keep at least one/i)).toBeInTheDocument();
    await user.click(tanf);

    expect(onCommit).not.toHaveBeenCalled();
  });

  test('given current law itself sets an empty list on some date then the last name can go', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <Harness
        param={categoricalEligibility({ '2009-01-01': SNAP_PROGRAMS, '2030-01-01': [] })}
        initial={['tanf']}
        onCommit={onCommit}
      />
    );

    await user.click(screen.getByRole('checkbox', { name: /tanf$/ }));

    expect(onCommit).toHaveBeenLastCalledWith([]);
  });

  test('given SNAP has only ssi and tanf left then tanf is locked so the model never gets ["ssi"] alone', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness initial={['ssi', 'tanf']} onCommit={onCommit} />);

    const tanf = screen.getByRole('checkbox', { name: /tanf$/ });
    const ssi = screen.getByRole('checkbox', { name: /ssi$/ });
    expect(tanf).toBeDisabled();
    expect(ssi).not.toBeDisabled();
    expect(screen.getByRole('group')).toHaveAttribute('aria-describedby');

    await user.click(tanf);
    expect(onCommit).not.toHaveBeenCalled();

    await user.click(ssi);
    expect(onCommit).toHaveBeenLastCalledWith(['tanf']);
  });

  test('given a saved-only name is unticked then it stays visible so it can be re-ticked', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness initial={['ssi', 'tanf', 'legacy_program']} onCommit={onCommit} />);

    const legacy = screen.getByRole('checkbox', { name: 'legacy_program' });
    expect(legacy).toBeChecked();
    await user.click(legacy);

    expect(onCommit).toHaveBeenLastCalledWith(['ssi', 'tanf']);
    expect(screen.getByRole('checkbox', { name: 'legacy_program' })).not.toBeChecked();

    await user.click(screen.getByRole('checkbox', { name: 'legacy_program' }));
    expect(onCommit).toHaveBeenLastCalledWith(['ssi', 'tanf', 'legacy_program']);
  });

  test('given a saved name the list holds twice is unticked then ticking it again restores both entries', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const saved = ['ssi', 'tanf', 'heat_pump', 'heat_pump'];
    const { unmount } = render(<Harness initial={saved} original={saved} onCommit={onCommit} />);

    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));
    expect(onCommit).toHaveBeenLastCalledWith(['ssi', 'tanf']);
    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));
    expect(onCommit).toHaveBeenLastCalledWith(saved);

    // And after the row closes unticked and opens again.
    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));
    unmount();
    render(<Harness initial={['ssi', 'tanf']} original={saved} onCommit={onCommit} />);
    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));
    expect(onCommit).toHaveBeenLastCalledWith(saved);
  });

  test("given a saved list's own names sit between others then ticking one again puts it back in place", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const saved = ['ssi', 'heat_pump', 'tanf', 'heat_pump'];
    render(<Harness initial={saved} original={saved} onCommit={onCommit} />);

    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));
    expect(onCommit).toHaveBeenLastCalledWith(['ssi', 'tanf']);
    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));

    expect(onCommit).toHaveBeenLastCalledWith(saved);
  });

  test('given another year held a name more often then ticking it again gives this year its own count', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const thisYear = ['ssi', 'tanf', 'heat_pump'];
    render(
      <Harness
        initial={['ssi', 'tanf']}
        original={thisYear}
        listNames={['ssi', 'tanf', 'heat_pump', 'heat_pump']}
        onCommit={onCommit}
      />
    );

    await user.click(screen.getByRole('checkbox', { name: 'heat_pump' }));

    expect(onCommit).toHaveBeenLastCalledWith(thisYear);
  });

  test("given a saved list in another order than current law then ticking its missing name gives current law's list", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    seedVariables();
    render(<Harness initial={['tanf', 'ssi']} original={['tanf', 'ssi']} onCommit={onCommit} />);

    await user.click(
      screen.getByRole('checkbox', { name: /Eligibility for TANF non-cash benefit/ })
    );

    expect(onCommit).toHaveBeenLastCalledWith(SNAP_PROGRAMS);
  });

  test('given names that are not variables then they read as themselves', () => {
    const counties = ['ALAMEDA_COUNTY_CA', 'ALPINE_COUNTY_CA'];
    render(
      <ValueInput
        param={
          {
            parameter: 'gov.states.ca.example.counties',
            label: 'counties',
            type: 'parameter',
            unit: 'list',
            values: { '2024-01-01': counties },
          } as ParameterMetadata
        }
        value={counties}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByRole('checkbox', { name: 'ALAMEDA_COUNTY_CA' })).toBeChecked();
    expect(screen.getByRole('group', { name: 'New value for counties' })).toBeInTheDocument();
  });
});
