import type { BlogPost } from "@/types/blog";

/**
 * The credit a funder asks for on work it paid for, by the `funder` named in
 * posts.json. The article page and the llms.txt files both print it after the
 * article.
 *
 * Nuffield: the full acknowledgement in section 3.4 of the Foundation's Guide
 * for grant-holders (July 2025), word for word. Don't edit it. The guide also
 * asks for the logo, in artwork the Foundation supplies.
 */
export const FUNDING_CREDITS = {
  nuffield: `The Nuffield Foundation is an independent charitable trust with a mission to advance social well-being. It funds and undertakes rigorous research, encourages innovation and supports the use of sound evidence to inform social and economic policy, and improve people’s lives. The Nuffield Foundation is the founder and co-funder of the Nuffield Council on Bioethics, the Ada Lovelace Institute and the Nuffield Family Justice Observatory. This project has been funded by the Nuffield Foundation, but the views expressed are those of the authors and not necessarily the Foundation. Find out more at: [nuffieldfoundation.org](https://www.nuffieldfoundation.org/).

Bluesky: [@nuffieldfoundation.org](https://bsky.app/profile/nuffieldfoundation.org)\\
LinkedIn: Nuffield Foundation`,
} as const satisfies Record<string, string>;

export type Funder = keyof typeof FUNDING_CREDITS;

/** The post's funding credit in markdown, or null for a post with no funder. */
export function fundingCredit(post: Pick<BlogPost, "funder">): string | null {
  return post.funder ? FUNDING_CREDITS[post.funder] : null;
}
