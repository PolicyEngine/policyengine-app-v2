import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import { MapZoomControls, MAX_ZOOM, MIN_ZOOM } from '@/components/visualization/MapZoomControls';

function renderControls(zoom: number) {
  const onZoom = vi.fn();
  const onReset = vi.fn();
  render(<MapZoomControls zoom={zoom} onZoom={onZoom} onReset={onReset} />);
  return { onZoom, onReset };
}

const button = (name: string) => screen.getByRole('button', { name });

describe('MapZoomControls', () => {
  test('given its buttons pressed then the map zooms in, zooms out, and goes back to its first view', async () => {
    const user = userEvent.setup();
    const { onZoom, onReset } = renderControls(3);

    await user.click(button('Zoom in'));
    await user.click(button('Zoom out'));
    await user.click(button('Reset view'));

    expect(onZoom.mock.calls).toEqual([[4.5], [2]]);
    expect(onReset).toHaveBeenCalledOnce();
  });

  test('given a map zoomed as far as it goes then the button that would go farther is disabled', () => {
    renderControls(MAX_ZOOM);
    expect(button('Zoom in')).toBeDisabled();
    expect(button('Zoom out')).toBeEnabled();
  });

  test('given a map zoomed out as far as it goes then only zooming in is offered', () => {
    renderControls(MIN_ZOOM);
    expect(button('Zoom out')).toBeDisabled();
    expect(button('Zoom in')).toBeEnabled();
  });

  test('given an exported picture of a map then its buttons are left out', () => {
    renderControls(1);
    expect(button('Zoom in').closest('[data-export-exclude]')).not.toBeNull();
  });
});
