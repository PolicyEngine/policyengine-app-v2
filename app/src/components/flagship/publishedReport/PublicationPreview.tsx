import { memo, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ArticleColumn } from '@/components/article/ArticleColumn';
import type { ArticleAuthor } from '@/components/article/ArticleLayout';
import { PublishedReportCard } from '@/components/flagship/publishedReport/PublishedReportCard';
import {
  PublishedReportContent,
  type PublishedReportContentProperties,
  type PublishedReportShown,
} from '@/components/flagship/publishedReport/PublishedReportContent';

interface PublicationPreviewProps {
  shown: PublishedReportShown;
  authors: ArticleAuthor[];
  /** Draws the blocks with the author's controls; in a full preview, none. */
  drawBlocks?: PublishedReportContentProperties['drawBlocks'];
  /** The picture's address: the copy the author's picture field read. */
  imageAddress: string | null;
}

/**
 * The page as its readers will see it, drawn by the public page's own
 * component, with the author's controls around its blocks unless it is a full
 * preview. That component puts the report it draws in React Query's cache,
 * here with the page's title in place of its owner's label, so the preview has
 * a cache of its own, as the public page has: the app's keeps what it read.
 * The page takes the layout of the preview's own width (see ArticleColumn), as
 * a reader with a window that wide sees it, since the settings may take part of
 * the window beside it.
 */
function PublicationPreview({ shown, authors, drawBlocks, imageAddress }: PublicationPreviewProps) {
  const defaultOptions = useQueryClient().getDefaultOptions();
  const [previewQueryClient] = useState(() => new QueryClient({ defaultOptions }));
  return (
    <QueryClientProvider client={previewQueryClient}>
      <ArticleColumn>
        <PublishedReportContent
          shown={shown}
          authors={authors}
          Card={PublishedReportCard}
          drawBlocks={drawBlocks}
          imageAddress={imageAddress}
        />
      </ArticleColumn>
    </QueryClientProvider>
  );
}

export default memo(PublicationPreview);
