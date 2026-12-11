import type { ReactNode } from "react";

export type Tone = "default" | "warning" | "danger";

export interface Metric {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: Tone;
  /** Torna o indicador clicável. */
  to?: string;
}

/** A cor só aparece quando há algo a tratar; a zero, o número fica neutro. */
export function toneIf(value: number, tone: Tone): Tone {
  return value > 0 ? tone : "default";
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
}
