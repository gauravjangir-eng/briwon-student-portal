import "server-only";
import { cookies, headers } from "next/headers";
import { DEVICE_COOKIE, DEVICE_COOKIE_MAX_AGE, deviceLabel, hashDeviceToken, isDeviceToken, newDeviceToken } from "@/lib/device";

export type DeviceCheck = "exempt" | "bound" | "ok" | "blocked" | "inactive";

/**
 * This browser's device id (hashed) and a readable label. The middleware sets the cookie on every
 * request; `create` also sets it here (server actions only) in case it is missing.
 */
export async function currentDevice({ create = false } = {}): Promise<{ hash: string | null; label: string }> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  let token = jar.get(DEVICE_COOKIE)?.value;
  if (!isDeviceToken(token) && create) {
    token = newDeviceToken();
    jar.set(DEVICE_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DEVICE_COOKIE_MAX_AGE });
  }
  return { hash: isDeviceToken(token) ? await hashDeviceToken(token) : null, label: deviceLabel(h.get("user-agent")) };
}
