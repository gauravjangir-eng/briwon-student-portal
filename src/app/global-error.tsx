"use client";
import "./globals.css";
import { ErrorScreen, ERROR_MESSAGE, ERROR_TITLE } from "@/components/layout/error-screen";

// Last resort: the root layout itself failed, so this page brings its own <html> and <body>.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <ErrorScreen title={ERROR_TITLE} message={ERROR_MESSAGE} reset={reset} digest={error.digest} />
      </body>
    </html>
  );
}
