const DATE_REGEX = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export function isValidDisplayDate(value: string): boolean {
  const match = DATE_REGEX.exec(value.trim());
  if (!match) return false;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function getAgeFromDisplayDate(value: string): number | null {
  if (!isValidDisplayDate(value)) return null;
  const match = DATE_REGEX.exec(value.trim());
  if (!match) return null;
  const birth = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age;
}

/** Converte DD/MM/AAAA para AAAA-MM-DD (API). Aceita já ISO. */
export function displayDateToApi(value: string): string {
  const trimmed = value.trim();
  const match = DATE_REGEX.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/** Converte AAAA-MM-DD (API) para DD/MM/AAAA. */
export function apiDateToDisplay(value: string): string {
  const trimmed = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!iso) return trimmed;
  return `${iso[3]}/${iso[2]}/${iso[1]}`;
}

/** Converte idade em anos para data de nascimento aproximada (DD/MM/AAAA). */
export function ageToBirthDateDisplay(age: number): string {
  const today = new Date();
  const birthYear = today.getFullYear() - age;
  const day = String(today.getDate()).padStart(2, "0");
  const month = String(today.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${birthYear}`;
}

export function formatDisplayDate(value?: string | null): string {
  if (!value) return "—";
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return apiDateToDisplay(trimmed);
  }
  return trimmed;
}

/**
 * Lê uma data da API. A API envia «DD/MM/AAAA HH:MM» na maioria dos campos e ISO
 * em alguns; `new Date()` trocaria o dia com o mês no primeiro formato.
 */
export function parseApiDate(value?: string | null): Date | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  const pt = /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T,]+(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(trimmed);
  if (pt) {
    const [day, month, year] = [Number(pt[1]), Number(pt[2]), Number(pt[3])];
    const date = new Date(year, month - 1, day, Number(pt[4] ?? 0), Number(pt[5] ?? 0), Number(pt[6] ?? 0));
    return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  }

  // Só data: meia-noite local, para não recuar um dia noutro fuso.
  const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const date = isoDay
    ? new Date(Number(isoDay[1]), Number(isoDay[2]) - 1, Number(isoDay[3]))
    : new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Instante em milissegundos, para ordenar; datas ilegíveis ficam no início. */
export function apiDateTime(value?: string | null): number {
  return parseApiDate(value)?.getTime() ?? 0;
}

/** Dia local no formato AAAA-MM-DD. */
export function toIsoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Data da API → AAAA-MM-DD (comparações e `<input type="date">`). */
export function apiDateToIsoDay(value?: string | null): string {
  const date = parseApiDate(value);
  return date ? toIsoDay(date) : "";
}

/** Data/hora da API → valor de `<input type="datetime-local">`. */
export function apiDateToDateTimeInput(value?: string | null): string {
  const date = parseApiDate(value);
  if (!date) return "";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${toIsoDay(date)}T${hours}:${minutes}`;
}

export function isToday(value?: string | null): boolean {
  const date = parseApiDate(value);
  return date !== null && toIsoDay(date) === toIsoDay(new Date());
}

export function formatDisplayTime(value?: string | null): string {
  const date = parseApiDate(value);
  return date ? date.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" }) : "—";
}

export function formatDisplayDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = parseApiDate(value);
  if (!date) return value;
  return date.toLocaleString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Só a data (dd/mm/aaaa), mesmo quando a API envia data e hora. */
export function soData(value: string | null | undefined): string {
  return formatDisplayDate(value).split(/[ ,]/)[0];
}
