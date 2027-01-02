import {
  CHOICE_COOKIE,
  OLD_COOKIES,
  PURPOSE,
  formatChoice,
  lastDayOf,
  parseChoice,
  permission,
  readCookie,
  type StoredChoice,
} from "./contract";

export function privacySignal() {
  return Reflect.get(navigator, "globalPrivacyControl") === true;
}

function write(cookie: string) {
  try {
    document.cookie = cookie;
  } catch {
    // Storage can be disabled even on a first-party page.
  }
}

const domain = "; Domain=policyengine.org";
const attributes = domain + "; Path=/; Secure; SameSite=Lax";

export function clearLegacyCookies() {
  for (const name of OLD_COOKIES) {
    const deletion = name + "=; Max-Age=0; Path=/";
    write(deletion);
    write(deletion + domain);
  }
}

export function saveChoice(
  answer: StoredChoice["answer"],
  lastDay = lastDayOf(new Date()),
) {
  const value = formatChoice({ purpose: PURPOSE, answer, lastDay });
  const expires = new Date(lastDay + "T23:59:59Z").toUTCString();
  write(`${CHOICE_COOKIE}=${value}${attributes}; Expires=${expires}`);
}

export function clearChoice() {
  write(CHOICE_COOKIE + "=; Max-Age=0" + attributes);
}

export function storedChoice() {
  try {
    const value = readCookie(document.cookie, CHOICE_COOKIE);
    return value ? parseChoice(value) : null;
  } catch {
    return null;
  }
}

export function currentPermission() {
  return permission({
    choice: storedChoice(),
    purpose: PURPOSE,
    today: new Date().toISOString().slice(0, 10),
    privacySignal: privacySignal(),
  });
}
