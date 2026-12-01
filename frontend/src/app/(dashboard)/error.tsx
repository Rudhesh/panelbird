"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";

export default function DashboardError({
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
          {error?.message || "An unexpected error occurred loading this page."}
        </p>
        <div className="flex items-center justify-center gap-4">
          <Button onClick={reset} size="sm">
            Try again
          </Button>
          <Link
            href="/datasources"
            className="text-sm text-panelbird-text-secondary hover:text-panelbird-text transition-colors"
          >
            Back to datasources
          </Link>
        </div>
      </div>
    </div>
  );
}
