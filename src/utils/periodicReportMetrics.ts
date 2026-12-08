import type {
  Business,
  CommunityEvent,
  FieldReport,
  FundContribution,
  FundExpenditure,
  Household,
  Resident,
  ScheduleEvent,
  TaskItem,
  WelfareRecipient,
} from "../types";
import { KP3_OFFICIAL_BASELINE, isEnterpriseRecord } from "./kp3Utils";
import {
  getDaysSinceDate,
  getDaysUntilDate,
  getStartOfDay,
  parseFlexibleDate,
} from "./operationalAlerts";
import { getSlaStatus } from "../data/reportConfig";
import { getLongevityMilestoneAge } from "./welfareDuplicateGuard";

export type ReportPeriodType = "month" | "quarter" | "year";

export interface PeriodicReportInput {
  periodType: ReportPeriodType;
  selectedMonth: number; // 1..12
  selectedQuarter: number; // 1..4
  selectedYear: number;
  residents: Resident[];
  households: Household[];
  businesses: Business[];
  reports: FieldReport[];
  tasks: TaskItem[];
  schedules: ScheduleEvent[];
  fundContributions: FundContribution[];
  fundExpenditures: FundExpenditure[];
  welfareRecipients?: WelfareRecipient[];
  welfareCount?: number;
  communityEvents?: CommunityEvent[];
  now?: Date;
}

export interface PeriodicReportMetrics {
  periodLabel: string;
  periodStart: Date;
  periodEnd: Date;

  // Residency & Households (snapshot at report time)
  totalRes: number;
  permRes: number;
  tempRes: number;
  expiredTempRes: number;
  urgent15TempRes: number;
  expiring30TempRes: number;
  totalHh: number;
  permHh: number;
  tempHh: number;

  // Economy & Unified PCCC
  totalBiz: number;
  enterprises: number;
  hostels: number;
  pcccPassed: number;
  pcccFailed: number;
  pcccUnchecked: number;
  pcccOverdue180d: number;
  pcccPassRate: number;

  // 1022 Reports (in-period vs cumulative)
  periodReportsTotal: number;
  periodReportsResolved: number;
  periodReportsProcessing: number;
  periodReportsPending: number;
  periodReportsResolveRate: number;
  periodReportsOverdueSla: number;
  cumulativeReportsTotal: number;
  cumulativeReportsResolved: number;

  // Tasks & Schedules (in-period vs cumulative)
  periodTasksTotal: number;
  periodTasksDone: number;
  periodTasksOverdue: number;
  cumulativeTasksTotal: number;
  cumulativeTasksDone: number;
  periodSchedulesCount: number;
  cumulativeSchedulesCount: number;

  // Community Events (in-period vs cumulative)
  periodEventsCount: number;
  cumulativeEventsCount: number;

  // Funds (in-period vs cumulative)
  periodIncome: number;
  periodExpense: number;
  periodFundNet: number;
  cumulativeIncome: number;
  cumulativeExpense: number;
  cumulativeFundBalance: number;

  // Welfare & Longevity
  welfareTotal: number;
  welfareActiveCount: number;
  periodNewWelfareCount: number;
  longevityMilestoneCount: number;
}

export function getPeriodDateRange(
  periodType: ReportPeriodType,
  selectedYear: number,
  selectedMonth: number,
  selectedQuarter: number
): { start: Date; end: Date; label: string } {
  if (periodType === "month") {
    const m = Math.max(1, Math.min(12, Math.floor(selectedMonth)));
    const start = new Date(selectedYear, m - 1, 1, 0, 0, 0, 0);
    const end = new Date(selectedYear, m, 0, 23, 59, 59, 999);
    return {
      start,
      end,
      label: `Tháng ${String(m).padStart(2, "0")}/${selectedYear}`,
    };
  }
  if (periodType === "quarter") {
    const q = Math.max(1, Math.min(4, Math.floor(selectedQuarter)));
    const startMonthIdx = (q - 1) * 3;
    const start = new Date(selectedYear, startMonthIdx, 1, 0, 0, 0, 0);
    const end = new Date(selectedYear, startMonthIdx + 3, 0, 23, 59, 59, 999);
    return {
      start,
      end,
      label: `Quý ${q} năm ${selectedYear}`,
    };
  }
  const start = new Date(selectedYear, 0, 1, 0, 0, 0, 0);
  const end = new Date(selectedYear, 11, 31, 23, 59, 59, 999);
  return {
    start,
    end,
    label: `Năm ${selectedYear}`,
  };
}

function isWithinRange(date: Date | null, startMs: number, endMs: number): boolean {
  if (!date) return false;
  const ms = date.getTime();
  return ms >= startMs && ms <= endMs;
}

function extractDateFromText(raw?: string | null): Date | null {
  const direct = parseFlexibleDate(raw);
  if (direct) return direct;
  if (!raw) return null;
  const mVn = String(raw).match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (mVn) {
    return parseFlexibleDate(`${mVn[1]}/${mVn[2]}/${mVn[3]}`);
  }
  const mIso = String(raw).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) {
    return parseFlexibleDate(`${mIso[1]}-${mIso[2]}-${mIso[3]}`);
  }
  return null;
}

export function computePeriodicReportMetrics(
  input: PeriodicReportInput
): PeriodicReportMetrics {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const todayStartMs = getStartOfDay(now).getTime();

  const { start: periodStart, end: periodEnd, label: periodLabel } = getPeriodDateRange(
    input.periodType,
    input.selectedYear,
    input.selectedMonth,
    input.selectedQuarter
  );
  const startMs = periodStart.getTime();
  const endMs = periodEnd.getTime();

  const residents = input.residents || [];
  const households = input.households || [];
  const businesses = input.businesses || [];
  const reports = input.reports || [];
  const tasks = input.tasks || [];
  const schedules = input.schedules || [];
  const fundContributions = input.fundContributions || [];
  const fundExpenditures = input.fundExpenditures || [];
  const welfareRecipients = input.welfareRecipients || [];
  const communityEvents = input.communityEvents || [];

  // 1. Residency & Households
  const totalRes = residents.length || KP3_OFFICIAL_BASELINE.population;
  const permRes =
    residents.length > 0
      ? residents.filter((r) => r.status === "Thường trú").length
      : 2109;
  const tempRes =
    residents.length > 0
      ? residents.filter((r) => r.status === "Tạm trú").length
      : Math.max(0, totalRes - permRes);

  let expiredTempRes = 0;
  let urgent15TempRes = 0;
  let expiring30TempRes = 0;
  let longevityFromResidents = 0;

  for (const r of residents) {
    if (r.status === "Tạm trú" && r.temporaryExpDate) {
      const daysLeft = getDaysUntilDate(r.temporaryExpDate, now);
      if (daysLeft !== null) {
        if (daysLeft < 0) expiredTempRes++;
        else {
          if (daysLeft <= 15) urgent15TempRes++;
          if (daysLeft <= 30) expiring30TempRes++;
        }
      }
    }
    if (getLongevityMilestoneAge(r.birthDate, input.selectedYear) !== null) {
      longevityFromResidents++;
    }
  }

  const totalHh = households.length || KP3_OFFICIAL_BASELINE.households;
  const permHh =
    households.length > 0
      ? households.filter((h) => (h.type || "Thường trú") === "Thường trú").length
      : KP3_OFFICIAL_BASELINE.households;
  const tempHh = Math.max(0, totalHh - permHh);

  // 2. Businesses & Unified Strict PCCC (safetyCertified === true ONLY!)
  const enterprises = businesses.filter((b) => isEnterpriseRecord(b)).length;
  const hostels = businesses.filter((b) => Boolean(b.isAccommodation)).length;
  let pcccPassed = 0;
  let pcccFailed = 0;
  let pcccUnchecked = 0;
  let pcccOverdue180d = 0;

  for (const b of businesses) {
    if (b.safetyCertified === true) pcccPassed++;
    else if (b.safetyCertified === false) pcccFailed++;
    else pcccUnchecked++;

    const latestInsp = b.inspections?.[0];
    if (latestInsp?.date) {
      const elapsed = getDaysSinceDate(latestInsp.date, now);
      if (elapsed !== null && elapsed > 180) {
        pcccOverdue180d++;
      }
    }
  }
  const pcccPassRate =
    businesses.length > 0 ? Math.round((pcccPassed / businesses.length) * 100) : 0;

  // 3. Reports 1022 — Period Filtered vs Cumulative
  const periodReports = reports.filter((r) => {
    const dt = extractDateFromText(r.reportedAt) || extractDateFromText(r.createdAt);
    return isWithinRange(dt, startMs, endMs);
  });
  const periodReportsTotal = periodReports.length;
  const periodReportsResolved = periodReports.filter(
    (r) => r.status === "Đã giải quyết"
  ).length;
  const periodReportsProcessing = periodReports.filter(
    (r) => r.status === "Đang xử lý"
  ).length;
  const periodReportsPending = Math.max(
    0,
    periodReportsTotal - periodReportsResolved - periodReportsProcessing
  );
  const periodReportsResolveRate =
    periodReportsTotal > 0
      ? Math.round((periodReportsResolved / periodReportsTotal) * 100)
      : 100;
  const periodReportsOverdueSla = periodReports.filter((r) => {
    if (r.status === "Đã giải quyết") return false;
    const sla = getSlaStatus(r, nowMs);
    if (sla.state === "overdue") return true;
    const dt = extractDateFromText(r.reportedAt) || extractDateFromText(r.createdAt);
    if (!dt) return false;
    const hours = (nowMs - dt.getTime()) / (3600 * 1000);
    return (r.status === "Đã tiếp nhận" && hours > 48) || hours > 7 * 24;
  }).length;

  const cumulativeReportsTotal = reports.length;
  const cumulativeReportsResolved = reports.filter(
    (r) => r.status === "Đã giải quyết"
  ).length;

  // 4. Tasks & Schedules — Period Filtered vs Cumulative
  const periodTasks = tasks.filter((t) => {
    const startDt = extractDateFromText(t.startDate);
    const deadlineDt = extractDateFromText(t.deadline);
    const completedDt = extractDateFromText(t.completedAt);
    return (
      isWithinRange(startDt, startMs, endMs) ||
      isWithinRange(deadlineDt, startMs, endMs) ||
      isWithinRange(completedDt, startMs, endMs)
    );
  });
  const periodTasksTotal = periodTasks.length;
  const periodTasksDone = periodTasks.filter((t) => t.status === "Hoàn thành").length;
  const periodTasksOverdue = periodTasks.filter((t) => {
    if (t.status === "Hoàn thành") return false;
    const dl = extractDateFromText(t.deadline);
    return dl ? getStartOfDay(dl).getTime() < todayStartMs : false;
  }).length;

  const cumulativeTasksTotal = tasks.length;
  const cumulativeTasksDone = tasks.filter((t) => t.status === "Hoàn thành").length;

  const periodSchedules = schedules.filter((s) =>
    isWithinRange(extractDateFromText(s.date), startMs, endMs)
  );
  const periodSchedulesCount = periodSchedules.length;
  const cumulativeSchedulesCount = schedules.length;

  // 5. Community Events — Period Filtered vs Cumulative
  const periodEventsCount = communityEvents.filter((ev) =>
    isWithinRange(extractDateFromText(ev.dateTime), startMs, endMs)
  ).length;
  const cumulativeEventsCount = communityEvents.length;

  // 6. Funds — Period Filtered vs Cumulative
  const paidContributions = fundContributions.filter(
    (c) => c.status === "Đã nộp" || !c.status
  );
  const periodIncome = paidContributions
    .filter((c) => isWithinRange(extractDateFromText(c.paidAt), startMs, endMs))
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const periodExpense = fundExpenditures
    .filter((e) => isWithinRange(extractDateFromText(e.spentAt), startMs, endMs))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const cumulativeIncome = paidContributions.reduce(
    (sum, c) => sum + (Number(c.amount) || 0),
    0
  );
  const cumulativeExpense = fundExpenditures.reduce(
    (sum, e) => sum + (Number(e.amount) || 0),
    0
  );

  // 7. Social Welfare & Longevity
  const welfareTotal =
    welfareRecipients.length > 0 ? welfareRecipients.length : input.welfareCount || 0;
  const welfareActiveCount =
    welfareRecipients.length > 0
      ? welfareRecipients.filter((w) => w.status === "Đang nhận trợ cấp").length
      : welfareTotal;
  const periodNewWelfareCount = welfareRecipients.filter((w) =>
    isWithinRange(extractDateFromText(w.joinedDate), startMs, endMs)
  ).length;

  const longevityFromWelfare = welfareRecipients.filter(
    (w) =>
      w.status !== "Đã tạm ngưng" &&
      getLongevityMilestoneAge(w.birthDate, input.selectedYear) !== null
  ).length;
  const longevityMilestoneCount = Math.max(longevityFromResidents, longevityFromWelfare);

  return {
    periodLabel,
    periodStart,
    periodEnd,
    totalRes,
    permRes,
    tempRes,
    expiredTempRes,
    urgent15TempRes,
    expiring30TempRes,
    totalHh,
    permHh,
    tempHh,
    totalBiz: businesses.length,
    enterprises,
    hostels,
    pcccPassed,
    pcccFailed,
    pcccUnchecked,
    pcccOverdue180d,
    pcccPassRate,
    periodReportsTotal,
    periodReportsResolved,
    periodReportsProcessing,
    periodReportsPending,
    periodReportsResolveRate,
    periodReportsOverdueSla,
    cumulativeReportsTotal,
    cumulativeReportsResolved,
    periodTasksTotal,
    periodTasksDone,
    periodTasksOverdue,
    cumulativeTasksTotal,
    cumulativeTasksDone,
    periodSchedulesCount,
    cumulativeSchedulesCount,
    periodEventsCount,
    cumulativeEventsCount,
    periodIncome,
    periodExpense,
    periodFundNet: periodIncome - periodExpense,
    cumulativeIncome,
    cumulativeExpense,
    cumulativeFundBalance: cumulativeIncome - cumulativeExpense,
    welfareTotal,
    welfareActiveCount,
    periodNewWelfareCount,
    longevityMilestoneCount,
  };
}
