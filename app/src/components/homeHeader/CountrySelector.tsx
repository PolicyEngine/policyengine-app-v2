import { useCallback, useEffect, useRef, useState } from 'react';
import { IconWorld } from '@tabler/icons-react';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { COUNTRY_PREFERENCE_KEY, CountryId, countryIds } from '@/libs/countries';
import { getCountryDisplayName } from '@/models/geography';

const countries = countryIds.map((id) => ({ id, label: getCountryDisplayName(id) }));

/** 'inverse' for the teal calculator header; 'default' for light bars. */
type CountrySelectorVariant = 'default' | 'inverse';

/**
 * The globe button's icon and hover colors and its corners, by the bar it
 * sits on: a light bar's buttons have container corners.
 */
const TRIGGER_STYLES: Record<
  CountrySelectorVariant,
  { icon: string; hoverBackground: string; borderRadius: string }
> = {
  default: {
    icon: colors.gray[700],
    hoverBackground: colors.gray[100],
    borderRadius: spacing.radius.container,
  },
  inverse: {
    icon: colors.text.inverse,
    hoverBackground: 'rgba(255, 255, 255, 0.12)',
    borderRadius: '6px',
  },
};

interface CountrySelectorProps {
  variant?: CountrySelectorVariant;
  /**
   * Classes that size the globe button, for example to a bar's other buttons;
   * without them, the button fits its icon. The button's inline styles
   * (padding, corner radius, colors, layout) take precedence over classes.
   */
  triggerClassName?: string;
}

export default function CountrySelector({
  variant = 'default',
  triggerClassName,
}: CountrySelectorProps) {
  const triggerStyle = TRIGGER_STYLES[variant];
  const countryId = useCurrentCountry();
  const nav = useAppNavigate();
  const location = useAppLocation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState(0);
  const [visible, setVisible] = useState(false);

  const handleCountryChange = useCallback(
    (newCountryId: CountryId) => {
      setOpen(false);
      try {
        localStorage.setItem(COUNTRY_PREFERENCE_KEY, newCountryId);
      } catch {
        // Switching countries still works when the browser blocks storage.
      }
      if (newCountryId === countryId) {
        return;
      }
      const pathParts = location.pathname.split('/').filter(Boolean);
      // A saved household (/us/households/…) is one country's: switching
      // from its page opens the other country's saved households.
      if (pathParts[1] === 'households' && pathParts.length > 2) {
        nav.push(`/${newCountryId}/households`);
        return;
      }
      // A v3 report (/us/report/…, /us/report/bill/…) is one country's, so
      // switching from it opens the other country's landing page instead.
      if (pathParts.length > 0 && pathParts[1] !== 'report') {
        pathParts[0] = newCountryId;
        nav.push(`/${pathParts.join('/')}`);
      } else {
        nav.push(`/${newCountryId}`);
      }
    },
    [countryId, location.pathname, nav]
  );

  useEffect(() => {
    if (open && contentRef.current) {
      setContentHeight(contentRef.current.scrollHeight);
      requestAnimationFrame(() => setVisible(true));
    } else {
      setVisible(false);
      const timer = setTimeout(() => setContentHeight(0), 250);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Country selector"
        aria-expanded={open}
        className={triggerClassName}
        style={{
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          padding: '6px',
          borderRadius: triggerStyle.borderRadius,
          transition: 'background-color 0.15s ease',
          lineHeight: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = triggerStyle.hoverBackground;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        <IconWorld size={18} color={triggerStyle.icon} />
      </button>

      {(open || contentHeight > 0) && (
        <>
          {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
          <div
            onClick={() => setOpen(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 999, cursor: 'default' }}
          />
          <div
            style={{
              position: 'absolute',
              top: '100%',
              right: 0,
              transform: visible ? 'translateY(0)' : 'translateY(-8px)',
              marginTop: '10px',
              minWidth: '220px',
              overflow: 'hidden',
              maxHeight: visible ? `${contentHeight}px` : '0px',
              opacity: visible ? 1 : 0,
              transition:
                'max-height 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease, transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, rgba(255,255,255,0.97), rgba(240,249,255,0.95))',
              backdropFilter: 'blur(24px) saturate(200%)',
              WebkitBackdropFilter: 'blur(24px) saturate(200%)',
              boxShadow:
                '0 20px 60px rgba(0, 0, 0, 0.15), 0 4px 16px rgba(0, 0, 0, 0.06), inset 0 0 0 1px rgba(255, 255, 255, 0.6)',
              zIndex: 1001,
            }}
          >
            <div ref={contentRef} style={{ padding: '8px' }}>
              {countries.map((country, i) => (
                <button
                  key={country.id}
                  type="button"
                  onClick={() => handleCountryChange(country.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    width: '100%',
                    textAlign: 'left',
                    padding: '11px 16px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontFamily: typography.fontFamily.primary,
                    fontWeight:
                      countryId === country.id
                        ? typography.fontWeight.bold
                        : typography.fontWeight.semibold,
                    color: colors.primary[800],
                    transition: 'background-color 0.12s ease, color 0.12s ease, opacity 0.3s ease',
                    transitionDelay: visible ? `${i * 50}ms` : '0ms',
                    opacity: visible ? 1 : 0,
                    lineHeight: '1.3',
                    letterSpacing: '-0.01em',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = colors.primary[500];
                    e.currentTarget.style.color = colors.text.inverse;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = colors.primary[800];
                  }}
                >
                  {country.label}
                  {countryId === country.id && (
                    <span style={{ marginLeft: 'auto', fontSize: '12px', opacity: 0.6 }}>✓</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
