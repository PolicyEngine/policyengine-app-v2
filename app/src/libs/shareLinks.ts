/** A page to share: its address, its title, and a line about it for the sites that show one. */
export interface SharedPage {
  url: string;
  title: string;
  summary: string;
}

/** The addresses that share a page on X, Facebook and LinkedIn, and by email. */
export function shareLinks({ url, title, summary }: SharedPage) {
  return {
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    linkedin: `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(summary)}`,
    email: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`,
  };
}
