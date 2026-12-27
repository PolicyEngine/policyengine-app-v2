'use client';

/**
 * The page of an article: a research post, or a published report.
 *
 * The grey heading has the title, date, authors, reading time and share links.
 * Below it are "Contents", the text and "More on": three columns on a desktop,
 * two on a tablet and one on a phone. The authors are at the end of the text.
 *
 * Its styles are inline, because the website's Tailwind build doesn't read this
 * folder for class names.
 */
import {
  Fragment,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type ComponentType,
  type CSSProperties,
  type ImgHTMLAttributes,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { colors, spacing, typography } from '../../designTokens';
import { articleFigureVariables, blogSpacing } from './articleStyles';
import { useDisplayCategory, type DisplayCategory } from './useDisplayCategory';

export interface ArticleAuthor {
  id: string;
  name: string;
  /** Their role. An author without one is named in the byline only, not at the end. */
  title?: string;
  /** The address of their picture. */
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

type LinkComponent = ComponentType<ArticleLinkProps>;
type ImageComponent = ComponentType<ArticleImageProps>;

export interface ArticleLayoutProps {
  title: string;
  description: string;
  /** As it shows, such as "June 16, 2026". */
  date: string;
  /** As it shows, such as "4 min read": see `readingTimeForWords`. */
  readingTime: string;
  authors: ArticleAuthor[];
  /** The links under "More on", which is left out when there are none. */
  tagLinks: ArticleTagLink[];
  /** The Markdown whose headings "Contents" lists. */
  contentsMarkdown: string;
  /** The address of the picture in the heading. */
  image?: string;
  imageCredit?: string;
  /** Less space above and below the heading, for a post that hides its picture. */
  compactHeading?: boolean;
  /** A note under the description, such as that the page is an older version. */
  notice?: ReactNode;
  countryId: string;
  children: ReactNode;
  /** Draws the links to an author's research and to a tag's. An ordinary link when not given. */
  Link?: LinkComponent;
  /** Draws the pictures. An ordinary picture when not given. */
  OptimisedImage?: ImageComponent;
}

/** How far below the window's top a heading chosen in "Contents" stops, to clear the site header. */
const SCROLL_OFFSET_PX = 72;

/** Type sizes, with the line heights of Tailwind's text classes. */
const textStyles = {
  xs: { fontSize: typography.fontSize.xs, lineHeight: 1 / 0.75 },
  sm: { fontSize: typography.fontSize.sm, lineHeight: 1.25 / 0.875 },
  md: { fontSize: typography.fontSize.base, lineHeight: 1.5 },
  lg: { fontSize: typography.fontSize.lg, lineHeight: 1.75 / 1.125 },
} satisfies Record<string, CSSProperties>;

/** Small capitals: the byline, the date, and the names of the page's parts. */
function labelStyle(size: keyof typeof textStyles, letterSpacing: string): CSSProperties {
  return {
    ...textStyles[size],
    fontWeight: typography.fontWeight.semibold,
    textTransform: 'uppercase',
    letterSpacing,
  };
}

const containerStyle: CSSProperties = {
  width: '100%',
  maxWidth: '88rem',
  marginLeft: 'auto',
  marginRight: 'auto',
  paddingLeft: spacing.lg,
  paddingRight: spacing.lg,
};

function PlainLink({ children, ...linkProperties }: ArticleLinkProps) {
  return <a {...linkProperties}>{children}</a>;
}

function PlainImage({ alt, ...imageProperties }: ArticleImageProps) {
  return <img loading="lazy" alt={alt} {...imageProperties} />;
}

function hideBrokenImage(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.style.display = 'none';
}

export function ArticleLayout({
  title,
  description,
  date,
  readingTime,
  authors,
  tagLinks,
  contentsMarkdown,
  image,
  imageCredit,
  compactHeading = false,
  notice,
  countryId,
  children,
  Link = PlainLink,
  OptimisedImage = PlainImage,
}: ArticleLayoutProps) {
  const displayCategory = useDisplayCategory();
  const headingPadding = compactHeading ? spacing.component.input.height : spacing['5xl'];

  return (
    <>
      {/* Header section */}
      <div style={{ backgroundColor: colors.gray[50] }}>
        <div
          style={{
            ...containerStyle,
            paddingTop: headingPadding,
            paddingBottom: headingPadding,
          }}
        >
          <ArticleHeading
            title={title}
            description={description}
            notice={notice}
            date={date}
            readingTime={readingTime}
            byline={<Authorship authors={authors} countryId={countryId} Link={Link} />}
            image={image}
            imageCredit={imageCredit}
            displayCategory={displayCategory}
            OptimisedImage={OptimisedImage}
          />
        </div>
      </div>

      {/* Body section */}
      <div
        style={{
          ...articleFigureVariables,
          ...containerStyle,
          paddingTop: spacing.xl,
          paddingBottom: spacing.xl,
        }}
      >
        <ArticleBody
          contents={<LeftContents markdown={contentsMarkdown} />}
          authorSection={
            <AuthorSection
              authors={authors}
              countryId={countryId}
              Link={Link}
              OptimisedImage={OptimisedImage}
            />
          }
          moreOn={<MoreOn tagLinks={tagLinks} Link={Link} />}
          displayCategory={displayCategory}
        >
          {children}
        </ArticleBody>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Heading                                                            */
/* ------------------------------------------------------------------ */

function ArticleHeading({
  title,
  description,
  notice,
  date,
  readingTime,
  byline,
  image,
  imageCredit,
  displayCategory,
  OptimisedImage,
}: {
  title: string;
  description: string;
  notice?: ReactNode;
  date: string;
  readingTime: string;
  byline: ReactNode;
  image?: string;
  imageCredit?: string;
  displayCategory: DisplayCategory;
  OptimisedImage: ImageComponent;
}) {
  const readingTimeStyle: CSSProperties = {
    ...textStyles.md,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: colors.gray[500],
  };

  if (displayCategory === 'desktop') {
    return (
      <div style={{ display: 'flex' }}>
        {/* Left sidebar */}
        <div style={{ flex: 1, paddingRight: spacing['3xl'] }}>
          <p style={{ ...labelStyle('md', '0.05em'), marginBottom: spacing.sm }}>{date}</p>
          {byline}
          <div style={{ marginBottom: spacing['5xl'] }} />
          <p style={readingTimeStyle}>{readingTime}</p>
          <div style={{ marginTop: spacing['5xl'] }} />
          <ShareLinks title={title} description={description} displayCategory={displayCategory} />
        </div>

        {/* Main content */}
        <div style={{ flex: 3 }}>
          <h1
            style={{
              fontWeight: typography.fontWeight.bold,
              fontSize: typography.fontSize['4xl'],
              lineHeight: typography.lineHeight.tight,
              marginBottom: spacing.xl,
            }}
          >
            {title}
          </h1>
          <p
            style={{
              ...textStyles.lg,
              marginTop: spacing['3xl'],
              fontSize: typography.fontSize.xl,
              color: colors.gray[500],
            }}
          >
            {description}
          </p>
          {notice && <div style={{ marginTop: spacing.lg }}>{notice}</div>}
          {image && (
            <OptimisedImage
              alt={title}
              title={imageCredit}
              src={image}
              width={1080}
              style={{ width: '100%', marginTop: spacing['3xl'] }}
              onError={hideBrokenImage}
            />
          )}
        </div>

        {/* Right spacer */}
        <div style={{ flex: 1 }} />
      </div>
    );
  }

  // Tablet and mobile
  return (
    <div>
      <h1
        style={{
          fontWeight: typography.fontWeight.bold,
          fontSize:
            displayCategory === 'mobile' ? typography.fontSize['3xl'] : typography.fontSize['4xl'],
          lineHeight: typography.lineHeight.tight,
          marginBottom: spacing.md,
        }}
      >
        {title}
      </h1>
      <p style={{ ...textStyles.lg, marginBottom: spacing.lg, color: colors.gray[500] }}>
        {description}
      </p>
      {notice && <div style={{ marginBottom: spacing.lg }}>{notice}</div>}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: spacing.xl,
          flexWrap: 'wrap',
          gap: spacing.sm,
        }}
      >
        {byline}
        <p style={labelStyle('md', '0.05em')}>{date}</p>
        <p style={readingTimeStyle}>{readingTime}</p>
      </div>
      {image && (
        <OptimisedImage
          alt={title}
          title={imageCredit}
          src={image}
          width={750}
          style={{ width: '100%' }}
          onError={hideBrokenImage}
        />
      )}
      <div style={{ marginTop: spacing.xl }}>
        <ShareLinks title={title} description={description} displayCategory={displayCategory} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Body                                                               */
/* ------------------------------------------------------------------ */

function ArticleBody({
  contents,
  authorSection,
  moreOn,
  displayCategory,
  children,
}: {
  contents: ReactNode;
  authorSection: ReactNode;
  moreOn: ReactNode;
  displayCategory: DisplayCategory;
  children: ReactNode;
}) {
  if (displayCategory === 'desktop') {
    return (
      <div style={{ display: 'flex' }}>
        <div style={{ flex: 1, marginRight: spacing['3xl'] }}>
          <div style={{ position: 'sticky', top: 150, marginTop: blogSpacing.marginTop.paragraph }}>
            <PartLabel>Contents</PartLabel>
            {contents}
          </div>
        </div>
        <div style={{ flex: 4, minWidth: 0 }}>
          {children}
          {authorSection}
        </div>
        <div style={{ flex: 1, marginLeft: spacing.xl }}>
          <div style={{ position: 'sticky', top: 150, marginTop: blogSpacing.marginTop.paragraph }}>
            {moreOn}
          </div>
        </div>
      </div>
    );
  }

  if (displayCategory === 'tablet') {
    return (
      <div style={{ display: 'flex' }}>
        <div style={{ flex: 1, marginRight: spacing['3xl'] }}>
          <div style={{ position: 'sticky', top: 150 }}>
            <PartLabel>Contents</PartLabel>
            {contents}
            <div style={{ marginTop: spacing.lg }} />
            {moreOn}
          </div>
        </div>
        <div style={{ flex: 3, minWidth: 0 }}>
          {children}
          {authorSection}
        </div>
      </div>
    );
  }

  // Mobile. The text stays the second child's first, as in the layouts above,
  // so that a change of layout keeps it rather than drawing it again.
  return (
    <div>
      <div style={{ marginBottom: spacing.xl }}>
        <PartLabel>Contents</PartLabel>
        {contents}
      </div>
      <div>
        {children}
        {authorSection}
      </div>
      <div style={{ marginTop: spacing.lg }}>{moreOn}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sub-components                                                     */
/* ------------------------------------------------------------------ */

/** The name of a part beside the text: "Contents" or "More on". */
function PartLabel({ children }: { children: ReactNode }) {
  return (
    <p
      style={{
        ...labelStyle('sm', '0.1em'),
        marginBottom: spacing.xs,
        color: colors.primary[600],
      }}
    >
      {children}
    </p>
  );
}

function AuthorLink({
  author,
  countryId,
  Link,
}: {
  author: ArticleAuthor;
  countryId: string;
  Link: LinkComponent;
}) {
  return (
    <Link
      href={`/${countryId}/research?authors=${author.id}`}
      style={{ color: colors.primary[600], textDecoration: 'none' }}
    >
      {author.name}
    </Link>
  );
}

function Authorship({
  authors,
  countryId,
  Link,
}: {
  authors: ArticleAuthor[];
  countryId: string;
  Link: LinkComponent;
}) {
  if (authors.length === 0) {
    return null;
  }

  /** "A", "A and B", or "A, B, and C". */
  const textBefore = (authorIndex: number) => {
    if (authorIndex === 0) {
      return '';
    }
    if (authorIndex < authors.length - 1) {
      return ', ';
    }
    return authors.length === 2 ? ' and ' : ', and ';
  };

  return (
    <p style={labelStyle('md', '0.05em')}>
      By{' '}
      {authors.map((author, authorIndex) => (
        <Fragment key={author.id}>
          {textBefore(authorIndex)}
          <span style={{ whiteSpace: 'nowrap' }}>
            <AuthorLink author={author} countryId={countryId} Link={Link} />
          </span>
        </Fragment>
      ))}
    </p>
  );
}

function AuthorSection({
  authors,
  countryId,
  Link,
  OptimisedImage,
}: {
  authors: ArticleAuthor[];
  countryId: string;
  Link: LinkComponent;
  OptimisedImage: ImageComponent;
}) {
  return (
    <div style={{ marginTop: spacing['4xl'] }}>
      {authors
        .filter((author) => author.title !== undefined)
        .map((author) => (
          <div
            key={author.id}
            style={{
              display: 'flex',
              justifyContent: 'start',
              gap: spacing.lg,
              padding: `${spacing.lg} ${spacing.sm}`,
              borderTop: `1px solid ${colors.border.dark}`,
            }}
          >
            {author.headshot && (
              <OptimisedImage
                alt={author.name}
                src={author.headshot}
                width={70}
                height={70}
                style={{ objectFit: 'cover' }}
                onError={hideBrokenImage}
              />
            )}
            <div style={{ paddingTop: spacing.xs }}>
              <p style={labelStyle('sm', '0.05em')}>
                <AuthorLink author={author} countryId={countryId} Link={Link} />
              </p>
              <p style={{ ...textStyles.xs, color: colors.gray[500] }}>{author.title}</p>
            </div>
          </div>
        ))}
    </div>
  );
}

function MoreOn({ tagLinks, Link }: { tagLinks: ArticleTagLink[]; Link: LinkComponent }) {
  if (tagLinks.length === 0) {
    return null;
  }

  return (
    <>
      <PartLabel>More on</PartLabel>
      {tagLinks.map(({ label, href }) => (
        <div key={href} style={{ marginBottom: 2 }}>
          <Link
            href={href}
            style={{
              color: colors.gray[700],
              textDecoration: 'none',
              fontSize: typography.fontSize.base,
              transition: 'color 0.2s ease',
              display: 'block',
              padding: '2px 0',
            }}
            onMouseEnter={(event) => {
              event.currentTarget.style.color = colors.primary[600];
            }}
            onMouseLeave={(event) => {
              event.currentTarget.style.color = colors.gray[700];
            }}
          >
            {label}
          </Link>
        </div>
      ))}
    </>
  );
}

const neverChanges = () => () => {};

/**
 * The page's address. It is empty on the server and while React takes over the
 * server's HTML, and React then draws the links again with the address: read
 * while drawing, it would leave the server's empty links in place.
 */
function usePageAddress(): string {
  return useSyncExternalStore(
    neverChanges,
    () => window.location.href,
    () => ''
  );
}

function ShareLinks({
  title,
  description,
  displayCategory,
}: {
  title: string;
  description: string;
  displayCategory: DisplayCategory;
}) {
  const currentUrl = usePageAddress();
  const desktop = displayCategory === 'desktop';

  const links = [
    {
      name: 'Twitter',
      icon: '\u{1D54F}',
      url: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(currentUrl)}`,
    },
    {
      name: 'Facebook',
      icon: 'f',
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(currentUrl)}`,
    },
    {
      name: 'LinkedIn',
      icon: 'in',
      url: `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(currentUrl)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(description)}`,
    },
    {
      name: 'Email',
      icon: '\u2709',
      url: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(currentUrl)}`,
    },
  ];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: desktop ? 'column' : 'row',
        gap: desktop ? spacing.sm : spacing.xl,
      }}
    >
      {desktop && <p style={labelStyle('sm', '0.1em')}>Share</p>}
      {links.map((link) => (
        <a
          key={link.name}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: spacing.sm,
            color: colors.gray[600],
            textDecoration: 'none',
            fontSize: typography.fontSize.xs,
          }}
          title={link.name}
        >
          <span
            style={{
              width: 30,
              height: 30,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: desktop ? colors.gray[500] : 'transparent',
              color: desktop ? colors.white : colors.gray[600],
              border: desktop ? 'none' : `1px solid ${colors.gray[400]}`,
              fontSize: typography.fontSize.xs,
              fontWeight: typography.fontWeight.semibold,
            }}
          >
            {link.icon}
          </span>
          {desktop && <span>{link.name}</span>}
        </a>
      ))}
    </div>
  );
}

function LeftContents({ markdown }: { markdown: string }) {
  const headers = markdown.split('\n').filter((line) => line.startsWith('##'));

  return headers.map((header, index) => {
    const level = header.split('#').length - 1;
    let text = header.split(' ').slice(1).join(' ');

    // Extract text from markdown links [text](url)
    if (text.includes('[')) {
      text = text.split('[').slice(1).join('[').split(']')[0];
    }

    const slug = header.replace(/[#,/]/g, '').trim().replace(/\s+/g, '-').toLowerCase();

    return (
      <div key={`${slug}-${index}`} style={{ marginBottom: 2 }}>
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- moved unchanged from the research posts' page */}
        <p
          style={{
            ...textStyles.sm,
            fontSize: 15 - 1.5 * (level - 2),
            cursor: 'pointer',
            paddingLeft: 8 * (level - 2),
            padding: '2px 0',
            color: colors.gray[700],
            transition: 'color 0.2s ease',
          }}
          onClick={() => {
            const element = document.getElementById(slug);
            if (element) {
              const elementPosition = element.getBoundingClientRect().top + window.pageYOffset;
              window.scrollTo({
                top: elementPosition - SCROLL_OFFSET_PX,
                behavior: 'smooth',
              });
            }
          }}
          onMouseEnter={(event) => {
            event.currentTarget.style.color = colors.primary[600];
          }}
          onMouseLeave={(event) => {
            event.currentTarget.style.color = colors.gray[700];
          }}
        >
          {text}
        </p>
      </div>
    );
  });
}
