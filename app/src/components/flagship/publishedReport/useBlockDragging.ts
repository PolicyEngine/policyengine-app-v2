import { useRef, useState, type DragEvent } from 'react';
import type { OutputCard } from '@/libs/flagship/outputCards';
import {
  blockOfCard,
  cardBlockFor,
  withBlockBelow,
  withBlockPlacedBelow,
  type ArrangedBlock,
} from '@/libs/flagship/publicationContent';

/** What is being dragged: a block of the page, or a chart left out of it. */
export type Dragged = { kind: 'block'; key: string } | { kind: 'card'; card: OutputCard };

/**
 * Dragging the page's blocks, and the charts left out of it, onto the gaps
 * between the blocks, with a pointer. Gap n is below the nth block, and gap 0
 * above the first; a block's frame takes a drop for the gap nearer the pointer.
 */
export function useBlockDragging(
  /** The blocks that the preview draws, in the page's order. */
  arranged: ArrangedBlock[],
  onChange: (change: (blocks: ArrangedBlock[]) => ArrangedBlock[]) => void
) {
  // What is being dragged, kept out of React's state: a browser can end a drag
  // at once when the page is drawn again as it starts.
  const dragged = useRef<Dragged | null>(null);
  // The gap that a drop would put it in: 0 above the first block, n below the nth.
  const [dropGap, setDropGap] = useState<number | null>(null);
  // How many of the page's elements the drag is in: each it enters adds one,
  // each it leaves takes one, as Safari names no element that a drag goes to.
  const dragDepth = useRef(0);
  const startDrag = (event: DragEvent<HTMLElement>, item: Dragged, image: Element | null) => {
    dragged.current = item;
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
    const item = dragged.current;
    if (!item) {
      return false;
    }
    const position = item.kind === 'block' ? arranged.findIndex(({ key }) => key === item.key) : -1;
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
    const item = dragged.current;
    const changesPage = dropChangesPage(gap);
    endDrag();
    if (!item || !changesPage) {
      return;
    }
    event.preventDefault();
    const belowKey = gap === 0 ? null : arranged[gap - 1].key;
    if (item.kind === 'block') {
      onChange((blocks) => withBlockPlacedBelow(blocks, item.key, belowKey));
    } else {
      onChange((blocks) =>
        // Once on the page, or once its place is gone, it isn't added.
        blockOfCard(blocks, item.card) ||
        (belowKey !== null && !blocks.some(({ key }) => key === belowKey))
          ? blocks
          : withBlockBelow(blocks, belowKey, cardBlockFor(item.card))
      );
    }
  };
  /** Over a block, the gap nearer the pointer: above its middle, the gap above it. */
  const gapNearPointer = (event: DragEvent<HTMLElement>, position: number) => {
    const box = event.currentTarget.getBoundingClientRect();
    return event.clientY < box.top + box.height / 2 ? position : position + 1;
  };

  /** The handlers of the element that holds the page's blocks and the charts left out. */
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
      // Over what takes no drop, such as the charts left out, no mark shows.
      if (!event.defaultPrevented) {
        setDropGap(null);
      }
    },
  };

  return { dropGap, startDrag, endDrag, dragOverGap, dropInGap, gapNearPointer, pageHandlers };
}
