/**
 * One-device sign-in helpers that run anywhere (middleware, server, tests).
 * The browser keeps a random token in an httpOnly cookie; the database stores only its SHA-256 hash.
 */
export const DEVICE_COOKIE = "briwon_device";
/** Browsers cap cookie lifetimes at 400 days. */
export const DEVICE_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

const TOKEN_RE = /^[A-Za-z0-9_-]{40,64}$/;

export const isDeviceToken = (v: string | null | undefined): v is string => Boolean(v && TOKEN_RE.test(v));

/** 32 random bytes, base64url (43 characters). */
export function newDeviceToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashDeviceToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Short, readable device name for admins, e.g. "Android phone · Chrome" or "Windows PC · Edge". */
export function deviceLabel(ua: string | null | undefined): string {
  if (!ua) return "Unknown device";
  const device =
    /iPad/.test(ua) ? "iPad"
    : /iPhone|iPod/.test(ua) ? "iPhone"
    : /Android/.test(ua) ? (/Mobile/.test(ua) ? "Android phone" : "Android tablet")
    : /Windows/.test(ua) ? "Windows PC"
    : /Macintosh|Mac OS X/.test(ua) ? "Mac"
    : /CrOS/.test(ua) ? "Chromebook"
    : /Linux/.test(ua) ? "Linux PC"
    : "Unknown device";
  const browser =
    /Edg\//.test(ua) ? "Edge"
    : /OPR\/|Opera/.test(ua) ? "Opera"
    : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Firefox\/|FxiOS/.test(ua) ? "Firefox"
    : /Chrome\/|CriOS/.test(ua) ? "Chrome"
    : /Safari\//.test(ua) ? "Safari"
    : "";
  return browser ? `${device} · ${browser}` : device;
}
