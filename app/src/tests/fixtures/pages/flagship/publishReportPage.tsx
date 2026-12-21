import { screen, userEvent, within } from '@test-utils';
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
