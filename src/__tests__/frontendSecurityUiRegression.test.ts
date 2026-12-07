// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { escapeHtml, sanitizeHtml, sanitizeUrl } from "../utils/sanitizeHtml";
import { sanitizeSpreadsheetCell, sanitizeSpreadsheetRow } from "../utils/kp3Utils";
import { normalizeAuditLogEntry } from "../components/SettingsAndPermissions";
import { isValidVietnamesePhone } from "../components/LoginAndRegister";
import ReportDetailPage from "../page/ReportDetailPage";
import {
  getTabFromDashboardPath,
  hasMalformedUriEncoding,
  isKnownPublicRoute,
  isProtectedPath,
  parseResidentFormRoute,
} from "../routes";
import { hydrateHouseholdFromDbRow } from "../utils/supabaseSync";
import type { FieldReport } from "../types";

describe("Frontend Security, UI/UX & WCAG Regression Suite (Wave 2)", () => {
  describe("BUG-014 & BUG-016: HTML Sanitization & HTML Escaping", () => {
    it("strips <script>, inline event handlers (onerror/onload), and javascript: URLs", () => {
      const malicious = `
        <p>Thông báo Khu phố 3</p>
        <script>alert('xss')</script>
        <img src="x" onerror="alert(document.cookie)" />
        <img src="https://bdhkp3.vercel.app/photo.jpg" alt="Ảnh hợp lệ" onload="evil()" />
        <a href="javascript:alert(1)">Bấm vào đây</a>
        <a href="https://bdhkp3.vercel.app/news" target="_blank">Xem chi tiết</a>
        <svg onload="alert(2)"><circle /></svg>
        <iframe src="https://evil.example.com"></iframe>
      `;

      const cleaned = sanitizeHtml(malicious);

      expect(cleaned).toContain("Thông báo Khu phố 3");
      expect(cleaned).not.toMatch(/<script/i);
      expect(cleaned).not.toMatch(/alert\(/i);
      expect(cleaned).not.toMatch(/onerror/i);
      expect(cleaned).not.toMatch(/onload/i);
      expect(cleaned).not.toMatch(/javascript:/i);
      expect(cleaned).not.toMatch(/<svg/i);
      expect(cleaned).not.toMatch(/<iframe/i);
      expect(cleaned).toContain('src="https://bdhkp3.vercel.app/photo.jpg"');
      expect(cleaned).toContain('href="https://bdhkp3.vercel.app/news"');
      expect(cleaned).toContain('rel="noopener noreferrer"');
    });

    it("escapes dynamic interpolations safely for document.write print templates", () => {
      const payload = `Nhà trọ <script>alert("xss")</script> & 'test'`;
      const escaped = escapeHtml(payload);
      expect(escaped).not.toContain("<script>");
      expect(escaped).toContain("&lt;script&gt;");
      expect(escaped).toContain("&amp;");
      expect(escaped).toContain("&quot;");
      expect(escaped).toContain("&#39;");
    });
  });

  describe("BUG-054: External URL Protocol Validation", () => {
    it("allows only http:, https:, mailto:, tel: by default and rejects dangerous schemes", () => {
      expect(sanitizeUrl("https://bdhkp3.vercel.app/news")).toBe(
        "https://bdhkp3.vercel.app/news"
      );
      expect(sanitizeUrl("http://example.com")).toBe("http://example.com");
      expect(sanitizeUrl("mailto:bdhkhupho3.ap@gmail.com")).toBe(
        "mailto:bdhkhupho3.ap@gmail.com"
      );
      expect(sanitizeUrl("tel:0901234567")).toBe("tel:0901234567");

      expect(sanitizeUrl("javascript:alert(1)")).toBe("");
      expect(sanitizeUrl("  JaVa\tScRiPt:alert(1)")).toBe("");
      expect(sanitizeUrl("vbscript:msgbox(1)")).toBe("");
      expect(sanitizeUrl("data:text/html,<script>alert(1)</script>")).toBe("");
      expect(sanitizeUrl("data:image/svg+xml,<svg onload=alert(1)>")).toBe("");
      expect(sanitizeUrl("//evil.example.com/phish")).toBe("");
    });
  });

  describe("BUG-038: CSV/Excel Spreadsheet Formula Injection Neutralization", () => {
    it("prefixes leading =, +, -, @, tab, and CR triggers with a single quote", () => {
      expect(sanitizeSpreadsheetCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
      expect(sanitizeSpreadsheetCell("+1+2")).toBe("'+1+2");
      expect(sanitizeSpreadsheetCell("-2+3")).toBe("'-2+3");
      expect(sanitizeSpreadsheetCell("@SUM(A1:A5)")).toBe("'@SUM(A1:A5)");
      expect(sanitizeSpreadsheetCell("\t=1+1")).toBe("'\t=1+1");
      expect(sanitizeSpreadsheetCell("\r=1+1")).toBe("'\r=1+1");

      expect(sanitizeSpreadsheetCell("Nguyễn Văn Hùng")).toBe("Nguyễn Văn Hùng");
      expect(sanitizeSpreadsheetCell(1500000)).toBe(1500000);
      expect(sanitizeSpreadsheetCell(null)).toBe("");
    });

    it("sanitizes every column of an exported spreadsheet row object", () => {
      const safeRow = sanitizeSpreadsheetRow({
        STT: 1,
        "Họ và tên": '=HYPERLINK("http://evil","Click")',
        "Địa chỉ": "42 Lương Định Của, KP3",
        "Ghi chú": "+cmd|' /C calc'!A0",
      });
      expect(safeRow.STT).toBe(1);
      expect(safeRow["Họ và tên"]).toBe('\'=HYPERLINK("http://evil","Click")');
      expect(safeRow["Địa chỉ"]).toBe("42 Lương Định Của, KP3");
      expect(safeRow["Ghi chú"]).toBe("'+cmd|' /C calc'!A0");
    });
  });

  describe("BUG-015: ReportDetailPage Hooks Ordering (No React Error #310 Crash)", () => {
    it("transitions cleanly from loading state -> not found -> loaded report without violating Rules of Hooks", () => {
      const sampleReport: FieldReport = {
        id: "PA-2026-001",
        title: "Phản ánh đèn chiếu sáng hẻm 42",
        category: "Hạ tầng đô thị",
        reporterName: "Nguyễn Văn A",
        reporterPhone: "0909123456",
        reportedAt: "08:30 07/12/2026",
        location: "Hẻm 42 Lương Định Của",
        coordinates: { x: 50, y: 50 },
        description: "Đèn đường tắt [Tiếp nhận từ Zalo OA • UID: zalo_999]",
        status: "Đã tiếp nhận",
        timeline: [],
        messages: [],
      };

      const baseProps = {
        reportId: "PA-2026-001",
        readOnly: false,
        currentActorName: "Cán bộ KP3",
        currentActorTitle: "Ban Điều hành",
        onAddMessage: vi.fn(),
        onAppendEvidencePhotos: vi.fn(),
        onAssignOrChangePriority: vi.fn(),
        onStartProcess: vi.fn(),
        onDeleteReport: vi.fn(),
        onReopenReport: vi.fn(),
        onSubmitFeedback: vi.fn(),
      };

      const { rerender } = render(
        React.createElement(ReportDetailPage, {
          ...baseProps,
          reports: [],
          isDataLoading: true,
        })
      );
      expect(screen.getByText(/Đang tải hồ sơ phản ánh/i)).toBeTruthy();

      rerender(
        React.createElement(ReportDetailPage, {
          ...baseProps,
          reports: [],
          isDataLoading: false,
        })
      );
      expect(screen.getByText(/Không tìm thấy hồ sơ phản ánh/i)).toBeTruthy();

      rerender(
        React.createElement(ReportDetailPage, {
          ...baseProps,
          reports: [sampleReport],
          isDataLoading: false,
        })
      );
      expect(screen.getByText("Phản ánh đèn chiếu sáng hẻm 42")).toBeTruthy();
    });
  });

  describe("BUG-030: Audit Log UI Field Mapping (actionTitle / targetSummary)", () => {
    it("maps AuditLogEntry actionTitle and targetSummary fields instead of falling back to generic placeholders", () => {
      const entry = normalizeAuditLogEntry(
        {
          id: "AUD-123",
          timestamp: "2026-12-07T08:00:00.000Z",
          actorName: "Bí thư Nguyễn Văn Hùng",
          actorRole: "Quản trị viên (Admin)",
          category: "DATA_EXPORT",
          actionTitle: "Xuất Excel danh sách ký nhận An sinh",
          targetSummary: "45 đối tượng (DS_KyNhan_2026.xlsx)",
        },
        0
      );

      expect(entry.actionLabel).toBe("Xuất Excel danh sách ký nhận An sinh");
      expect(entry.targetLabel).toBe("45 đối tượng (DS_KyNhan_2026.xlsx)");
      expect(entry.actorLabel).toBe("Bí thư Nguyễn Văn Hùng");
      expect(entry.category).toBe("Xuất Excel");
    });
  });

  describe("BUG-048 & BUG-026: Phone Validation, 404 Routing, Malformed URI & Notes Preservation", () => {
    it("validates Vietnamese phone numbers strictly", () => {
      expect(isValidVietnamesePhone("0909123456")).toBe(true);
      expect(isValidVietnamesePhone("0382 456 789")).toBe(true);
      expect(isValidVietnamesePhone("02838123456")).toBe(true);
      expect(isValidVietnamesePhone("12345")).toBe(false);
      expect(isValidVietnamesePhone("0123456789")).toBe(false);
      expect(isValidVietnamesePhone("abcdefghij")).toBe(false);
    });

    it("detects unknown routes for 404 handling and safely handles malformed URI encodings", () => {
      expect(isKnownPublicRoute("/")).toBe(true);
      expect(isKnownPublicRoute("/reflection")).toBe(true);
      expect(isKnownPublicRoute("/forms")).toBe(true);
      expect(isKnownPublicRoute("/leadership")).toBe(true);
      expect(isKnownPublicRoute("/login")).toBe(true);
      expect(isKnownPublicRoute("/nonexistent-route-404")).toBe(false);

      // Regression guard: /forms must stay public while /dashboard/forms maps to staff forms tab
      expect(isProtectedPath("/forms")).toBe(false);
      expect(getTabFromDashboardPath("/dashboard/forms")).toBe("forms");
      expect(isProtectedPath("/dashboard/forms")).toBe(true);

      const malformed = "/dashboard/residents/detail/%E0%A4%A";
      expect(hasMalformedUriEncoding(malformed)).toBe(true);
      expect(() => parseResidentFormRoute(malformed)).not.toThrow();
    });

    it("preserves plain-text household notes during hydration", () => {
      const plainHydrated = hydrateHouseholdFromDbRow({
        id: "11111111-2222-3333-4444-555555555555",
        code: "HK-901",
        owner_name: "Lê Văn B",
        address: "12 Đường N1",
        member_count: 2,
        notes: "Hộ gia đình chính sách cần hỗ trợ cuối năm",
      });
      expect(plainHydrated.notes).toBe("Hộ gia đình chính sách cần hỗ trợ cuối năm");

      const envelopedHydrated = hydrateHouseholdFromDbRow({
        id: "11111111-2222-3333-4444-555555555556",
        code: "HK-902",
        owner_name: "Trần Thị C",
        address: "14 Đường N2",
        member_count: 3,
        notes:
          "__kp3_meta__:" +
          JSON.stringify({
            cadastral_meta: { toBanDo: "12" },
            plainNotes: "Ghi chú thực địa giữ nguyên",
          }),
      });
      expect(envelopedHydrated.toBanDo).toBe("12");
      expect(envelopedHydrated.notes).toBe("Ghi chú thực địa giữ nguyên");
    });
  });
});
