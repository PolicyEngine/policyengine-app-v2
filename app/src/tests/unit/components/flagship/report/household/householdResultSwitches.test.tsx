import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test } from 'vitest';
import {
  HouseholdResultSwitchesProvider,
  useHouseholdResultSwitch,
  type HouseholdResultSwitches,
} from '@/components/flagship/report/household/householdResultSwitches';

const VIEWS: HouseholdResultSwitches['view'][] = [
  'summary',
  'earnings-variation',
  'marginal-tax-rates',
];

/** A result's switches: buttons that open each output, set the open one, and what each is at. */
function Switches() {
  const [view, setView] = useHouseholdResultSwitch('view', 'summary');
  const [earningsChart, setEarningsChart] = useHouseholdResultSwitch('earningsChart', 'both');
  const [picked, setPicked] = useHouseholdResultSwitch('earningsVariable', null);
  const [taxRatesChart, setTaxRatesChart] = useHouseholdResultSwitch('taxRatesChart', 'both');
  return (
    <>
      {VIEWS.map((name) => (
        <button key={name} type="button" onClick={() => setView(name)}>
          {name}
        </button>
      ))}
      <button type="button" onClick={() => setEarningsChart('relative')}>
        Relative
      </button>
      <button type="button" onClick={() => setPicked({ variable: 'income_tax', at: 1 })}>
        Income tax
      </button>
      <button type="button" onClick={() => setTaxRatesChart('difference')}>
        Difference
      </button>
      <output>{[view, earningsChart, picked?.variable ?? 'none', taxRatesChart].join(' ')}</output>
    </>
  );
}

describe("a household result's switches", () => {
  test('given the reader opens another output then the one they leave goes back to how it starts', async () => {
    const user = userEvent.setup();
    const press = (name: string) => user.click(screen.getByRole('button', { name }));
    const shown = () => screen.getByRole('status').textContent;
    render(
      <HouseholdResultSwitchesProvider usualView="summary">
        <Switches />
      </HouseholdResultSwitchesProvider>
    );

    await press('earnings-variation');
    await press('Relative');
    await press('Income tax');
    // Pressing the tab of the open output leaves it as it is.
    await press('earnings-variation');
    expect(shown()).toBe('earnings-variation relative income_tax both');

    // The two outputs across earnings share the picked variable's calculation.
    await press('marginal-tax-rates');
    await press('Difference');
    expect(shown()).toBe('marginal-tax-rates both income_tax difference');

    await press('summary');
    await press('earnings-variation');
    expect(shown()).toBe('earnings-variation both none both');
  });
});
