import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ParameterSearchBox from '@/components/flagship/ParameterSearchBox';
import type { ParameterSearchEntry } from '@/libs/parameterSearch';

const ENTRIES: ParameterSearchEntry[] = [
  {
    path: 'gov.irs.credits.ctc.amount',
    label: 'amount',
    breadcrumb: 'IRS → Credits → Child tax credit → Amount',
    unit: 'currency-USD',
    description: null,
    isContrib: false,
    stateCode: null,
  },
  {
    path: 'gov.irs.credits.eitc.max',
    label: 'maximum',
    breadcrumb: 'IRS → Credits → EITC → Maximum',
    unit: 'currency-USD',
    description: null,
    isContrib: false,
    stateCode: null,
  },
  {
    path: 'gov.irs.credits.eitc.phase_in_rate',
    label: 'phase-in rate',
    breadcrumb: 'IRS → Credits → EITC → Phase-in rate',
    unit: '/1',
    description: null,
    isContrib: false,
    stateCode: null,
  },
  {
    path: 'gov.states.ut.tax.income.credits.ctc.amount',
    label: 'amount',
    breadcrumb: 'Utah → Income tax → Child tax credit → Amount',
    unit: 'currency-USD',
    description: null,
    isContrib: false,
    stateCode: 'ut',
  },
  {
    path: 'gov.contrib.ctc.expansion.amount',
    label: 'expanded amount',
    breadcrumb: 'Contributed → CTC expansion → Amount',
    unit: 'currency-USD',
    description: null,
    isContrib: true,
    stateCode: null,
  },
];

// A folder with both its own leaf and a nested subfolder, for the
// in-place folder browser: crumbs up, subfolder rows down.
const REFUNDABILITY_ENTRIES: ParameterSearchEntry[] = [
  {
    path: 'gov.irs.credits.ctc.refundable.fully_refundable',
    label: 'fully refundable',
    breadcrumb: 'IRS → Credits → Child tax credit → Refundability → Fully refundable',
    unit: 'bool',
    description: null,
    isContrib: false,
    stateCode: null,
  },
  {
    path: 'gov.irs.credits.ctc.refundable.phase_in.rate',
    label: 'rate',
    breadcrumb: 'IRS → Credits → Child tax credit → Refundability → Phase-in → Rate',
    unit: '/1',
    description: null,
    isContrib: false,
    stateCode: null,
  },
  {
    path: 'gov.irs.credits.ctc.refundable.phase_in.threshold',
    label: 'threshold',
    breadcrumb: 'IRS → Credits → Child tax credit → Refundability → Phase-in → Threshold',
    unit: 'currency-USD',
    description: null,
    isContrib: false,
    stateCode: null,
  },
];

const NODE_LABELS: Record<string, string> = {
  'gov.irs': 'IRS',
  'gov.irs.credits': 'Credits',
  'gov.irs.credits.ctc': 'Child tax credit',
  'gov.irs.credits.ctc.refundable': 'Refundability',
  'gov.irs.credits.ctc.refundable.phase_in': 'Phase-in',
};

const labelForNode = (path: string) => NODE_LABELS[path] ?? null;

/** The heading a folder's results are drawn under, which opens the folder. */
const folderHeading = (breadcrumb: string) =>
  screen.queryByRole('button', { name: `Browse ${breadcrumb}` });

async function chooseScope(user: ReturnType<typeof userEvent.setup>, option: RegExp) {
  await user.click(screen.getByRole('button', { name: /state scope/i }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('ParameterSearchBox', () => {
  test('given a starting query then the box opens on it with its results', async () => {
    // Given / When
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} initialQuery="child tax" />);

    // Then
    expect(screen.getByRole('combobox', { name: /search parameters/i })).toHaveValue('child tax');
    expect(await screen.findByText('gov.irs.credits.ctc.amount')).toBeInTheDocument();
    expect(folderHeading('IRS → Credits → Child tax credit')).toBeInTheDocument();
  });

  test('given a matching query then each result shows under its folder, with its path', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'child tax');

    // Then
    expect(await screen.findByText('gov.irs.credits.ctc.amount')).toBeInTheDocument();
    expect(folderHeading('IRS → Credits → Child tax credit')).toBeInTheDocument();
    expect(folderHeading('Utah → Income tax → Child tax credit')).toBeInTheDocument();
  });

  test("given a folder's only result then it is drawn under its folder's heading, by its own name", async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'phase-in rate');

    // Then — as a folder with two or more results is drawn
    expect(await screen.findByRole('option', { name: /^Phase-in rate/ })).toBeInTheDocument();
    expect(folderHeading('IRS → Credits → EITC')).toBeInTheDocument();
    expect(screen.queryByText('IRS → Credits → EITC → Phase-in rate')).not.toBeInTheDocument();
  });

  test('given a result is clicked then onSelect fires and the query clears', async () => {
    // Given
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'child tax');

    // When
    await user.click(await screen.findByText('gov.irs.credits.ctc.amount'));

    // Then
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'gov.irs.credits.ctc.amount' }),
      expect.objectContaining({ isBreakdown: false, inFolder: false, queryLength: 9 })
    );
    expect(input).toHaveValue('');
  });

  test('given results are kept on pick then the query stays and drafted rows are marked', async () => {
    // Given
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <ParameterSearchBox
        entries={ENTRIES}
        onSelect={onSelect}
        keepResultsOnSelect
        inDraft={(path) => path === 'gov.irs.credits.eitc.max'}
      />
    );
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'eitc');

    // When
    await user.click(await screen.findByText('Phase-in rate'));

    // Then
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue('eitc');
    expect(screen.getByText('Maximum').closest('[role=option]')).toHaveTextContent(/in draft/i);
  });

  test('given keyboard navigation then enter selects the highlighted result', async () => {
    // Given
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });

    // When
    await user.type(input, 'credits');
    await user.keyboard('{ArrowDown}{Enter}');

    // Then
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  test('given a folder header then it says in words that it opens', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'eitc');

    // Then
    const header = await screen.findByRole('button', { name: 'Browse IRS → Credits → EITC' });
    expect(header).toHaveTextContent(/open folder/i);
  });

  test('given a folder header is hovered then no row stays highlighted beneath it', async () => {
    // Given — typing highlights the first row for Enter
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'eitc');
    const header = await screen.findByRole('button', { name: 'Browse IRS → Credits → EITC' });
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(1);

    // When
    await user.hover(header);

    // Then — the header alone reads as the target; the keys bring the row back
    expect(screen.queryAllByRole('option', { selected: true })).toHaveLength(0);
    await user.click(input);
    await user.keyboard('{ArrowDown}');
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(1);
  });

  test('given results sharing a folder then a folder header shows with indented leaf labels', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'eitc');

    // Then
    expect(
      await screen.findByRole('button', { name: 'Browse IRS → Credits → EITC' })
    ).toBeInTheDocument();
    expect(screen.getByText('Maximum')).toBeInTheDocument();
    expect(screen.getByText('Phase-in rate')).toBeInTheDocument();
    expect(screen.queryByText('IRS → Credits → EITC → Maximum')).not.toBeInTheDocument();
  });

  test('given a folder child is clicked then onSelect fires with that parameter', async () => {
    // Given
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={onSelect} />);
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'eitc');

    // When
    await user.click(await screen.findByText('Maximum'));

    // Then
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'gov.irs.credits.eitc.max' }),
      expect.objectContaining({ inFolder: false, queryLength: 4 })
    );
  });

  test('given default filters then contributed parameters are hidden', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // When
    await user.type(
      screen.getByRole('combobox', { name: /search parameters/i }),
      'ctc expansion amount'
    );

    // Then
    expect(folderHeading('Contributed → CTC expansion')).not.toBeInTheDocument();
  });

  test('given contributed is opted in then contributed parameters appear with a badge', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    await user.click(screen.getByRole('checkbox', { name: /include contributed/i }));

    // When
    await user.type(
      screen.getByRole('combobox', { name: /search parameters/i }),
      'ctc expansion amount'
    );

    // Then
    expect(
      await screen.findByRole('button', { name: 'Browse Contributed → CTC expansion' })
    ).toBeInTheDocument();
    expect(screen.getByText('contributed')).toBeInTheDocument();
  });

  test('given federal-only scope then state parameters are excluded', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    await chooseScope(user, /^federal only/i);

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'child tax');

    // Then
    expect(folderHeading('IRS → Credits → Child tax credit')).toBeInTheDocument();
    expect(folderHeading('Utah → Income tax → Child tax credit')).not.toBeInTheDocument();
  });

  test('given a state scope then only that state appears with its badge', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} stateLabels={{ ut: 'Utah' }} />
    );
    await chooseScope(user, /^utah/i);

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'child tax');

    // Then
    expect(folderHeading('Utah → Income tax → Child tax credit')).toBeInTheDocument();
    expect(folderHeading('IRS → Credits → Child tax credit')).not.toBeInTheDocument();
    // The badge keeps the code; only the scope picker spells the state out.
    expect(screen.getByRole('button', { name: 'State scope: Utah' })).toBeInTheDocument();
    expect(screen.getAllByText('UT').length).toBeGreaterThan(0);
  });

  test('given state labels then the scope filter names states instead of codes', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} stateLabels={{ ut: 'Utah' }} />
    );

    // When
    await user.click(screen.getByRole('button', { name: /state scope/i }));

    // Then
    expect(screen.getByRole('option', { name: /^utah/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /ut only/i })).not.toBeInTheDocument();
  });

  test('given a code with no name then the menu leaves it out', async () => {
    // Given
    const user = userEvent.setup();
    const entriesWithAnUnnamedPlace: ParameterSearchEntry[] = [
      ...ENTRIES,
      {
        path: 'gov.usda.snap.income.deductions.standard.PR',
        label: 'Puerto Rico',
        breadcrumb: 'SNAP → Standard deduction → Puerto Rico',
        unit: 'currency-USD',
        description: null,
        isContrib: false,
        stateCode: 'pr',
      },
    ];
    render(
      <ParameterSearchBox
        entries={entriesWithAnUnnamedPlace}
        onSelect={vi.fn()}
        stateLabels={{ ut: 'Utah' }}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: /state scope/i }));

    // Then
    expect(screen.getByRole('option', { name: /^utah/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /^PR/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'All jurisdictions',
      'Federal only',
      'UtahUT',
    ]);
  });

  test('given no state is named then the menu still offers federal only', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // When
    await user.click(screen.getByRole('button', { name: /state scope/i }));

    // Then
    expect(screen.getByRole('option', { name: /^federal only/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /^UT/ })).not.toBeInTheDocument();
  });

  test('given anything is typed then the page is told the search is active', async () => {
    // Given
    const user = userEvent.setup();
    const onActiveChange = vi.fn();
    render(
      <ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} onActiveChange={onActiveChange} />
    );
    const input = screen.getByRole('combobox', { name: /search parameters/i });

    // When
    await user.type(input, 'eitc');
    await user.keyboard('{Escape}');

    // Then — idle on mount, active while typed, idle again once cleared
    expect(onActiveChange.mock.calls.map(([active]) => active)).toEqual([false, true, false]);
  });

  test('given a page browser then opening a folder hands it off and keeps the query', async () => {
    // Given
    const user = userEvent.setup();
    const onOpenFolder = vi.fn();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} onOpenFolder={onOpenFolder} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'eitc');

    // When
    await user.click(await screen.findByRole('button', { name: 'Browse IRS → Credits → EITC' }));

    // Then
    expect(onOpenFolder).toHaveBeenCalledWith('gov.irs.credits.eitc');
    // Kept, so switching back to search finds the same results.
    expect(input).toHaveValue('eitc');
    expect(screen.queryByRole('button', { name: /back to matches/i })).not.toBeInTheDocument();
  });

  test('given a phone then the filters are two to a row and the page actions take a whole row', () => {
    // Given / When
    render(
      <ParameterSearchBox
        entries={ENTRIES}
        onSelect={vi.fn()}
        filterActions={<button type="button">Browse</button>}
      />
    );

    // Then — the jurisdiction and contributed filters share a row; the actions fill the next
    const actions = screen.getByRole('button', { name: 'Browse' }).parentElement!;
    expect(actions).toHaveClass('tw:max-sm:col-span-2');
    expect(actions.parentElement).toHaveClass('tw:max-sm:grid', 'tw:max-sm:grid-cols-2');
  });

  test('given a phone then "Include contributed" takes the whole row in a country with no list of states, and half of it beside one (second audit, card 5)', () => {
    // Given: no state's parameters, as in the UK
    const contributedBox = () =>
      screen.getByLabelText('Include contributed parameters').closest('label')!.parentElement;
    const { rerender } = render(
      <ParameterSearchBox
        entries={ENTRIES.filter((entry) => !entry.stateCode)}
        onSelect={vi.fn()}
      />
    );

    // Then
    expect(contributedBox()).toHaveClass('tw:max-sm:col-span-2');

    // When
    rerender(
      <ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} stateLabels={{ ut: 'Utah' }} />
    );

    // Then
    expect(contributedBox()).not.toHaveClass('tw:max-sm:col-span-2');
  });

  test('given a phone then "Include contributed" keeps to one line: little padding on its right, and an information button that is 40px tall but takes no more of the row than its icon (visual review, review round 6)', () => {
    // Given / When
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // Then: no inline padding overrides the phone's
    const box = screen
      .getByRole('checkbox', { name: /include contributed/i })
      .closest('label')!.parentElement!;
    expect(box.style.padding).toBe('');
    expect(box).toHaveClass('tw:px-md', 'tw:max-sm:pl-sm', 'tw:max-sm:pr-xs', 'tw:max-sm:gap-0.5');
    expect(within(box).getByRole('button', { name: /not current law/i })).toHaveClass(
      'tw:max-sm:min-h-10',
      'tw:max-sm:-mr-[8px]'
    );
  });

  test('given the search bar then its state picker and "Include contributed" box leave their border colour to a class, so the picker\'s hover border shows (review round 10)', () => {
    // When
    render(
      <ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} stateLabels={{ ut: 'Utah' }} />
    );

    // Then: an inline border colour would override the hover class
    const statePicker = screen.getByRole('button', { name: /^State scope: / });
    const box = screen
      .getByRole('checkbox', { name: /include contributed/i })
      .closest('label')!.parentElement!;
    expect(statePicker).toHaveClass('tw:border-border-light', 'tw:hover:border-border-medium');
    expect(box).toHaveClass('tw:border-border-light');
    for (const control of [statePicker, box]) {
      expect(control.style.borderColor).toBe('');
      // The border itself stays: 1px and solid.
      expect(control).toHaveStyle({ borderWidth: '1px', borderStyle: 'solid' });
    }
  });

  test('given the contributed filter then its meaning is available to the reader', () => {
    // Given / When
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // Then
    expect(screen.getByLabelText(/not current law/i)).toBeInTheDocument();
  });

  test('given a query with no match then no listbox renders', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // When
    await user.type(
      screen.getByRole('combobox', { name: /search parameters/i }),
      'zzzz quantum flux'
    );

    // Then
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByText(/no parameters match/i)).toHaveTextContent('zzzz quantum flux');
  });

  test('given a query with no match then clear search empties the box and returns to it', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    const search = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(search, 'zzzz quantum flux');

    // When
    await user.click(screen.getByRole('button', { name: 'Clear search' }));

    // Then
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(screen.queryByText(/no parameters match/i)).not.toBeInTheDocument();
  });

  test('given a scope with no match then other jurisdictions wait until asked for', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} stateLabels={{ ut: 'Utah' }} />
    );
    await chooseScope(user, /^federal only/i);

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'utah');

    // Then — the note says so, and the matches elsewhere are not shown yet
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent('No matches for “utah” at the federal level.');
    expect(note).toHaveTextContent('1 found in all jurisdictions');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(folderHeading('Utah → Income tax → Child tax credit')).toBeNull();

    // And the note's action makes the wider scope the filter, and shows them
    await user.click(screen.getByRole('button', { name: /search all jurisdictions/i }));
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'State scope: All jurisdictions' })
    ).toBeInTheDocument();
    expect(folderHeading('Utah → Income tax → Child tax credit')).toBeInTheDocument();
  });

  test('given only wider matches then enter widens the search instead of picking one', async () => {
    // Given
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <ParameterSearchBox entries={ENTRIES} onSelect={onSelect} stateLabels={{ ut: 'Utah' }} />
    );
    await chooseScope(user, /^federal only/i);
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'utah');

    // When
    await user.keyboard('{Enter}');

    // Then
    expect(onSelect).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'State scope: All jurisdictions' })
    ).toBeInTheDocument();
  });

  test('given a folder header is clicked then the folder contents show in place', async () => {
    // Given — search matched only one of the folder's parameters
    const user = userEvent.setup();
    const bracketed: ParameterSearchEntry[] = [
      {
        path: 'gov.irs.credits.eitc.max[0].threshold',
        label: 'threshold',
        breadcrumb: 'IRS → Credits → EITC → Maximum → Bracket 1 → Threshold',
        unit: 'currency-USD',
        description: null,
        isContrib: false,
        stateCode: null,
      },
      {
        path: 'gov.irs.credits.eitc.max[0].amount',
        label: 'amount',
        breadcrumb: 'IRS → Credits → EITC → Maximum → Bracket 1 → Amount',
        unit: 'currency-USD',
        description: null,
        isContrib: false,
        stateCode: null,
      },
      {
        path: 'gov.irs.credits.eitc.max[1].threshold',
        label: 'threshold',
        breadcrumb: 'IRS → Credits → EITC → Maximum → Bracket 2 → Threshold',
        unit: 'currency-USD',
        description: null,
        isContrib: false,
        stateCode: null,
      },
    ];
    render(<ParameterSearchBox entries={bracketed} onSelect={vi.fn()} />);
    // 'bracket' matches both Bracket 1 rows, so they cluster under a
    // folder header; Bracket 2's lone row stays standalone.
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'bracket');

    // When — the bracket index is not a folder of its own, so the header
    // resolves to the real parent and lists every descendant
    await user.click(screen.getAllByRole('button', { name: /^browse/i })[0]);

    // Then — the sibling the query missed is now on screen
    expect(screen.getByText('3 parameters')).toBeInTheDocument();
    expect(screen.getByText('Bracket 1 → Amount')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /back to matches/i })).toBeInTheDocument();
  });

  test('given folder contents then selecting one adds it and closes the list', async () => {
    const user = userEvent.setup();
    const onSelectEntry = vi.fn();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={onSelectEntry} />);
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'eitc');
    await user.click(screen.getAllByRole('button', { name: /^browse/i })[0]);

    await user.click(screen.getByText('Phase-in rate'));

    expect(onSelectEntry).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'gov.irs.credits.eitc.phase_in_rate' }),
      expect.objectContaining({ inFolder: true })
    );
  });

  test('given back to matches then the search results return', async () => {
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'eitc');
    await user.click(screen.getAllByRole('button', { name: /^browse/i })[0]);

    await user.click(screen.getByRole('button', { name: /back to matches/i }));

    expect(screen.getByRole('button', { name: 'Browse IRS → Credits → EITC' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /back to matches/i })).not.toBeInTheDocument();
  });

  test('given a breadcrumb crumb is clicked then the parent folder opens with subfolder rows', async () => {
    // Given — browsing the Phase-in folder, reached from search
    const user = userEvent.setup();
    render(
      <ParameterSearchBox
        entries={REFUNDABILITY_ENTRIES}
        onSelect={vi.fn()}
        labelFor={labelForNode}
      />
    );
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'phase-in');
    await user.click(screen.getAllByRole('button', { name: /^browse/i })[0]);
    expect(screen.getByText('2 parameters')).toBeInTheDocument();

    // When — stepping up one level via the breadcrumb
    await user.click(screen.getByRole('button', { name: 'Refundability' }));

    // Then — the parent's own leaf shows, and Phase-in folds into a
    // subfolder row instead of flattened arrow-prefixed rows
    expect(screen.getByText('3 parameters')).toBeInTheDocument();
    expect(screen.getByText('Fully refundable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open phase-in/i })).toBeInTheDocument();
    expect(screen.queryByText('Phase-in → Rate')).not.toBeInTheDocument();
  });

  test('given a subfolder row is clicked then the dropdown descends into it', async () => {
    // Given — browsing the Refundability folder
    const user = userEvent.setup();
    render(
      <ParameterSearchBox
        entries={REFUNDABILITY_ENTRIES}
        onSelect={vi.fn()}
        labelFor={labelForNode}
      />
    );
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'phase-in');
    await user.click(screen.getAllByRole('button', { name: /^browse/i })[0]);
    await user.click(screen.getByRole('button', { name: 'Refundability' }));

    // When
    await user.click(screen.getByRole('button', { name: /open phase-in/i }));

    // Then
    expect(screen.getByText('2 parameters')).toBeInTheDocument();
    expect(screen.getByText('Rate')).toBeInTheDocument();
    expect(screen.getByText('Threshold')).toBeInTheDocument();
  });

  test('given escape inside a folder then it steps back to matches, not to empty', async () => {
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'eitc');
    await user.click(screen.getAllByRole('button', { name: /^browse/i })[0]);

    await user.type(input, '{Escape}');

    expect(input).toHaveValue('eitc');
    expect(screen.queryByRole('button', { name: /back to matches/i })).not.toBeInTheDocument();
  });

  test('given a filter narrows the list under a stale highlight then enter still selects', async () => {
    // Given — highlight sits deep in a four-result list
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'credits');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');

    // When — the list shrinks under it, then Enter
    await chooseScope(user, /^federal only/i);
    await user.click(input);
    await user.keyboard('{Enter}');

    // Then — a real entry, never undefined
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0]).toEqual(
      expect.objectContaining({ path: expect.any(String) })
    );
  });

  test('given members of sibling schedules then each schedule is its own group, by bracket', async () => {
    // Given — rows whose unlabeled schedules (base, actc) fold out of the
    // breadcrumb, so their breadcrumbs read alike
    const user = userEvent.setup();
    const row = (path: string, bracket: number): ParameterSearchEntry => ({
      path,
      label: 'threshold',
      breadcrumb: `IRS → Credits → Child tax credit → Amount → Bracket ${bracket} → Threshold`,
      unit: 'currency-USD',
      description: null,
      isContrib: false,
      stateCode: null,
    });
    render(
      <ParameterSearchBox
        entries={[
          row('gov.irs.credits.ctc.amount.base[1].threshold', 2),
          row('gov.irs.credits.ctc.amount.actc[0].threshold', 1),
          row('gov.irs.credits.ctc.amount.base[0].threshold', 1),
        ]}
        onSelect={vi.fn()}
      />
    );

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'threshold');

    // Then — base's brackets sit together under its own header, in order;
    // actc's row is not mixed into it
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).getByText('Base')).toBeInTheDocument();
    const options = within(listbox)
      .getAllByRole('option')
      .map((option) => option.textContent ?? '');
    expect(options[0]).toContain('Bracket 1 · Threshold');
    expect(options[0]).toContain('base[0]');
    expect(options[1]).toContain('Bracket 2 · Threshold');
    expect(options[1]).toContain('base[1]');
    expect(options[2]).toContain('actc[0]');
  });

  test('given the combobox then it says that typing filters a list', () => {
    // Given / When
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // Then
    expect(screen.getByRole('combobox', { name: /search parameters/i })).toHaveAttribute(
      'aria-autocomplete',
      'list'
    );
  });

  test('given arrow keys in the results then the input points screen readers at the highlighted option', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'credits');

    // When
    await user.keyboard('{ArrowDown}');

    // Then — focus stays in the input; the active option is the highlighted one
    const [highlighted] = screen.getAllByRole('option', { selected: true });
    expect(input).toHaveFocus();
    expect(highlighted.id).not.toBe('');
    expect(input).toHaveAttribute('aria-activedescendant', highlighted.id);
    expect(screen.getAllByRole('option')[1]).toBe(highlighted);
  });

  test('given every option then each has its own id', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);

    // When
    await user.type(screen.getByRole('combobox', { name: /search parameters/i }), 'credits');

    // Then
    const ids = screen.getAllByRole('option').map((option) => option.id);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('given a folder header is hovered then the input points at no option', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'eitc');
    const header = await screen.findByRole('button', { name: 'Browse IRS → Credits → EITC' });

    // When
    await user.hover(header);

    // Then
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  test('given no results then the input points at no option', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });

    // When
    await user.type(input, 'zzzz quantum flux');

    // Then
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  test('given a folder open in place then the arrow keys move the active option through it', async () => {
    // Given
    const user = userEvent.setup();
    render(<ParameterSearchBox entries={ENTRIES} onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: /search parameters/i });
    await user.type(input, 'eitc');
    await user.click(screen.getAllByRole('button', { name: /^browse/i })[0]);
    await user.click(input);

    // When
    await user.keyboard('{ArrowDown}');

    // Then
    const [highlighted] = screen.getAllByRole('option', { selected: true });
    expect(highlighted).toHaveTextContent('Phase-in rate');
    expect(input).toHaveAttribute('aria-activedescendant', highlighted.id);
  });
});
