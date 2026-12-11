import { describe, expect, it } from "vitest";
import { buildXlsx, crc32 } from "./xlsx";

const dec = new TextDecoder();
/** Reads the stored entries back from the ZIP (local headers). */
function unzip(buf: Uint8Array) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out: Record<string, string> = {};
  let p = 0;
  while (v.getUint32(p, true) === 0x04034b50) {
    const crc = v.getUint32(p + 14, true), size = v.getUint32(p + 18, true), nlen = v.getUint16(p + 26, true);
    const name = dec.decode(buf.slice(p + 30, p + 30 + nlen));
    const data = buf.slice(p + 30 + nlen, p + 30 + nlen + size);
    expect(crc32(data)).toBe(crc);
    out[name] = dec.decode(data);
    p += 30 + nlen + size;
  }
  return out;
}

describe("xlsx writer", () => {
  it("crc32 matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("writes a valid package with text and numbers and no formulas", () => {
    const files = unzip(buildXlsx("Fees: 2026", ["name", "amount", "note"], [["Aarav", 1500, "=HYPERLINK(\"x\")"], ["Diya <&>", "0123", null]]));
    expect(Object.keys(files)).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml"]);
    const sheet = files["xl/worksheets/sheet1.xml"]!;
    expect(sheet).toContain('<c r="B2"><v>1500</v></c>');
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain("=HYPERLINK(&quot;x&quot;)");
    expect(sheet).toContain("Diya &lt;&amp;&gt;");
    expect(sheet).toContain('<c r="B3" t="inlineStr"'); // leading zero stays text
    expect(files["xl/workbook.xml"]).toContain('name="Fees  2026"');
  });
});
