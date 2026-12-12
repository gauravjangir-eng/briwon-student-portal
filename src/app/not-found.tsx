import { ErrorScreen } from "@/components/layout/error-screen";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return <ErrorScreen title="Page not found" message="Yeh page nahi mila. The link may be old or typed wrong." />;
}
