import { describe, expect, it } from "vitest";
import { accessEmailHtml, accessMessage, mailtoUrl, whatsappNumber, whatsappUrl } from "./access-message";

describe("access message", () => {
  const base = { name: "Riya Sharma", kind: "mentor" as const, loginUrl: "https://portal.example.com/login", code: "BRI-M-2026-0001" };

  it("says access was given and includes the setup link and login URL", () => {
    const t = accessMessage({ ...base, setupLink: "https://x.supabase.co/verify?token=abc" });
    expect(t).toContain("Aapko Briwon Academy portal ka Mentor access diya gaya hai");
    expect(t).toContain("https://x.supabase.co/verify?token=abc");
    expect(t).toContain("https://portal.example.com/login");
    expect(t).toContain("BRI-M-2026-0001");
  });

  it("points to the email when there is no link", () => {
    expect(accessMessage({ ...base, kind: "student" })).toContain("email par bheja gaya hai");
  });

  it("gives username and password when the login was made right away", () => {
    const t = accessMessage({ ...base, kind: "student", code: "BRI-2026-0007", username: "riya.sharma", password: "Kq7m-Xw3p-9Rtd" }); // gitleaks:allow (fake test password)
    expect(t).toContain("Username: riya.sharma");
    expect(t).toContain("Password: Kq7m-Xw3p-9Rtd"); // gitleaks:allow
    expect(t).toContain("Student ID: BRI-2026-0007");
    expect(t).not.toContain("email par bheja gaya hai");
  });

  it("escapes names in the HTML email", () => {
    expect(accessEmailHtml({ ...base, name: "<b>x</b>" })).not.toContain("<b>x</b>");
  });
});

describe("whatsapp", () => {
  it("adds India's code to 10-digit numbers", () => {
    expect(whatsappNumber("98765 43210")).toBe("919876543210");
    expect(whatsappNumber("+91 98765-43210")).toBe("919876543210");
    expect(whatsappNumber("09876543210")).toBe("919876543210");
  });
  it("rejects things that are not phone numbers", () => {
    expect(whatsappNumber("123")).toBeNull();
    expect(whatsappNumber(null)).toBeNull();
  });
  it("builds a wa.me link with the text encoded", () => {
    expect(whatsappUrl("9876543210", "Hi & bye")).toBe("https://wa.me/919876543210?text=Hi%20%26%20bye");
    expect(whatsappUrl(undefined, "Hi")).toBe("https://wa.me/?text=Hi");
  });
  it("builds a mailto link", () => {
    expect(mailtoUrl("a@b.com", "S", "B 1")).toBe("mailto:a%40b.com?subject=S&body=B%201");
  });
});
