'use client';

/**
 * The frame of a figure in an article: its title and subtitle above, then the
 * chart or table, the watermark, and the caption in small grey type below.
 *
 * Its colours and typeface are CSS variables of the ui-kit, as its charts' are.
 * `ArticleLayout` supplies them, because app v3's stylesheet doesn't.
 */
import { useId, type ReactNode } from 'react';
import { AXIS_STYLE } from '@policyengine/ui-kit/charts';

export interface ArticleFigureProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  watermark?: ReactNode;
  caption?: ReactNode;
}

export function ArticleFigure({
  title,
  subtitle,
  children,
  watermark,
  caption,
}: ArticleFigureProps) {
  const titleId = useId();
  return (
    <figure aria-labelledby={title ? titleId : undefined} style={{ margin: '24px 0 32px' }}>
      {(title || subtitle) && (
        <div style={{ marginBottom: 12 }}>
          {title && (
            <h3
              id={titleId}
              style={{
                fontFamily: 'var(--font-sans)',
                fontSize: 16,
                fontWeight: 600,
                lineHeight: 1.4,
                color: 'var(--foreground)',
                margin: 0,
              }}
            >
              {title}
            </h3>
          )}
          {subtitle && (
            <p
              style={{
                fontFamily: 'var(--font-sans)',
                fontSize: 14,
                lineHeight: 1.5,
                color: 'var(--muted-foreground)',
                margin: '4px 0 0',
              }}
            >
              {subtitle}
            </p>
          )}
        </div>
      )}
      {children}
      {watermark}
      {caption && (
        <figcaption
          style={{
            ...AXIS_STYLE,
            color: 'var(--text-secondary)',
            marginTop: 8,
          }}
        >
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
