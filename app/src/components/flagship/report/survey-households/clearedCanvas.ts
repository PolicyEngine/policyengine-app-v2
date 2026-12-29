import type { ElementSize } from '@/components/flagship/report/survey-households/useElementSize';

/**
 * A chart's canvas ready to draw on in the page's pixels: as sharp as the
 * screen, with nothing on it. Null where the browser draws no canvas.
 */
export function clearedCanvas(
  canvas: HTMLCanvasElement,
  { width, height }: ElementSize
): CanvasRenderingContext2D | null {
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  const pixelRatio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);
  // Setting either gives the canvas new memory, even to the same size.
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);
  return context;
}
