import { useEffect, useRef, useState } from 'react';

export interface ElementSize {
  width: number;
  height: number;
}

/** An element's size in pixels, kept as it changes; null until the browser has laid it out. */
export function useElementSize() {
  const element = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ElementSize | null>(null);
  useEffect(() => {
    if (!element.current) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // A tab that is hidden gives its content no size: the last one stands until it shows again.
      if (width > 0 && height > 0) {
        setSize((last) =>
          last?.width === width && last.height === height ? last : { width, height }
        );
      }
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, []);
  return { element, size };
}
