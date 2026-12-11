"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Copy, Plus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { copyPreviousWeek, deleteShift, loadWeekSchedule, saveShift } from "@/actions/schedule";
import { cn } from "@/lib/cn";
import { LOCALE } from "@/lib/constants";
import {
  addDays,
  CLOSE_HOUR,
  formatHour,
  formatRange,
  mondayOf,
  OPEN_HOUR,
  uncoveredRanges,
  WEEKDAY_LABELS,
  weekDates,
} from "@/lib/schedule";
import type { ActionResult, ShiftDTO, StaffDTO, WeekScheduleDTO } from "@/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Sheet } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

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

const formatShortDate = (dateKey: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", ...options }).format(new Date(`${dateKey}T00:00:00Z`));

export function SchedulePanel({ initial, today, staff }: Props) {
  const canEdit = staff !== undefined;
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [week, setWeek] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toDelete, setToDelete] = useState<ShiftDTO | null>(null);
  // Descarta respuestas de navegaciones anteriores si se cambia de semana rápido.
  const latestRequest = useRef(0);

  const days = weekDates(week.weekStart);
  const currentWeek = mondayOf(today);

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

  const openNew = (date: string) =>
    setDraft({ userId: staff?.[0]?.id ?? "", date, startHour: OPEN_HOUR, endHour: CLOSE_HOUR });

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

  const rangeLabel = `${formatShortDate(days[0], { day: "numeric", month: "short" })} – ${formatShortDate(days[6], {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;

  return (
    <section aria-labelledby="schedule-title" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="schedule-title" className="flex items-center gap-2 text-2xl font-extrabold">
            <CalendarDays aria-hidden="true" className="h-6 w-6" />
            Horarios
          </h2>
          <p className="text-sm text-fg/70">
            Atención de {formatHour(OPEN_HOUR)} a {formatHour(CLOSE_HOUR)} h, de lunes a domingo.
          </p>
        </div>
        {canEdit && (
          <button type="button" className="btn-secondary" disabled={pending} onClick={onCopy}>
            <Copy aria-hidden="true" className="h-4 w-4" />
            Copiar semana anterior
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2" aria-busy={pending}>
        <button
          type="button"
          className="btn-icon"
          aria-label="Semana anterior"
          disabled={pending}
          onClick={() => goTo(addDays(week.weekStart, -7))}
        >
          <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <div className="flex flex-col items-center gap-1 sm:flex-row sm:gap-3">
          <p className="flex items-center gap-2 font-bold" aria-live="polite">
            {rangeLabel}
            {pending && <Spinner />}
          </p>
          {week.weekStart !== currentWeek && (
            <button type="button" className="chip" disabled={pending} onClick={() => goTo(currentWeek)}>
              Ir a esta semana
            </button>
          )}
        </div>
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

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {days.map((date, index) => {
          const shifts = week.shifts.filter((s) => s.date === date);
          const gaps = shifts.length > 0 ? uncoveredRanges(shifts) : [];
          const isToday = date === today;
          return (
            <li key={date} className={cn("card flex flex-col gap-2 p-3", isToday && "ring-2 ring-amber")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-extrabold">{WEEKDAY_LABELS[index]}</h3>
                  <p className="text-xs font-semibold text-fg/70">
                    {formatShortDate(date, { day: "numeric", month: "short" })}
                    {isToday && " · Hoy"}
                  </p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    className="btn-icon -mr-1 -mt-1"
                    aria-label={`Agregar turno el ${WEEKDAY_LABELS[index].toLowerCase()}`}
                    title="Agregar turno"
                    disabled={pending}
                    onClick={() => openNew(date)}
                  >
                    <Plus aria-hidden="true" className="h-5 w-5" />
                  </button>
                )}
              </div>

              {shifts.length === 0 ? (
                <p className="text-sm text-fg/60">Sin turnos</p>
              ) : (
                <ul className="space-y-1.5">
                  {shifts.map((shift) => {
                    const content = (
                      <>
                        <span className="block truncate text-sm font-bold">{shift.userName}</span>
                        <span className="block text-xs font-semibold tabular-nums text-fg/80">{formatRange(shift)}</span>
                      </>
                    );
                    return (
                      <li key={shift.id}>
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => openEdit(shift)}
                            className="w-full rounded-lg bg-amber/10 px-2.5 py-1.5 text-left transition hover:bg-amber/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            {content}
                          </button>
                        ) : (
                          <div className="rounded-lg bg-amber/10 px-2.5 py-1.5">{content}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {gaps.length > 0 && (
                <p className="mt-auto text-xs font-bold text-danger">
                  Sin cobertura: {gaps.map(formatRange).join(", ")}
                </p>
              )}
            </li>
          );
        })}
      </ol>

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
