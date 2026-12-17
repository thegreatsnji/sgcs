import type { LabOrderOrigin } from "@/types/laboratory";

/** Lê `origem_lab` do endereço. Sem valor = pedido de laboratório da consulta. */
export function parseOrigemExame(raw: string | null): Exclude<LabOrderOrigin, "CONSULTA"> | null {
  return raw === "DIRECTO" || raw === "IMAGIOLOGIA" ? raw : null;
}
