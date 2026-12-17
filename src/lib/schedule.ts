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

export function totalHours(ranges: readonly HourRange[]): number {
  return ranges.reduce((sum, r) => sum + (r.endHour - r.startHour), 0);
}

// Hora local del negocio como fracción (18:30 → 18.5).
export function hourFraction(timeZone: string = TIMEZONE, now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get("hour") + get("minute") / 60;
}

export interface Lane<T> {
  item: T;
  lane: number;
  lanes: number;
}

// Reparte turnos que se superponen en carriles lado a lado, como un calendario:
// cada grupo de turnos encadenados comparte el ancho entre sus carriles.
export function layoutOverlaps<T extends HourRange>(items: readonly T[]): Lane<T>[] {
  const sorted = [...items].sort((a, b) => a.startHour - b.startHour || a.endHour - b.endHour);
  const result: Lane<T>[] = [];
  let cluster: Lane<T>[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    for (const entry of cluster) entry.lanes = laneEnds.length;
    result.push(...cluster);
    cluster = [];
    laneEnds = [];
  };

  for (const item of sorted) {
    if (item.startHour >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= item.startHour);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = item.endHour;
    clusterEnd = cluster.length === 0 ? item.endHour : Math.max(clusterEnd, item.endHour);
    cluster.push({ item, lane, lanes: 1 });
  }
  flush();
  return result;
}