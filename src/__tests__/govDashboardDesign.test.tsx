// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import Dashboard from "../components/Dashboard";
import type {
  Business,
  FieldReport,
  FundContribution,
  FundExpenditure,
  Household,
  Resident,
  TaskItem,
} from "../types";

const ROOT_DIR = path.resolve(__dirname, "../..");

beforeAll(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
  if (typeof window !== "undefined") {
    window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
  }
});

afterEach(() => {
  cleanup();
});

const SAMPLE_RESIDENTS: Resident[] = [
  {
    id: "R-1",
    fullName: "Nguyễn Văn An",
    gender: "Nam",
    birthDate: "15/03/1982",
    cccd: "079082001234",
    phone: "0909111222",
    status: "Thường trú",
    occupation: "Kỹ sư",
    address: "12 Lương Định Của, KP3",
    householdId: "HK-301",
    relationToOwner: "Chủ hộ",
  },
  {
    id: "R-2",
    fullName: "Trần Thị Bình",
    gender: "Nữ",
    birthDate: "20/07/1958",
    cccd: "079158005678",
    phone: "0909333444",
    status: "Thường trú",
    occupation: "Hưu trí",
    address: "12 Lương Định Của, KP3",
    householdId: "HK-301",
    relationToOwner: "Mẹ",
  },
  {
    id: "R-3",
    fullName: "Lê Minh Cường",
    gender: "Nam",
    birthDate: "10/01/2018",
    cccd: "079218009999",
    phone: "",
    status: "Tạm trú",
    occupation: "Học sinh",
    address: "Hẻm 42 Lương Định Của, KP3",
    householdId: "TT-0001",
    relationToOwner: "Con",
  },
];

const SAMPLE_HOUSEHOLDS: Household[] = [
  {
    id: "H-1",
    code: "HK-301",
    ownerName: "Nguyễn Văn An",
    address: "12 Lương Định Của, KP3",
    type: "Thường trú",
    memberCount: 2,
    members: [
      { name: "Nguyễn Văn An", relation: "Chủ hộ", birthYear: 1982, cccd: "079082001234" },
      { name: "Trần Thị Bình", relation: "Mẹ", birthYear: 1958, cccd: "079158005678" },
    ],
  },
  {
    id: "H-2",
    code: "TT-0001",
    ownerName: "Lê Minh Cường",
    address: "Hẻm 42 Lương Định Của, KP3",
    type: "Tạm trú",
    tempSubType: "hostel",
    memberCount: 1,
    members: [
      { name: "Lê Minh Cường", relation: "Đứng tên tạm trú", birthYear: 2018, cccd: "079218009999" },
    ],
  },
];

const SAMPLE_BUSINESSES: Business[] = [
  {
    id: "B-1",
    name: "Công ty TNHH An Phú Tech",
    type: "Dịch vụ CNTT",
    businessType: "Công ty TNHH",
    owner: "Phạm Minh",
    phone: "0908000111",
    address: "18 Song Hành, KP3",
    licenseNumber: "0312345678",
    status: "Đang hoạt động",
    employeeCount: 15,
    safetyCertified: true,
  },
  {
    id: "B-2",
    name: "Nhà trọ Hẻm 42",
    type: "Lưu trú",
    businessType: "Hộ kinh doanh",
    owner: "Võ Văn Ba",
    phone: "0908000222",
    address: "42/5 Lương Định Của, KP3",
    licenseNumber: "HKD-042",
    status: "Đang hoạt động",
    employeeCount: 2,
    safetyCertified: false,
    isAccommodation: true,
    soPhong: 18,
  },
];

const SAMPLE_REPORTS: FieldReport[] = [
  {
    id: "REP-1",
    title: "Rác tồn đọng đầu hẻm 42",
    category: "Rác thải",
    reporterName: "Nguyễn A",
    reporterPhone: "0901111111",
    reportedAt: "25/12/2026",
    location: "Hẻm 42 Lương Định Của",
    coordinates: { x: 50, y: 50 },
    description: "Rác sinh hoạt chưa thu gom.",
    status: "Đã giải quyết",
    priority: "Bình thường",
    timeline: [],
  },
  {
    id: "REP-2",
    title: "Đèn chiếu sáng đường Song Hành tắt",
    category: "Hạ tầng đô thị",
    reporterName: "Trần B",
    reporterPhone: "0902222222",
    reportedAt: "26/12/2026",
    location: "Trục Song Hành KP3",
    coordinates: { x: 60, y: 40 },
    description: "Trụ đèn số 5 không sáng.",
    status: "Đang xử lý",
    priority: "Cao",
    timeline: [],
  },
];

const SAMPLE_TASKS: TaskItem[] = [
  {
    id: "T-1",
    title: "Rà soát PCCC cụm nhà trọ Hẻm 42",
    description: "Kiểm tra bình chữa cháy và lối thoát nạn.",
    unit: "Ban Điều hành KP3",
    creator: "Bí thư Chi bộ KP3",
    startDate: "2026-12-20",
    assignee: { name: "Nguyễn Trung Huy", role: "Trưởng Khu phố", unit: "Ban Điều hành KP3" },
    priority: "Cao",
    status: "Đang thực hiện",
    deadline: "2026-12-30",
    progressPercent: 60,
  },
  {
    id: "T-2",
    title: "Tổng hợp danh sách mừng thọ NCT đầu năm",
    description: "Lập danh sách người cao tuổi tròn tuổi.",
    unit: "Chi hội NCT",
    creator: "Bí thư Chi bộ KP3",
    startDate: "2026-12-10",
    assignee: { name: "Phạm Ngọc Hà", role: "Phó Bí thư", unit: "Chi hội NCT" },
    priority: "Trung bình",
    status: "Hoàn thành",
    deadline: "2026-12-25",
    progressPercent: 100,
  },
];

const SAMPLE_CONTRIBUTIONS: FundContribution[] = [
  {
    id: "FC-1",
    fundName: "Quỹ Vì người nghèo",
    ownerName: "Hộ ông Nguyễn Văn An",
    householdCode: "HK-301",
    amount: 15_000_000,
    paidAt: "2026-12-15",
    paymentMethod: "VietQR",
    status: "Đã nộp",
  },
];

const SAMPLE_EXPENDITURES: FundExpenditure[] = [
  {
    id: "FE-1",
    fundName: "Quỹ Vì người nghèo",
    title: "Trao quà hộ khó khăn dịp cuối năm",
    amount: 5_000_000,
    spentAt: "2026-12-22",
    approvedBy: "Bí thư Chi bộ KP3",
    receiver: "10 hộ gia đình khó khăn",
  },
];

describe("Phương án A — Official Gov Executive Staff Dashboard & Recharts Analytics", () => {
  it("defines 3-layer Staff Dashboard CSS tokens in src/index.css and uses zero AI purple/pink gradients", () => {
    const css = fs.readFileSync(path.join(ROOT_DIR, "src/index.css"), "utf-8");
    const dashSrc = fs.readFileSync(path.join(ROOT_DIR, "src/components/Dashboard.tsx"), "utf-8");
    const chartSrc = fs.readFileSync(
      path.join(ROOT_DIR, "src/components/dashboard/GovDashboardCharts.tsx"),
      "utf-8"
    );

    expect(css).toContain("--dash-primary:");
    expect(css).toContain("--dash-accent-official:");
    expect(css).toContain("--dash-chart-1: #0B3B70");
    expect(css).toContain("--dash-chart-4: #9E1B1E");
    expect(css).toContain(".gov-dashboard-root");
    expect(css).toContain(".gov-dash-card-red");
    expect(css).toContain(".gov-dash-card-navy");
    expect(css).toContain(".gov-dash-kpi");

    expect(dashSrc).not.toContain("from-purple");
    expect(dashSrc).not.toContain("via-indigo");
    expect(chartSrc).not.toContain("from-purple");
  });

  it("renders Official Command Header, all 4 Recharts analytics panels, SLA Alert Center, and legal compliance bar", () => {
    render(
      <Dashboard
        residents={SAMPLE_RESIDENTS}
        households={SAMPLE_HOUSEHOLDS}
        businesses={SAMPLE_BUSINESSES}
        reports={SAMPLE_REPORTS}
        tasks={SAMPLE_TASKS}
        schedules={[]}
        fundContributions={SAMPLE_CONTRIBUTIONS}
        fundExpenditures={SAMPLE_EXPENDITURES}
        welfareRecipients={[]}
        welfareCount={4}
        setActiveTab={vi.fn()}
        currentUser={{
          username: "canbo_kp3",
          fullName: "Nghiêm Xuân Quỳnh",
          role: "canbo",
        }}
      />
    );

    expect(document.querySelector('[data-gov-dashboard="phuong-an-a"]')).not.toBeNull();
    expect(screen.getByText("Bảng Điều hành Tổng quan Khu phố 3")).toBeTruthy();

    // All 4 Recharts chart sections + SLA center
    expect(screen.getByTestId("gov-chart-residency-age")).toBeTruthy();
    expect(screen.getByTestId("gov-chart-reports-1022")).toBeTruthy();
    expect(screen.getByTestId("gov-chart-economy-pccc")).toBeTruthy();
    expect(screen.getByTestId("gov-chart-tasks")).toBeTruthy();
    expect(screen.getByTestId("gov-chart-finance")).toBeTruthy();
    expect(screen.getByTestId("smart-sla-alert-center")).toBeTruthy();

    // Mandatory A11y numeric breakdown table beside Donut + legal compliance strip
    expect(screen.getByText("Tỷ trọng Cư trú")).toBeTruthy();
    expect(screen.getByText("Phản ánh 1022 theo Lĩnh vực")).toBeTruthy();
    expect(screen.getByText("Kinh tế Địa bàn & An toàn PCCC")).toBeTruthy();
    expect(screen.getByText("Tiến độ Nhiệm vụ Khu phố 3")).toBeTruthy();
    expect(screen.getByText("Công khai Thu – Chi Quỹ Khu phố")).toBeTruthy();
    expect(screen.getByText(/Nghị định 42\/2022\/NĐ-CP/i)).toBeTruthy();
    expect(screen.getByText(/Thông tư 22\/2023\/TT-BTTTT/i)).toBeTruthy();
    expect(screen.getByText(/Nghị định 13\/2023\/NĐ-CP/i)).toBeTruthy();
  });

  it("masks CCCD by default in Household Lookup (NĐ 13/2023) and reveals when toggled", () => {
    render(
      <Dashboard
        residents={SAMPLE_RESIDENTS}
        households={SAMPLE_HOUSEHOLDS}
        businesses={SAMPLE_BUSINESSES}
        reports={SAMPLE_REPORTS}
        tasks={SAMPLE_TASKS}
        schedules={[]}
        fundContributions={SAMPLE_CONTRIBUTIONS}
        fundExpenditures={SAMPLE_EXPENDITURES}
        welfareRecipients={[]}
        welfareCount={4}
        setActiveTab={vi.fn()}
        currentUser={{
          username: "canbo_kp3",
          fullName: "Nghiêm Xuân Quỳnh",
          role: "canbo",
        }}
      />
    );

    // Click quick sample CT01 household
    fireEvent.click(screen.getByRole("button", { name: /Mẫu CT01: HK-301/i }));

    // Full CCCD must be masked by default
    expect(screen.queryByText("079082001234")).toBeNull();
    expect(screen.getByText("Nguyễn Văn An")).toBeTruthy();

    // Reveal CCCD explicitly
    fireEvent.click(screen.getByRole("button", { name: /Hiện CCCD/i }));
    expect(screen.getByText("079082001234")).toBeTruthy();
  });
});
