/**
 * Helpers for "check in only on the academy WiFi".
 *
 * A web page cannot read the WiFi name, so the portal looks at the public IP address the
 * request arrives from. Everyone on the academy router shares its public IPv4 address, or one
 * IPv6 /64 prefix (each phone gets its own IPv6 address inside that prefix).
 * The final match is done in the database (inet <<= network); these helpers only read and tidy input.
 */

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function isIPv4(v: string) { return IPV4.test(v); }

/** Expands an IPv6 address to 8 groups, or returns null when it is not valid IPv6. */
export function expandIPv6(v: string): string[] | null {
  let s = v.toLowerCase();
  if (!/^[0-9a-f:.]+$/.test(s) || !s.includes(":")) return null;
  // Embedded IPv4 at the end (::ffff:1.2.3.4)
  const tail = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    if (!isIPv4(tail[1])) return null;
    const [a, b, c, d] = tail[1].split(".").map(Number);
    s = s.slice(0, -tail[1].length) + ((a << 8) | b).toString(16) + ":" + ((c << 8) | d).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...left, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...right];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => g.replace(/^0+(?=.)/, ""));
}

/** Tidies an address: strips brackets/ports and turns IPv4-mapped IPv6 (::ffff:1.2.3.4) into plain IPv4. */
export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let v = raw.trim();
  if (v.startsWith("[")) v = v.slice(1, v.indexOf("]") > 0 ? v.indexOf("]") : undefined);
  else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(v)) v = v.split(":")[0];
  v = v.split("%")[0];
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) v = mapped[1];
  if (isIPv4(v)) return v;
  return expandIPv6(v) ? v.toLowerCase() : null;
}

/**
 * The client's public IP as seen by the hosting platform. On Vercel, `x-real-ip` and the first
 * `x-forwarded-for` entry are set by Vercel's edge and cannot be forged by the browser.
 */
export function clientIpFromHeaders(h: Pick<Headers, "get">): string | null {
  const candidates = [h.get("x-real-ip"), h.get("x-vercel-forwarded-for")?.split(",")[0], h.get("x-forwarded-for")?.split(",")[0]];
  for (const c of candidates) {
    const ip = normalizeIp(c);
    if (ip) return ip;
  }
  return null;
}

/**
 * Validates what an admin typed: an address (49.36.10.5) or a range (49.36.10.0/24, 2405:201:abcd:12::/64).
 * Returns the value to store, or null when invalid.
 */
export function parseNetwork(input: string): string | null {
  const v = input.trim();
  const [addr, prefix, extra] = v.split("/");
  if (extra !== undefined || !addr) return null;
  const ip = normalizeIp(addr);
  if (!ip || ip !== addr.toLowerCase().replace(/^::ffff:/, "")) return null;
  if (prefix === undefined) return ip;
  if (!/^\d{1,3}$/.test(prefix)) return null;
  const bits = Number(prefix);
  const max = isIPv4(ip) ? 32 : 128;
  // Very wide ranges would let a whole provider's customers in.
  const min = isIPv4(ip) ? 16 : 32;
  if (bits < min || bits > max) return null;
  return `${ip}/${bits}`;
}

/** What to add for "this connection": the IPv4 address itself, or the /64 prefix for IPv6. */
export function suggestedNetwork(ip: string): string {
  if (isIPv4(ip)) return ip;
  const g = expandIPv6(ip);
  if (!g) return ip;
  return `${g.slice(0, 4).join(":")}::/64`;
}

export const NETWORK_MODES = {
  off: { label: "Off: GPS check only", hint: "Students check in from the campus GPS radius, on any internet connection." },
  wifi: { label: "Academy WiFi only", hint: "Attendance counts only when the phone is on a Briwon WiFi listed below. Location is not asked." },
  wifi_and_gps: { label: "Academy WiFi + GPS", hint: "Strictest: on a Briwon WiFi and inside the GPS radius." },
} as const;
export type NetworkMode = keyof typeof NETWORK_MODES;
