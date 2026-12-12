"use client";
import { ErrorScreen, ERROR_MESSAGE, ERROR_TITLE } from "@/components/layout/error-screen";

// Public pages (login, join, verify …) that crashed.
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen title={ERROR_TITLE} message={ERROR_MESSAGE} reset={reset} digest={error.digest} />;
}
