import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  IconBrandFacebook,
  IconBrandLinkedin,
  IconBrandX,
  IconCheck,
  IconLink,
  IconMail,
} from '@tabler/icons-react';
import { Button, Spinner } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { shareLinks, type SharedPage } from '@/libs/shareLinks';

/** How long the copy button says that it has copied the link. */
const COPIED_FOR_MS = 2000;

interface SharePanelProps extends SharedPage {
  /** The chart's title, as the picture's description. */
  chartTitle: string;
  /** The address of the chart's picture; asking for it starts drawing it. */
  picturePath: string;
}

/**
 * Shares a chart: its picture, and the sites to post its link on. X,
 * Facebook and LinkedIn read the picture as soon as the link is posted, so
 * their buttons wait until it is drawn, or can't be.
 */
export default function SharePanel({
  chartTitle,
  picturePath,
  url,
  title,
  summary,
}: SharePanelProps) {
  const [picture, setPicture] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const links = shareLinks({ url, title, summary });
  const waiting = picture === 'loading';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.lg, minWidth: 0 }}>
      <div
        style={{
          position: 'relative',
          aspectRatio: '1200 / 630',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          border: `1px solid ${colors.border.light}`,
          borderRadius: spacing.radius.container,
          background: colors.white,
        }}
      >
        {picture === 'failed' ? (
          <div
            role="alert"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: spacing.md,
              fontSize: typography.fontSize.sm,
              color: colors.text.primary,
            }}
          >
            The picture could not be drawn
            <Button variant="outline" size="sm" onClick={() => setPicture('loading')}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            {waiting && <Spinner style={{ position: 'absolute' }} />}
            {/* A failed picture is taken away, so "Try again" asks for it anew. */}
            <img
              src={picturePath}
              alt={chartTitle}
              onLoad={() => setPicture('loaded')}
              onError={() => setPicture('failed')}
              style={{ width: '100%', height: '100%', opacity: waiting ? 0 : 1 }}
            />
          </>
        )}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.sm }}>
        <SiteButton href={links.x} disabled={waiting} icon={<IconBrandX aria-hidden />}>
          Post on X
        </SiteButton>
        <SiteButton
          href={links.facebook}
          disabled={waiting}
          icon={<IconBrandFacebook aria-hidden />}
        >
          Share on Facebook
        </SiteButton>
        <SiteButton
          href={links.linkedin}
          disabled={waiting}
          icon={<IconBrandLinkedin aria-hidden />}
        >
          Share on LinkedIn
        </SiteButton>
        <SiteButton href={links.email} icon={<IconMail aria-hidden />}>
          Email
        </SiteButton>
        <CopyLinkButton url={url} />
      </div>
    </div>
  );
}

/** Opens a site in a new tab with the link filled in; a disabled link is a button, which can't open. */
function SiteButton({
  href,
  disabled = false,
  icon,
  children,
}: {
  href: string;
  disabled?: boolean;
  icon: ReactNode;
  children: ReactNode;
}) {
  return disabled ? (
    <Button variant="outline" size="sm" disabled>
      {icon}
      {children}
    </Button>
  ) : (
    <Button variant="outline" size="sm" asChild>
      <a href={href} target="_blank" rel="noopener noreferrer">
        {icon}
        {children}
      </a>
    </Button>
  );
}

function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
  };

  return (
    <Button variant="outline" size="sm" onClick={copy}>
      {copied ? <IconCheck aria-hidden /> : <IconLink aria-hidden />}
      {copied ? 'Copied' : 'Copy link'}
    </Button>
  );
}
