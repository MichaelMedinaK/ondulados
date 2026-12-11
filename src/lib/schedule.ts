import { TIMEZONE } from "./constants";

// El local trabaja de 8:00 a 00:00 (hora 24).
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 24;

export const WEEKDAY_LABELS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

export interface HourRange {
  startHour: number;
  endHour: number;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateKey(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Lunes de la semana que contiene la fecha dada.
export function mondayOf(dateKey: string): string {
  const day = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  return addDays(dateKey, -((day + 6) % 7));
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function todayKey(timeZone: string = TIMEZONE, now: Date = new Date()): string {
  // en-CA formatea como YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function formatHour(hour: number): string {
  return `${String(hour % 24).padStart(2, "0")}:00`;
}

export function formatRange({ startHour, endHour }: HourRange): string {
  return `${formatHour(startHour)} – ${formatHour(endHour)}`;
}

export function rangesOverlap(a: HourRange, b: HourRange): boolean {
  return a.startHour < b.endHour && b.startHour < a.endHour;
}

// Tramos del horario de atención que ningún turno cubre.
export function uncoveredRanges(shifts: readonly HourRange[]): HourRange[] {
  const gaps: HourRange[] = [];
  let cursor = OPEN_HOUR;
  for (const { startHour, endHour } of [...shifts].sort((a, b) => a.startHour - b.startHour)) {
    if (startHour > cursor) gaps.push({ startHour: cursor, endHour: startHour });
    cursor = Math.max(cursor, endHour);
  }
  if (cursor < CLOSE_HOUR) gaps.push({ startHour: cursor, endHour: CLOSE_HOUR });
  return gaps;
}
