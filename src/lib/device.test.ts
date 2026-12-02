import { describe, expect, it } from "vitest";
import { deviceLabel, hashDeviceToken, isDeviceToken, newDeviceToken } from "./device";

describe("device tokens", () => {
  it("creates random, valid tokens", () => {
    const a = newDeviceToken();
    const b = newDeviceToken();
    expect(isDeviceToken(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(a).toHaveLength(43);
  });

  it("rejects missing or tampered values", () => {
    expect(isDeviceToken(undefined)).toBe(false);
    expect(isDeviceToken("")).toBe(false);
    expect(isDeviceToken("short")).toBe(false);
    expect(isDeviceToken("x".repeat(43) + ";")).toBe(false);
  });

  it("hashes to 64 hex characters (what the database stores)", async () => {
    const h = await hashDeviceToken("abc");
    expect(h).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("deviceLabel", () => {
  it.each([
    ["Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", "Android phone · Chrome"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "iPhone · Safari"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0", "Windows PC · Edge"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Mac · Chrome"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", "Linux PC · Firefox"],
  ])("%s", (ua, label) => expect(deviceLabel(ua)).toBe(label));

  it("handles a missing user agent", () => expect(deviceLabel(null)).toBe("Unknown device"));
});
