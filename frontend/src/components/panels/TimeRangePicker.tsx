"use client";

import React, { useState, useRef, useEffect } from "react";
import { Calendar, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface TimeRange {
  start: number;
  end: number;
}

interface TimeRangePickerProps {
  value: TimeRange | null;
  onChange: (range: TimeRange | null) => void;
}

const PRESETS: Array<{ label: string; ms: number | null }> = [
  { label: "All time", ms: null },
  { label: "Last 1 hour", ms: 60 * 60 * 1000 },
  { label: "Last 24 hours", ms: 24 * 60 * 60 * 1000 },
  { label: "Last 7 days", ms: 7 * 24 * 60 * 60 * 1000 },
  { label: "Last 30 days", ms: 30 * 24 * 60 * 60 * 1000 },
  { label: "Last 90 days", ms: 90 * 24 * 60 * 60 * 1000 },
  { label: "Last 1 year", ms: 365 * 24 * 60 * 60 * 1000 },
];

export function TimeRangePicker({ value, onChange }: TimeRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [selectedLabel, setSelectedLabel] = useState("All time");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handlePreset = (label: string, ms: number | null) => {
    setSelectedLabel(label);
    if (ms === null) {
      onChange(null);
    } else {
      const end = Date.now();
      onChange({ start: end - ms, end });
    }
    setOpen(false);
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customStart || !customEnd) return;
    const startMs = new Date(customStart).getTime();
    const endMs = new Date(customEnd).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && startMs <= endMs) {
      setSelectedLabel(`${customStart} → ${customEnd}`);
      onChange({ start: startMs, end: endMs });
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen((o) => !o)}
        className="gap-2 justify-between min-w-[160px]"
      >
        <span className="flex items-center gap-2 truncate">
          <Calendar className="w-4 h-4 text-panelbird-accent flex-shrink-0" />
          <span className="truncate">{value ? selectedLabel : "All time"}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" />
      </Button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 bg-panelbird-bg-secondary border border-panelbird-border rounded-panel shadow-tooltip z-50 p-3 space-y-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-panelbird-text-muted uppercase tracking-wider px-2 pb-1">
              Quick Ranges
            </div>
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handlePreset(preset.label, preset.ms)}
                className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                  (value === null && preset.ms === null) || selectedLabel === preset.label
                    ? "bg-panelbird-accent-bg text-panelbird-accent font-medium"
                    : "text-panelbird-text hover:bg-panelbird-bg-tertiary"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="divider" />

          <form onSubmit={handleApplyCustom} className="space-y-2">
            <div className="text-xs font-semibold text-panelbird-text-muted uppercase tracking-wider">
              Custom Range
            </div>
            <div className="space-y-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="input text-xs py-1.5"
                aria-label="Start date"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="input text-xs py-1.5"
                aria-label="End date"
              />
            </div>
            <Button type="submit" size="sm" className="w-full" disabled={!customStart || !customEnd}>
              Apply Range
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
