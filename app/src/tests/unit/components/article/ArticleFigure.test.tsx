import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import { ArticleFigure } from '@/components/article/ArticleFigure';

const FIGURE_TITLE = 'Change in child poverty';
const FIGURE_SUBTITLE = 'Percentage points, 2026';
const FIGURE_CAPTION = 'Source: PolicyEngine, 2026.';

describe('ArticleFigure', () => {
  test('given a title, a subtitle, a watermark and a caption then the figure has its title as its name and the caption last', () => {
    render(
      <ArticleFigure
        title={FIGURE_TITLE}
        subtitle={FIGURE_SUBTITLE}
        watermark={<span>PolicyEngine</span>}
        caption={FIGURE_CAPTION}
      >
        <span>Chart</span>
      </ArticleFigure>
    );

    const figure = screen.getByRole('figure', { name: FIGURE_TITLE });
    expect(figure).toHaveTextContent(
      [FIGURE_TITLE, FIGURE_SUBTITLE, 'Chart', 'PolicyEngine', FIGURE_CAPTION].join('')
    );
    expect(screen.getByText(FIGURE_CAPTION).tagName).toBe('FIGCAPTION');
  });

  test('given neither a title nor a caption then only the content is drawn', () => {
    const { container } = render(
      <ArticleFigure>
        <span>Chart</span>
      </ArticleFigure>
    );

    expect(screen.getByRole('figure')).toHaveTextContent(/^Chart$/);
    expect(screen.getByRole('figure')).not.toHaveAttribute('aria-labelledby');
    expect(container.querySelector('h3, figcaption')).toBeNull();
  });
});
