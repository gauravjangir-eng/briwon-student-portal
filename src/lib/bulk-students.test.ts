import { describe, expect, it } from "vitest";
import { parseStudentList } from "./bulk-students";

describe("parseStudentList", () => {
  it("reads names, emails and phones in any order and skips a header", () => {
    const r = parseStudentList("Name,Email,Phone\nRiya Sharma, Riya@Example.com, 98765 43210\n\n9876500000\tAman Kumar\taman@example.in");
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { line: 2, full_name: "Riya Sharma", email: "riya@example.com", phone: "98765 43210" },
      { line: 4, full_name: "Aman Kumar", email: "aman@example.in", phone: "9876500000" },
    ]);
  });
  it("reports bad and duplicate lines", () => {
    const r = parseStudentList("A B, a@x.com, 9876543210\nC D, a@x.com, 9876543211\nNo Email, 9876543212\nE F, e@x.com");
    expect(r.rows).toHaveLength(1);
    expect(r.errors.map((e) => e.message)).toEqual(["Same email is listed twice", "No valid email", "No phone number"]);
  });
  it("handles quoted CSV cells", () => {
    expect(parseStudentList('"Neha Gupta","neha@x.com","+91 98765 43210"').rows[0]).toMatchObject({ full_name: "Neha Gupta", phone: "+91 98765 43210" });
  });
});
