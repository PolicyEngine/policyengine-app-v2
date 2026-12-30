import { useRef, useState, type DragEvent } from 'react';
import { withBlockPlacedBelow, type ArrangedBlock } from '@/libs/flagship/publicationContent';

/**
 * Dragging the page's blocks onto the gaps between them, with a pointer. Gap n
 * is below the nth block, and gap 0 above the first; a block's frame takes a
 * drop for the gap nearer the pointer.
 */
export function useBlockDragging(
  /** The blocks that the preview draws, in the page's order. */
  arranged: ArrangedBlock[],
  onChange: (change: (blocks: ArrangedBlock[]) => ArrangedBlock[]) => void
) {
  // The key of the block being dragged, kept out of React's state: a browser
  // can end a drag at once when the page is drawn again as it starts.
  const dragged = useRef<string | null>(null);
  // The gap that a drop would put it in: 0 above the first block, n below the nth.
  const [dropGap, setDropGap] = useState<number | null>(null);
  // How many of the page's elements the drag is in: each it enters adds one,
  // each it leaves takes one, as Safari names no element that a drag goes to.
  const dragDepth = useRef(0);
  const startDrag = (event: DragEvent<HTMLElement>, key: string, image: Element | null) => {
    dragged.current = key;
    // A drag from elsewhere, which a field took, may have left the count above 0.
    dragDepth.current = 0;
    event.dataTransfer.effectAllowed = 'move';
    // Firefox starts a drag only with something in it.
    event.dataTransfer.setData('text/plain', '');
    if (image) {
      event.dataTransfer.setDragImage(image, 16, 16);
    }
  };
  const endDrag = () => {
    dragged.current = null;
    dragDepth.current = 0;
    setDropGap(null);
  };
  /** Whether a drop in the gap changes the page: a block's own gaps leave it where it is. */
  const dropChangesPage = (gap: number) => {
    if (!dragged.current) {
      return false;
    }
    const position = arranged.findIndex(({ key }) => key === dragged.current);
    return position < 0 || (gap !== position && gap !== position + 1);
  };
  /** Shows where a drop in the gap puts what is dragged, and lets it be dropped there. */
  const dragOverGap = (event: DragEvent<HTMLElement>, gap: number) => {
    if (!dropChangesPage(gap)) {
      setDropGap(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropGap(gap);
  };
  const dropInGap = (event: DragEvent<HTMLElement>, gap: number) => {
    const key = dragged.current;
    const changesPage = dropChangesPage(gap);
    endDrag();
    if (!key || !changesPage) {
      return;
    }
    event.preventDefault();
    const belowKey = gap === 0 ? null : arranged[gap - 1].key;
    onChange((blocks) => withBlockPlacedBelow(blocks, key, belowKey));
  };
  /** Over a block, the gap nearer the pointer: above its middle, the gap above it. */
  const gapNearPointer = (event: DragEvent<HTMLElement>, position: number) => {
    const box = event.currentTarget.getBoundingClientRect();
    return event.clientY < box.top + box.height / 2 ? position : position + 1;
  };

  /** The handlers of the element that holds the page's blocks. */
  const pageHandlers = {
    onDragEnter: () => {
      dragDepth.current += 1;
    },
    onDragLeave: () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      // Out of the page, a drop puts nothing anywhere.
      if (dragDepth.current === 0) {
        setDropGap(null);
      }
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      // Over what takes no drop, such as the button below the blocks, no mark shows.
      if (!event.defaultPrevented) {
        setDropGap(null);
      }
    },
  };

  return { dropGap, startDrag, endDrag, dragOverGap, dropInGap, gapNearPointer, pageHandlers };
}
