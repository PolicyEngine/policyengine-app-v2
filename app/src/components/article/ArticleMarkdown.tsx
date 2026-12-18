import type { ComponentType, CSSProperties, ReactNode } from 'react';
import type { Options } from 'react-markdown';

export type ArticleCodeBlocks = Record<string, ComponentType<{ data: string }>>;

export interface ArticleMarkdownProps {
  markdown: string;
  backgroundColor?: string;
  displayCategory?: string;
  hideFootnotes?: boolean;
  codeBlocks?: ArticleCodeBlocks;
  rehypePlugins?: Options['rehypePlugins'];
  footnotePrefix?: string;
}

export const articleTableStyles = {
  head: (_options: { mobile: boolean }): CSSProperties => ({}),
  cell: (_options: { mobile: boolean; firstColumn: boolean }): CSSProperties => ({}),
  row: (_rowIndex: number): CSSProperties => ({}),
};

export function TableScroll(_props: { children?: ReactNode }): ReactNode {
  return null;
}

export function ArticleMarkdown(_props: ArticleMarkdownProps): ReactNode {
  return null;
}

export function ArticleInlineMarkdown(_props: { markdown: string }): ReactNode {
  return null;
}
