/**
 * A link to a page path in the app, such as a run's: opened in this tab
 * through the app's router (`onOpen`), or, with a modifier key, wherever
 * the browser opens it.
 */
export function RunLink({
  href,
  onOpen,
  children,
}: {
  href: string;
  onOpen: ((href: string) => void) | undefined;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      onClick={(event) => {
        if (onOpen && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
          event.preventDefault();
          onOpen(href);
        }
      }}
      style={{ color: 'inherit', textDecoration: 'underline' }}
    >
      {children}
    </a>
  );
}
