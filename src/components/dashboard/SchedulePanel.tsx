"use client";

import { CalendarDays, Check, ChevronLeft, ChevronRight, Copy, Plus, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { copyPreviousWeek, deleteShift, loadWeekSchedule, saveShift } from "@/actions/schedule";
import { cn } from "@/lib/cn";
import { LOCALE, TIMEZONE } from "@/lib/constants";
import {
  addDays,
  CLOSE_HOUR,
  formatHour,
  formatRange,
  hourFraction,
  layoutOverlaps,
  mondayOf,
  OPEN_HOUR,
  todayKey,
  totalHours,
  uncoveredRanges,
  WEEKDAY_LABELS,
  weekDates,
} from "@/lib/schedule";
import type { ActionResult, ShiftDTO, StaffDTO, WeekScheduleDTO } from "@/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { useNow } from "./useNow";

interface Props {
  initial: WeekScheduleDTO;
  // Fecha de hoy (YYYY-MM-DD) en la zona horaria del negocio.
  today: string;
  // Solo se informa para quien puede cargar turnos.
  staff?: StaffDTO[];
}

interface Draft {
  id?: string;
  userId: string;
  date: string;
  startHour: number;
  endHour: number;
}

const START_HOURS = Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, i) => OPEN_HOUR + i);
const END_HOURS = START_HOURS.map((h) => h + 1);

// Alto de una hora en la grilla; los turnos se posicionan en píxeles a partir de este valor.
const HOUR_PX = 48;
const GRID_HEIGHT = (CLOSE_HOUR - OPEN_HOUR) * HOUR_PX;
const AXIS_HOURS = Array.from({ length: (CLOSE_HOUR - OPEN_HOUR) / 2 + 1 }, (_, i) => OPEN_HOUR + i * 2);
const GRID_COLUMNS = "grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]";
const HAIRLINE = "border-border/[0.07]";
// Duración sugerida al crear un turno desde un espacio libre.
const DEFAULT_SHIFT_HOURS = 4;
const ALL_TEAM = "all";

// Un tono por persona, estable entre semanas y entre roles (depende solo del id).
const HUES = [38, 200, 150, 280, 340, 170, 15, 230, 60, 310];
const hueOf = (userId: string) =>
  HUES[[...userId].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7) % HUES.length];
const shiftColors = (userId: string): React.CSSProperties => {
  const hue = hueOf(userId);
  return { borderLeftColor: `hsl(${hue} 85% 60%)`, backgroundColor: `hsl(${hue} 85% 55% / 0.2)` };
};

const formatShortDate = (dateKey: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", ...options }).format(new Date(`${dateKey}T00:00:00Z`));

export function SchedulePanel({ initial, today, staff }: Props) {
  const canEdit = staff !== undefined;
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [week, setWeek] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<ShiftDTO | null>(null);
  const [personFilter, setPersonFilter] = useState(ALL_TEAM);
  // Descarta respuestas de navegaciones anteriores si se cambia de semana rápido.
  const latestRequest = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const didAutoScroll = useRef(false);

  const now = useNow(60_000);
  // Con la pestaña abierta pasada la medianoche, "hoy" sigue al reloj y no al render del servidor.
  const todayNow = now === null ? today : todayKey(TIMEZONE, new Date(now));
  const nowHour = now === null ? null : hourFraction(TIMEZONE, new Date(now));

  const days = weekDates(week.weekStart);
  const currentWeek = mondayOf(todayNow);
  const isCurrentWeek = week.weekStart === currentWeek;

  // Quien solo consulta no recibe la lista de personal: se arma con quienes tienen turnos.
  const people = useMemo(() => {
    const byId = new Map<string, string>(staff?.map((s) => [s.id, s.name]));
    for (const shift of week.shifts) byId.set(shift.userId, shift.userName);
    return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, LOCALE));
  }, [staff, week.shifts]);

  const visibleShifts = personFilter === ALL_TEAM ? week.shifts : week.shifts.filter((s) => s.userId === personFilter);

  // Al abrir la semana en curso, la línea de la hora actual queda a la vista.
  useEffect(() => {
    if (didAutoScroll.current || nowHour === null || !isCurrentWeek) return;
    didAutoScroll.current = true;
    if (nowHour >= OPEN_HOUR && nowHour < CLOSE_HOUR && scroller.current) {
      scroller.current.scrollTop = Math.max(0, (nowHour - OPEN_HOUR) * HOUR_PX - HOUR_PX * 2);
    }
  }, [nowHour, isCurrentWeek]);

  const apply = (result: ActionResult<WeekScheduleDTO>) => {
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    if (result.data) setWeek({ weekStart: result.data.weekStart, shifts: result.data.shifts });
    return true;
  };

  const goTo = (weekStart: string) => {
    const request = ++latestRequest.current;
    startTransition(async () => {
      const result = await loadWeekSchedule(weekStart);
      if (request === latestRequest.current) apply(result);
    });
  };

  const openNew = (date: string, startHour = OPEN_HOUR, endHour = CLOSE_HOUR) =>
    setDraft({ userId: staff?.[0]?.id ?? "", date, startHour, endHour });

  const openEdit = ({ id, userId, date, startHour, endHour }: ShiftDTO) =>
    setDraft({ id, userId, date, startHour, endHour });

  const onSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!draft) return;
    startTransition(async () => {
      if (apply(await saveShift(draft))) {
        setDraft(null);
        toast.success(draft.id ? "Turno actualizado." : "Turno agregado.");
      }
    });
  };

  const onDelete = () => {
    if (!toDelete) return;
    startTransition(async () => {
      if (apply(await deleteShift({ id: toDelete.id, weekStart: week.weekStart }))) {
        setToDelete(null);
        setDraft(null);
        toast.success("Turno eliminado.");
      }
    });
  };

  const onCopy = () =>
    startTransition(async () => {
      const result = await copyPreviousWeek(week.weekStart);
      if (!apply(result) || !result.ok) return;
      const copied = result.data?.copied ?? 0;
      toast.success(copied > 0 ? `Se copiaron ${copied} turnos de la semana anterior.` : "No había turnos para copiar.");
    });

  const endLabel = formatShortDate(days[6], { day: "numeric", month: "short", year: "numeric" });
  const sameMonth = days[0].slice(0, 7) === days[6].slice(0, 7);
  const rangeLabel = `${formatShortDate(days[0], sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" })} – ${endLabel}`;

  return (
    <section aria-labelledby="schedule-title" className="space-y-4">
      <div>
        <h2 id="schedule-title" className="flex items-center gap-2 text-2xl font-extrabold">
          <CalendarDays aria-hidden="true" className="h-6 w-6" />
          Horarios
        </h2>
        <p className="text-sm text-fg/70">
          Atención de {formatHour(OPEN_HOUR)} a {formatHour(CLOSE_HOUR)} h, de lunes a domingo.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
          <button
            type="button"
            className="chip"
            disabled={pending || isCurrentWeek}
            onClick={() => goTo(currentWeek)}
          >
            Hoy
          </button>
          <div className="flex items-center">
            <button
              type="button"
              className="btn-icon"
              aria-label="Semana anterior"
              disabled={pending}
              onClick={() => goTo(addDays(week.weekStart, -7))}
            >
              <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="btn-icon"
              aria-label="Semana siguiente"
              disabled={pending}
              onClick={() => goTo(addDays(week.weekStart, 7))}
            >
              <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
          <p className="flex items-center gap-2 text-lg font-bold" aria-live="polite">
            {rangeLabel}
            {pending && <Spinner />}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div>
            <label htmlFor="schedule-person" className="sr-only">Filtrar por integrante</label>
            <select
              id="schedule-person"
              className="input w-auto"
              value={personFilter}
              onChange={(e) => setPersonFilter(e.target.value)}
            >
              <option value={ALL_TEAM}>Todo el equipo</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          {canEdit && (
            <>
              <button type="button" className="btn-secondary" disabled={pending} onClick={onCopy}>
                <Copy aria-hidden="true" className="h-4 w-4" />
                Copiar semana anterior
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={pending}
                onClick={() => openNew(days.includes(todayNow) ? todayNow : days[0])}
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Agregar turno
              </button>
            </>
          )}
        </div>
      </div>

      {/* Scroll propio en ambos ejes: en pantallas chicas la grilla se desliza sin romperse y la cabecera queda fija. */}
      <div
        ref={scroller}
        className={cn(
          "max-h-[75dvh] overflow-auto overscroll-contain scroll-smooth rounded-xl border bg-surface shadow-card",
          HAIRLINE,
        )}
      >
        <div className="min-w-[56rem]">
          <div className={cn("sticky top-0 z-30 grid border-b bg-surface", GRID_COLUMNS, HAIRLINE)}>
            <div className="sticky left-0 z-10 bg-surface" />
            {days.map((date, index) => {
              const isToday = date === todayNow;
              const dayShifts = week.shifts.filter((s) => s.date === date);
              const gaps = uncoveredRanges(dayShifts);
              const missing = totalHours(gaps);
              return (
                <div
                  key={date}
                  className={cn("flex flex-col items-center gap-1 border-l px-1 py-2", HAIRLINE, isToday && "bg-primary/[0.04]")}
                >
                  <span className={cn("text-[11px] font-bold uppercase tracking-wider", isToday ? "text-primary" : "text-muted")}>
                    {WEEKDAY_LABELS[index].slice(0, 3)}
                  </span>
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold tabular-nums",
                      isToday ? "bg-primary text-on-primary" : "text-fg",
                    )}
                    aria-label={`${WEEKDAY_LABELS[index]} ${formatShortDate(date, { day: "numeric", month: "long" })}${isToday ? ", hoy" : ""}`}
                  >
                    {formatShortDate(date, { day: "numeric" })}
                  </span>
                  {missing === 0 ? (
                    <span className="inline-flex h-5 items-center gap-1 text-[10px] font-semibold text-muted">
                      <Check aria-hidden="true" className="h-3 w-3" />
                      Cubierto
                    </span>
                  ) : (
                    <span
                      className="inline-flex h-5 items-center gap-1 rounded-full bg-danger/10 px-2 text-[10px] font-bold text-danger"
                      title={`Sin cobertura: ${gaps.map(formatRange).join(", ")}`}
                      aria-label={`Sin cobertura: ${gaps.map(formatRange).join(", ")}`}
                    >
                      <TriangleAlert aria-hidden="true" className="h-3 w-3" />
                      {dayShifts.length === 0 ? "Sin turnos" : `${missing} h libres`}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className={cn("grid pb-3", GRID_COLUMNS)}>
            <div className="sticky left-0 z-20 bg-surface" style={{ height: GRID_HEIGHT }} aria-hidden="true">
              {AXIS_HOURS.map((hour, index) => (
                <span
                  key={hour}
                  className={cn(
                    "absolute right-2 text-[11px] font-medium tabular-nums text-muted",
                    index === 0 ? "translate-y-1" : "-translate-y-1/2",
                  )}
                  style={{ top: (hour - OPEN_HOUR) * HOUR_PX }}
                >
                  {formatHour(hour)}
                </span>
              ))}
            </div>

            {days.map((date, index) => {
              const isToday = date === todayNow;
              const laidOut = layoutOverlaps(visibleShifts.filter((s) => s.date === date));
              return (
                <div
                  key={date}
                  role="group"
                  aria-label={WEEKDAY_LABELS[index]}
                  className={cn("relative border-l", HAIRLINE, isToday && "bg-primary/[0.04]")}
                  style={{ height: GRID_HEIGHT }}
                >
                  {START_HOURS.map((hour) =>
                    canEdit ? (
                      <button
                        key={hour}
                        type="button"
                        tabIndex={-1}
                        aria-hidden="true"
                        disabled={pending}
                        title={`Agregar turno · ${WEEKDAY_LABELS[index]} ${formatHour(hour)}`}
                        onClick={() => openNew(date, hour, Math.min(hour + DEFAULT_SHIFT_HOURS, CLOSE_HOUR))}
                        className={cn(
                          "block w-full cursor-pointer border-b transition-colors hover:bg-fg/5",
                          HAIRLINE,
                        )}
                        style={{ height: HOUR_PX }}
                      />
                    ) : (
                      <div key={hour} className={cn("w-full border-b", HAIRLINE)} style={{ height: HOUR_PX }} />
                    ),
                  )}

                  {/* La capa deja pasar los clics a las celdas libres; solo los turnos los capturan. */}
                  <div className="pointer-events-none absolute inset-0">
                    {laidOut.map(({ item: shift, lane, lanes }) => {
                      const label = `${shift.userName}, ${formatRange(shift)}`;
                      const className =
                        "pointer-events-auto absolute z-10 overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-left text-xs leading-tight";
                      const style: React.CSSProperties = {
                        top: (shift.startHour - OPEN_HOUR) * HOUR_PX + 1,
                        height: (shift.endHour - shift.startHour) * HOUR_PX - 2,
                        left: `calc(${(lane / lanes) * 100}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                        ...shiftColors(shift.userId),
                      };
                      const content = (
                        <>
                          <span className="block break-words font-bold text-fg">{shift.userName}</span>
                          <span className="block tabular-nums text-fg/80">{formatRange(shift)}</span>
                        </>
                      );
                      return canEdit ? (
                        <button
                          key={shift.id}
                          type="button"
                          title={label}
                          aria-label={`${label}. Editar turno`}
                          onClick={() => openEdit(shift)}
                          className={cn(className, "transition hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
                          style={style}
                        >
                          {content}
                        </button>
                      ) : (
                        <div key={shift.id} title={label} className={className} style={style}>
                          {content}
                        </div>
                      );
                    })}

                    {isToday && nowHour !== null && nowHour >= OPEN_HOUR && nowHour < CLOSE_HOUR && (
                      <div
                        className="absolute inset-x-0 z-20 h-0.5 bg-danger"
                        style={{ top: (nowHour - OPEN_HOUR) * HOUR_PX - 1 }}
                        role="presentation"
                      >
                        <span className="absolute -left-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-danger" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {canEdit && (
        <p className="text-xs text-fg/70">Tocá un espacio libre para agregar un turno, o un turno para editarlo.</p>
      )}

      {canEdit && (
        <Sheet
          open={draft !== null}
          onClose={() => setDraft(null)}
          title={draft?.id ? "Editar turno" : "Agregar turno"}
          description={
            draft
              ? `${WEEKDAY_LABELS[days.indexOf(draft.date)] ?? ""} ${formatShortDate(draft.date, { day: "numeric", month: "long" })}`
              : undefined
          }
        >
          {draft && (
            <form onSubmit={onSave} className="space-y-4">
              {staff.length === 0 ? (
                <p className="text-sm text-fg/80">
                  No hay empleados activos. Crea usuarios con rol Gastronómico u Operador desde la sección Usuarios.
                </p>
              ) : (
                <>
                  <div>
                    <label htmlFor="shift-user" className="label">Empleado</label>
                    <select
                      id="shift-user"
                      className="input"
                      value={draft.userId}
                      onChange={(e) => setDraft({ ...draft, userId: e.target.value })}
                    >
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="shift-start" className="label">Desde</label>
                      <select
                        id="shift-start"
                        className="input"
                        value={draft.startHour}
                        onChange={(e) => setDraft({ ...draft, startHour: Number(e.target.value) })}
                      >
                        {START_HOURS.map((h) => (
                          <option key={h} value={h}>{formatHour(h)}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="shift-end" className="label">Hasta</label>
                      <select
                        id="shift-end"
                        className="input"
                        value={draft.endHour}
                        onChange={(e) => setDraft({ ...draft, endHour: Number(e.target.value) })}
                      >
                        {END_HOURS.map((h) => (
                          <option key={h} value={h}>{formatHour(h)}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                {draft.id ? (
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={pending}
                    onClick={() => setToDelete(week.shifts.find((s) => s.id === draft.id) ?? null)}
                  >
                    Eliminar
                  </button>
                ) : (
                  <span />
                )}
                <button type="submit" className="btn-primary" disabled={pending || staff.length === 0}>
                  {pending && <Spinner />}
                  Guardar
                </button>
              </div>
            </form>
          )}
        </Sheet>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Eliminar turno"
        description={toDelete ? `Se eliminará el turno de ${toDelete.userName} (${formatRange(toDelete)}).` : ""}
        confirmLabel="Eliminar"
        pending={pending}
        onConfirm={onDelete}
        onClose={() => setToDelete(null)}
      />
    </section>
  );
}
