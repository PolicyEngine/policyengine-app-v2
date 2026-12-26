import type { ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { ArticleLayout as ArticleLayoutComponent } from '@/components/article/ArticleLayout';
import type { PublishedReportCardProperties } from '@/components/flagship/publishedReport/PublishedReportCard';
import { PublishedReportContent } from '@/components/flagship/publishedReport/PublishedReportContent';
import {
  PUBLISHED_REPORT_AUTHORS,
  PUBLISHED_REPORT_TITLE,
  publishedReportItem,
  type PublishedReportItem,
} from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

type ArticleLayoutProps = ComponentProps<typeof ArticleLayoutComponent>;

/** What the page last gave the research post's layout. */
const layoutCalls = vi.hoisted(() => ({ latest: null as ArticleLayoutProps | null }));

vi.mock('@/components/article/ArticleLayout', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/components/article/ArticleLayout')>();
  return {
    ...original,
    ArticleLayout: (props: ArticleLayoutProps) => {
      layoutCalls.latest = props;
      return <original.ArticleLayout {...props} />;
    },
  };
});

/** Stands for a card: the picture's settings don't reach the cards. */
function CardStandIn({ cardKey }: PublishedReportCardProperties) {
  return <div role="figure" aria-label={cardKey} />;
}

function renderPage(overrides: Partial<PublishedReportItem>) {
  render(
    <QueryClientProvider client={testQueryClient()}>
      <PublishedReportContent
        shown={publishedReportItem(overrides)}
        authors={PUBLISHED_REPORT_AUTHORS}
        Card={CardStandIn}
      />
    </QueryClientProvider>
  );
}

describe("PublishedReportContent's picture credit and setting", () => {
  beforeEach(() => {
    layoutCalls.latest = null;
  });

  test('given a credit and the picture shown only on the research card then the layout gets the credit and the compact heading of a post that hides its picture', () => {
    renderPage({ image_credit: 'Photo by the Library of Congress', hide_header_image: true });

    expect(screen.getByRole('heading', { level: 1, name: PUBLISHED_REPORT_TITLE })).toBeVisible();
    expect(layoutCalls.latest).toMatchObject({
      imageCredit: 'Photo by the Library of Congress',
      compactHeading: true,
    });
  });

  test('given no credit and the picture shown on the page then the layout gets no credit and the full heading', () => {
    renderPage({ image_credit: null, hide_header_image: false });

    expect(layoutCalls.latest?.imageCredit).toBeUndefined();
    expect(layoutCalls.latest?.compactHeading).toBe(false);
  });
});
