import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import SharePanel from '@/components/flagship/report/SharePanel';
import { shareLinks } from '@/libs/shareLinks';

const PANEL: ComponentProps<typeof SharePanel> = {
  chartTitle: 'Poverty impact: deep poverty, by gender',
  picturePath: '/us/chart-picture/report/run/poverty_impact.deep.by-gender',
  url: 'https://app.policyengine.org/us/report/link?tab=economy&chart=poverty_impact.deep.by-gender',
  title: 'Poverty impact: deep poverty, by gender: CTC to $3,600',
  summary: 'California · 2026',
};
const LINKS = shareLinks(PANEL);
/** The sites that read the picture as soon as the link is posted. */
const PICTURE_SITES: [string, string][] = [
  ['Post on X', LINKS.x],
  ['Share on Facebook', LINKS.facebook],
  ['Share on LinkedIn', LINKS.linkedin],
];

const picture = () => screen.getByRole('img', { name: PANEL.chartTitle });
const mockWriteText = vi.fn();

function expectSitesOpen() {
  PICTURE_SITES.forEach(([name, address]) => {
    const site = screen.getByRole('link', { name });
    expect(site).toHaveAttribute('href', address);
    expect(site).toHaveAttribute('target', '_blank');
    expect(site).toHaveAttribute('rel', 'noopener noreferrer');
  });
}

function expectSitesWaiting() {
  PICTURE_SITES.forEach(([name]) => {
    expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
  });
}

describe('SharePanel', () => {
  beforeEach(() => {
    mockWriteText.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: mockWriteText } });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('given the panel opens then it asks for the picture at once, and the sites that read it wait', () => {
    render(<SharePanel {...PANEL} />);

    expect(picture()).toHaveAttribute('src', PANEL.picturePath);
    expectSitesWaiting();
    expect(screen.getByRole('link', { name: 'Email' })).toHaveAttribute('href', LINKS.email);
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  });

  test('given the picture has loaded then X, Facebook and LinkedIn open in new tabs with the link filled in', () => {
    render(<SharePanel {...PANEL} />);

    fireEvent.load(picture());

    expectSitesOpen();
  });

  test('given the picture could not be drawn then the panel says so, and the sites open without it', () => {
    render(<SharePanel {...PANEL} />);

    fireEvent.error(picture());

    expect(screen.getByRole('alert')).toHaveTextContent('The picture could not be drawn');
    expect(screen.queryByRole('img', { name: PANEL.chartTitle })).not.toBeInTheDocument();
    expectSitesOpen();
  });

  test('given "Try again" then the picture is asked for again and the sites wait for it', () => {
    render(<SharePanel {...PANEL} />);
    const failedPicture = picture();
    fireEvent.error(failedPicture);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(picture()).not.toBe(failedPicture);
    expect(picture()).toHaveAttribute('src', PANEL.picturePath);
    expectSitesWaiting();
  });

  test('given "Copy link" then the link is copied and the button reads "Copied" for two seconds', async () => {
    vi.useFakeTimers();
    render(<SharePanel {...PANEL} />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    });

    expect(mockWriteText).toHaveBeenCalledWith(PANEL.url);
    act(() => vi.advanceTimersByTime(1900));
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  test('given the browser refuses to copy then the button never says "Copied"', async () => {
    mockWriteText.mockRejectedValue(new Error('refused'));
    render(<SharePanel {...PANEL} />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    });

    expect(screen.queryByRole('button', { name: 'Copied' })).not.toBeInTheDocument();
  });
});
