import { useMemo, useState } from 'react';
import { createEvent, fireEvent, screen, userEvent, waitFor, within } from '@test-utils';
import { expect, vi } from 'vitest';
import { ApiReportHouseholdStore } from '@/api/reportHouseholdStore';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useReportHouseholdList } from '@/hooks/useReportHouseholds';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import PublishReportPage from '@/pages/flagship/PublishReport.page';
import {
  AUTHOR_LABELS,
  AUTHORS,
  OWN_REPORT_ID,
  POST_ADDRESS,
  stubAuthorsApi,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';
import { renderForAuthor } from '@/tests/fixtures/pages/flagship/renderForAuthor';

/**
 * Helpers for the tests of the page where an author publishes their report:
 * the page as they open it, and what they do on it.
 */

type ApiOptions = Parameters<typeof stubAuthorsApi>[0];

/** The page on API v2 as `options` sets it up, for a signed-in author unless `session` says otherwise. */
export function openPublishPage(options: ApiOptions = {}, session?: AuthContextValue) {
  const api = stubAuthorsApi(options);
  const view = renderForAuthor(
    <PublishReportPage
      userReportId={OWN_REPORT_ID}
      authors={AUTHORS}
      takenSlugs={[POST_ADDRESS]}
    />,
    { session }
  );
  return { ...api, ...view };
}

/** The same, once its form shows. */
export async function openForm(options: ApiOptions = {}) {
  const page = openPublishPage(options);
  await screen.findByLabelText('Title');
  return page;
}

/** The report's Household tab: it reads the owner's households as it opens. */
function HouseholdTabStandIn() {
  const { account } = useV3SavedWork();
  const store = useMemo(() => new ApiReportHouseholdStore(account!, OWN_REPORT_ID), [account]);
  const { isFetchedAfterMount } = useReportHouseholdList(store, 'us', OWN_REPORT_ID);
  return isFetchedAfterMount ? <p>The households are read.</p> : null;
}

function PageAndHouseholdTab() {
  const [onTab, setOnTab] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOnTab(!onTab)}>
        {onTab ? 'Go to the publish page' : 'Go to the Household tab'}
      </button>
      {onTab ? (
        <HouseholdTabStandIn />
      ) : (
        <PublishReportPage
          userReportId={OWN_REPORT_ID}
          authors={AUTHORS}
          takenSlugs={[POST_ADDRESS]}
        />
      )}
    </>
  );
}

/** Opens the form, goes to the report's Household tab, does `onTab` there, and comes back to the form. */
export async function openFormAgainAfterHouseholdTab(options: ApiOptions, onTab: () => void) {
  const api = stubAuthorsApi(options);
  renderForAuthor(<PageAndHouseholdTab />);
  await screen.findByLabelText('Title');
  await press('Go to the Household tab');
  await screen.findByText('The households are read.');
  onTab();
  await press('Go to the publish page');
  await screen.findByLabelText('Title');
  return api;
}

export const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
export const button = (name: string) => screen.getByRole('button', { name });
export const press = (name: string) => userEvent.click(button(name));

export async function write(label: string, text: string) {
  await userEvent.clear(field(label));
  await userEvent.type(field(label), text);
}

/** Writes the summary and chooses an author: all that a named report's page still needs. */
export async function writeWhatIsNeeded() {
  await write('Summary', 'Who gains.');
  await press('Authors');
  await userEvent.click(screen.getByRole('checkbox', { name: AUTHOR_LABELS.MAX }));
}

const preview = () => within(screen.getByRole('region', { name: 'Preview' }));

/** The page's editing blocks: each block of the page, with its own controls. */
const blockList = () => preview().getByRole('list', { name: "The page's blocks" });
/** The blocks themselves, without the lists that a block's own text may have. */
const blockItems = () => Array.from(blockList().children) as HTMLElement[];

/** The names of the page's blocks, in its order. */
export const blockNames = () => blockItems().map((item) => item.getAttribute('aria-label'));

/** The list item that holds one block and its own controls. */
export const blockItem = (name: string) => {
  const item = blockItems().find((listed) => listed.getAttribute('aria-label') === name);
  if (!item) {
    throw new Error(`No block named ${name}: the page has ${blockNames().join(', ')}`);
  }
  return item;
};

/** One block, with its own controls. */
export const inBlock = (name: string) => within(blockItem(name));

/** The width a card's block has chosen. */
export const widthOf = (name: string) =>
  inBlock(name).getByRole('tab', { selected: true }).textContent;

/**
 * Writes Markdown in the editor that `addButton` opens, and confirms it. It is
 * pasted, so that its brackets are written as they are.
 */
export async function writeSection(addButton: string, editorLabel: string, markdown: string) {
  await press(addButton);
  await userEvent.click(screen.getByRole('textbox', { name: editorLabel }));
  await userEvent.paste(markdown);
  await press('Confirm');
}

/** The keys of the cards that the preview shows, in its order. */
export const previewedCards = () =>
  preview()
    .queryAllByRole('figure')
    .map((card) => card.getAttribute('aria-label'));
export const previewedCard = (cardKey: string) => preview().findByRole('figure', { name: cardKey });
export { preview };

/** The element around the grip icon in `holder`: the handle that drags it, with a pointer. */
function gripHandleIn(holder: Element | null | undefined, description: string): HTMLElement {
  const handle = holder?.querySelector('.tabler-icon-grip-vertical')?.parentElement;
  if (!handle) {
    throw new Error(`No drag handle ${description}`);
  }
  return handle;
}

/** The handle that drags a block, with a pointer. */
export const dragHandle = (name: string) => gripHandleIn(blockItem(name), `in ${name}`);

/** The gap that the button `label` names adds a section in: below a block, or above the first. */
export function gapOf(label: string) {
  const gap = button(label).closest<HTMLElement>('[data-gap]');
  if (!gap) {
    throw new Error(`No gap holds the button ${label}`);
  }
  return gap;
}

/** The button at the end of the page that opens the library of charts and tables. */
export const OPEN_LIBRARY = 'Add chart or table';

/** Opens the library with `opener`: the button at the end of the page, or a gap's or a block's. */
export async function openLibrary(opener: string = OPEN_LIBRARY) {
  // jsdom lacks what a select needs to open.
  Element.prototype.scrollIntoView ??= vi.fn();
  Element.prototype.hasPointerCapture ??= vi.fn(() => false);
  await press(opener);
  return within(await screen.findByRole('dialog', { name: OPEN_LIBRARY }));
}

/** The library, once it is open. */
export const library = () => within(screen.getByRole('dialog', { name: OPEN_LIBRARY }));

/** Chooses a kind of chart or table in the open library, and whose, where it asks. */
export async function chooseChart(kind: string, household?: string) {
  await userEvent.click(library().getByRole('button', { name: kind }));
  if (household) {
    await chooseHousehold(household);
  }
}

/** Chooses the household that the library's charts are of. */
export async function chooseHousehold(household: string) {
  await userEvent.click(await library().findByRole('combobox', { name: 'Household' }));
  await userEvent.click(await screen.findByRole('option', { name: household }));
}

/** Adds the chart that the library shows, once it is ready. */
export async function addShownChart() {
  const add = await library().findByRole('button', { name: 'Add to the page' });
  await waitFor(() => expect(add).toBeEnabled());
  await userEvent.click(add);
}

/** Adds a chart or table to the page from its library. */
export async function addChart(
  kind: string,
  { household, opener }: { household?: string; opener?: string } = {}
) {
  await openLibrary(opener);
  await chooseChart(kind, household);
  await addShownChart();
}

/** What a browser gives a drag's events: what is dragged, and how. */
export const dragData = () => ({
  dropEffect: 'none',
  effectAllowed: 'all',
  setData: vi.fn(),
  getData: vi.fn(() => ''),
  setDragImage: vi.fn(),
});

/** The marks that show where a drop puts what is dragged. */
export const dropMarks = () => Array.from(document.querySelectorAll('[data-drop-mark]'));

/**
 * Drags `dragged` onto `target`, and drops it there, as a pointer does; a
 * drop on a block goes above it with the pointer above its middle.
 */
export function dragOnto(
  dragged: HTMLElement,
  target: HTMLElement,
  pointer: { clientY?: number } = {}
) {
  const dataTransfer = dragData();
  fireEvent.dragStart(dragged, { dataTransfer });
  // The test's window has no drag event that carries the pointer's place.
  const atPointer = (event: Event) =>
    pointer.clientY === undefined
      ? event
      : Object.defineProperty(event, 'clientY', { value: pointer.clientY });
  fireEvent(target, atPointer(createEvent.dragEnter(target, { dataTransfer })));
  fireEvent(target, atPointer(createEvent.dragOver(target, { dataTransfer })));
  fireEvent(target, atPointer(createEvent.drop(target, { dataTransfer })));
  fireEvent.dragEnd(dragged, { dataTransfer });
}
