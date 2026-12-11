import { TRIAGE_COLOR_OPTIONS } from "@/constants/reception";
import type { TriageColor } from "@/types/reception";

const SWATCH: Record<TriageColor, { fill: string; selected: string }> = {
  GREEN: {
    fill: "bg-emerald-500",
    selected: "border-emerald-600 ring-1 ring-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30",
  },
  YELLOW: {
    fill: "bg-amber-400",
    selected: "border-amber-500 ring-1 ring-amber-500 bg-amber-50/70 dark:bg-amber-950/30",
  },
  RED: {
    fill: "bg-red-500",
    selected: "border-red-600 ring-1 ring-red-600 bg-red-50/70 dark:bg-red-950/30",
  },
};

interface TriageColorPickerProps {
  value: TriageColor | null;
  onChange: (value: TriageColor) => void;
  error?: string;
}

export function TriageColorPicker({ value, onChange, error }: TriageColorPickerProps) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Cor de triagem">
        {TRIAGE_COLOR_OPTIONS.map((option) => {
          const selected = value === option.value;
          const swatch = SWATCH[option.value];

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`flex h-full flex-col rounded-lg border p-4 text-left transition-colors focus-ring ${
                selected ? swatch.selected : "border-border bg-surface hover:bg-surface-muted"
              }`}
            >
              <span className="flex w-full items-center gap-2">
                <span className={`h-3 w-3 shrink-0 rounded-full ${swatch.fill}`} aria-hidden />
                <span className="text-sm font-semibold text-text">{option.label}</span>
                {selected ? (
                  <svg
                    className="ml-auto h-5 w-5 shrink-0 text-text"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                    aria-hidden
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                ) : null}
              </span>
              <span className="mt-2 text-sm font-medium text-text">{option.summary}</span>
              <span className="mt-1 text-sm text-text-muted">{option.description}</span>
              <span className="mt-auto pt-3 text-xs font-medium text-text-muted">{option.waitLabel}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
