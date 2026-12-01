import { requireRole } from "@/lib/auth";

// Role check for the whole section. It runs before the page streams, so a wrong-role
// visitor gets a proper server redirect instead of a page that redirects in the browser.
// Each page still checks its own access as well.
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireRole("admin", "trainer");
  return children;
}
