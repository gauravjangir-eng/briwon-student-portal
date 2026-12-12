"use client";
import { ErrorScreen, ERROR_MESSAGE, ERROR_TITLE } from "@/components/layout/error-screen";

// A portal page crashed: keep the menu and show a friendly message with a retry.
export default function PortalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen title={ERROR_TITLE} message={ERROR_MESSAGE} reset={reset} digest={error.digest} />;
}
