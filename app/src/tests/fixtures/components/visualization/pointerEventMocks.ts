import { vi } from 'vitest';

/**
 * jsdom has no PointerEvent, so an event fired as one would carry neither its
 * place nor its pointer: this one has both. The caller ends it with
 * `vi.unstubAllGlobals`.
 */
export function stubPointerEvents() {
  vi.stubGlobal(
    'PointerEvent',
    class extends MouseEvent {
      readonly pointerId: number;
      readonly pointerType: string;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
        this.pointerType = init.pointerType ?? '';
      }
    }
  );
}
