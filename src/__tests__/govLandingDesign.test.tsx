// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import CitizenHeader from "../components/landing/CitizenHeader";
import CitizenFooter from "../components/landing/CitizenFooter";
import CitizenLandingPage from "../components/CitizenLandingPage";
import { DEFAULT_LANDING_CONFIG } from "../components/landing/landingConstants";
import type { AdministrativeForm, CommunityEvent, FieldReport, LocalNews } from "../types";

const ROOT_DIR = path.resolve(__dirname, "../..");

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.govFontScale;
  window.history.replaceState({}, "", "/");
});

afterEach(() => {
  cleanup();
});

const SAMPLE_NEWS: LocalNews[] = [
  {
    id: "NEWS-01",
    title: "Triển khai chiến dịch tuyên truyền an toàn PCCC tại Khu phố 3",
    category: "Thông báo khẩn",
    date: "26/12/2026",
    author: "Ban Điều hành Khu phố 3",
    content: "Nội dung chỉ đạo thực hiện phương án phòng cháy chữa cháy tại các cụm dân cư tự quản.",
    isPinned: true,
    youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  },
  {
    id: "NEWS-02",
    title: "Lịch tiêm chủng mở rộng đợt cuối năm cho trẻ em Phường An Phú",
    category: "Y tế & Đời sống",
    date: "25/12/2026",
    author: "Trạm Y tế Phường An Phú",
    content: "Thông báo lịch tiêm chủng định kỳ tại Trạm Y tế Phường.",
  },
  {
    id: "NEWS-03",
    title: "Hướng dẫn gia hạn tạm trú CT01 trực tuyến qua VNeID",
    category: "Hành chính",
    date: "24/12/2026",
    author: "Công an khu vực KP3",
    content: "Quy trình nộp hồ sơ gia hạn tạm trú nhanh chóng cho hộ gia đình và nhà trọ.",
  },
];

const SAMPLE_FORMS: AdministrativeForm[] = [
  {
    id: "FORM-01",
    code: "CT01",
    title: "Tờ khai thay đổi thông tin cư trú",
    category: "Cư trú & Hộ khẩu",
    issuingBody: "Bộ Công an",
    description: "Áp dụng đăng ký thường trú, tạm trú, gia hạn tạm trú.",
    requiredDocuments: ["CCCD gắn chip", "Giấy tờ chỗ ở hợp pháp"],
    processingTime: "03 ngày làm việc",
    fee: "Miễn phí",
    fileFormat: "DOCX",
    fileSize: "48 KB",
    downloadCount: 120,
    templateContent: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM\nTỜ KHAI THAY ĐỔI THÔNG TIN CƯ TRÚ",
  },
  {
    id: "FORM-02",
    code: "CT08",
    title: "Thông báo về kết quả giải quyết thủ tục cư trú",
    category: "Cư trú & Hộ khẩu",
    issuingBody: "Công an Phường An Phú",
    description: "Biểu mẫu xác nhận thông tin cư trú theo quy định.",
    requiredDocuments: ["CCCD gắn chip"],
    processingTime: "01 ngày làm việc",
    fee: "Miễn phí",
    fileFormat: "DOCX / PDF",
    fileSize: "52 KB",
    downloadCount: 84,
    templateContent: "THÔNG BÁO KẾT QUẢ GIẢI QUYẾT CƯ TRÚ",
  },
];

const SAMPLE_EVENTS: CommunityEvent[] = [
  {
    id: "EVT-01",
    title: "Họp giao ban Ban Điều hành & Nhân dân Khu phố 3",
    dateTime: "08:00 - 29/12/2026",
    location: "Nhà Văn hóa Khu phố 3",
    organizer: "Ban Điều hành KP3",
    expectedAttendees: 65,
    status: "Sắp diễn ra",
    description: "Triển khai kế hoạch chỉnh trang đô thị và tổng kết cuối năm.",
    youtubeUrl: "https://youtu.be/M7lc1UVf-VE",
  },
];

const SAMPLE_REPORTS: FieldReport[] = [
  {
    id: "REP-01",
    title: "Đèn chiếu sáng hẻm 12 bị tắt",
    category: "Hạ tầng đô thị",
    location: "Hẻm 12 Lương Định Của",
    reporterName: "Nguyễn Văn A",
    reporterPhone: "0909123456",
    reportedAt: "2026-12-20",
    coordinates: { x: 10, y: 10 },
    description: "Bóng đèn trụ số 3 không sáng vào buổi tối.",
    status: "Đã giải quyết",
    priority: "Cao",
    createdAt: "2026-12-20",
    timeline: [],
  },
];

describe("Phương án A — Vietnamese Official Government Portal Landing Redesign", () => {
  it("loads Merriweather & Be Vietnam Pro fonts and defines 3-layer Phương án A CSS tokens", () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, "index.html"), "utf-8");
    const css = fs.readFileSync(path.join(ROOT_DIR, "src/index.css"), "utf-8");

    expect(html).toContain("Merriweather");
    expect(html).toContain("Be+Vietnam+Pro");
    expect(html).toContain('content="#9E1B1E"');

    expect(css).toContain("--gov-red-700: #9E1B1E");
    expect(css).toContain("--gov-navy-800: #0B3B70");
    expect(css).toContain("--gov-gold-500: #C8921F");
    expect(css).toContain("--gov-paper-50: #F6F5F0");
    expect(css).toContain(".font-gov-serif");
    expect(css).toContain(".gov-portal-root");
    expect(css).toContain('html[data-gov-font-scale="sm"]');
    expect(css).toContain('html[data-gov-font-scale="lg"]');
  });

  it("renders Official 3-Tier Gov Header with working A-/A/A+ font scaling and zero decorative emojis", () => {
    const headerSrc = fs.readFileSync(
      path.join(ROOT_DIR, "src/components/landing/CitizenHeader.tsx"),
      "utf-8"
    );
    expect(headerSrc).not.toContain("🏛️");

    const onOpenStaff = vi.fn();
    render(
      <CitizenHeader
        activeRoute="all"
        onOpenStaff={onOpenStaff}
        landingConfig={DEFAULT_LANDING_CONFIG}
      />
    );

    expect(document.querySelector('[data-gov-header="official-3tier"]')).not.toBeNull();
    expect(screen.getByText("Đảng ủy P. An Phú")).toBeTruthy();
    expect(screen.getByText("DVC Quốc gia")).toBeTruthy();
    expect(screen.getByText("Cổng 1022 TP.HCM")).toBeTruthy();

    // Font scale accessibility controls
    const plusBtn = screen.getByRole("button", { name: "A+" });
    const minusBtn = screen.getByRole("button", { name: "A-" });
    const resetBtn = screen.getByRole("button", { name: "A" });

    fireEvent.click(plusBtn);
    expect(document.documentElement.dataset.govFontScale).toBe("lg");
    expect(window.localStorage.getItem("kp3_gov_font_scale")).toBe("lg");

    fireEvent.click(minusBtn);
    expect(document.documentElement.dataset.govFontScale).toBe("sm");
    expect(window.localStorage.getItem("kp3_gov_font_scale")).toBe("sm");

    fireEvent.click(resetBtn);
    expect(document.documentElement.dataset.govFontScale).toBeUndefined();
    expect(window.localStorage.getItem("kp3_gov_font_scale")).toBe("md");
  });

  it("renders Official Footer compliant with Thông tư 22/2023/TT-BTTTT", () => {
    render(
      <CitizenFooter
        onOpenStaff={vi.fn()}
        landingConfig={DEFAULT_LANDING_CONFIG}
      />
    );

    expect(document.querySelector('[data-gov-footer="tt22-2023"]')).not.toBeNull();
    expect(screen.getByText(/Chịu trách nhiệm nội dung:/i)).toBeTruthy();
    expect(screen.getByText(/Nghị định 13\/2023\/NĐ-CP/i)).toBeTruthy();
    expect(screen.getByText("Cổng Dịch vụ công Quốc gia")).toBeTruthy();
    expect(screen.getByText("Cổng DVC TP. Hồ Chí Minh")).toBeTruthy();
    expect(screen.getByText("Cổng Thông tin 1022 TP.HCM")).toBeTruthy();
    expect(screen.getByText(/Ghi rõ nguồn/i)).toBeTruthy();
  });

  it("renders 12-col Gov Portal Home without SaaS indigo gradient and supports YouTube video badges & quick search", () => {
    const landingSrc = fs.readFileSync(
      path.join(ROOT_DIR, "src/components/CitizenLandingPage.tsx"),
      "utf-8"
    );
    expect(landingSrc).not.toContain("from-blue-700 via-indigo-700");

    render(
      <CitizenLandingPage
        reports={SAMPLE_REPORTS}
        forms={SAMPLE_FORMS}
        events={SAMPLE_EVENTS}
        publicSchedules={[]}
        news={SAMPLE_NEWS}
        onAddReport={vi.fn()}
        onNavigateToTab={vi.fn()}
        landingConfig={DEFAULT_LANDING_CONFIG}
      />
    );

    expect(document.querySelector('[data-gov-portal-home="phuong-an-a"]')).not.toBeNull();
    expect(screen.getByText("Tin tức – Sự kiện nổi bật")).toBeTruthy();
    expect(screen.getByText("Dịch vụ cư dân trực tuyến")).toBeTruthy();
    expect(screen.getByText("Văn bản & Biểu mẫu hành chính")).toBeTruthy();
    expect(screen.getByText("Lịch tiếp dân & Sự kiện cộng đồng")).toBeTruthy();
    expect(screen.getByText("Công khai số liệu địa bàn")).toBeTruthy();
    expect(screen.getByText("Kênh tương tác số chính thức")).toBeTruthy();

    // Preserved YouTube propaganda video badge on featured news & event
    expect(screen.getByText("Video tuyên truyền")).toBeTruthy();

    // Real forms rows rendered (both mobile stacked card & desktop table)
    expect(screen.getAllByText("CT01").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Tờ khai thay đổi thông tin cư trú").length).toBeGreaterThanOrEqual(1);

    // Masthead quick search filters accurately
    const searchInput = screen.getByLabelText("Tra cứu nhanh cổng thông tin");
    fireEvent.change(searchInput, { target: { value: "CT08" } });
    expect(
      screen.getByText(/CT08 — Thông báo về kết quả giải quyết thủ tục cư trú/i)
    ).toBeTruthy();
  });
});
