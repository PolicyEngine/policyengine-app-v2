import type { ArticleAuthor } from "@/components/article/ArticleLayout";
import authorRecords from "@/data/posts/authors.json";
import { postSlugs, REDIRECTED_RESEARCH_SLUGS } from "@/data/posts/postSlugs";
import { WEBSITE_ORIGIN } from "@/libs/flagship/publishedReportAddress";
import PublishReportLoader from "./PublishReportLoader";

/** Everyone who can be named as an author. Their email addresses stay on the server. */
const AUTHORS: ArticleAuthor[] = Object.entries(
  authorRecords as Record<
    string,
    { name: string; title?: string; headshot?: string }
  >,
).map(([id, { name, title, headshot }]) => ({
  id,
  name,
  title,
  headshot: headshot && `${WEBSITE_ORIGIN}/assets/authors/${headshot}`,
}));

/** The addresses under /research/ that the website uses for other pages. */
const TAKEN_SLUGS = [...postSlugs(), ...REDIRECTED_RESEARCH_SLUGS];

/** Where a report's author publishes it. */
export default async function PublishReportRoute({
  params,
}: {
  params: Promise<{ userReportId: string }>;
}) {
  const { userReportId } = await params;
  return (
    <PublishReportLoader
      userReportId={userReportId}
      authors={AUTHORS}
      takenSlugs={TAKEN_SLUGS}
    />
  );
}
