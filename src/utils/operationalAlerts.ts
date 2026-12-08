import type {
  ActiveTab,
  Business,
  FieldReport,
  Resident,
  ScheduleEvent,
  TaskItem,
} from "../types";
import { getSlaStatus } from "../data/reportConfig";

export type OperationalAlertSeverity = "critical" | "warning" | "info";
export type OperationalAlertCategory =
  | "residency"
  | "reports"
  | "tasks"
  | "schedules"
  | "pccc"
  | "approvals";

export interface OperationalAlertItem {
  id: string;
  severity: OperationalAlertSeverity;
  category: OperationalAlertCategory;
  title: string;
  subtitle: string;
  count: number;
  badge: string;
  tab: ActiveTab;
  targetPath: string;
}

export interface OperationalAlertsInput {
  residents: Resident[];
  businesses: Business[];
  reports: FieldReport[];
  tasks: TaskItem[];
  schedules: ScheduleEvent[];
  pendingAccountsCount?: number;
  now?: Date;
}

export interface OperationalAlertsSummary {
  expiredTempCount: number;
  urgent15TempCount: number;
  expiring16To30TempCount: number;
  expiring30TempCount: number;
  overdueReportsCount: number;
  unacceptedOver48hReportsCount: number;
  unresolvedOver7dReportsCount: number;
  warningReportsCount: number;
  overdueTasksCount: number;
  upcomingSchedules24hCount: number;
  pcccNotCertifiedCount: number;
  pcccOverdue180dCount: number;
  pcccTotalAlertCount: number;
  hostelPcccAlertCount: number;
  pendingAccountsCount: number;
  totalCriticalCount: number;
  totalWarningCount: number;
  totalActionableCount: number;
  alerts: OperationalAlertItem[];
  overdueReportIds: string[];
  overdueTaskIds: string[];
  upcomingScheduleIds: string[];
  pcccAlertBusinessIds: string[];
}

const MS_PER_HOUR = 3600 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/**
 * Parses common Vietnamese & ISO date/datetime formats:
 * - "YYYY-MM-DD", "YYYY-MM-DDTHH:mm:ss..."
 * - "DD/MM/YYYY"
 * - "HH:mm DD/MM/YYYY" or "DD/MM/YYYY HH:mm" or "HH:mm, DD/MM/YYYY"
 */
export function parseFlexibleDate(raw?: string | null): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;

  // HH:mm DD/MM/YYYY or HH:mm, DD/MM/YYYY
  const timeFirst = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?[,\s-]+(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (timeFirst) {
    const [, hh, mm, ss, dd, mo, yyyy] = timeFirst;
    const d = new Date(
      Number(yyyy),
      Number(mo) - 1,
      Number(dd),
      Number(hh),
      Number(mm),
      Number(ss || 0)
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // DD/MM/YYYY HH:mm or DD/MM/YYYY
  const vnDate = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[,\sT-]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (vnDate) {
    const [, dd, mo, yyyy, hh, mm, ss] = vnDate;
    const d = new Date(
      Number(yyyy),
      Number(mo) - 1,
      Number(dd),
      hh ? Number(hh) : 0,
      mm ? Number(mm) : 0,
      ss ? Number(ss) : 0
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // YYYY-MM-DD (date-only -> local midnight to avoid UTC timezone shift)
  const isoDateOnly = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDateOnly) {
    const [, yyyy, mo, dd] = isoDateOnly;
    const d = new Date(Number(yyyy), Number(mo) - 1, Number(dd), 0, 0, 0, 0);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Full ISO timestamp
  const parsedMs = Date.parse(s);
  if (!Number.isNaN(parsedMs)) {
    return new Date(parsedMs);
  }
  return null;
}

export function getStartOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

/**
 * Returns integer days from `now` (start of day) to `targetDateStr` (start of day).
 * Negative => already expired/past; 0 => today; Positive => days remaining.
 */
export function getDaysUntilDate(targetDateStr?: string | null, now: Date = new Date()): number | null {
  const parsed = parseFlexibleDate(targetDateStr);
  if (!parsed) return null;
  const todayStart = getStartOfDay(now).getTime();
  const targetStart = getStartOfDay(parsed).getTime();
  return Math.round((targetStart - todayStart) / MS_PER_DAY);
}

/**
 * Returns integer days elapsed since `pastDateStr` up to `now` (start of day).
 */
export function getDaysSinceDate(pastDateStr?: string | null, now: Date = new Date()): number | null {
  const daysUntil = getDaysUntilDate(pastDateStr, now);
  return daysUntil === null ? null : -daysUntil;
}

function getLatestInspectionDate(business: Business): { dateStr?: string; result?: string } {
  const inspections = Array.isArray(business.inspections) ? business.inspections : [];
  if (inspections.length === 0) return {};

  let best = inspections[0];
  let bestMs = parseFlexibleDate(best?.date)?.getTime() ?? -Infinity;

  for (let i = 1; i < inspections.length; i++) {
    const cur = inspections[i];
    const curMs = parseFlexibleDate(cur?.date)?.getTime() ?? -Infinity;
    if (curMs > bestMs) {
      best = cur;
      bestMs = curMs;
    }
  }
  return { dateStr: best?.date, result: best?.result };
}

function parseScheduleStartTime(schedule: ScheduleEvent): Date | null {
  const baseDate = parseFlexibleDate(schedule.date);
  if (!baseDate) return null;

  const timeMatch = String(schedule.time || "").match(/(\d{1,2}):(\d{2})/);
  if (timeMatch) {
    return new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      Number(timeMatch[1]),
      Number(timeMatch[2]),
      0,
      0
    );
  }
  // Fallback time by session period
  const fallbackHour =
    schedule.sessionPeriod === "Chiều" ? 14 : schedule.sessionPeriod === "Tối" ? 18 : 8;
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    fallbackHour,
    0,
    0,
    0
  );
}

/**
 * Pure computation engine for Smart Operational SLA & Alert Center (Desktop Dashboard + Mobile Staff Home).
 */
export function computeOperationalAlerts(
  input: OperationalAlertsInput
): OperationalAlertsSummary {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const todayStartMs = getStartOfDay(now).getTime();

  // 1. Temporary Residency Expiry (Expired < 0d, Urgent <= 15d, Expiring 16-30d)
  let expiredTempCount = 0;
  let urgent15TempCount = 0;
  let expiring16To30TempCount = 0;

  for (const r of input.residents || []) {
    if (r.status !== "Tạm trú" || !r.temporaryExpDate) continue;
    const daysLeft = getDaysUntilDate(r.temporaryExpDate, now);
    if (daysLeft === null) continue;
    if (daysLeft < 0) {
      expiredTempCount++;
    } else if (daysLeft <= 15) {
      urgent15TempCount++;
    } else if (daysLeft <= 30) {
      expiring16To30TempCount++;
    }
  }
  const expiring30TempCount = urgent15TempCount + expiring16To30TempCount;

  // 2. Field Reports 1022 SLA (>48h unaccepted / >7d unresolved / priority SLA overdue)
  let unacceptedOver48hReportsCount = 0;
  let unresolvedOver7dReportsCount = 0;
  let warningReportsCount = 0;
  const overdueReportIds: string[] = [];

  for (const rep of input.reports || []) {
    if (rep.status === "Đã giải quyết") continue;
    const reportedDate =
      parseFlexibleDate(rep.reportedAt) || parseFlexibleDate(rep.createdAt);
    const ageHours = reportedDate ? (nowMs - reportedDate.getTime()) / MS_PER_HOUR : 0;

    const isUnacceptedOver48h = rep.status === "Đã tiếp nhận" && ageHours > 48;
    const isUnresolvedOver7d = ageHours > 7 * 24;
    const sla = getSlaStatus(rep, nowMs);

    if (isUnacceptedOver48h) unacceptedOver48hReportsCount++;
    if (isUnresolvedOver7d) unresolvedOver7dReportsCount++;

    if (sla.state === "overdue" || isUnacceptedOver48h || isUnresolvedOver7d) {
      overdueReportIds.push(rep.id);
    } else if (sla.state === "warning") {
      warningReportsCount++;
    }
  }
  const overdueReportsCount = overdueReportIds.length;

  // 3. Overdue Tasks (deadline < todayStart && status !== "Hoàn thành")
  const overdueTaskIds: string[] = [];
  for (const task of input.tasks || []) {
    if (task.status === "Hoàn thành") continue;
    const deadlineDate = parseFlexibleDate(task.deadline);
    if (!deadlineDate) continue;
    const deadlineDayMs = getStartOfDay(deadlineDate).getTime();
    if (deadlineDayMs < todayStartMs) {
      overdueTaskIds.push(task.id);
    }
  }
  const overdueTasksCount = overdueTaskIds.length;

  // 4. Schedules / Meetings within next 24 hours
  const upcomingScheduleIds: string[] = [];
  const next24hMs = nowMs + 24 * MS_PER_HOUR;
  const gracePastMs = nowMs - 2 * MS_PER_HOUR; // include ongoing meeting started <= 2h ago

  for (const sch of input.schedules || []) {
    if (
      sch.relevanceTier === "ward_reference" ||
      sch.status === "Đã kết thúc" ||
      sch.status === "Đã hoãn"
    ) {
      continue;
    }
    const startDt = parseScheduleStartTime(sch);
    if (!startDt) continue;
    const startMs = startDt.getTime();
    if (startMs >= gracePastMs && startMs <= next24hMs) {
      upcomingScheduleIds.push(sch.id);
    }
  }
  const upcomingSchedules24hCount = upcomingScheduleIds.length;

  // 5. PCCC & Accommodation Re-inspection (> 180 days or safetyCertified !== true or failed latest check)
  let pcccNotCertifiedCount = 0;
  let pcccOverdue180dCount = 0;
  let hostelPcccAlertCount = 0;
  const pcccAlertBusinessIds: string[] = [];

  for (const biz of input.businesses || []) {
    if (biz.status === "Tạm ngưng") continue;
    const latestInsp = getLatestInspectionDate(biz);
    const daysSinceInsp = latestInsp.dateStr
      ? getDaysSinceDate(latestInsp.dateStr, now)
      : null;

    const isNotCertified =
      biz.safetyCertified !== true ||
      (Boolean(latestInsp.result) && latestInsp.result !== "Đạt chuẩn");
    const isOverdue180d = daysSinceInsp !== null && daysSinceInsp > 180;

    if (isNotCertified) pcccNotCertifiedCount++;
    if (isOverdue180d) pcccOverdue180dCount++;

    if (isNotCertified || isOverdue180d) {
      pcccAlertBusinessIds.push(biz.id);
      if (biz.isAccommodation) {
        hostelPcccAlertCount++;
      }
    }
  }
  const pcccTotalAlertCount = pcccAlertBusinessIds.length;

  // 6. Pending Staff / Citizen Accounts awaiting approval
  const pendingAccountsCount = Math.max(0, Number(input.pendingAccountsCount || 0));

  // Build prioritized actionable alert items
  const alerts: OperationalAlertItem[] = [];

  if (expiredTempCount > 0) {
    alerts.push({
      id: "alert-temp-expired",
      severity: "critical",
      category: "residency",
      title: `Tạm trú đã quá hạn: ${expiredTempCount.toLocaleString("vi-VN")} nhân khẩu`,
      subtitle: "Cần phối hợp CSKV & chủ trọ xác minh cư trú ngay",
      count: expiredTempCount,
      badge: "Quá hạn",
      tab: "residents",
      targetPath: "/dashboard/residents?expiry=expired",
    });
  }

  if (overdueReportsCount > 0) {
    const detailParts: string[] = [];
    if (unacceptedOver48hReportsCount > 0) {
      detailParts.push(`${unacceptedOver48hReportsCount} vụ >48h chưa xử lý`);
    }
    if (unresolvedOver7dReportsCount > 0) {
      detailParts.push(`${unresolvedOver7dReportsCount} vụ >7 ngày chưa đóng`);
    }
    alerts.push({
      id: "alert-reports-sla-overdue",
      severity: "critical",
      category: "reports",
      title: `Phản ánh 1022 quá hạn SLA: ${overdueReportsCount} hồ sơ`,
      subtitle:
        detailParts.length > 0
          ? detailParts.join(" • ")
          : "Vượt ngưỡng thời gian cam kết theo mức ưu tiên",
      count: overdueReportsCount,
      badge: "Trễ SLA",
      tab: "reports",
      targetPath: "/dashboard/reports?sla=overdue",
    });
  }

  if (overdueTasksCount > 0) {
    alerts.push({
      id: "alert-tasks-overdue",
      severity: "critical",
      category: "tasks",
      title: `Nhiệm vụ quá hạn deadline: ${overdueTasksCount} đầu việc`,
      subtitle: "Đôn đốc tổ tự quản & chi hội cập nhật tiến độ hoàn thành",
      count: overdueTasksCount,
      badge: "Trễ hạn",
      tab: "tasks",
      targetPath: "/dashboard/tasks?filter=overdue",
    });
  }

  if (urgent15TempCount > 0) {
    alerts.push({
      id: "alert-temp-urgent15",
      severity: "warning",
      category: "residency",
      title: `Tạm trú sắp hết hạn ≤15 ngày: ${urgent15TempCount.toLocaleString("vi-VN")} người`,
      subtitle: "Mốc khẩn Luật Cư trú 2020 — nhắc gia hạn CT01 qua Zalo OA",
      count: urgent15TempCount,
      badge: "Khẩn ≤15N",
      tab: "residents",
      targetPath: "/dashboard/residents?expiry=urgent15",
    });
  }

  if (pcccTotalAlertCount > 0) {
    const pcccParts: string[] = [];
    if (pcccNotCertifiedCount > 0) pcccParts.push(`${pcccNotCertifiedCount} chưa đạt / chưa kiểm`);
    if (pcccOverdue180dCount > 0) pcccParts.push(`${pcccOverdue180dCount} quá hạn tái kiểm >180N`);
    alerts.push({
      id: "alert-pccc-review",
      severity: pcccOverdue180dCount > 0 || hostelPcccAlertCount > 0 ? "warning" : "info",
      category: "pccc",
      title: `Cơ sở / Nhà trọ cần rà soát PCCC: ${pcccTotalAlertCount} cơ sở`,
      subtitle: pcccParts.join(" • ") || "Kiểm tra điều kiện an toàn PCCC cơ sở",
      count: pcccTotalAlertCount,
      badge: pcccOverdue180dCount > 0 ? ">180 ngày" : "PCCC",
      tab: "businesses",
      targetPath: "/dashboard/businesses?tab=pccc",
    });
  }

  if (upcomingSchedules24hCount > 0) {
    alerts.push({
      id: "alert-schedules-24h",
      severity: "info",
      category: "schedules",
      title: `Lịch công tác / họp trong 24 giờ tới: ${upcomingSchedules24hCount} lịch`,
      subtitle: "Kiểm tra thành phần tham dự và tài liệu cuộc họp KP3",
      count: upcomingSchedules24hCount,
      badge: "24h tới",
      tab: "tasks",
      targetPath: "/dashboard/tasks?subtab=schedules",
    });
  }

  if (pendingAccountsCount > 0) {
    alerts.push({
      id: "alert-pending-accounts",
      severity: "warning",
      category: "approvals",
      title: `Tài khoản chờ phê duyệt: ${pendingAccountsCount} yêu cầu`,
      subtitle: "Xác minh thông tin cán bộ / cư dân trước khi cấp quyền truy cập",
      count: pendingAccountsCount,
      badge: "Chờ duyệt",
      tab: "settings",
      targetPath: "/dashboard/settings?subtab=approvals",
    });
  }

  const severityOrder: Record<OperationalAlertSeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const totalCriticalCount = alerts
    .filter((a) => a.severity === "critical")
    .reduce((sum, a) => sum + a.count, 0);
  const totalWarningCount = alerts
    .filter((a) => a.severity === "warning")
    .reduce((sum, a) => sum + a.count, 0);
  const totalActionableCount = alerts.reduce((sum, a) => sum + a.count, 0);

  return {
    expiredTempCount,
    urgent15TempCount,
    expiring16To30TempCount,
    expiring30TempCount,
    overdueReportsCount,
    unacceptedOver48hReportsCount,
    unresolvedOver7dReportsCount,
    warningReportsCount,
    overdueTasksCount,
    upcomingSchedules24hCount,
    pcccNotCertifiedCount,
    pcccOverdue180dCount,
    pcccTotalAlertCount,
    hostelPcccAlertCount,
    pendingAccountsCount,
    totalCriticalCount,
    totalWarningCount,
    totalActionableCount,
    alerts,
    overdueReportIds,
    overdueTaskIds,
    upcomingScheduleIds,
    pcccAlertBusinessIds,
  };
}
