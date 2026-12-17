"use server";

import { revalidatePath } from "next/cache";
import { authorizeScheduleEditor, getCurrentAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { getWeekSchedule } from "@/lib/queries";
import { addDays, mondayOf, rangesOverlap } from "@/lib/schedule";
import { deleteShiftSchema, shiftSchema, weekSchema, type ShiftInput } from "@/lib/validations";
import type { ActionResult, WeekScheduleDTO } from "@/types";

const hasPrismaCode = (error: unknown, code: string) =>
  typeof error === "object" && error !== null && "code" in error && error.code === code;

const refresh = () => {
  revalidatePath("/gestion/admin/horarios");
  revalidatePath("/gestion");
};

// Cualquier cuenta activa puede consultar quién trabaja; solo administración y gastronómicos modifican.
export async function loadWeekSchedule(weekStart: string): Promise<ActionResult<WeekScheduleDTO>> {
  const access = await getCurrentAccess();
  if (!access.ok) return access;

  const parsed = weekSchema.safeParse({ weekStart });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  return { ok: true, data: await getWeekSchedule(parsed.data.weekStart) };
}

export async function saveShift(input: ShiftInput): Promise<ActionResult<WeekScheduleDTO>> {
  const authz = await authorizeScheduleEditor();
  if (!authz.ok) return authz;

  const parsed = shiftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { id, userId, date, startHour, endHour } = parsed.data;
  const day = new Date(date);

  const employee = await prisma.user.findFirst({
    where: { id: userId, isActive: true, role: { name: { not: "ADMIN" } } },
    select: { id: true },
  });
  if (!employee) return { ok: false, error: "El empleado no existe o no está activo." };

  const sameDay = await prisma.shift.findMany({
    where: { userId, date: day, ...(id ? { id: { not: id } } : {}) },
    select: { startHour: true, endHour: true },
  });
  if (sameDay.some((other) => rangesOverlap(other, { startHour, endHour }))) {
    return { ok: false, error: "El empleado ya tiene un turno que se superpone ese día." };
  }

  try {
    if (id) {
      await prisma.shift.update({ where: { id }, data: { userId, date: day, startHour, endHour } });
    } else {
      await prisma.shift.create({ data: { userId, date: day, startHour, endHour } });
    }
  } catch (error) {
    if (hasPrismaCode(error, "P2025")) return { ok: false, error: "El turno ya no existe." };
    throw error;
  }

  refresh();
  return { ok: true, data: await getWeekSchedule(date) };
}

export async function deleteShift(input: { id: string; weekStart: string }): Promise<ActionResult<WeekScheduleDTO>> {
  const authz = await authorizeScheduleEditor();
  if (!authz.ok) return authz;

  const parsed = deleteShiftSchema.safeParse({ id: input.id });
  const week = weekSchema.safeParse({ weekStart: input.weekStart });
  if (!parsed.success || !week.success) return { ok: false, error: "Solicitud inválida." };

  await prisma.shift.deleteMany({ where: { id: parsed.data.id } });

  refresh();
  return { ok: true, data: await getWeekSchedule(week.data.weekStart) };
}

// Repite los turnos de la semana anterior; omite los que se superponen con lo ya cargado.
export async function copyPreviousWeek(weekStart: string): Promise<ActionResult<WeekScheduleDTO & { copied: number }>> {
  const authz = await authorizeScheduleEditor();
  if (!authz.ok) return authz;

  const parsed = weekSchema.safeParse({ weekStart });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const monday = mondayOf(parsed.data.weekStart);
  const [previous, current, staff] = await Promise.all([
    getWeekSchedule(addDays(monday, -7)),
    getWeekSchedule(monday),
    prisma.user.findMany({
      where: { isActive: true, role: { name: { not: "ADMIN" } } },
      select: { id: true },
    }),
  ]);
  const activeIds = new Set(staff.map((s) => s.id));

  const created: { userId: string; date: Date; startHour: number; endHour: number }[] = [];
  const taken = [...current.shifts];
  for (const shift of previous.shifts) {
    if (!activeIds.has(shift.userId)) continue;
    const date = addDays(shift.date, 7);
    const overlaps = taken.some((t) => t.userId === shift.userId && t.date === date && rangesOverlap(t, shift));
    if (overlaps) continue;
    taken.push({ ...shift, date });
    created.push({ userId: shift.userId, date: new Date(date), startHour: shift.startHour, endHour: shift.endHour });
  }

  if (created.length > 0) await prisma.shift.createMany({ data: created });

  refresh();
  return { ok: true, data: { ...(await getWeekSchedule(monday)), copied: created.length } };
}
