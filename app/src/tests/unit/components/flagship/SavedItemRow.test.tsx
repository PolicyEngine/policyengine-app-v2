import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import SavedItemRow, { SavedItemList } from '@/components/flagship/SavedItemRow';

const ITEM_NAME = 'Our family';
const ITEM_DESCRIPTION = 'Married · 2 children';
const CONFIRM_LABEL = 'Delete household';

function renderRow(props: Partial<React.ComponentProps<typeof SavedItemRow>> = {}) {
  const onRename = vi.fn();
  const onDelete = vi.fn();
  render(
    <SavedItemList>
      <SavedItemRow
        name={ITEM_NAME}
        description={ITEM_DESCRIPTION}
        deleteLabel={CONFIRM_LABEL}
        onRename={onRename}
        onDelete={onDelete}
        {...props}
      />
    </SavedItemList>
  );
  return { onRename, onDelete, row: screen.getByRole('listitem', { name: ITEM_NAME }) };
}

describe('SavedItemRow', () => {
  test('given a saved item then its row shows its name and description, with Rename and Delete', () => {
    const { row } = renderRow();

    expect(row).toHaveTextContent(ITEM_NAME);
    expect(row).toHaveTextContent(ITEM_DESCRIPTION);
    expect(within(row).getByRole('button', { name: 'Rename' })).toBeEnabled();
    expect(within(row).getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  test('given a row that opens then pressing its name opens the item', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const { row } = renderRow({ onOpen });

    await user.click(within(row).getByRole('button', { name: new RegExp(`^${ITEM_NAME}`) }));

    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  test('given a row that does not open then its name is not a button', () => {
    const { row } = renderRow();

    expect(
      within(row).queryByRole('button', { name: new RegExp(`^${ITEM_NAME}`) })
    ).not.toBeInTheDocument();
  });

  test('given Rename then the item is renamed through its caller', async () => {
    const user = userEvent.setup();
    const { row, onRename } = renderRow();

    await user.click(within(row).getByRole('button', { name: 'Rename' }));

    expect(onRename).toHaveBeenCalledTimes(1);
  });

  test('given Delete then the question names the item and says nothing more, and a confirmed delete is done', async () => {
    const user = userEvent.setup();
    const { row, onDelete } = renderRow();

    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    const question = await screen.findByRole('alertdialog', { name: `Delete “${ITEM_NAME}”?` });
    expect(question).toHaveAccessibleDescription(`Delete “${ITEM_NAME}”?`);
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(within(question).getByRole('button', { name: CONFIRM_LABEL }));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  test('given a delete under way then Rename and Delete cannot be pressed', () => {
    const { row } = renderRow({ busy: true });

    expect(within(row).getByRole('button', { name: 'Rename' })).toBeDisabled();
    expect(within(row).getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  test('given a failed delete then the list says which item and why', () => {
    render(
      <SavedItemList deleteFailure={{ name: ITEM_NAME, reason: 'Service unavailable' }}>
        <SavedItemRow
          name={ITEM_NAME}
          description={ITEM_DESCRIPTION}
          deleteLabel={CONFIRM_LABEL}
          onRename={vi.fn()}
          onDelete={vi.fn()}
        />
      </SavedItemList>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      `“${ITEM_NAME}” could not be deleted. Service unavailable`
    );
  });
});
