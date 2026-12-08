// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type {
  AdministrativeForm,
  Association,
  Business,
  CommunityEvent,
  EmergencySupportRecord,
  FieldReport,
  FundContribution,
  FundExpenditure,
  Household,
  LocalNews,
  Resident,
  ScheduleEvent,
  TaskItem,
  WelfareCampaign,
  WelfareRecipient,
} from "../types";
import { computeOperationalAlerts } from "../utils/operationalAlerts";
import { computePeriodicReportMetrics } from "../utils/periodicReportMetrics";
import {
  buildLongevityPrintHtml,
  detectDuplicateBenefitRecipients,
  excludeDuplicateRecipients,
  filterEligibleCampaignRecipients,
  filterLongevityRecipients,
  getLongevityMilestoneAge,
} from "../utils/welfareDuplicateGuard";
import {
  checkForAppUpdates,
  dismissAppUpdateBanner,
  formatAppChannelLabel,
  getAppUpdateState,
} from "../utils/appUpdater";
import { NetworkStatusBanner } from "../components/common/NetworkStatusBanner";
import { QuickCommandModal } from "../components/common/QuickCommandModal";
import ReportFormPage, { REPORT_FORM_DRAFT_KEY } from "../page/ReportFormPage";
import SocialWelfare from "../components/SocialWelfare";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
  dismissAppUpdateBanner();
});

describe("Pro v4.2 Feature 1 — Smart Operational SLA & Alert Center", () => {
  const fixedNow = new Date(2026, 4, 15, 10, 0, 0); // 15/05/2026 10:00

  it("computes residency expiry (expired, <=15d urgent, 16-30d), 1022 SLA (>48h/>7d), overdue tasks, 24h schedules, PCCC (>180d & uncertified), and pending accounts", () => {
    const residents: Resident[] = [
      {
        id: "r-exp",
        fullName: "Nguyễn Quá Hạn",
        gender: "Nam",
        birthDate: "01/01/1990",
        cccd: "079090000001",
        phone: "0901000001",
        status: "Tạm trú",
        occupation: "Công nhân",
        address: "12 Lương Định Của",
        householdId: "TT-01",
        relationToOwner: "Chủ hộ",
        temporaryExpDate: "10/05/2026", // -5 days (expired)
      },
      {
        id: "r-u15",
        fullName: "Trần Khẩn Mười Lăm",
        gender: "Nữ",
        birthDate: "01/01/1992",
        cccd: "079092000002",
        phone: "0901000002",
        status: "Tạm trú",
        occupation: "Nhân viên",
        address: "14 Lương Định Của",
        householdId: "TT-02",
        relationToOwner: "Chủ hộ",
        temporaryExpDate: "25/05/2026", // +10 days (urgent <=15d)
      },
      {
        id: "r-w25",
        fullName: "Lê Sắp Hạn",
        gender: "Nam",
        birthDate: "01/01/1995",
        cccd: "079095000003",
        phone: "0901000003",
        status: "Tạm trú",
        occupation: "Sinh viên",
        address: "16 Lương Định Của",
        householdId: "TT-03",
        relationToOwner: "Chủ hộ",
        temporaryExpDate: "09/06/2026", // +25 days (16-30d)
      },
      {
        id: "r-safe",
        fullName: "Phạm Còn Hạn Dài",
        gender: "Nam",
        birthDate: "01/01/1988",
        cccd: "079088000004",
        phone: "0901000004",
        status: "Tạm trú",
        occupation: "Kỹ sư",
        address: "18 Lương Định Của",
        householdId: "TT-04",
        relationToOwner: "Chủ hộ",
        temporaryExpDate: "15/09/2026", // +123 days
      },
    ];

    const reports: FieldReport[] = [
      {
        id: "rep-48h",
        title: "Rác ứ đọng quá 48 giờ chưa xử lý",
        category: "Rác thải",
        reporterName: "A",
        reporterPhone: "0901",
        reportedAt: "08:00 12/05/2026", // 74h ago, still Đã tiếp nhận
        location: "Hẻm 42",
        coordinates: { x: 10, y: 10 },
        description: "Rác tồn",
        status: "Đã tiếp nhận",
        priority: "Bình thường",
        timeline: [],
      },
      {
        id: "rep-7d",
        title: "Ngập nước quá 7 ngày chưa đóng",
        category: "Ngập nước",
        reporterName: "B",
        reporterPhone: "0902",
        reportedAt: "08:00 05/05/2026", // 10 days ago, still Đang xử lý
        location: "Hẻm 18",
        coordinates: { x: 20, y: 20 },
        description: "Ngập lâu",
        status: "Đang xử lý",
        priority: "Bình thường",
        timeline: [],
      },
      {
        id: "rep-done",
        title: "Sự cố đã xử lý xong",
        category: "Tiếng ồn",
        reporterName: "C",
        reporterPhone: "0903",
        reportedAt: "08:00 01/05/2026",
        location: "Song Hành",
        coordinates: { x: 30, y: 30 },
        description: "Xong",
        status: "Đã giải quyết",
        priority: "Cao",
        timeline: [],
      },
    ];

    const tasks: TaskItem[] = [
      {
        id: "task-overdue",
        title: "Tổng hợp danh sách nhà trọ Q2",
        description: "",
        unit: "Tổ 1",
        assignee: { name: "Cán bộ A", role: "Tổ trưởng", unit: "Tổ 1" },
        creator: "BĐH",
        priority: "Cao",
        status: "Đang thực hiện",
        progressPercent: 50,
        startDate: "2026-05-01",
        deadline: "2026-05-10", // past
      },
      {
        id: "task-done",
        title: "Nhiệm vụ đã hoàn thành",
        description: "",
        unit: "Tổ 2",
        assignee: { name: "Cán bộ B", role: "Tổ trưởng", unit: "Tổ 2" },
        creator: "BĐH",
        priority: "Cao",
        status: "Hoàn thành",
        progressPercent: 100,
        startDate: "2026-05-01",
        deadline: "2026-05-05",
      },
    ];

    const schedules: ScheduleEvent[] = [
      {
        id: "sch-24h",
        title: "Họp giao ban Ban Điều hành KP3",
        type: "Họp Giao ban KP3",
        date: "2026-05-15",
        time: "15:00 - 16:30",
        location: "Nhà văn hóa KP3",
        host: "Trưởng KP3",
        attendees: "BĐH",
        status: "Sắp diễn ra",
        relevanceTier: "mandatory_kp3",
      },
      {
        id: "sch-ward-ref",
        title: "Lịch tham khảo cấp Phường",
        type: "Lịch UBND Phường",
        date: "2026-05-15",
        time: "14:00 - 15:00",
        location: "UBND Phường",
        host: "Phường",
        attendees: "Phường",
        status: "Sắp diễn ra",
        relevanceTier: "ward_reference",
      },
    ];

    const businesses: Business[] = [
      {
        id: "biz-fail",
        name: "Nhà trọ A",
        type: "Nhà trọ",
        owner: "Chủ A",
        phone: "090",
        address: "10 Lương Định Của",
        licenseNumber: "GP1",
        status: "Đang hoạt động",
        employeeCount: 2,
        safetyCertified: false,
        isAccommodation: true,
        soPhong: 12,
      },
      {
        id: "biz-old-insp",
        name: "Nhà trọ Quá Hạn 180N",
        type: "Nhà trọ",
        owner: "Chủ B",
        phone: "091",
        address: "20 Lương Định Của",
        licenseNumber: "GP2",
        status: "Đang hoạt động",
        employeeCount: 2,
        safetyCertified: true,
        isAccommodation: true,
        soPhong: 20,
        inspections: [
          {
            id: "i1",
            date: "2025-10-01", // > 220 days before 2026-05-15
            result: "Đạt chuẩn",
            inspector: "CSKV",
            note: "Đạt",
          },
        ],
      },
      {
        id: "biz-ok",
        name: "Cửa hàng đạt PCCC mới kiểm",
        type: "Bán lẻ",
        owner: "Chủ C",
        phone: "092",
        address: "30 Lương Định Của",
        licenseNumber: "GP3",
        status: "Đang hoạt động",
        employeeCount: 3,
        safetyCertified: true,
        inspections: [
          {
            id: "i2",
            date: "2026-04-01", // 44 days ago
            result: "Đạt chuẩn",
            inspector: "CSKV",
            note: "Tốt",
          },
        ],
      },
    ];

    const summary = computeOperationalAlerts({
      residents,
      businesses,
      reports,
      tasks,
      schedules,
      pendingAccountsCount: 3,
      now: fixedNow,
    });

    expect(summary.expiredTempCount).toBe(1);
    expect(summary.urgent15TempCount).toBe(1);
    expect(summary.expiring16To30TempCount).toBe(1);
    expect(summary.expiring30TempCount).toBe(2);

    expect(summary.overdueReportsCount).toBe(2);
    expect(summary.unacceptedOver48hReportsCount).toBe(1);
    expect(summary.unresolvedOver7dReportsCount).toBe(1);

    expect(summary.overdueTasksCount).toBe(1);
    expect(summary.overdueTaskIds).toEqual(["task-overdue"]);

    expect(summary.upcomingSchedules24hCount).toBe(1);
    expect(summary.upcomingScheduleIds).toEqual(["sch-24h"]);

    expect(summary.pcccNotCertifiedCount).toBe(1);
    expect(summary.pcccOverdue180dCount).toBe(1);
    expect(summary.pcccTotalAlertCount).toBe(2);
    expect(summary.hostelPcccAlertCount).toBe(2);

    expect(summary.pendingAccountsCount).toBe(3);

    // Ensure actionable alert links preserve query filters
    const paths = summary.alerts.map((a) => a.targetPath);
    expect(paths).toContain("/dashboard/residents?expiry=expired");
    expect(paths).toContain("/dashboard/residents?expiry=urgent15");
    expect(paths).toContain("/dashboard/reports?sla=overdue");
    expect(paths).toContain("/dashboard/businesses?tab=pccc");
    expect(paths).toContain("/dashboard/settings?subtab=approvals");
  });
});

describe("Pro v4.2 Feature 2 — Executive Monthly/Quarterly/Annual Ward Report Metrics", () => {
  it("accurately filters reports, funds, tasks, schedules, events, and welfare by selected Month vs Quarter vs Year", () => {
    const reports: FieldReport[] = [
      {
        id: "r-jan",
        title: "Phản ánh Tháng 1",
        category: "Rác thải",
        reporterName: "A",
        reporterPhone: "",
        reportedAt: "09:00 15/01/2026",
        location: "KP3",
        coordinates: { x: 0, y: 0 },
        description: "",
        status: "Đã giải quyết",
        timeline: [],
      },
      {
        id: "r-feb",
        title: "Phản ánh Tháng 2",
        category: "Tiếng ồn",
        reporterName: "B",
        reporterPhone: "",
        reportedAt: "10:00 20/02/2026",
        location: "KP3",
        coordinates: { x: 0, y: 0 },
        description: "",
        status: "Đang xử lý",
        timeline: [],
      },
      {
        id: "r-aug",
        title: "Phản ánh Tháng 8",
        category: "Hạ tầng đô thị",
        reporterName: "C",
        reporterPhone: "",
        reportedAt: "10:00 10/08/2026",
        location: "KP3",
        coordinates: { x: 0, y: 0 },
        description: "",
        status: "Đã giải quyết",
        timeline: [],
      },
    ];

    const fundContributions: FundContribution[] = [
      {
        id: "c1",
        householdCode: "HK-01",
        ownerName: "Hộ A",
        fundName: "Quỹ Vì người nghèo",
        amount: 500000,
        status: "Đã nộp",
        paidAt: "2026-01-20",
      },
      {
        id: "c2",
        householdCode: "HK-02",
        ownerName: "Hộ B",
        fundName: "Quỹ Vì người nghèo",
        amount: 300000,
        status: "Đã nộp",
        paidAt: "2026-02-15",
      },
      {
        id: "c3",
        householdCode: "HK-03",
        ownerName: "Hộ C",
        fundName: "Quỹ Vì người nghèo",
        amount: 700000,
        status: "Đã nộp",
        paidAt: "2026-08-05",
      },
    ];

    const fundExpenditures: FundExpenditure[] = [
      {
        id: "e1",
        fundName: "Quỹ Vì người nghèo",
        title: "Chi quà tháng 1",
        amount: 200000,
        spentAt: "2026-01-25",
        receiver: "Hộ khó khăn",
        approvedBy: "Trưởng KP",
      },
    ];

    const businesses: Business[] = [
      {
        id: "b1",
        name: "CS Đạt chuẩn",
        type: "Ăn uống",
        owner: "A",
        phone: "",
        address: "KP3",
        licenseNumber: "1",
        status: "Đang hoạt động",
        employeeCount: 2,
        safetyCertified: true,
      },
      {
        id: "b2",
        name: "CS Chưa kiểm (undefined)",
        type: "Nhà trọ",
        owner: "B",
        phone: "",
        address: "KP3",
        licenseNumber: "2",
        status: "Đang hoạt động",
        employeeCount: 1,
        safetyCertified: undefined as unknown as boolean,
        isAccommodation: true,
      },
    ];

    const events: CommunityEvent[] = [
      {
        id: "ev1",
        title: "Ngày hội Đại đoàn kết Q1",
        organizer: "BĐH",
        dateTime: "18/01/2026",
        location: "NVH KP3",
        status: "Đã kết thúc",
        expectedAttendees: 100,
        description: "",
      },
      {
        id: "ev2",
        title: "Hội nghị Q3",
        organizer: "BĐH",
        dateTime: "12/08/2026",
        location: "NVH KP3",
        status: "Sắp diễn ra",
        expectedAttendees: 80,
        description: "",
      },
    ];

    const janStats = computePeriodicReportMetrics({
      periodType: "month",
      selectedMonth: 1,
      selectedQuarter: 1,
      selectedYear: 2026,
      residents: [],
      households: [],
      businesses,
      reports,
      tasks: [],
      schedules: [],
      fundContributions,
      fundExpenditures,
      communityEvents: events,
      now: new Date(2026, 1, 1),
    });

    expect(janStats.periodReportsTotal).toBe(1);
    expect(janStats.periodReportsResolved).toBe(1);
    expect(janStats.cumulativeReportsTotal).toBe(3);
    expect(janStats.periodIncome).toBe(500000);
    expect(janStats.periodExpense).toBe(200000);
    expect(janStats.cumulativeIncome).toBe(1500000);
    expect(janStats.periodEventsCount).toBe(1);
    // Unified strict PCCC: undefined is NOT counted as passed
    expect(janStats.pcccPassed).toBe(1);
    expect(janStats.pcccUnchecked).toBe(1);

    const q1Stats = computePeriodicReportMetrics({
      periodType: "quarter",
      selectedMonth: 1,
      selectedQuarter: 1,
      selectedYear: 2026,
      residents: [],
      households: [],
      businesses,
      reports,
      tasks: [],
      schedules: [],
      fundContributions,
      fundExpenditures,
      communityEvents: events,
      now: new Date(2026, 2, 28),
    });

    expect(q1Stats.periodReportsTotal).toBe(2);
    expect(q1Stats.periodIncome).toBe(800000);

    const yearStats = computePeriodicReportMetrics({
      periodType: "year",
      selectedMonth: 1,
      selectedQuarter: 1,
      selectedYear: 2026,
      residents: [],
      households: [],
      businesses,
      reports,
      tasks: [],
      schedules: [],
      fundContributions,
      fundExpenditures,
      communityEvents: events,
      now: new Date(2026, 11, 31),
    });

    expect(yearStats.periodReportsTotal).toBe(3);
    expect(yearStats.periodIncome).toBe(1500000);
    expect(yearStats.periodEventsCount).toBe(2);
  });
});

describe("Pro v4.2 Feature 3 — NetworkStatusBanner & Manual App Updater", () => {
  beforeEach(() => {
    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: true,
    });
  });

  it("renders offline Vietnamese banner on offline event and reconnected banner on online transition", () => {
    const { container } = render(<NetworkStatusBanner />);
    expect(container.firstChild).toBeNull();

    act(() => {
      Object.defineProperty(window.navigator, "onLine", {
        configurable: true,
        value: false,
      });
      window.dispatchEvent(new Event("offline"));
    });

    expect(
      screen.getByText(/Đang mất kết nối mạng — Dữ liệu đang nhập được giữ nháp cục bộ/i)
    ).toBeTruthy();

    act(() => {
      Object.defineProperty(window.navigator, "onLine", {
        configurable: true,
        value: true,
      });
      window.dispatchEvent(new Event("online"));
    });

    expect(screen.getByText(/Đã khôi phục kết nối mạng/i)).toBeTruthy();
  });

  it("formats distribution channels and checks /api/app-version on manual Web update check", async () => {
    expect(formatAppChannelLabel("web", "web")).toBe("Web");
    expect(formatAppChannelLabel("playStore", "android")).toBe("Play Store");
    expect(formatAppChannelLabel("directApk", "android")).toBe("APK nội bộ");
    expect(formatAppChannelLabel("appStore", "ios")).toBe("iOS App");

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => ({
        ok: true,
        appId: "vn.tphcm.anphu.khupho3",
        platform: "web",
        channel: "web",
        action: "none",
        mandatory: false,
        currentNativeVersion: "4.1.0",
        currentBundleVersion: "4.1.0",
        latestNativeVersion: "4.1.0",
        latestBundleVersion: "4.1.0",
        minNativeVersion: "4.0.0",
        downloadUrl: "",
        sha256: "",
        storeUrl: "",
        releaseNotes: "",
        checkedAt: new Date().toISOString(),
      }),
    } as unknown as Response);

    await checkForAppUpdates({ manual: true });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/app-version?platform=web"),
      expect.objectContaining({ method: "GET" })
    );
    expect(getAppUpdateState().status).toBe("up_to_date");
  });
});

describe("Pro v4.2 Feature 4 — Upgraded Ctrl+K Cross-Module Search (9 Modules)", () => {
  it("supports Vietnamese diacritic-insensitive search across all 9 modules and jumps to task detail route", async () => {
    const onClose = vi.fn();
    const onSelectTab = vi.fn();

    const residents: Resident[] = [
      {
        id: "res-1",
        fullName: "Nguyễn Thị Hồng Nhung",
        gender: "Nữ",
        birthDate: "12/04/1990",
        cccd: "079190001234",
        phone: "0909123456",
        status: "Tạm trú",
        occupation: "Kế toán",
        address: "42 Lương Định Của",
        householdId: "TT-001",
        relationToOwner: "Chủ hộ",
      },
    ];
    const households: Household[] = [
      {
        id: "hh-1",
        code: "HK-301",
        ownerName: "Đặng Minh Khôi",
        address: "18 Lương Định Của",
        memberCount: 4,
        members: [],
      },
    ];
    const businesses: Business[] = [
      {
        id: "biz-1",
        name: "Nhà trọ Hoàng Gia",
        type: "Nhà trọ",
        owner: "Trần Hoàng",
        phone: "0903",
        address: "Hẻm 42",
        licenseNumber: "HKD-01",
        status: "Đang hoạt động",
        employeeCount: 2,
        safetyCertified: false,
        isAccommodation: true,
        soPhong: 15,
      },
      {
        id: "ent-1",
        name: "Công ty TNHH Công Nghệ An Phú",
        type: "Công nghệ",
        businessType: "Công ty TNHH",
        owner: "Lê Quốc Bảo",
        legalRepresentative: "Lê Quốc Bảo",
        taxCode: "0312345678",
        phone: "0904",
        address: "Song Hành",
        licenseNumber: "DN-01",
        status: "Đang hoạt động",
        employeeCount: 25,
        safetyCertified: true,
      },
    ];
    const reports: FieldReport[] = [
      {
        id: "PA-9001",
        title: "Đèn đường tắt tại Hẻm 56",
        category: "Hạ tầng đô thị",
        reporterName: "Cư dân",
        reporterPhone: "",
        reportedAt: "09:00 10/05/2026",
        location: "Hẻm 56 Lương Định Của",
        coordinates: { x: 0, y: 0 },
        description: "",
        status: "Đang xử lý",
        timeline: [],
      },
    ];
    const forms: AdministrativeForm[] = [
      {
        id: "f-ct01",
        code: "CT01",
        title: "Tờ khai thay đổi thông tin cư trú",
        category: "Cư trú & Hộ khẩu",
        issuingBody: "Bộ Công an",
        description: "Đăng ký thường trú, tạm trú",
        requiredDocuments: [],
        processingTime: "3 ngày",
        fee: "Miễn phí",
        fileFormat: "DOCX",
        fileSize: "45 KB",
        downloadCount: 10,
        templateContent: "Nội dung CT01",
      },
    ];
    const tasks: TaskItem[] = [
      {
        id: "TASK-42",
        title: "Kiểm tra PCCC cụm trọ Hẻm 42",
        description: "",
        unit: "Tổ An ninh",
        assignee: { name: "Phạm Văn Đức", role: "Tổ trưởng", unit: "Tổ An ninh" },
        creator: "Trưởng KP3",
        priority: "Cao",
        status: "Đang thực hiện",
        progressPercent: 40,
        startDate: "2026-05-01",
        deadline: "2026-05-20",
      },
    ];
    const newsList: LocalNews[] = [
      {
        id: "news-1",
        title: "Thông báo lịch tiêm chủng mở rộng tháng 5",
        category: "Y tế & Đời sống",
        date: "12/05/2026",
        author: "Ban Điều hành KP3",
        content: "",
      },
    ];
    const communityEvents: CommunityEvent[] = [
      {
        id: "ev-1",
        title: "Ngày hội Chuyển đổi số Khu phố 3",
        organizer: "BĐH KP3",
        dateTime: "20/05/2026",
        location: "Nhà văn hóa KP3",
        status: "Sắp diễn ra",
        expectedAttendees: 120,
        description: "",
      },
    ];
    const associations: Association[] = [
      {
        id: "assoc-cb",
        name: "Chi bộ Khu phố 3",
        category: "Chính trị - Xã hội",
        description: "",
        leaderName: "Nguyễn Trung Huy",
        leaderCccd: "079070000111",
        members: [
          {
            id: "m-1",
            fullName: "Nguyễn Trung Huy",
            role: "Bí thư Chi bộ",
            cccd: "079070000111",
            phone: "0908111222",
          },
        ],
      },
    ];

    render(
      <QuickCommandModal
        isOpen={true}
        onClose={onClose}
        isStaff={true}
        onSelectTab={onSelectTab}
        residents={residents}
        households={households}
        businesses={businesses}
        reports={reports}
        forms={forms}
        tasks={tasks}
        newsList={newsList}
        communityEvents={communityEvents}
        associations={associations}
      />
    );

    const input = screen.getByLabelText(/Nhập từ khóa tìm kiếm liên thông/i);

    // 1. Diacritic-insensitive search for Resident ("hong nhung")
    fireEvent.change(input, { target: { value: "hong nhung" } });
    await waitFor(() => {
      expect(screen.getByText(/Nguyễn Thị Hồng Nhung/i)).toBeTruthy();
    });

    // 2. Administrative Form ("ct01")
    fireEvent.change(input, { target: { value: "ct01" } });
    await waitFor(() => {
      expect(screen.getByText(/Tờ khai thay đổi thông tin cư trú/i)).toBeTruthy();
    });

    // 3. Enterprise ("cong nghe an phu")
    fireEvent.change(input, { target: { value: "cong nghe an phu" } });
    await waitFor(() => {
      expect(screen.getByText(/Công ty TNHH Công Nghệ An Phú/i)).toBeTruthy();
    });

    // 4. Association / Staff ("trung huy")
    fireEvent.change(input, { target: { value: "trung huy" } });
    await waitFor(() => {
      expect(screen.getByText(/Nguyễn Trung Huy — Bí thư Chi bộ/i)).toBeTruthy();
    });

    // 5. News ("tiem chung")
    fireEvent.change(input, { target: { value: "tiem chung" } });
    await waitFor(() => {
      expect(screen.getByText(/Thông báo lịch tiêm chủng mở rộng/i)).toBeTruthy();
    });

    // 6. Task -> verify Enter jumps to /dashboard/tasks/detail/TASK-42!
    fireEvent.change(input, { target: { value: "cum tro hem 42" } });
    await waitFor(() => {
      expect(screen.getByText(/Kiểm tra PCCC cụm trọ Hẻm 42/i)).toBeTruthy();
    });
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onSelectTab).toHaveBeenCalledWith("tasks");
    expect(window.location.pathname).toBe("/dashboard/tasks/detail/TASK-42");
  });
});

describe("Pro v4.2 Feature 5 — Social Welfare Suspended Exclusion, Duplicate CCCD Guard & Longevity A4", () => {
  const sampleRecipients: WelfareRecipient[] = [
    {
      id: "w-active-1",
      fullName: "Cụ Trần Văn Thọ",
      category: "Người cao tuổi",
      address: "10 Lương Định Của",
      cccd: "079046000001",
      supportLevel: "1.000.000đ/tháng",
      status: "Đang nhận trợ cấp",
      birthDate: "15/03/1946", // 80 tuổi năm 2026
    },
    {
      id: "w-suspended",
      fullName: "Ông Đã Tạm Ngưng",
      category: "Người cao tuổi",
      address: "12 Lương Định Của",
      cccd: "079056000002",
      supportLevel: "1.000.000đ/tháng",
      status: "Đã tạm ngưng",
      birthDate: "10/05/1956", // 70 tuổi năm 2026
    },
    {
      id: "w-pending",
      fullName: "Bà Chờ Duyệt Hồ Sơ",
      category: "Người cao tuổi",
      address: "14 Lương Định Của",
      cccd: "079036000003",
      supportLevel: "1.000.000đ/tháng",
      status: "Chờ duyệt hồ sơ",
      birthDate: "01/01/1936", // 90 tuổi năm 2026
    },
    {
      id: "w-active-2",
      fullName: "Cụ <script>alert('xss')</script> Bách Niên",
      category: "Người cao tuổi",
      address: "20 Song Hành",
      cccd: "079025000004",
      supportLevel: "1.500.000đ/tháng",
      status: "Đang nhận trợ cấp",
      birthDate: "01/01/1925", // 101 tuổi năm 2026 (100+ milestone)
    },
  ];

  it("strictly excludes 'Đã tạm ngưng' and 'Chờ duyệt hồ sơ' recipients from gift batch distribution", () => {
    const split = filterEligibleCampaignRecipients(sampleRecipients, ["Người cao tuổi"]);
    expect(split.eligible.map((r) => r.id)).toEqual(["w-active-1", "w-active-2"]);
    expect(split.excludedSuspended.map((r) => r.id)).toEqual(["w-suspended"]);
    expect(split.excludedPending.map((r) => r.id)).toEqual(["w-pending"]);
  });

  it("detects duplicate CCCD across campaigns and emergency support and removes duplicates cleanly", () => {
    const existingCampaigns: WelfareCampaign[] = [
      {
        id: "CAM-OLD",
        title: "Quà Tết 2026",
        type: "batch",
        targetCategories: ["Người cao tuổi"],
        cashAmountPerPerson: 500000,
        totalBudget: 500000,
        fundingSource: "Quỹ KP3",
        disbursementDate: "2026-04-20",
        location: "NVH KP3",
        status: "Đã hoàn tất",
        recipientIds: ["w-active-1"],
        recipientCount: 1,
        createdAt: "2026-04-15",
      },
    ];
    const existingEmergency: EmergencySupportRecord[] = [
      {
        id: "EMG-OLD",
        recipientId: "w-active-2",
        recipientName: "Cụ Bách Niên",
        cccd: "079025000004",
        address: "20 Song Hành",
        category: "Người cao tuổi",
        amount: 2000000,
        reason: "Hỗ trợ viện phí",
        disbursedDate: "2026-05-01",
        disbursedBy: "BĐH",
        approver: "Trưởng KP3",
        fundingSource: "Quỹ cứu trợ",
        status: "Đã hỗ trợ ngay",
      },
    ];

    const warnings = detectDuplicateBenefitRecipients({
      candidates: [sampleRecipients[0], sampleRecipients[3]],
      allRecipients: sampleRecipients,
      existingCampaigns,
      existingEmergencyRecords: existingEmergency,
      targetDate: "2026-05-15",
      windowDays: 60,
    });

    expect(warnings).toHaveLength(2);
    expect(warnings.some((w) => w.recipientId === "w-active-1" && w.sourceType === "existing_campaign")).toBe(true);
    expect(warnings.some((w) => w.recipientId === "w-active-2" && w.sourceType === "existing_emergency")).toBe(true);

    const deduped = excludeDuplicateRecipients(
      [sampleRecipients[0], sampleRecipients[3]],
      warnings
    );
    expect(deduped).toHaveLength(0);
  });

  it("calculates exact longevity milestones (70, 75, 80, 85, 90, 95, 100+) and generates XSS-safe A4 HTML", () => {
    expect(getLongevityMilestoneAge("01/01/1956", 2026)).toBe(70);
    expect(getLongevityMilestoneAge("01/01/1951", 2026)).toBe(75);
    expect(getLongevityMilestoneAge("01/01/1946", 2026)).toBe(80);
    expect(getLongevityMilestoneAge("01/01/1945", 2026)).toBeNull(); // 81 is not milestone
    expect(getLongevityMilestoneAge("01/01/1925", 2026)).toBe(101); // 100+

    const candidates = filterLongevityRecipients({
      recipients: sampleRecipients,
      targetYear: 2026,
      excludeSuspended: true,
    });
    // Excludes w-suspended (70t), keeps w-active-2 (101t), w-pending (90t), w-active-1 (80t)
    expect(candidates.map((c) => c.age)).toEqual([101, 90, 80]);

    const html = buildLongevityPrintHtml(candidates, {
      year: 2026,
      neighborhoodHeadName: "Nguyễn Trung Huy",
      partySecretaryName: "Bí thư Chi bộ",
    });
    expect(html).not.toContain("<script>alert('xss')</script>");
    expect(html).toContain("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;");
    expect(html).toContain("DANH SÁCH CHÚC THỌ – MỪNG THỌ");
  });

  it("renders longevity filter & print controls in SocialWelfare UI", () => {
    render(
      <SocialWelfare
        recipients={sampleRecipients}
        onUpdateStatus={vi.fn()}
        onAddRecipient={vi.fn()}
        onDeleteRecipient={vi.fn()}
        isStaff={true}
        isAdmin={true}
      />
    );
    const longevityBtn = screen.getByTestId("welfare-longevity-filter-btn");
    expect(longevityBtn).toBeTruthy();
    fireEvent.click(longevityBtn);
    expect(screen.getByText("70 tuổi")).toBeTruthy();
    expect(screen.getByText("100+ tuổi")).toBeTruthy();
    expect(screen.getByTestId("welfare-print-longevity-btn")).toBeTruthy();
  });
});

describe("Pro v4.2 Feature 3 (Draft) — ReportFormPage Auto-Save, Restore & Clear on Submit", () => {
  it("persists draft to kp3_report_form_draft_v1, restores on remount with notice, and clears upon submit", async () => {
    const onAddReport = vi.fn();
    const onSaved = vi.fn();

    const firstMount = render(
      <ReportFormPage
        mode="create"
        reports={[]}
        onAddReport={onAddReport}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByLabelText(/Tiêu đề phản ánh/i), {
      target: { value: "Cống thoát nước bị nghẹt hẻm 42" },
    });
    fireEvent.change(screen.getByLabelText(/Vị trí cụ thể/i), {
      target: { value: "42/5 Lương Định Của" },
    });
    fireEvent.change(screen.getByLabelText(/Mô tả hiện trạng chi tiết/i), {
      target: { value: "Nước mưa rút chậm gây ngập cục bộ." },
    });
    fireEvent.change(screen.getByLabelText(/Họ tên người báo/i), {
      target: { value: "Nguyễn Văn An" },
    });

    await waitFor(() => {
      const savedRaw = window.localStorage.getItem(REPORT_FORM_DRAFT_KEY);
      expect(savedRaw).toBeTruthy();
      expect(savedRaw).toContain("Cống thoát nước bị nghẹt hẻm 42");
    });

    // Unmount & remount to simulate reload / offline interruption
    firstMount.unmount();

    render(
      <ReportFormPage
        mode="create"
        reports={[]}
        onAddReport={onAddReport}
        onSaved={onSaved}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("report-draft-restored-banner")).toBeTruthy();
      expect(screen.getByText(/Đã khôi phục bản nháp chưa gửi/i)).toBeTruthy();
      expect((screen.getByLabelText(/Tiêu đề phản ánh/i) as HTMLInputElement).value).toBe(
        "Cống thoát nước bị nghẹt hẻm 42"
      );
      expect((screen.getByLabelText(/Vị trí cụ thể/i) as HTMLInputElement).value).toBe(
        "42/5 Lương Định Của"
      );
    });

    // Submit form -> draft must clear automatically!
    const submitBtn = screen.getByRole("button", { name: /Gửi phản ánh 1022/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(onAddReport).toHaveBeenCalledTimes(1);
      expect(window.localStorage.getItem(REPORT_FORM_DRAFT_KEY)).toBeNull();
    });
  });

  it("clears draft and resets fields when clicking 'Xóa nháp'", async () => {
    window.localStorage.setItem(
      REPORT_FORM_DRAFT_KEY,
      JSON.stringify({
        data: {
          title: "Nháp cũ cần xóa",
          category: "Rác thải",
          priority: "Bình thường",
          location: "Hẻm 18",
          alleyGroup: "",
          description: "Mô tả nháp",
          reporterName: "Trần B",
          reporterPhone: "0909",
          isAnonymous: false,
          assignedUnit: "Tổ Môi trường - Đô thị KP3",
        },
        savedAt: new Date().toISOString(),
      })
    );

    render(<ReportFormPage mode="create" reports={[]} />);

    await waitFor(() => {
      expect(screen.getByTestId("report-draft-restored-banner")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Xóa nháp/i }));

    await waitFor(() => {
      expect(window.localStorage.getItem(REPORT_FORM_DRAFT_KEY)).toBeNull();
      expect(screen.queryByTestId("report-draft-restored-banner")).toBeNull();
      expect((screen.getByLabelText(/Tiêu đề phản ánh/i) as HTMLInputElement).value).toBe("");
    });
  });
});
