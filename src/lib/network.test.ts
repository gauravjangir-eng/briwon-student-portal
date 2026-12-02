import { describe, expect, it } from "vitest";
import { clientIpFromHeaders, expandIPv6, normalizeIp, parseNetwork, suggestedNetwork } from "./network";

const headers = (o: Record<string, string>) => new Headers(o);

describe("normalizeIp", () => {
  it("accepts IPv4 and IPv6", () => {
    expect(normalizeIp("49.36.10.5")).toBe("49.36.10.5");
    expect(normalizeIp("2405:201:ABCD:12::9")).toBe("2405:201:abcd:12::9");
  });
  it("unwraps IPv4-mapped IPv6, brackets and ports", () => {
    expect(normalizeIp("::ffff:49.36.10.5")).toBe("49.36.10.5");
    expect(normalizeIp("49.36.10.5:5000")).toBe("49.36.10.5");
    expect(normalizeIp("[2405:201::1]:443")).toBe("2405:201::1");
  });
  it("rejects junk", () => {
    for (const v of ["", "unknown", "256.1.1.1", "1.2.3", "2405::1::2", "abc", null, undefined]) expect(normalizeIp(v)).toBeNull();
  });
});

describe("expandIPv6", () => {
  it("expands :: correctly", () => {
    expect(expandIPv6("2405:201:abcd:12::9")).toEqual(["2405", "201", "abcd", "12", "0", "0", "0", "9"]);
    expect(expandIPv6("::1")).toEqual(["0", "0", "0", "0", "0", "0", "0", "1"]);
    expect(expandIPv6("1:2:3:4:5:6:7:8")).toHaveLength(8);
    expect(expandIPv6("1:2:3:4:5:6:7")).toBeNull();
  });
});

describe("clientIpFromHeaders", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientIpFromHeaders(headers({ "x-real-ip": "49.36.10.5", "x-forwarded-for": "1.1.1.1" }))).toBe("49.36.10.5");
    expect(clientIpFromHeaders(headers({ "x-forwarded-for": "49.36.10.5, 10.0.0.1" }))).toBe("49.36.10.5");
  });
  it("returns null when nothing usable is present", () => {
    expect(clientIpFromHeaders(headers({}))).toBeNull();
    expect(clientIpFromHeaders(headers({ "x-forwarded-for": "unknown" }))).toBeNull();
  });
});

describe("parseNetwork", () => {
  it("accepts addresses and sensible ranges", () => {
    expect(parseNetwork(" 49.36.10.5 ")).toBe("49.36.10.5");
    expect(parseNetwork("49.36.10.0/24")).toBe("49.36.10.0/24");
    expect(parseNetwork("2405:201:abcd:12::/64")).toBe("2405:201:abcd:12::/64");
  });
  it("rejects invalid input and ranges wide enough to cover a whole provider", () => {
    for (const v of ["", "49.36.10", "49.36.10.5/33", "49.0.0.0/8", "2405::/16", "49.36.10.5/24/1", "wifi", "49.36.10.5:80"]) expect(parseNetwork(v)).toBeNull();
  });
});

describe("suggestedNetwork", () => {
  it("uses the address for IPv4 and the /64 prefix for IPv6", () => {
    expect(suggestedNetwork("49.36.10.5")).toBe("49.36.10.5");
    expect(suggestedNetwork("2405:201:abcd:12:aaaa:bbbb:cccc:dddd")).toBe("2405:201:abcd:12::/64");
    expect(suggestedNetwork("2405:201::9")).toBe("2405:201:0:0::/64");
  });
});
