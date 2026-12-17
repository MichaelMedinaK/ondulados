import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { SchedulePanel } from "@/components/dashboard/SchedulePanel";
import { authorizeAdmin } from "@/lib/authz";
import { getCurrentWeekSchedule, getStaff } from "@/lib/queries";
import { todayKey } from "@/lib/schedule";

export default async function SchedulePage() {
  const authz = await authorizeAdmin();
  if (!authz.ok) redirect("/gestion");

  const [schedule, staff] = await Promise.all([getCurrentWeekSchedule(), getStaff()]);

  return (
    <AdminShell name={authz.user.name} section="schedule" wide>
      <SchedulePanel initial={schedule} today={todayKey()} staff={staff} />
    </AdminShell>
  );
}
