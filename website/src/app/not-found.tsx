/**
 * Runs before the visitor counts load. A mistyped or outdated link can carry
 * more than a page name, so this page drops everything after the path and
 * stays out of Google Analytics.
 */
const LEAVE_ADDRESS_OUT =
  "window['ga-disable-G-2YHG89FY0N'] = true;" +
  "window.history.replaceState(null, '', window.location.pathname);";

export default function NotFound() {
  return (
    <div>
      <script dangerouslySetInnerHTML={{ __html: LEAVE_ADDRESS_OUT }} />
      <h1>Page not found</h1>
      <p>The page you are looking for does not exist.</p>
    </div>
  );
}
