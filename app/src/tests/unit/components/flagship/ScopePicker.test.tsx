import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ScopePicker, { scopeFilter } from '@/components/flagship/ScopePicker';

const STATES = [
  { code: 'ca', label: 'California' },
  { code: 'nc', label: 'North Carolina' },
  { code: 'ky', label: 'Kentucky' },
  { code: 'ut', label: 'Utah' },
];

describe('scopeFilter', () => {
  test('given a state code then only that state matches', () => {
    expect(scopeFilter('Utah', 'ut', ['ut'])).toBe(1);
    expect(scopeFilter('Kentucky', 'ut', ['ky'])).toBe(0);
    expect(scopeFilter('All jurisdictions', 'ut')).toBe(0);
  });

  test('given the start of any word then the label matches', () => {
    expect(scopeFilter('California', 'calif', ['ca'])).toBeGreaterThan(0);
    expect(scopeFilter('North Carolina', 'car', ['nc'])).toBeGreaterThan(0);
    expect(scopeFilter('Federal only', 'fed')).toBeGreaterThan(0);
  });

  test('given a word after a slash or a bracket then the label matches', () => {
    expect(scopeFilter('Armed Forces Africa/Canada/Europe/Middle East', 'europe', ['ae'])).toBe(
      0.8
    );
    expect(scopeFilter('Armed Forces Americas (Except Canada)', 'except', ['aa'])).toBe(0.8);
  });

  test('given a search with a slash or a bracket in it then the label still matches', () => {
    expect(
      scopeFilter('Armed Forces Africa/Canada/Europe/Middle East', 'africa/canada', ['ae'])
    ).toBe(0.8);
    expect(scopeFilter('Armed Forces Americas (Except Canada)', '(except', ['aa'])).toBe(0.8);
    expect(scopeFilter('Armed Forces Americas (Except Canada)', 'canada)', ['aa'])).toBe(0.8);
    expect(scopeFilter('Armed Forces Americas (Except Canada)', 'e canada', ['aa'])).toBe(0);
  });

  test('given an empty search then everything matches', () => {
    expect(scopeFilter('Utah', '  ', ['ut'])).toBe(1);
  });
});

describe('ScopePicker', () => {
  test('given a value then the trigger names it', () => {
    render(<ScopePicker value="ut" onChange={vi.fn()} states={STATES} triggerStyle={{}} />);

    expect(screen.getByRole('button', { name: 'State scope: Utah' })).toBeInTheDocument();
  });

  test('given a long place name then on a phone it wraps within the button, in the same words', () => {
    render(
      <ScopePicker
        value="ae"
        onChange={vi.fn()}
        states={[{ code: 'ae', label: 'Armed Forces Africa/Canada/Europe/Middle East' }]}
        triggerStyle={{}}
      />
    );

    const button = screen.getByRole('button', {
      name: 'State scope: Armed Forces Africa/Canada/Europe/Middle East',
    });
    const name = screen.getByText('Armed Forces Africa/Canada/Europe/Middle East');
    expect(button).toHaveClass('tw:min-w-0');
    expect(name).toHaveClass('tw:whitespace-nowrap', 'tw:max-sm:whitespace-normal');
  });

  test('given a name joined by slashes then on a phone it can break after each slash, and no word runs past the button (visual check)', () => {
    render(
      <ScopePicker
        value="ae"
        onChange={vi.fn()}
        states={[{ code: 'ae', label: 'Armed Forces Africa/Canada/Europe/Middle East' }]}
        triggerStyle={{}}
      />
    );

    const name = screen.getByText('Armed Forces Africa/Canada/Europe/Middle East');
    expect(name.querySelectorAll('wbr')).toHaveLength(3);
    for (const breakPoint of name.querySelectorAll('wbr')) {
      expect(breakPoint.previousSibling?.textContent?.endsWith('/')).toBe(true);
    }
    expect(name).toHaveClass('tw:max-sm:wrap-break-word');
  });

  test('given the picker is opened then jurisdictions and states are listed', async () => {
    const user = userEvent.setup();
    render(<ScopePicker value="all" onChange={vi.fn()} states={STATES} triggerStyle={{}} />);

    await user.click(screen.getByRole('button', { name: /state scope/i }));

    expect(screen.getByRole('option', { name: /^all jurisdictions/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^federal only/i })).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(2 + STATES.length);
  });

  test('given scopes then they replace the jurisdictions above the states', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ScopePicker
        label="State"
        value="all"
        onChange={onChange}
        states={STATES}
        scopes={[{ code: 'all', label: 'All states' }]}
        triggerStyle={{}}
      />
    );

    await user.click(screen.getByRole('button', { name: 'State: All states' }));

    expect(screen.queryByRole('option', { name: /federal only/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(1 + STATES.length);
    await user.click(screen.getByRole('option', { name: /^all states/i }));
    expect(onChange).toHaveBeenCalledWith('all');
  });

  test('given a code is typed then enter picks that state', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ScopePicker value="all" onChange={onChange} states={STATES} triggerStyle={{}} />);

    await user.click(screen.getByRole('button', { name: /state scope/i }));
    await user.type(screen.getByRole('combobox', { name: /find a state/i }), 'ut');

    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('ut');
  });
});
