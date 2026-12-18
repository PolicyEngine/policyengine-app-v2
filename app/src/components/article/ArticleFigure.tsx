import type { ReactNode } from 'react';

export interface ArticleFigureProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  watermark?: ReactNode;
  caption?: ReactNode;
}

export function ArticleFigure(_props: ArticleFigureProps): ReactNode {
  return null;
}
