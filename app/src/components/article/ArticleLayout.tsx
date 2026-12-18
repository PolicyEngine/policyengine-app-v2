import type { AnchorHTMLAttributes, ComponentType, ImgHTMLAttributes, ReactNode } from 'react';

export interface ArticleAuthor {
  id: string;
  name: string;
  title?: string;
  headshot?: string;
}

export interface ArticleTagLink {
  label: string;
  href: string;
}

export type ArticleLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export type ArticleImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'width'> & {
  src: string;
  width: number;
};

export interface ArticleLayoutProps {
  title: string;
  description: string;
  date: string;
  readingTime: string;
  authors: ArticleAuthor[];
  tagLinks: ArticleTagLink[];
  contentsMarkdown: string;
  image?: string;
  imageCredit?: string;
  compactHeading?: boolean;
  countryId: string;
  children: ReactNode;
  Link?: ComponentType<ArticleLinkProps>;
  OptimisedImage?: ComponentType<ArticleImageProps>;
}

export function ArticleLayout(_props: ArticleLayoutProps): ReactNode {
  return null;
}
