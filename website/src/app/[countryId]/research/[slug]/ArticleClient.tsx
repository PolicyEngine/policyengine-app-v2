"use client";

/**
 * ArticleClient — client component for rendering a blog article.
 *
 * Receives post metadata and raw content from the server component, and draws
 * them in app/src/components/article/ArticleLayout.tsx, which app v3 shares.
 */

import { useMemo } from "react";
import Link from "next/link";
import type { AuthorsCollection, BlogPost, Notebook } from "@/types/blog";
import { readingTimeLabel } from "@/components/blog/chartReadingText";
import { MarkdownFormatter } from "@/components/blog/MarkdownFormatter";
import { NotebookRenderer } from "@/components/blog/NotebookRenderer";
import OptimisedImage from "@/components/ui/OptimisedImage";
import {
  getLocationTags,
  getTopicTags,
  locationLabels,
  topicLabels,
} from "@/data/posts/postTransformers";
import { getAuthorName } from "@/lib/authors";
import { extractMarkdownFromNotebook } from "@/lib/notebookUtils";
import { formatPostDate } from "@/lib/postDate";
import authorsData from "@/data/posts/authors.json";
import {
  type ArticleAuthor,
  ArticleLayout,
  type ArticleTagLink,
} from "../../../../../../app/src/components/article/ArticleLayout";
import { useDisplayCategory } from "../../../../../../app/src/components/article/useDisplayCategory";

const authors = authorsData as AuthorsCollection;

interface ArticleClientProps {
  post: BlogPost;
  content: string;
  isNotebook: boolean;
  countryId: string;
}

export default function ArticleClient({
  post,
  content,
  isNotebook,
  countryId,
}: ArticleClientProps) {
  const displayCategory = useDisplayCategory();

  const { markdown, notebook } = useMemo(() => {
    if (isNotebook) {
      try {
        const nb: Notebook = JSON.parse(content);
        return { markdown: extractMarkdownFromNotebook(nb), notebook: nb };
      } catch (err) {
        console.error("Failed to parse notebook JSON:", err);
        return { markdown: "", notebook: null };
      }
    }
    return { markdown: content, notebook: null };
  }, [content, isNotebook]);

  return (
    <ArticleLayout
      title={post.title}
      description={post.description}
      date={formatPostDate(post.date, "long")}
      readingTime={readingTimeLabel(markdown)}
      authors={post.authors.map(articleAuthor)}
      tagLinks={postTagLinks(post, countryId)}
      contentsMarkdown={markdown}
      image={post.hideHeaderImage ? undefined : postImageUrl(post)}
      imageCredit={post.imageCredit}
      compactHeading={post.hideHeaderImage}
      countryId={countryId}
      Link={Link}
      OptimisedImage={OptimisedImage}
    >
      {notebook ? (
        <NotebookRenderer
          notebook={notebook}
          displayCategory={displayCategory}
        />
      ) : (
        <MarkdownFormatter markdown={markdown} />
      )}
    </ArticleLayout>
  );
}

function postImageUrl(post: BlogPost): string | undefined {
  if (!post.image) return undefined;
  return post.image.startsWith("http")
    ? post.image
    : `/assets/posts/${post.image}`;
}

/** An author with no authors.json record has a name only. */
function articleAuthor(authorId: string): ArticleAuthor {
  const author = authors[authorId];
  return {
    id: authorId,
    name: getAuthorName(authorId),
    title: author?.title,
    headshot: author?.headshot && `/assets/authors/${author.headshot}`,
  };
}

/** The research page's list for each of the post's places and topics that has a label. */
function postTagLinks(post: BlogPost, countryId: string): ArticleTagLink[] {
  const locationTags = getLocationTags();
  const topicTags = getTopicTags();

  return post.tags.flatMap((tag) => {
    const isLocation = locationTags.includes(tag);
    if (!isLocation && !topicTags.includes(tag)) return [];
    const label = isLocation ? locationLabels[tag] : topicLabels[tag];
    if (!label) return [];
    return [
      {
        label,
        href: `/${countryId}/research?${isLocation ? "locations" : "topics"}=${tag}`,
      },
    ];
  });
}
