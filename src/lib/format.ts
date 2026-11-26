import { CURRENCY, LOCALE, TIMEZONE } from "./constants";

const currencyFormatter = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: CURRENCY,
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatCurrency = (value: number) => currencyFormatter.format(value);

export function elapsedMinutes(isoDate: string, now: number) {
  return Math.max(0, Math.floor((now - Date.parse(isoDate)) / 60_000));
}

export function formatElapsed(minutes: number) {
  if (minutes < 1) return "recién";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `hace ${hours} h ${rest} min` : `hace ${hours} h`;
}

// Zona horaria explícita: servidor y navegador deben renderizar el mismo texto.
export const formatTime = (isoDate: string) =>
  new Date(isoDate).toLocaleTimeString(LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIMEZONE,
  });
