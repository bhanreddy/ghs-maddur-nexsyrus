import type { ActionCenterItem } from "../../../services/governanceService";
import type { DashboardIcon } from "../primitives";
import type { Place } from "./geometry";

export type Link = {
  label: string;
  icon: DashboardIcon;
  route: string;
  count?: number | null;
  critical?: boolean;
  detail?: string;
};
export type Counts = {
  leaves?: number | null;
  admissions?: number | null;
  complaints?: number | null;
  access?: number | null;
  staff?: number;
  total?: number;
  attendance?: number | string | null;
};
export type Destination = Place | "reports" | "attendance" | "queue";

export function campusLinks(
  counts: Counts,
  enabled: (route: string) => boolean,
  has: (permission: string) => boolean,
  queue: ActionCenterItem[],
) {
  const available = (route: string, ...perms: string[]) =>
    enabled(route) && (!perms.length || perms.some(has));
  const office: Link[] = [];
  if (available("/admin/leaves", "leaves.approve") && has("leaves.view"))
    office.push({
      label: "Staff leave",
      icon: "time-outline",
      route: "/admin/leaves",
      count: counts.leaves ?? null,
    });
  if (available("/admin/admissions", "admissions.view"))
    office.push({
      label: "Admission enquiries",
      icon: "person-add-outline",
      route: "/admin/admissions",
      count: counts.admissions ?? null,
    });
  if (available("/admin/complaints", "complaints.view"))
    office.push({
      label: "Open complaints",
      icon: "chatbubbles-outline",
      route: "/admin/complaints",
      count: counts.complaints ?? null,
    });
  if (available("/admin/access-requests", "admin.manage"))
    office.push({
      label: "Access requests",
      icon: "key-outline",
      route: "/admin/access-requests",
      count: counts.access ?? null,
    });
  const known = office.reduce((n, item) => n + (item.count ?? 0), 0);
  const unknown = office.some((row) => row.count === null);
  const summary = !office.length
    ? "Attention queue"
    : unknown
      ? known
        ? `${known}+ pending`
        : "Check status"
      : `${known} pending`;
  const student: Link[] = available(
    "/admin/analytics/average-attendance",
    "attendance.view",
    "attendance.manage",
  )
    ? [
        {
          label: "Student attendance",
          icon: "people-outline",
          detail: "Period average",
          route: "/admin/analytics/average-attendance",
        },
      ]
    : [];
  const staff: Link[] = available("/admin/attendance", "staff_attendance.view", "staff_attendance.manage")
    ? [{ label: "Staff attendance", icon: "briefcase-outline", route: "/admin/attendance" }]
    : [];
  const classrooms: Link[] = [...student];
  if (available("/admin/academics"))
    classrooms.push({ label: "Academics", icon: "school-outline", route: "/admin/academics" });
  const reports: Link[] = [];
  if (available("/admin/reports"))
    reports.push({ label: "Reports", icon: "document-text-outline", route: "/admin/reports" });
  if (available("/admin/exam-analytics"))
    reports.push({ label: "Exam analytics", icon: "bar-chart-outline", route: "/admin/exam-analytics" });
  const transport: Link[] = [];
  if (available("/admin/transport", "transport.view", "transport.manage"))
    transport.push({ label: "Transport", icon: "bus-outline", route: "/admin/transport" });
  if (available("/admin/live-bus-tracking", "transport.view", "transport.manage"))
    transport.push({ label: "Live bus tracking", icon: "locate-outline", route: "/admin/live-bus-tracking" });
  const events: Link[] = available("/admin/events")
    ? [{ label: "Sports & events", icon: "trophy-outline", route: "/admin/events" }]
    : [];
  const allowedQueue = queue.filter((item) => {
    const path = item.action_url?.split("?")[0];
    if (!path) return true;
    if (["/admin/leaves", "/admin/admissions", "/admin/complaints", "/admin/access-requests"].includes(path))
      return office.some((row) => row.route === path);
    return enabled(path);
  });
  const attention: Link[] = allowedQueue.map((item) => ({
    label: item.title,
    icon: item.severity === "CRITICAL" ? "alert-circle-outline" : "arrow-forward-outline",
    critical: item.severity === "CRITICAL",
    route: item.action_url || "",
    detail: item.description,
    count: item.count,
  }));
  const critical = attention.filter((row) => row.critical);
  const groups: Record<Destination, Link[]> = {
    office,
    staff,
    classrooms,
    transport,
    events,
    reports,
    attendance: [...student, ...staff],
    admissions: office.filter((item) => item.route === "/admin/admissions"),
    queue: attention,
  };
  return {
    groups,
    critical,
    known,
    summary,
    allowedQueue,
    student: student.length > 0,
    fees: available("/admin/finance", "fees.view", "fees.collect", "reports.financial"),
    calendar: available("/admin/calendar"),
  };
}
export type CampusLinks = ReturnType<typeof campusLinks>;
