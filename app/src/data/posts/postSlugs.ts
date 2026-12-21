/**
 * The research posts' names in their addresses. The website also decides by
 * them which addresses under /research/ are posts, so this module imports only
 * the list of posts, by relative path: `@/` means another folder there.
 */
import posts from './posts.json';

/** A research post's name in its address, made from the name of its file. */
export function postSlug(filename: string): string {
  return filename.substring(0, filename.indexOf('.')).toLowerCase().replace(/_/g, '-');
}

/** The name of every research post. */
export function postSlugs(): string[] {
  return posts.map((post) => postSlug(post.filename));
}

/**
 * The names under /research/ that the website's own settings
 * (website/next.config.ts) redirect to other pages. No published report can
 * have one: its page would never open.
 */
export const REDIRECTED_RESEARCH_SLUGS: readonly string[] = [
  'obbba-household-explorer',
  'obbba-household-by-household',
];
