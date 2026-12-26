import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Bot,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Globe,
  Heart,
  HelpCircle,
  Home,
  Landmark,
  Map,
  MapPin,
  MapPinOff,
  MessageSquare,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  AdministrativeForm,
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
import { initialAdministrativeForms } from "../mockForms";
import {
  calculateResidentAge,
  formatCompactKp3Address,
  getTemporaryResidenceExpiryStatus,
} from "../utils/householdRecognitionUtils";
import {
  KP3_OFFICIAL_BASELINE,
  computeKp3PopulationMetrics,
  formatDecimalVN,
  isEnterpriseRecord,
  maskCccd,
  sanitizeSpreadsheetCell,
} from "../utils/kp3Utils";
import { downloadOfficialDocx } from "../utils/docxExport";
import { computeOperationalAlerts } from "../utils/operationalAlerts";
import { getEffectiveResidencyStatus } from "../utils/residencyClassifier";
import { normalizeSearchVietnamese } from "../utils/specialSupervisionUtils";
import { recordAuditLog } from "../utils/auditLogger";
import { formatVNNumber } from "../utils/numberFormat";
import {
  getDashboardExtensionPath,
  getHouseholdDetailPath,
  getReportDetailPath,
  getResidentDetailPath,
  getTaskDetailPath,
  navigate,
} from "../routes";
import { PageHeader } from "./common/PageHeader";
import { StatCard } from "./common/StatCard";
import { Button, InlineNotice, Modal } from "./ui";
import { PeriodicWordReportModal } from "./dashboard/PeriodicWordReportModal";
import {
  EconomyAndPcccChart,
  Reports1022BreakdownChart,
  ResidencyAndAgeCharts,
  TasksAndFinanceCharts,
} from "./dashboard/GovDashboardCharts";
import { MobileStaffHome } from "./mobile/MobileStaffHome";

interface DashboardProps {
  residents: Resident[];
  households: Household[];
  businesses: Business[];
  reports: FieldReport[];
  forms?: AdministrativeForm[];
  tasks?: TaskItem[];
  schedules?: ScheduleEvent[];
  fundContributions?: FundContribution[];
  fundExpenditures?: FundExpenditure[];
  welfareRecipients?: WelfareRecipient[];
  communityEvents?: CommunityEvent[];
  pendingAccountsCount?: number;
  welfareCount?: number;
  setActiveTab: (tab: any) => void;
  currentUser?: {
    username: string;
    fullName: string;
    role: "canbo" | "nguoidan";
    cccd?: string;
    householdCode?: string;
    phone?: string;
  } | null;
  onOpenQuickCommand?: () => void;
}

export default function Dashboard({
  residents,
  households,
  businesses,
  reports,
  forms = initialAdministrativeForms,
  tasks = [],
  schedules = [],
  fundContributions = [],
  fundExpenditures = [],
  welfareRecipients = [],
  communityEvents = [],
  pendingAccountsCount = 0,
  welfareCount = 0,
  setActiveTab,
  currentUser,
  onOpenQuickCommand,
}: DashboardProps) {
  const isStaff = currentUser?.role === "canbo";
  const [showWordReportModal, setShowWordReportModal] = useState(false);

  const operationalAlerts = useMemo(
    () =>
      computeOperationalAlerts({
        residents,
        businesses,
        reports,
        tasks,
        schedules,
        pendingAccountsCount,
      }),
    [residents, businesses, reports, tasks, schedules, pendingAccountsCount]
  );

  const metrics = useMemo(() => {
    const totalRes = (residents || []).length;
    let maleCount = 0;
    let femaleCount = 0;
    let thuongTruCount = 0;
    let tamTruCount = 0;
    let tamVangCount = 0;
    let foreignCount = 0;
    let childrenCount = 0;
    let workingAgeCount = 0;
    let elderlyCount = 0;
    let expiringTamTruCount = 0;
    let expiredTamTruCount = 0;
    let tempHeadsCount = 0;
    let tempFamilyMembersCount = 0;

    for (let i = 0; i < totalRes; i++) {
      const r = residents[i];
      if (r.gender === "Nam") maleCount++;
      else if (r.gender === "Nữ") femaleCount++;

      const isForeign =
        (r.nationality && r.nationality !== "Việt Nam") ||
        Boolean(r.passportNumber) ||
        (r.cccd && (r.cccd.toLowerCase().includes("hộ chiếu") || r.cccd.toLowerCase().includes("passport"))) ||
        Boolean(r.id && r.id.startsWith("R_FOR_"));

      if (isForeign) foreignCount++;
      else if (r.status === "Thường trú") {
        const effective = getEffectiveResidencyStatus(r);
        if (effective === "Tạm vắng") {
          tamVangCount++;
        } else {
          thuongTruCount++;
        }
      } else if (r.status === "Tạm trú") {
        tamTruCount++;
        const rel = (r.relationToOwner || "").toLowerCase();
        if (rel.includes("đứng tên") || rel === "chủ hộ") tempHeadsCount++;
        else tempFamilyMembersCount++;
      } else if (r.status === "Tạm vắng") tamVangCount++;

      const age = calculateResidentAge(r.birthDate);
      if (age !== null) {
        if (age < 14) childrenCount++;
        else if (age >= 60) elderlyCount++;
        else workingAgeCount++;
      } else {
        workingAgeCount++;
      }

      if (r.status === "Tạm trú" && r.temporaryExpDate) {
        const expStatus = getTemporaryResidenceExpiryStatus(r.temporaryExpDate);
        if (expStatus.isWarning) expiringTamTruCount++;
        else if (expStatus.isExpired) expiredTamTruCount++;
      }
    }

    const activeHouseholds = (households || []).filter((h) => !(h as any).deletedAt);
    const permanentHouseholds = activeHouseholds.filter((h) => (h.type || "Thường trú") === "Thường trú");
    const temporaryHouseholds = activeHouseholds.filter((h) => h.type === "Tạm trú");
    const independentTempHouseholds = temporaryHouseholds.filter((h) => h.tempSubType !== "hostel");
    const hostelTempHouseholds = temporaryHouseholds.filter((h) => h.tempSubType === "hostel");
    const alertTempHouseholds = temporaryHouseholds.filter(
      (h) => (h.expiringMemberCount || 0) > 0 || (h.expiredMemberCount || 0) > 0
    );

    const popMetrics = computeKp3PopulationMetrics(residents, permanentHouseholds);
    const permanentHouseholdsCount =
      permanentHouseholds.length > 0 ? permanentHouseholds.length : KP3_OFFICIAL_BASELINE.households;
    const temporaryHouseholdsCount = temporaryHouseholds.length;
    const totalManagedHouseholdsCount = permanentHouseholdsCount + temporaryHouseholdsCount;

    let enterprisesCount = 0;
    let establishmentsCount = 0;
    let hostelsCount = 0;
    let roomsCount = 0;
    let pcccNeedAttentionCount = 0;

    (businesses || []).forEach((b) => {
      if (isEnterpriseRecord(b)) enterprisesCount++;
      else establishmentsCount++;
      if (b.isAccommodation) {
        hostelsCount++;
        roomsCount += b.soPhong || 0;
      }
      const latestInsp = b.inspections?.[0];
      if (
        b.safetyCertified === false ||
        (latestInsp && latestInsp.result !== "Đạt chuẩn")
      ) {
        pcccNeedAttentionCount++;
      }
    });

    const pendingReports = (reports || []).filter((r) => r.status !== "Đã giải quyết");
    const newReportsCount = (reports || []).filter((r) => r.status === "Đã tiếp nhận").length;
    const inProgressReportsCount = (reports || []).filter((r) => r.status === "Đang xử lý").length;
    const urgentReportsCount = pendingReports.filter(
      (r) => r.priority === "Khẩn cấp" || r.priority === "Cao"
    ).length;

    const priorityWeight: Record<string, number> = {
      "Khẩn cấp": 4,
      Cao: 3,
      "Trung bình": 2,
      "Bình thường": 1,
      Thấp: 1,
    };
    const openTasks = [...(tasks || [])]
      .filter((t) => t.status !== "Hoàn thành")
      .sort((a, b) => {
        const diffPrio = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
        if (diffPrio !== 0) return diffPrio;
        return String(a.deadline || "9999-12-31").localeCompare(String(b.deadline || "9999-12-31"));
      });
    const urgentTasks = openTasks.filter((t) => t.priority === "Khẩn cấp" || t.priority === "Cao");

    const todayIso = new Date().toISOString().slice(0, 10);
    const upcomingSchedules = [...(schedules || [])]
      .filter(
        (s) =>
          s.relevanceTier !== "ward_reference" &&
          s.status !== "Đã kết thúc" &&
          s.status !== "Đã hoãn" &&
          (!s.date || s.date >= todayIso)
      )
      .sort((a, b) => `${a.date} ${a.time || ""}`.localeCompare(`${b.date} ${b.time || ""}`))
      .slice(0, 4);

    const totalFundCollected = (fundContributions || [])
      .filter((c) => c.status === "Đã nộp" || !c.status)
      .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
    const totalFundSpent = (fundExpenditures || []).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const netFundBalance = totalFundCollected - totalFundSpent;

    const thuongTruPct = totalRes > 0 ? Math.round((thuongTruCount / totalRes) * 1000) / 10 : 17.8;
    const tamTruPct = totalRes > 0 ? Math.round((tamTruCount / totalRes) * 1000) / 10 : 82.2;

    return {
      totalRes,
      maleCount,
      femaleCount,
      malePctLabel: totalRes > 0 ? formatDecimalVN((maleCount / totalRes) * 100, 1) : "51,6",
      femalePctLabel: totalRes > 0 ? formatDecimalVN((femaleCount / totalRes) * 100, 1) : "48,4",
      thuongTruCount,
      tamTruCount,
      tamVangCount,
      foreignCount,
      thuongTruPct,
      tamTruPct,
      childrenCount,
      workingAgeCount,
      elderlyCount,
      expiringTamTruCount,
      expiredTamTruCount,
      tempHeadsCount,
      tempFamilyMembersCount,
      permanentHouseholdsCount,
      temporaryHouseholdsCount,
      totalManagedHouseholdsCount,
      independentTempHouseholdsCount: independentTempHouseholds.length,
      hostelTempHouseholdsCount: hostelTempHouseholds.length,
      alertTempHouseholdsCount: alertTempHouseholds.length,
      popMetrics,
      enterprisesCount,
      establishmentsCount,
      hostelsCount,
      roomsCount,
      pcccNeedAttentionCount,
      pendingReportsCount: pendingReports.length,
      newReportsCount,
      inProgressReportsCount,
      urgentReportsCount,
      pendingReports,
      openTasksCount: openTasks.length,
      openTasks,
      urgentTasks,
      urgentTasksCount: urgentTasks.length,
      upcomingSchedules,
      totalFundCollected,
      totalFundSpent,
      netFundBalance,
    };
  }, [residents, households, businesses, reports, tasks, schedules, fundContributions, fundExpenditures]);

  // Household Lookup State (Supports both Thường trú & Hộ tạm trú)
  const [householdSearchQuery, setHouseholdSearchQuery] = useState("");
  const [searchedHousehold, setSearchedHousehold] = useState<Household | null>(null);
  const [searchFeedback, setSearchFeedback] = useState("");
  const [showSensitivePii, setShowSensitivePii] = useState(false);

  // Dashboard Forms Quick Browser (Citizen Portal View)
  const [dashboardFormSearch, setDashboardFormSearch] = useState("");
  const [dashboardFormCategory, setDashboardFormCategory] = useState("Tất cả");
  const [showAllDashboardForms, setShowAllDashboardForms] = useState(false);
  const [dashboardPreviewForm, setDashboardPreviewForm] = useState<AdministrativeForm | null>(null);
  const [dashboardToast, setDashboardToast] = useState<string | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  const samplePermHousehold = useMemo(
    () => households.find((h) => (h.type || "Thường trú") === "Thường trú" && !(h as any).deletedAt),
    [households]
  );
  const sampleTempHousehold = useMemo(
    () => households.find((h) => h.type === "Tạm trú" && !(h as any).deletedAt),
    [households]
  );

  const handleSearchHousehold = (query: string) => {
    const q = normalizeSearchVietnamese(query);
    if (!q) {
      setSearchFeedback("Vui lòng nhập Mã sổ hộ khẩu, Mã hộ tạm trú (TT-0001), tên chủ hộ hoặc số CCCD.");
      setSearchedHousehold(null);
      return;
    }

    let foundH =
      households.find((h) => normalizeSearchVietnamese(h.code) === q) ||
      households.find(
        (h) =>
          normalizeSearchVietnamese(h.code).includes(q) ||
          normalizeSearchVietnamese(h.ownerName).includes(q) ||
          h.members?.some(
            (m) =>
              (m.cccd || "").toLowerCase().includes(q) ||
              normalizeSearchVietnamese(m.name).includes(q)
          )
      );

    if (!foundH) {
      const foundRes = residents.find(
        (r) =>
          (r.cccd || "").toLowerCase().includes(q) ||
          normalizeSearchVietnamese(r.fullName).includes(q)
      );
      if (foundRes?.householdId) {
        foundH = households.find((h) => h.code === foundRes.householdId);
      }
    }

    if (foundH) {
      setSearchedHousehold(foundH);
      setSearchFeedback("");
    } else {
      setSearchedHousehold(null);
      setSearchFeedback(
        `Không tìm thấy hồ sơ khớp "${query}". Hãy thử mã hộ thường trú (${samplePermHousehold?.code || "25975-006539"}) hoặc hộ tạm trú (${sampleTempHousehold?.code || "TT-0001"}).`
      );
    }
  };

  const searchedMembers = useMemo(() => {
    if (!searchedHousehold) return [];
    const direct = residents.filter((r) => r.householdId === searchedHousehold.code);
    if (direct.length > 0) return direct;
    return searchedHousehold.members.map((m, idx) => ({
      id: `M-${idx}`,
      fullName: m.name,
      gender: "Nam" as const,
      birthDate: `01/01/${m.birthYear}`,
      cccd: m.cccd || "Chưa cập nhật",
      phone: m.phone || "",
      status: (searchedHousehold.type === "Tạm trú" ? "Tạm trú" : "Thường trú") as Resident["status"],
      occupation: "Chưa cập nhật",
      address: searchedHousehold.address,
      householdId: searchedHousehold.code,
      relationToOwner: m.relation,
      avatar: "",
    }));
  }, [searchedHousehold, residents]);

  const navigateToTab = (tab: any) => {
    setActiveTab(tab);
    if (isStaff) {
      navigate(getDashboardExtensionPath(tab));
    }
  };

  const navigateToTargetPath = (targetPath: string, tab: any) => {
    window.history.pushState({}, "", targetPath);
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.dispatchEvent(new CustomEvent("app:navigate", { detail: { path: targetPath } }));
    setActiveTab(tab);
  };

  const navigateResidentsWithFilter = (query: string) => {
    const targetUrl = query ? `/dashboard/residents?${query}` : "/dashboard/residents";
    navigateToTargetPath(targetUrl, "residents");
  };

  const navigateHouseholdsWithFilter = (query: string) => {
    const targetUrl = query ? `/dashboard/households?${query}` : "/dashboard/households";
    navigateToTargetPath(targetUrl, "households");
  };

  const handleExportBriefingReport = async () => {
    const XLSX = await import("xlsx");
    const sanitizeAoa = (rows: unknown[][]) =>
      rows.map((row) => row.map((cell) => sanitizeSpreadsheetCell(cell)));
    const now = new Date();
    const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
      now.getDate()
    ).padStart(2, "0")}`;
    const safeRemainTemp = Math.max(
      0,
      metrics.tamTruCount - metrics.expiringTamTruCount - metrics.expiredTamTruCount
    );

    const summaryRows = [
      ["Nhóm chỉ tiêu", "Chỉ tiêu thống kê", "Giá trị", "Đơn vị", "Ghi chú điều hành"],
      [
        "1. Dân cư Khu phố 3",
        "Tổng nhân khẩu thực tế",
        metrics.popMetrics.officialPopulation,
        "người",
        `Đã số hóa: ${metrics.totalRes} hồ sơ (${metrics.malePctLabel}% Nam • ${metrics.femalePctLabel}% Nữ)`,
      ],
      ["1. Dân cư Khu phố 3", "Nhân khẩu Thường trú", metrics.thuongTruCount, "người", `${formatDecimalVN(metrics.thuongTruPct, 1)}% tổng dân số`],
      ["1. Dân cư Khu phố 3", "Nhân khẩu Tạm trú", metrics.tamTruCount, "người", `${formatDecimalVN(metrics.tamTruPct, 1)}% tổng dân số`],
      ["1. Dân cư Khu phố 3", "Người nước ngoài (Luật 47)", metrics.foreignCount, "người", "Quản lý lưu trú NNN"],
      ["1. Dân cư Khu phố 3", "Trẻ em (< 14 tuổi)", metrics.childrenCount, "người", "Tiêm chủng & phổ cập GD"],
      ["1. Dân cư Khu phố 3", "Độ tuổi lao động (14 – 59 tuổi)", metrics.workingAgeCount, "người", "Lực lượng lao động địa bàn"],
      ["1. Dân cư Khu phố 3", "Người cao tuổi (≥ 60 tuổi)", metrics.elderlyCount, "người", "Mừng thọ & chăm sóc NCT"],
      [
        "2. Hộ tịch (Thường trú & Tạm trú)",
        "Tổng số Hộ quản lý trên địa bàn",
        metrics.totalManagedHouseholdsCount,
        "hộ",
        "Gồm Sổ Hộ thường trú + Hồ sơ Hộ tạm trú",
      ],
      [
        "2. Hộ tịch (Thường trú & Tạm trú)",
        "Sổ Hộ khẩu Thường trú (CT01)",
        metrics.permanentHouseholdsCount,
        "hộ",
        `Bình quân ${metrics.popMetrics.avgPerDigitizedHouseholdLabel} người/hộ`,
      ],
      [
        "2. Hộ tịch (Thường trú & Tạm trú)",
        "Hộ Tạm trú (CT08 / Khai báo lưu trú)",
        metrics.temporaryHouseholdsCount,
        "hộ",
        `${metrics.independentTempHouseholdsCount} hộ thuê nhà độc lập • ${metrics.hostelTempHouseholdsCount} điểm nhà trọ`,
      ],
      [
        "3. Cảnh báo Hạn Tạm trú & SLA",
        "Tạm trú đã quá hạn",
        operationalAlerts.expiredTempCount,
        "người",
        "Phối hợp CSKV rà soát lưu trú ngay",
      ],
      [
        "3. Cảnh báo Hạn Tạm trú & SLA",
        "Tạm trú khẩn cấp (≤ 15 ngày)",
        operationalAlerts.urgent15TempCount,
        "người",
        "Nhắc gia hạn khẩn theo Điều 28 Luật Cư trú",
      ],
      [
        "3. Cảnh báo Hạn Tạm trú & SLA",
        "Tạm trú sắp hết hạn (≤ 30 ngày)",
        operationalAlerts.expiring30TempCount,
        "người",
        `Thuộc ${metrics.alertTempHouseholdsCount} hộ tạm trú cần nhắc gia hạn`,
      ],
      ["3. Cảnh báo Hạn Tạm trú & SLA", "Tạm trú còn hạn an toàn", safeRemainTemp, "người", "Đang quản lý hợp lệ"],
      ["4. Kinh tế & Nhà trọ", "Doanh nghiệp TNHH / Cổ phần", metrics.enterprisesCount, "doanh nghiệp", "Có mã số thuế pháp nhân"],
      ["4. Kinh tế & Nhà trọ", "Hộ kinh doanh cá thể tại chỗ", metrics.establishmentsCount, "cơ sở", "Thương mại & dịch vụ"],
      ["4. Kinh tế & Nhà trọ", "Cơ sở nhà trọ lưu trú", metrics.hostelsCount, "cơ sở", `${metrics.roomsCount} phòng cho thuê`],
      ["4. Kinh tế & Nhà trọ", "Cơ sở cần rà soát PCCC / >180 ngày", operationalAlerts.pcccTotalAlertCount, "cơ sở", `${operationalAlerts.pcccNotCertifiedCount} chưa đạt • ${operationalAlerts.pcccOverdue180dCount} quá hạn tái kiểm`],
      ["5. Phản ánh 1022 & Nhiệm vụ", "Phản ánh đang mở / quá hạn SLA", metrics.pendingReportsCount, "hồ sơ", `${operationalAlerts.overdueReportsCount} quá hạn SLA • ${metrics.newReportsCount} mới • ${metrics.inProgressReportsCount} đang xử lý`],
      ["5. Phản ánh 1022 & Nhiệm vụ", "Nhiệm vụ đang mở / quá hạn", metrics.openTasksCount, "đầu việc", `${operationalAlerts.overdueTasksCount} quá hạn deadline • ${metrics.urgentTasksCount} việc khẩn/cao`],
      ["6. An sinh & Tài chính", "Hồ sơ đối tượng An sinh xã hội", welfareCount, "hồ sơ", "Người có công & Bảo trợ XH"],
      ["6. An sinh & Tài chính", "Tồn Quỹ Khu phố hiện hành", metrics.netFundBalance, "VNĐ", `Thu: ${formatVNNumber(metrics.totalFundCollected)}đ • Chi: ${formatVNNumber(metrics.totalFundSpent)}đ`],
    ];

    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.aoa_to_sheet(sanitizeAoa(summaryRows));
    wsSummary["!cols"] = [{ wch: 28 }, { wch: 34 }, { wch: 16 }, { wch: 14 }, { wch: 44 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, "Giao_Ban_Tong_Hop");

    const openReportRows = [
      ["Mã hồ sơ", "Tiêu đề phản ánh", "Nhóm lĩnh vực", "Địa điểm", "Mức ưu tiên", "Trạng thái", "Thời điểm gửi"],
      ...metrics.pendingReports.map((r) => [
        r.id,
        r.title,
        r.category,
        r.location,
        r.priority || "Bình thường",
        r.status,
        r.reportedAt,
      ]),
    ];
    const wsReports = XLSX.utils.aoa_to_sheet(sanitizeAoa(openReportRows));
    wsReports["!cols"] = [{ wch: 16 }, { wch: 36 }, { wch: 20 }, { wch: 28 }, { wch: 14 }, { wch: 16 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, wsReports, "Phan_Anh_1022_Mo");

    const openTaskRows = [
      ["Tiêu đề nhiệm vụ", "Đơn vị chủ trì", "Cán bộ thực hiện", "Mức ưu tiên", "Tiến độ (%)", "Hạn hoàn thành", "Trạng thái"],
      ...metrics.openTasks.map((t) => [
        t.title,
        t.unit,
        t.assignee?.name || "Ban Điều hành KP3",
        t.priority,
        t.progressPercent ?? 0,
        t.deadline,
        t.status,
      ]),
    ];
    const wsTasks = XLSX.utils.aoa_to_sheet(sanitizeAoa(openTaskRows));
    wsTasks["!cols"] = [{ wch: 36 }, { wch: 24 }, { wch: 22 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, wsTasks, "Nhiem_Vu_Dang_Mo");

    const fileName = `Bao_Cao_Giao_Ban_KP3_AnPhu_${dateStamp}.xlsx`;
    XLSX.writeFile(wb, fileName);

    void recordAuditLog({
      actorName: currentUser?.fullName || "Cán bộ Ban Điều hành KP3",
      actorRole: currentUser?.role === "canbo" ? "Cán bộ KP3" : "Người dùng",
      category: "DATA_EXPORT",
      actionTitle: "Xuất Báo cáo Giao ban tổng hợp (.xlsx)",
      targetSummary: `File ${fileName}: ${formatVNNumber(metrics.popMetrics.officialPopulation)} dân, ${formatVNNumber(
        metrics.permanentHouseholdsCount
      )} hộ TT + ${formatVNNumber(metrics.temporaryHouseholdsCount)} hộ tạm trú`,
    });

    setDashboardToast(`Đã xuất tệp "${fileName}" và ghi nhật ký kiểm toán thành công.`);
  };

  const handleQuickDownloadForm = async (formId: string) => {
    const form = forms.find((f) => f.id === formId);
    if (!form) return;
    const safeFileName = `${form.code.replace(/[^a-zA-Z0-9]/g, "_")}_${form.title
      .replace(/[^a-zA-Z0-9\u00C0-\u1EF9]/g, "_")
      .slice(0, 40)}.docx`;
    await downloadOfficialDocx(
      {
        title: form.title,
        subTitle: `Mã biểu mẫu: ${form.code} • ${form.category}`,
        rawContent: form.templateContent,
        documentNumber: `Mã mẫu: ${form.code}`,
      },
      safeFileName
    );
    setDashboardToast(`Đã tải biểu mẫu chuẩn Nghị định 30 "${form.code} - ${form.title}" (.DOCX).`);
  };

  const dashboardFormCategories = [
    "Tất cả",
    "Cư trú & Hộ khẩu",
    "Địa chính & Nhà ở",
    "Hộ kinh doanh",
    "Hộ tịch & Tư pháp",
    "An sinh xã hội",
  ];

  const filteredDashboardForms = useMemo(() => {
    const q = normalizeSearchVietnamese(dashboardFormSearch);
    return forms.filter((f) => {
      const matchCat = dashboardFormCategory === "Tất cả" || f.category === dashboardFormCategory;
      const matchSearch =
        !q ||
        normalizeSearchVietnamese(f.title).includes(q) ||
        normalizeSearchVietnamese(f.code).includes(q) ||
        normalizeSearchVietnamese(f.description).includes(q);
      return matchCat && matchSearch;
    });
  }, [forms, dashboardFormCategory, dashboardFormSearch]);

  const displayedDashboardForms =
    dashboardFormSearch || showAllDashboardForms || dashboardFormCategory !== "Tất cả"
      ? filteredDashboardForms
      : filteredDashboardForms.slice(0, 4);

  // ===================== CITIZEN PORTAL HOME (Fallback inside Dashboard Shell) =====================
  if (!isStaff) {
    const citizenServices = [
      { id: "forms", title: "Biểu mẫu Hành chính", icon: FileText },
      { id: "reports", title: "Phản ánh Hiện trường 1022", icon: MessageSquare },
      { id: "gis", title: "Bản đồ Số KP3 (GIS)", icon: Map },
      { id: "finance", title: "Quỹ Khu phố & VietQR", icon: Coins },
      { id: "ai", title: "Hỏi đáp Trợ lý KP3", icon: Bot },
      { id: "welfare", title: "An sinh Xã hội", icon: Heart },
      { id: "cultural", title: "Tin tức & Sinh hoạt KP3", icon: Bell },
      { id: "party", title: "Ban Điều hành & Chi bộ KP3", icon: Users },
    ];

    return (
      <div id="dashboard-view" className="space-y-5">
        <PageHeader
          badgeIcon={<Sparkles size={14} className="text-emerald-700" />}
          badgeText="CỔNG DỊCH VỤ CƯ DÂN SỐ • KHU PHỐ 3, AN PHÚ"
          badgeSubtext="PHỤC VỤ 24/7"
          title="Xin chào Quý Cư dân Khu phố 3"
          actions={
            <div className="inline-flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono text-slate-700">
              <Clock size={14} className="text-emerald-700" aria-hidden="true" />
              <span>Hôm nay: {new Date().toLocaleDateString("vi-VN")}</span>
            </div>
          }
        />

        {dashboardToast && (
          <InlineNotice type="success" message={dashboardToast} onDismiss={() => setDashboardToast(null)} />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Dân số Toàn Khu phố 3"
            value={formatVNNumber(KP3_OFFICIAL_BASELINE.population)}
            icon={Users}
            color="emerald"
            subtext="Quy mô toàn khu phố"
            subtextRight="Khu phố 3"
          />
          <StatCard
            label="Hộ Thường trú"
            value={formatVNNumber(KP3_OFFICIAL_BASELINE.households)}
            icon={Home}
            color="indigo"
            subtext="Sổ hộ khẩu điện tử"
            subtextRight="Toàn địa bàn KP3"
          />
          <StatCard
            label="Doanh nghiệp & Hộ KD"
            value={formatVNNumber(KP3_OFFICIAL_BASELINE.activeBusinessesTotal)}
            icon={Briefcase}
            color="amber"
            subtext="Cơ sở sản xuất & dịch vụ"
            subtextRight={`${metrics.hostelsCount} nhà trọ`}
          />
          <StatCard
            label="Kho biểu mẫu tải nhanh"
            value={forms.length}
            icon={FileText}
            color="blue"
            subtext="Word (.DOCX) & In trực tiếp"
            subtextRight="Mở biểu mẫu →"
            onClick={() => navigateToTab("forms")}
          />
        </div>

        <section aria-labelledby="citizen-services-heading" className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h2 id="citizen-services-heading" className="text-base font-bold text-slate-900">
              Tiện ích Cư dân Trực tuyến
            </h2>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
              Truy cập nhanh
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {citizenServices.map((svc) => {
              const IconComp = svc.icon;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => navigateToTab(svc.id)}
                  className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-600 hover:bg-slate-50 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                      <IconComp size={18} aria-hidden="true" />
                    </div>
                    <span className="text-sm font-bold text-slate-900 leading-snug">{svc.title}</span>
                  </div>
                  <ArrowUpRight size={15} className="text-slate-500 shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="citizen-forms-heading" className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 id="citizen-forms-heading" className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <FileText size={18} className="text-emerald-700" aria-hidden="true" />
                Kho Biểu mẫu Hành chính Tải nhanh
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Tìm kiếm mẫu đơn CT01, xác nhận cư trú, đăng ký HKD và tải về định dạng Word.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => navigateToTab("forms")}>
              Mở toàn bộ kho biểu mẫu
            </Button>
          </div>

          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <input
                type="search"
                value={dashboardFormSearch}
                onChange={(e) => setDashboardFormSearch(e.target.value)}
                placeholder="Tìm mã hoặc tên biểu mẫu..."
                className="w-full h-10 pl-9 pr-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {dashboardFormCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDashboardFormCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    dashboardFormCategory === cat
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {displayedDashboardForms.map((form) => (
              <div
                key={form.id}
                role="button"
                tabIndex={0}
                onClick={() => setDashboardPreviewForm(form)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDashboardPreviewForm(form);
                  }
                }}
                className="p-4 rounded-xl border border-slate-200 hover:border-emerald-500 hover:shadow-sm bg-white flex flex-col justify-between gap-3 cursor-pointer transition-all group"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 font-mono text-xs font-semibold">
                      {form.code}
                    </span>
                    <span className="text-xs text-slate-600">{form.category}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">{form.title}</h3>
                  <p className="text-xs text-slate-600 line-clamp-2">{form.description}</p>
                </div>

                <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <Button variant="secondary" size="sm" leftIcon={<Eye size={14} />} onClick={() => setDashboardPreviewForm(form)}>
                    Xem mẫu
                  </Button>
                  <Button variant="emerald" size="sm" leftIcon={<Download size={14} />} onClick={() => void handleQuickDownloadForm(form.id)}>
                    Tải .DOCX
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {filteredDashboardForms.length > 4 && !dashboardFormSearch && (
            <div className="text-center">
              <Button variant="ghost" size="sm" onClick={() => setShowAllDashboardForms((s) => !s)}>
                {showAllDashboardForms ? "Thu gọn danh sách" : `Xem thêm ${filteredDashboardForms.length - 4} biểu mẫu khác`}
              </Button>
            </div>
          )}
        </section>

        <Modal
          isOpen={Boolean(dashboardPreviewForm)}
          onClose={() => setDashboardPreviewForm(null)}
          title={dashboardPreviewForm?.title || ""}
          description={`Mã biểu mẫu: ${dashboardPreviewForm?.code || ""} • ${dashboardPreviewForm?.category || ""}`}
          size="lg"
          footer={
            <div className="flex flex-wrap justify-between gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={copiedTemplate ? <Check size={14} /> : <Copy size={14} />}
                onClick={() => {
                  if (!dashboardPreviewForm) return;
                  navigator.clipboard.writeText(dashboardPreviewForm.templateContent);
                  setCopiedTemplate(true);
                  setTimeout(() => setCopiedTemplate(false), 2000);
                }}
              >
                {copiedTemplate ? "Đã chép nội dung" : "Sao chép mẫu"}
              </Button>
              <div className="flex items-center gap-2">
                {dashboardPreviewForm && (
                  <Button
                    variant="emerald"
                    size="sm"
                    leftIcon={<Download size={14} />}
                    onClick={() => void handleQuickDownloadForm(dashboardPreviewForm.id)}
                  >
                    Tải file Word (.DOCX)
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => setDashboardPreviewForm(null)}>
                  Đóng
                </Button>
              </div>
            </div>
          }
        >
          {dashboardPreviewForm && (
            <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 whitespace-pre-wrap leading-relaxed max-h-[50vh] overflow-y-auto">
              {dashboardPreviewForm.templateContent}
            </pre>
          )}
        </Modal>
      </div>
    );
  }

  // ===================== STAFF EXECUTIVE COMMAND DASHBOARD (PHƯƠNG ÁN A + RECHARTS) =====================
  const officialDateStr = useMemo(() => {
    const now = new Date();
    const days = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    return `${days[now.getDay()]}, ngày ${dd}/${mm}/${now.getFullYear()}`;
  }, []);

  return (
    <div id="dashboard-view" className="gov-dashboard-root space-y-4">
      <MobileStaffHome
        currentUserName={currentUser?.fullName || "Ban Điều hành KP3"}
        population={metrics.popMetrics.officialPopulation}
        thuongTruCount={metrics.thuongTruCount}
        tamTruCount={metrics.tamTruCount}
        totalHouseholds={metrics.totalManagedHouseholdsCount}
        permanentHouseholds={metrics.permanentHouseholdsCount}
        temporaryHouseholds={metrics.temporaryHouseholdsCount}
        totalBusinesses={metrics.enterprisesCount + metrics.establishmentsCount}
        hostelsCount={metrics.hostelsCount}
        roomsCount={metrics.roomsCount}
        openActionCount={metrics.pendingReportsCount + metrics.openTasksCount}
        urgentCount={metrics.urgentTasksCount + metrics.urgentReportsCount}
        pendingReportsCount={metrics.pendingReportsCount}
        openTasksCount={metrics.openTasksCount}
        expiredTempCount={operationalAlerts.expiredTempCount}
        expiringTempCount={operationalAlerts.expiring30TempCount}
        pcccWarningCount={operationalAlerts.pcccTotalAlertCount}
        operationalAlerts={operationalAlerts}
        fundBalance={metrics.netFundBalance}
        topTasks={metrics.openTasks || []}
        openReports={metrics.pendingReports || []}
        onNavigateTab={(tab) => navigateToTab(tab)}
        onNavigatePath={(path, tab) => navigateToTargetPath(path, tab)}
        onOpenWordReport={() => setShowWordReportModal(true)}
        onExportExcelReport={() => void handleExportBriefingReport()}
        onOpenQuickCommand={onOpenQuickCommand}
      />

      <div
        className="hidden md:block space-y-4"
        data-gov-dashboard="phuong-an-a"
      >
        {/* TẦNG 0: OFFICIAL EXECUTIVE COMMAND HEADER (Nền giấy hành chính, viền trên Đỏ #9E1B1E, chỉ dưới Vàng #C8921F) */}
        <header className="rounded-[6px] border border-[#D8DCE3] border-t-[3px] border-t-[#9E1B1E] border-b-2 border-b-[#C8921F] bg-[#FAF8F3] px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-[6px] bg-[#9E1B1E] border-2 border-[#C8921F] text-[#FDE68A] flex items-center justify-center shrink-0 mt-0.5">
              <Landmark size={21} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#0B3B70]">
                Phường An Phú &bull; Ban Điều hành Khu phố 3 &bull; Trung tâm Điều hành Số
              </p>
              <h1 className="font-gov-serif text-lg lg:text-xl font-black uppercase text-[#9E1B1E] leading-snug">
                Bảng Điều hành Tổng quan Khu phố 3
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563]">
                <span className="inline-flex items-center gap-1 font-medium tabular-nums">
                  <Clock size={12} className="text-[#9E1B1E]" aria-hidden="true" />
                  <span>{officialDateStr}</span>
                </span>
                <span aria-hidden="true">&bull;</span>
                <span className="inline-flex items-center gap-1">
                  <UserCheck size={12} className="text-[#0B3B70]" aria-hidden="true" />
                  <span>
                    Cán bộ trực: <strong className="text-[#111827]">{currentUser?.fullName || "Ban Điều hành KP3"}</strong>
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenQuickCommand && (
              <button
                type="button"
                onClick={onOpenQuickCommand}
                className="h-9 px-3 rounded-[5px] border border-[#D8DCE3] bg-white hover:bg-[#F6F5F0] text-xs font-bold text-[#374151] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Mở lệnh tra cứu nhanh toàn hệ thống (Ctrl+K)"
              >
                <Search size={13} className="text-[#0B3B70]" aria-hidden="true" />
                <span>Tra cứu nhanh</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowWordReportModal(true)}
              className="h-9 px-3.5 rounded-[5px] bg-[#9E1B1E] hover:bg-[#7F1518] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileText size={14} aria-hidden="true" />
              <span>Xuất Báo cáo Word (.docx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportBriefingReport}
              className="h-9 px-3.5 rounded-[5px] bg-[#0B3B70] hover:bg-[#072A54] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download size={14} aria-hidden="true" />
              <span>Xuất Giao ban (.xlsx)</span>
            </button>
          </div>
        </header>

        {dashboardToast && (
          <InlineNotice type="success" message={dashboardToast} onDismiss={() => setDashboardToast(null)} />
        )}

        {/* TẦNG 1: 4 CHỈ SỐ HÀNH CHÍNH CỐT LÕI (Bo 6px sắc nét, viền trái ngữ nghĩa 3px, tabular-nums) */}
        <section aria-label="Chỉ số hành chính cốt lõi" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {/* KPI 1: Tổng Nhân khẩu */}
          <button
            type="button"
            onClick={() => navigateToTab("residents")}
            className="gov-dash-kpi border-l-[3px] border-l-[#0B3B70] p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#4B5563]">
                Tổng Nhân khẩu KP3
              </span>
              <span className="w-7 h-7 rounded-[4px] bg-[#EFF6FF] text-[#0B3B70] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                <Users size={15} aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-gov-serif text-2xl font-black text-[#111827] tabular-nums">
                {formatVNNumber(metrics.popMetrics.officialPopulation)}
              </span>
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#FAF8F3] border border-[#D8DCE3] text-[11px] font-bold text-[#0B3B70] tabular-nums">
                {metrics.malePctLabel}% Nam
              </span>
            </div>
            <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-[11px] text-[#4B5563] tabular-nums">
              <span>Thường trú: <strong className="text-[#111827]">{formatVNNumber(metrics.thuongTruCount)}</strong></span>
              <span>Tạm trú: <strong className="text-[#111827]">{formatVNNumber(metrics.tamTruCount)}</strong></span>
            </div>
          </button>

          {/* KPI 2: Tổng Hộ Quản lý */}
          <button
            type="button"
            onClick={() => navigateToTab("households")}
            className="gov-dash-kpi border-l-[3px] border-l-[#0B3B70] p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#4B5563]">
                Tổng Hộ Quản lý
              </span>
              <span className="w-7 h-7 rounded-[4px] bg-[#EFF6FF] text-[#0B3B70] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                <Home size={15} aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-gov-serif text-2xl font-black text-[#111827] tabular-nums">
                {formatVNNumber(metrics.totalManagedHouseholdsCount)}
              </span>
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#FAF8F3] border border-[#D8DCE3] text-[11px] font-bold text-[#374151]">
                hộ cư trú
              </span>
            </div>
            <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-[11px] text-[#4B5563] tabular-nums">
              <span>CT01: <strong className="text-[#111827]">{formatVNNumber(metrics.permanentHouseholdsCount)}</strong></span>
              <span>Tạm trú: <strong className="text-[#111827]">{formatVNNumber(metrics.temporaryHouseholdsCount)}</strong></span>
            </div>
          </button>

          {/* KPI 3: Kinh tế & Nhà trọ */}
          <button
            type="button"
            onClick={() => navigateToTab("businesses")}
            className="gov-dash-kpi border-l-[3px] border-l-[#C8921F] p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#4B5563]">
                Kinh tế &amp; Lưu trú
              </span>
              <span className="w-7 h-7 rounded-[4px] bg-[#FEF9E7] text-[#92400E] border border-[#E6C875] flex items-center justify-center shrink-0">
                <Building2 size={15} aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-gov-serif text-2xl font-black text-[#111827] tabular-nums">
                {formatVNNumber(metrics.enterprisesCount + metrics.establishmentsCount)}
              </span>
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#FEF9E7] border border-[#E6C875] text-[11px] font-bold text-[#92400E] tabular-nums">
                {formatVNNumber(metrics.hostelsCount)} nhà trọ
              </span>
            </div>
            <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-[11px] text-[#4B5563] tabular-nums">
              <span>{formatVNNumber(metrics.enterprisesCount)} DN &bull; {formatVNNumber(metrics.establishmentsCount)} HKD</span>
              <span>{formatVNNumber(metrics.roomsCount)} phòng</span>
            </div>
          </button>

          {/* KPI 4: Tác nghiệp & Cảnh báo */}
          <button
            type="button"
            onClick={() => navigateToTab(metrics.pendingReportsCount > 0 ? "reports" : "tasks")}
            className="gov-dash-kpi border-l-[3px] border-l-[#9E1B1E] p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#4B5563]">
                Tác nghiệp Cần xử lý
              </span>
              <span className="w-7 h-7 rounded-[4px] bg-[#FEF2F2] text-[#9E1B1E] border border-[#FECACA] flex items-center justify-center shrink-0">
                <ShieldAlert size={15} aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-gov-serif text-2xl font-black text-[#9E1B1E] tabular-nums">
                {metrics.pendingReportsCount + metrics.openTasksCount}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-[3px] text-[11px] font-bold tabular-nums border ${
                  metrics.urgentTasksCount + metrics.urgentReportsCount > 0
                    ? "bg-[#FEF2F2] text-[#9E1B1E] border-[#FECACA]"
                    : "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]"
                }`}
              >
                {metrics.urgentTasksCount + metrics.urgentReportsCount > 0
                  ? `${metrics.urgentTasksCount + metrics.urgentReportsCount} khẩn / cao`
                  : "Trong hạn SLA"}
              </span>
            </div>
            <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-[11px] text-[#4B5563] tabular-nums">
              <span>1022 mở: <strong className="text-[#111827]">{metrics.pendingReportsCount}</strong></span>
              <span>Nhiệm vụ mở: <strong className="text-[#111827]">{metrics.openTasksCount}</strong></span>
            </div>
          </button>
        </section>

        {/* TẦNG 2 (7/5): BIỂU ĐỒ DÂN CƯ – HỘ TỊCH (DONUT + BAR ĐỘ TUỔI + CT01/CT08) & TRUNG TÂM CẢNH BÁO SLA */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          {/* 7 CỘT TRÁI: Cơ cấu Cư trú, Độ tuổi & 2 Trụ cột Hộ tịch */}
          <section
            aria-labelledby="residency-command-heading"
            className="xl:col-span-7 gov-dash-card-navy p-4 sm:p-5 flex flex-col justify-between gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
              <div>
                <h2
                  id="residency-command-heading"
                  className="font-gov-serif text-[15px] font-black uppercase text-[#0B3B70]"
                >
                  Cơ cấu Hộ tịch &amp; Nhân khẩu Khu phố 3
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  Biểu đồ phân bổ cư trú, nhóm độ tuổi chính sách và quy mô Sổ hộ khẩu CT01 / CT08
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateToTab("households")}
                className="text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Quản lý Sổ Hộ tịch</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>

            {/* Biểu đồ 1: Donut Cơ cấu Cư trú + Bảng A11y + Bar ngang Cơ cấu Độ tuổi */}
            <ResidencyAndAgeCharts
              totalDigitized={metrics.totalRes}
              thuongTruCount={metrics.thuongTruCount}
              tamTruCount={metrics.tamTruCount}
              tamVangCount={metrics.tamVangCount}
              foreignCount={metrics.foreignCount}
              childrenCount={metrics.childrenCount}
              workingAgeCount={metrics.workingAgeCount}
              elderlyCount={metrics.elderlyCount}
              welfareCount={welfareCount}
              onFilterResidents={(q) => navigateResidentsWithFilter(q || "")}
              onOpenWelfare={() => navigateToTab("welfare")}
            />

            {/* 2 Thẻ đối xứng Sổ Hộ Thường trú (CT01) & Hộ Tạm trú (CT08) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                role="button"
                tabIndex={0}
                onClick={() => navigateHouseholdsWithFilter("type=thuong_tru")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigateHouseholdsWithFilter("type=thuong_tru");
                  }
                }}
                className="p-3.5 rounded-[6px] border border-[#D8DCE3] border-l-[3px] border-l-[#0B3B70] bg-[#FAF8F3] hover:bg-white transition-colors cursor-pointer flex flex-col justify-between gap-2 group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#111827]">Sổ hộ thường trú</span>
                  <span className="px-1.5 py-0.5 rounded-[3px] bg-[#EFF6FF] text-[#0B3B70] border border-[#BFDBFE] text-[10px] font-bold">
                    CT01
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-gov-serif text-xl font-black text-[#0B3B70] tabular-nums">
                    {formatVNNumber(metrics.permanentHouseholdsCount)}{" "}
                    <span className="font-sans text-xs font-medium text-[#4B5563]">hộ</span>
                  </span>
                  <span className="text-[11px] text-[#4B5563] tabular-nums">
                    BQ {metrics.popMetrics.avgPerDigitizedHouseholdLabel} người/hộ
                  </span>
                </div>
                <span className="text-xs font-bold text-[#0B3B70] group-hover:text-[#9E1B1E] inline-flex items-center gap-1">
                  <span>Danh sách hộ thường trú</span>
                  <ArrowUpRight size={12} aria-hidden="true" />
                </span>
              </div>

              <div
                role="button"
                tabIndex={0}
                onClick={() => navigateHouseholdsWithFilter("type=tam_tru")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigateHouseholdsWithFilter("type=tam_tru");
                  }
                }}
                className="p-3.5 rounded-[6px] border border-[#D8DCE3] border-l-[3px] border-l-[#C8921F] bg-[#FAF8F3] hover:bg-white transition-colors cursor-pointer flex flex-col justify-between gap-2 group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#111827]">Hộ tạm trú &amp; lưu trú</span>
                  <span className="px-1.5 py-0.5 rounded-[3px] bg-[#FEF9E7] text-[#92400E] border border-[#E6C875] text-[10px] font-bold">
                    CT08
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-gov-serif text-xl font-black text-[#92400E] tabular-nums">
                    {formatVNNumber(metrics.temporaryHouseholdsCount)}{" "}
                    <span className="font-sans text-xs font-medium text-[#4B5563]">hộ</span>
                  </span>
                  <span className="text-[11px] text-[#4B5563] tabular-nums">
                    {formatVNNumber(metrics.independentTempHouseholdsCount)} độc lập /{" "}
                    {formatVNNumber(metrics.hostelTempHouseholdsCount)} trọ
                  </span>
                </div>
                <span className="text-xs font-bold text-[#0B3B70] group-hover:text-[#9E1B1E] inline-flex items-center gap-1">
                  <span>Danh sách hộ tạm trú</span>
                  <ArrowUpRight size={12} aria-hidden="true" />
                </span>
              </div>
            </div>
          </section>

          {/* 5 CỘT PHẢI: Trung tâm Cảnh báo Nghiệp vụ & SLA (Real-time Operational Alert Center) */}
          <section
            aria-labelledby="priority-alerts-heading"
            data-testid="smart-sla-alert-center"
            className="xl:col-span-5 gov-dash-card-red p-4 sm:p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert size={17} className="text-[#9E1B1E] shrink-0" aria-hidden="true" />
                <h2
                  id="priority-alerts-heading"
                  className="font-gov-serif text-[15px] font-black uppercase text-[#9E1B1E] truncate"
                >
                  Trung tâm Cảnh báo &amp; SLA
                </h2>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {operationalAlerts.totalCriticalCount > 0 ? (
                  <span className="px-2 py-0.5 rounded-[3px] bg-[#FEF2F2] border border-[#FECACA] text-[#9E1B1E] text-[11px] font-bold tabular-nums">
                    {formatVNNumber(operationalAlerts.totalCriticalCount)} cảnh báo khẩn
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-[3px] bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11px] font-bold inline-flex items-center gap-1">
                    <CheckCircle2 size={11} aria-hidden="true" /> Ổn định SLA
                  </span>
                )}
              </div>
            </div>

            <div className="divide-y divide-[#E5E7EB] border border-[#D8DCE3] rounded-[6px] overflow-hidden bg-white flex-1">
              {/* 1. Tạm trú quá hạn */}
              <button
                type="button"
                onClick={() => navigateToTargetPath("/dashboard/residents?expiry=expired", "residents")}
                className="w-full px-3.5 py-2.5 hover:bg-[#FEF2F2]/60 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-[4px] bg-[#FEF2F2] text-[#9E1B1E] border border-[#FECACA] flex items-center justify-center shrink-0">
                    <AlertCircle size={15} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#111827]">
                      Tạm trú quá hạn:{" "}
                      <span className="text-[#9E1B1E] tabular-nums">
                        {formatVNNumber(operationalAlerts.expiredTempCount)} người
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4B5563] truncate">
                      Phối hợp CSKV &amp; chủ trọ xác minh cư trú thực tế
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-[#4B5563] shrink-0" aria-hidden="true" />
              </button>

              {/* 2. Sắp hết hạn <= 15 ngày */}
              <button
                type="button"
                onClick={() => navigateToTargetPath("/dashboard/residents?expiry=urgent15", "residents")}
                className="w-full px-3.5 py-2.5 hover:bg-[#FEF9E7]/80 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-[4px] bg-[#FEF9E7] text-[#92400E] border border-[#E6C875] flex items-center justify-center shrink-0">
                    <AlertTriangle size={15} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#111827]">
                      Sắp hết hạn ≤ 15 ngày:{" "}
                      <span className="text-[#B45309] tabular-nums">
                        {formatVNNumber(operationalAlerts.urgent15TempCount)} người
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4B5563] truncate tabular-nums">
                      Tổng ≤30 ngày: {formatVNNumber(operationalAlerts.expiring30TempCount)} người (
                      {formatVNNumber(metrics.alertTempHouseholdsCount)} hộ)
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-[#4B5563] shrink-0" aria-hidden="true" />
              </button>

              {/* 3. Phản ánh 1022 quá hạn SLA */}
              <button
                type="button"
                onClick={() => navigateToTargetPath("/dashboard/reports?sla=overdue", "reports")}
                className="w-full px-3.5 py-2.5 hover:bg-[#FEF2F2]/50 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      operationalAlerts.overdueReportsCount > 0
                        ? "bg-[#FEF2F2] text-[#9E1B1E] border-[#FECACA]"
                        : "bg-[#FAF8F3] text-[#4B5563] border-[#D8DCE3]"
                    }`}
                  >
                    <MessageSquare size={15} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#111827]">
                      Phản ánh 1022 quá hạn SLA:{" "}
                      <span
                        className={`tabular-nums ${
                          operationalAlerts.overdueReportsCount > 0 ? "text-[#9E1B1E]" : "text-[#15803D]"
                        }`}
                      >
                        {operationalAlerts.overdueReportsCount} hồ sơ
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4B5563] truncate tabular-nums">
                      &gt;48h chưa xử lý: {operationalAlerts.unacceptedOver48hReportsCount} &bull; &gt;7 ngày chưa đóng:{" "}
                      {operationalAlerts.unresolvedOver7dReportsCount}
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-[#4B5563] shrink-0" aria-hidden="true" />
              </button>

              {/* 4. Nhiệm vụ trễ hạn & Lịch họp 24h */}
              <button
                type="button"
                onClick={() =>
                  navigateToTargetPath(
                    operationalAlerts.overdueTasksCount > 0
                      ? "/dashboard/tasks?filter=overdue"
                      : "/dashboard/tasks?subtab=schedules",
                    "tasks"
                  )
                }
                className="w-full px-3.5 py-2.5 hover:bg-[#EFF6FF]/60 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      operationalAlerts.overdueTasksCount > 0
                        ? "bg-[#FEF2F2] text-[#9E1B1E] border-[#FECACA]"
                        : "bg-[#EFF6FF] text-[#0B3B70] border-[#BFDBFE]"
                    }`}
                  >
                    <Calendar size={15} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#111827] tabular-nums">
                      Nhiệm vụ trễ hạn:{" "}
                      <span className={operationalAlerts.overdueTasksCount > 0 ? "text-[#9E1B1E]" : "text-[#111827]"}>
                        {operationalAlerts.overdueTasksCount}
                      </span>{" "}
                      &bull; Lịch họp 24h:{" "}
                      <span className="text-[#0B3B70]">{operationalAlerts.upcomingSchedules24hCount}</span>
                    </div>
                    <p className="text-[11px] text-[#4B5563] truncate">
                      Theo dõi hạn chót tổ tự quản &amp; lịch giao ban 24 giờ tới
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-[#4B5563] shrink-0" aria-hidden="true" />
              </button>

              {/* 5. PCCC cần rà soát */}
              <button
                type="button"
                onClick={() => navigateToTargetPath("/dashboard/businesses?tab=pccc", "businesses")}
                className="w-full px-3.5 py-2.5 hover:bg-[#FEF9E7]/80 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      operationalAlerts.pcccTotalAlertCount > 0
                        ? "bg-[#FEF2F2] text-[#9E1B1E] border-[#FECACA]"
                        : "bg-[#FAF8F3] text-[#4B5563] border-[#D8DCE3]"
                    }`}
                  >
                    <Flame size={15} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#111827]">
                      PCCC cần rà soát:{" "}
                      <span
                        className={`tabular-nums ${
                          operationalAlerts.pcccTotalAlertCount > 0 ? "text-[#9E1B1E]" : "text-[#15803D]"
                        }`}
                      >
                        {formatVNNumber(operationalAlerts.pcccTotalAlertCount)} cơ sở
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4B5563] truncate tabular-nums">
                      Chưa đạt: {operationalAlerts.pcccNotCertifiedCount} &bull; Quá hạn &gt;180 ngày:{" "}
                      {operationalAlerts.pcccOverdue180dCount}
                    </p>
                  </div>
                </div>
                <ChevronRight size={15} className="text-[#4B5563] shrink-0" aria-hidden="true" />
              </button>

              {/* 6. Tài khoản chờ duyệt hoặc Quỹ Khu phố */}
              {operationalAlerts.pendingAccountsCount > 0 ? (
                <button
                  type="button"
                  onClick={() => navigateToTargetPath("/dashboard/settings?subtab=approvals", "settings")}
                  className="w-full px-3.5 py-2.5 hover:bg-[#FEF9E7]/80 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-[4px] bg-[#FEF9E7] text-[#92400E] border border-[#E6C875] flex items-center justify-center shrink-0">
                      <UserCheck size={15} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#111827]">
                        Tài khoản chờ phê duyệt:{" "}
                        <span className="text-[#B45309] tabular-nums">
                          {operationalAlerts.pendingAccountsCount} yêu cầu
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4B5563] truncate tabular-nums">
                        Duyệt tài khoản cán bộ / cư dân &bull; Tồn Quỹ: {formatVNNumber(metrics.netFundBalance)}đ
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[#4B5563] shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateToTab("finance")}
                  className="w-full px-3.5 py-2.5 hover:bg-[#FAF8F3] transition-colors text-left flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-[4px] bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0] flex items-center justify-center shrink-0">
                      <Coins size={15} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#111827] tabular-nums">
                        Tồn Quỹ Khu phố: {formatVNNumber(metrics.netFundBalance)}đ
                      </div>
                      <p className="text-[11px] text-[#4B5563] truncate tabular-nums">
                        Thu {formatVNNumber(metrics.totalFundCollected)}đ &bull; Chi {formatVNNumber(metrics.totalFundSpent)}đ
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[#4B5563] shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        </div>

        {/* TẦNG 3: HỆ THỐNG BIỂU ĐỒ PHÂN TÍCH ĐIỀU HÀNH (100% DỮ LIỆU THẬT, WCAG AAA BAR + TOOLTIP) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Reports1022BreakdownChart
            reports={reports}
            overdueReportsCount={operationalAlerts.overdueReportsCount}
            onOpenReports={() => navigateToTab("reports")}
          />
          <EconomyAndPcccChart
            enterprisesCount={metrics.enterprisesCount}
            establishmentsCount={metrics.establishmentsCount}
            hostelsCount={metrics.hostelsCount}
            roomsCount={metrics.roomsCount}
            pcccTotalAlertCount={operationalAlerts.pcccTotalAlertCount}
            pcccNotCertifiedCount={operationalAlerts.pcccNotCertifiedCount}
            pcccOverdue180dCount={operationalAlerts.pcccOverdue180dCount}
            onOpenPccc={() => navigateToTargetPath("/dashboard/businesses?tab=pccc", "businesses")}
          />
        </div>

        <TasksAndFinanceCharts
          tasks={tasks}
          overdueTasksCount={operationalAlerts.overdueTasksCount}
          totalFundCollected={metrics.totalFundCollected}
          totalFundSpent={metrics.totalFundSpent}
          netFundBalance={metrics.netFundBalance}
          onOpenTasks={() => {
            setActiveTab("tasks");
            navigate("/dashboard/tasks");
          }}
          onOpenFinance={() => navigateToTab("finance")}
        />

        {/* TẦNG 4: NHIỆM VỤ TRỌNG TÂM KHU PHỐ 3 & PHẢN ÁNH 1022 CẦN XỬ LÝ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Cột 1: Lịch Công tác & Nhiệm vụ Trọng tâm KP3 */}
          <section
            aria-labelledby="today-schedule-heading"
            className="gov-dash-card-navy p-4 sm:p-5 flex flex-col justify-between gap-3.5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
              <div>
                <h2
                  id="today-schedule-heading"
                  className="font-gov-serif text-[15px] font-black uppercase text-[#0B3B70] inline-flex items-center gap-2"
                >
                  <CheckSquare size={16} aria-hidden="true" />
                  <span>Nhiệm vụ Trọng tâm KP3</span>
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
                  Đang mở {metrics.openTasksCount} đầu việc ({metrics.urgentTasksCount} ưu tiên cao / khẩn)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("tasks");
                  navigate("/dashboard/tasks");
                }}
                className="text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Mở Nhiệm vụ</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2 flex-1">
              {metrics.openTasks.length > 0 ? (
                metrics.openTasks.slice(0, 4).map((t) => {
                  const formattedDeadline =
                    t.deadline && /^\d{4}-\d{2}-\d{2}$/.test(t.deadline)
                      ? t.deadline.split("-").reverse().join("/")
                      : t.deadline || "Chưa đặt hạn";
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => navigate(getTaskDetailPath(t.id))}
                      className="w-full text-left p-3 rounded-[5px] border border-[#D8DCE3] bg-[#FAF8F3]/60 hover:bg-white hover:border-[#0B3B70] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 rounded-[3px] border font-bold ${
                              t.priority === "Khẩn cấp"
                                ? "bg-[#FEF2F2] text-[#9E1B1E] border-[#FECACA]"
                                : t.priority === "Cao"
                                ? "bg-[#FEF9E7] text-[#92400E] border-[#E6C875]"
                                : "bg-white text-[#374151] border-[#D8DCE3]"
                            }`}
                          >
                            {t.priority}
                          </span>
                          {t.unit && (
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-[#EFF6FF] text-[#0B3B70] border border-[#BFDBFE] font-semibold">
                              {t.unit}
                            </span>
                          )}
                          <span className="text-[#4B5563] font-medium tabular-nums">
                            Hạn: {formattedDeadline}
                          </span>
                        </div>
                        <div className="text-xs sm:text-[13px] font-bold text-[#111827] line-clamp-1">{t.title}</div>
                        <div className="text-xs text-[#4B5563] truncate">
                          Phụ trách: <strong className="font-semibold text-[#111827]">{t.assignee?.name || t.unit}</strong>
                          {t.assignee?.role && t.assignee.role !== t.unit ? ` • ${t.assignee.role}` : ""}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-[3px] border text-[11px] font-bold shrink-0 whitespace-nowrap tabular-nums ${
                          t.status === "Chờ nghiệm thu"
                            ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]"
                            : t.status === "Đang thực hiện"
                            ? "bg-[#EFF6FF] text-[#0B3B70] border-[#BFDBFE]"
                            : "bg-white text-[#374151] border-[#D8DCE3]"
                        }`}
                      >
                        {t.status}
                        {t.progressPercent > 0 ? ` (${t.progressPercent}%)` : ""}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="py-8 text-center text-xs text-[#4B5563] bg-[#FAF8F3] rounded-[6px] border border-dashed border-[#D8DCE3]">
                  Hiện tất cả đầu việc của Khu phố 3 đã hoàn thành.
                </div>
              )}
            </div>
          </section>

          {/* Cột 2: Phản ánh Hiện trường 1022 Cần theo dõi */}
          <section
            aria-labelledby="recent-reports-heading"
            className="gov-dash-card-red p-4 sm:p-5 flex flex-col justify-between gap-3.5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
              <div>
                <h2
                  id="recent-reports-heading"
                  className="font-gov-serif text-[15px] font-black uppercase text-[#9E1B1E] inline-flex items-center gap-2"
                >
                  <MessageSquare size={16} aria-hidden="true" />
                  <span>Phản ánh 1022 Cần theo dõi</span>
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
                  Đang mở {metrics.pendingReportsCount} hồ sơ ({metrics.newReportsCount} mới &bull; {metrics.inProgressReportsCount} đang xử lý)
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateToTab("reports")}
                className="text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Xem tất cả</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2 flex-1">
              {(metrics.pendingReports.length > 0 ? metrics.pendingReports : reports).slice(0, 4).map((report) => (
                <button
                  key={report.id}
                  type="button"
                  onClick={() => navigate(getReportDetailPath(report.id))}
                  className="w-full text-left p-3 rounded-[5px] border border-[#D8DCE3] bg-[#FAF8F3]/60 hover:bg-white hover:border-[#9E1B1E] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-1.5 py-0.5 rounded-[3px] bg-white text-[#111827] border border-[#D8DCE3] font-bold">
                        {report.category}
                      </span>
                      <span className="text-[#4B5563] tabular-nums">{report.reportedAt}</span>
                    </div>
                    <div className="text-xs sm:text-[13px] font-bold text-[#111827] truncate">{report.title}</div>
                    <div className="text-xs text-[#4B5563] truncate">{formatCompactKp3Address(report.location)}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-[3px] border text-[11px] font-bold shrink-0 whitespace-nowrap ${
                      report.status === "Đã giải quyết"
                        ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]"
                        : report.status === "Đang xử lý"
                        ? "bg-[#FEF9E7] text-[#92400E] border-[#E6C875]"
                        : "bg-[#FEF2F2] text-[#9E1B1E] border-[#FECACA]"
                    }`}
                  >
                    {report.status}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* TẦNG 5: TRA CỨU NHANH HỘ THƯỜNG TRÚ & HỘ TẠM TRÚ (BẢO VỆ DỮ LIỆU NĐ 13/2023/NĐ-CP) */}
        <section aria-labelledby="officer-hk-lookup" className="gov-dash-card p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E5E7EB]">
            <h2
              id="officer-hk-lookup"
              className="font-gov-serif text-[15px] font-black uppercase text-[#111827]"
            >
              Tra cứu Hộ Thường trú, Hộ Tạm trú &amp; Nhân khẩu
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {samplePermHousehold && (
                <button
                  type="button"
                  onClick={() => {
                    setHouseholdSearchQuery(samplePermHousehold.code);
                    handleSearchHousehold(samplePermHousehold.code);
                  }}
                  className="px-2.5 py-1 rounded-[4px] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[#0B3B70] text-xs font-bold tabular-nums cursor-pointer transition-colors"
                >
                  Mẫu CT01: {samplePermHousehold.code}
                </button>
              )}
              {sampleTempHousehold && (
                <button
                  type="button"
                  onClick={() => {
                    setHouseholdSearchQuery(sampleTempHousehold.code);
                    handleSearchHousehold(sampleTempHousehold.code);
                  }}
                  className="px-2.5 py-1 rounded-[4px] bg-[#FEF9E7] hover:bg-[#FEF3C7] border border-[#E6C875] text-[#92400E] text-xs font-bold tabular-nums cursor-pointer transition-colors"
                >
                  Mẫu CT08: {sampleTempHousehold.code}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSensitivePii((s) => !s)}
                className="h-8 px-2.5 rounded-[4px] border border-[#D8DCE3] bg-white hover:bg-[#FAF8F3] text-xs font-bold text-[#374151] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {showSensitivePii ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                <span>{showSensitivePii ? "Che CCCD" : "Hiện CCCD"}</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearchHousehold(householdSearchQuery);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <label htmlFor="dashboard-household-search-input" className="sr-only">
                Nhập mã hộ thường trú, mã hộ tạm trú, tên chủ hộ hoặc CCCD
              </label>
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#4B5563] pointer-events-none" />
              <input
                id="dashboard-household-search-input"
                name="householdSearchQuery"
                type="search"
                placeholder="Gõ Mã hộ (25975-... / TT-0001), Họ tên chủ hộ hoặc số CCCD..."
                value={householdSearchQuery}
                onChange={(e) => setHouseholdSearchQuery(e.target.value)}
                className="w-full h-10 pl-9 pr-4 bg-[#FAF8F3]/70 focus:bg-white border border-[#C7CDD8] rounded-[5px] text-sm text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#0B3B70] focus:ring-2 focus:ring-[#0B3B70]/15"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-[5px] bg-[#0B3B70] hover:bg-[#072A54] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
            >
              <Search size={14} aria-hidden="true" />
              <span>Tra cứu hộ</span>
            </button>
            {searchedHousehold && (
              <button
                type="button"
                onClick={() => {
                  setSearchedHousehold(null);
                  setHouseholdSearchQuery("");
                  setSearchFeedback("");
                }}
                className="h-10 px-3.5 rounded-[5px] border border-[#D8DCE3] bg-white hover:bg-[#FAF8F3] text-xs font-bold text-[#374151] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <X size={14} aria-hidden="true" />
                <span>Đóng</span>
              </button>
            )}
          </form>

          {searchFeedback && (
            <div className="p-3 bg-[#FEF9E7] border border-[#E6C875] rounded-[5px] text-xs text-[#111827] flex items-center gap-2">
              <HelpCircle size={15} className="shrink-0 text-[#92400E]" aria-hidden="true" />
              <span>{searchFeedback}</span>
            </div>
          )}

          {searchedHousehold && (
            <div className="space-y-3 pt-1">
              <div className="p-4 rounded-[5px] border border-[#D8DCE3] bg-[#FAF8F3] flex flex-col sm:flex-row justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-[3px] text-xs font-bold border ${
                        searchedHousehold.type === "Tạm trú"
                          ? "bg-[#FEF9E7] text-[#92400E] border-[#E6C875]"
                          : "bg-[#EFF6FF] text-[#0B3B70] border-[#BFDBFE]"
                      }`}
                    >
                      {searchedHousehold.type === "Tạm trú" ? "Hồ sơ Hộ Tạm trú" : "Sổ Hộ khẩu Thường trú"}
                    </span>
                    <span className="text-xs font-bold text-[#374151] tabular-nums">{searchedHousehold.code}</span>
                  </div>
                  <h3 className="text-base font-bold text-[#111827]">
                    {searchedHousehold.type === "Tạm trú" ? "Đứng tên tạm trú" : "Chủ hộ"}: {searchedHousehold.ownerName}
                  </h3>
                  <p className="text-xs text-[#4B5563]">{searchedHousehold.address}</p>
                </div>
                <div className="flex flex-col items-start sm:items-end justify-between gap-2 text-xs shrink-0">
                  <span className="px-2.5 py-1 rounded-[4px] bg-white border border-[#D8DCE3] text-[#111827] font-bold tabular-nums">
                    {searchedMembers.length} nhân khẩu
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(getHouseholdDetailPath(searchedHousehold.id))}
                    className="font-bold text-[#0B3B70] hover:text-[#9E1B1E] hover:underline cursor-pointer"
                  >
                    Mở chi tiết trong Quản lý Hộ khẩu
                  </button>
                </div>
              </div>

              <div className="border border-[#D8DCE3] rounded-[5px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF8F3] text-[#374151] border-b-2 border-[#D8DCE3] font-bold uppercase text-[11px]">
                        <th scope="col" className="py-2.5 px-4">Họ và tên</th>
                        <th scope="col" className="py-2.5 px-4">Quan hệ</th>
                        <th scope="col" className="py-2.5 px-4">Ngày sinh</th>
                        <th scope="col" className="py-2.5 px-4">Số CCCD</th>
                        <th scope="col" className="py-2.5 px-4">Tình trạng / Hạn TT</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] bg-white">
                      {searchedMembers.map((member, idx) => {
                        const isDirectResident = !String(member.id || "").startsWith("M-");
                        const matchedRes = isDirectResident
                          ? member
                          : residents.find(
                              (r) =>
                                (member.cccd && r.cccd === member.cccd) ||
                                (r.fullName === member.fullName && r.householdId === searchedHousehold.code)
                            );
                        return (
                          <tr
                            key={member.id || idx}
                            onClick={matchedRes ? () => navigate(getResidentDetailPath(matchedRes.id)) : undefined}
                            className={`hover:bg-[#FAF8F3] transition-colors ${matchedRes ? "cursor-pointer group" : ""}`}
                          >
                            <td className="py-2.5 px-4 font-bold text-[#111827] group-hover:text-[#9E1B1E]">
                              {member.fullName}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-[#0B3B70]">{member.relationToOwner}</td>
                            <td className="py-2.5 px-4 text-[#374151] tabular-nums">{member.birthDate}</td>
                            <td className="py-2.5 px-4 text-[#111827] tabular-nums">
                              {maskCccd(member.cccd, showSensitivePii)}
                            </td>
                            <td className="py-2.5 px-4 text-[#374151] tabular-nums">
                              {matchedRes?.temporaryExpDate
                                ? `Hạn: ${matchedRes.temporaryExpDate}`
                                : member.status}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Dải chứng nhận tuân thủ chuẩn Pháp lý & Dữ liệu Hành chính */}
        <footer className="rounded-[6px] border border-[#D8DCE3] bg-[#FAF8F3] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5563]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck size={13} className="text-[#0B3B70] shrink-0" aria-hidden="true" />
            <span>
              Tuân thủ <strong>Nghị định 42/2022/NĐ-CP</strong>, <strong>Thông tư 22/2023/TT-BTTTT</strong> &amp; bảo vệ dữ liệu cá nhân <strong>Nghị định 13/2023/NĐ-CP</strong>.
            </span>
          </span>
          <span className="tabular-nums font-semibold text-[#374151]">
            Xuất văn bản chuẩn Nghị định 30/2020/NĐ-CP
          </span>
        </footer>
      </div>

      <PeriodicWordReportModal
        isOpen={showWordReportModal}
        onClose={() => setShowWordReportModal(false)}
        residents={residents}
        households={households}
        businesses={businesses}
        reports={reports}
        tasks={tasks}
        schedules={schedules}
        fundContributions={fundContributions}
        fundExpenditures={fundExpenditures}
        welfareRecipients={welfareRecipients}
        communityEvents={communityEvents}
        welfareCount={welfareCount}
        actorName={currentUser?.fullName}
      />
    </div>
  );
}
