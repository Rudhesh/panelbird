"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-screen bg-panelbird-bg flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-semibold text-panelbird-text mb-2">
          Something went wrong
        </h1>
        <p className="text-panelbird-text-secondary mb-6 text-sm">
          {error?.message || "An unexpected error occurred."}
        </p>
        <div className="flex items-center justify-center gap-4">
          <Button onClick={reset} size="sm">
            Try again
          </Button>
          <Link
            href="/"
            className="text-sm text-panelbird-text-secondary hover:text-panelbird-text transition-colors"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
