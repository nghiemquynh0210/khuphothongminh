import crypto from "crypto";
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { getTemporaryResidenceExpiryStatus } from "../utils/householdRecognitionUtils";
import {
  getBusinessPcccStatus,
  getPcccReinspectionStatus,
} from "../components/businesses/FireSafetyAndHostelQrHub";
import {
  buildPublicFundTransparencyHtml,
  maskPublicDonorName,
} from "../components/funds/fundCatalog";
import { MAX_ATTACHMENT_SIZE_MB } from "../components/tasks/AttachmentGallery";
import type { Business, FundCategory, FundContribution, FundExpenditure } from "../types";

const ROOT_DIR = path.resolve(__dirname, "../..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
}

function readPngDimensions(relPath: string): { validPng: boolean; width: number; height: number } {
  const buf = fs.readFileSync(path.join(ROOT_DIR, relPath));
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const validPng = buf.length >= 24 && buf.subarray(0, 8).equals(pngSig);
  const width = validPng ? buf.readUInt32BE(16) : 0;
  const height = validPng ? buf.readUInt32BE(20) : 0;
  return { validPng, width, height };
}

describe("PRO Audit Wave 2 Lane A — Live Manifest, PWA Icons & ESLint Config", () => {
  it("public/ota/manifest.json has clean UTF-8 Vietnamese without BOM or mojibake and preserves SHA-256 hashes", () => {
    const rawBuf = fs.readFileSync(path.join(ROOT_DIR, "public/ota/manifest.json"));
    // No UTF-8 BOM
    expect(rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf).toBe(false);

    const rawText = rawBuf.toString("utf8");
    expect(rawText).not.toMatch(/Ã|á»|Ä‘|Æ°|áº|há»—/);

    const manifest = JSON.parse(rawText);
    const otaZipPath = path.join(ROOT_DIR, `public/ota/kp3-ota-v${manifest.ota.version}.zip`);
    expect(fs.existsSync(otaZipPath)).toBe(true);
    const actualOtaSha256 = crypto
      .createHash("sha256")
      .update(fs.readFileSync(otaZipPath))
      .digest("hex");
    expect(manifest.ota.sha256).toBe(actualOtaSha256);
    expect(manifest.android.directApkSha256).toBe(
      "d7aab0a518a48d006c0301a90904b8f437b9aaee7d71400d8212bbbbfc3af7fc"
    );
    expect(manifest.ota.releaseNotes).toContain(`v${manifest.ota.version}`);
    expect(manifest.android.releaseNotes).toContain("Bản Android v4.1.0");
    expect(manifest.ios.releaseNotes).toContain("Bản iOS v4.1.0");
  });

  it("PWA icons have exact 192x192 and 512x512 valid PNG dimensions", () => {
    const icon192 = readPngDimensions("public/icons/icon-192.png");
    const icon512 = readPngDimensions("public/icons/icon-512.png");
    expect(icon192).toEqual({ validPng: true, width: 192, height: 192 });
    expect(icon512).toEqual({ validPng: true, width: 512, height: 512 });
  });

  it("eslint.config.js ignores mobile build & audit directories", () => {
    const cfg = readRepoFile("eslint.config.js");
    for (const dir of ["android", "ios", "ota-dist", "QA_AUDIT", "QA_AUDIT_PRO_V4_2", "build-server"]) {
      expect(cfg).toContain(`'${dir}'`);
    }
  });
});

describe("PRO Audit Wave 2 Lane A — PlanArchitecture Honesty", () => {
  it("contains zero false Cloud Run, Cold Storage, 02:00 Snapshot, MFA, PostGIS v3.4, or 99.9% SLA claims", () => {
    const src = readRepoFile("src/components/PlanArchitecture.tsx");
    expect(src).not.toMatch(/Google Cloud Run/i);
    expect(src).not.toMatch(/\bCloud Run\b/i);
    expect(src).not.toMatch(/Cold Storage/i);
    expect(src).not.toMatch(/02:00 sáng/);
    expect(src).not.toMatch(/30 phiên bản gần nhất/);
    expect(src).not.toMatch(/uptime đạt 99\.9%/i);
    expect(src).not.toMatch(/Multi-Factor Authentication \(MFA\)/i);
    expect(src).not.toMatch(/PostGIS v3\.4/i);
    expect(src).not.toMatch(/Lưu trữ tối thiểu 5 năm/i);

    // Documents honest current stack & Phase 3 upgrade roadmap
    expect(src).toContain("Vercel Serverless");
    expect(src).toContain("Supabase Cloud");
    expect(src).toContain("Capacitor 8");
    expect(src).toContain("Capgo OTA");
    expect(src).toContain("Phase 3");
  });
});

describe("PRO Audit Wave 2 Lane A — Temporary Residency <=15-Day Urgent Threshold", () => {
  const fixedNow = new Date(2026, 5, 10); // 10/06/2026

  it("flags 0..15 days remaining as urgent (isUrgent15=true, isWarning=true)", () => {
    const todayExp = getTemporaryResidenceExpiryStatus("10/06/2026", fixedNow);
    expect(todayExp.status).toBe("expiring_soon");
    expect(todayExp.daysLeft).toBe(0);
    expect(todayExp.isUrgent15).toBe(true);
    expect(todayExp.isWarning).toBe(true);
    expect(todayExp.isExpired).toBe(false);

    const day15 = getTemporaryResidenceExpiryStatus("25/06/2026", fixedNow);
    expect(day15.status).toBe("expiring_soon");
    expect(day15.daysLeft).toBe(15);
    expect(day15.isUrgent15).toBe(true);
    expect(day15.isWarning).toBe(true);
  });

  it("flags 16..30 days remaining as warning only (isUrgent15=false, isWarning=true)", () => {
    const day16 = getTemporaryResidenceExpiryStatus("26/06/2026", fixedNow);
    expect(day16.status).toBe("expiring_soon");
    expect(day16.daysLeft).toBe(16);
    expect(day16.isUrgent15).toBe(false);
    expect(day16.isWarning).toBe(true);
    expect(day16.isExpired).toBe(false);

    const day30 = getTemporaryResidenceExpiryStatus("10/07/2026", fixedNow);
    expect(day30.status).toBe("expiring_soon");
    expect(day30.daysLeft).toBe(30);
    expect(day30.isUrgent15).toBe(false);
    expect(day30.isWarning).toBe(true);
  });

  it("flags negative days as expired and >30 days as valid", () => {
    const expired = getTemporaryResidenceExpiryStatus("01/06/2026", fixedNow);
    expect(expired.status).toBe("expired");
    expect(expired.isExpired).toBe(true);
    expect(expired.isUrgent15).toBe(false);
    expect(expired.isWarning).toBe(false);

    const valid = getTemporaryResidenceExpiryStatus("30/08/2026", fixedNow);
    expect(valid.status).toBe("valid");
    expect(valid.isExpired).toBe(false);
    expect(valid.isUrgent15).toBe(false);
    expect(valid.isWarning).toBe(false);

    const unknown = getTemporaryResidenceExpiryStatus("", fixedNow);
    expect(unknown.status).toBe("unknown");
    expect(unknown.isUrgent15).toBe(false);
  });
});

describe("PRO Audit Wave 2 Lane A — Unified 3-State PCCC & >180-Day Reinspection Logic", () => {
  it("classifies PCCC status cleanly across true / false / undefined", () => {
    expect(getBusinessPcccStatus({ safetyCertified: true })).toBe("Đạt");
    expect(getBusinessPcccStatus({ safetyCertified: false })).toBe("Chưa đạt");
    expect(getBusinessPcccStatus({ safetyCertified: undefined as unknown as boolean })).toBe(
      "Chưa kiểm tra"
    );
  });

  it("detects >180-day PCCC reinspection overdue accurately using latest inspection log", () => {
    const now = new Date(2026, 6, 1); // 01/07/2026

    const overdueBiz: Pick<Business, "safetyCertified" | "inspections"> = {
      safetyCertified: true,
      inspections: [
        {
          id: "INS-1",
          date: "01/12/2025", // > 210 days before 01/07/2026
          result: "Đạt chuẩn",
          inspector: "Tổ ANTT KP3",
          note: "Đủ bình chữa cháy",
        },
      ],
    };
    const overdueRes = getPcccReinspectionStatus(overdueBiz, now);
    expect(overdueRes.isOverdue).toBe(true);
    expect(overdueRes.daysSinceLastInspection).toBeGreaterThan(180);
    expect(overdueRes.lastInspectionDate).toBe("01/12/2025");

    const recentBiz: Pick<Business, "safetyCertified" | "inspections"> = {
      safetyCertified: true,
      inspections: [
        {
          id: "INS-OLD",
          date: "01/01/2025",
          result: "Đạt chuẩn",
          inspector: "Tổ ANTT KP3",
          note: "Kiểm tra cũ",
        },
        {
          id: "INS-NEW",
          date: "15/05/2026", // ~47 days before 01/07/2026
          result: "Đạt chuẩn",
          inspector: "CSKV KP3",
          note: "Tái kiểm gần nhất",
        },
      ],
    };
    const recentRes = getPcccReinspectionStatus(recentBiz, now);
    expect(recentRes.isOverdue).toBe(false);
    expect(recentRes.daysSinceLastInspection).toBeLessThanOrEqual(60);
    expect(recentRes.lastInspectionDate).toBe("15/05/2026");

    const noInspRes = getPcccReinspectionStatus({ safetyCertified: true, inspections: [] }, now);
    expect(noInspRes.isOverdue).toBe(false);
    expect(noInspRes.daysSinceLastInspection).toBeNull();
  });

  it("FireSafetyAndHostelQrHub uses b.soPhong rather than nonexistent b.roomCount", () => {
    const src = readRepoFile("src/components/businesses/FireSafetyAndHostelQrHub.tsx");
    expect(src).not.toMatch(/\.\s*roomCount\b/);
    expect(src).toContain(".soPhong");
  });
});

describe("PRO Audit Wave 2 Lane A — Fund Transparency (No PII) & Export / Artifact Hygiene", () => {
  it("masks individual donor names and strips sensitive digits while keeping organizations readable", () => {
    expect(maskPublicDonorName("Nguyễn Văn Hùng", "household")).toBe("Nguyễn V. H***");
    expect(maskPublicDonorName("Trần Lan", "household")).toBe("Trần L***");
    expect(maskPublicDonorName("Công ty TNHH ABC 0909123456", "enterprise")).toBe(
      "Công ty TNHH ABC [đã ẩn]"
    );
  });

  it("builds A4 public fund transparency HTML without leaking CCCD/phone or unescaped XSS", () => {
    const categories: FundCategory[] = [
      {
        id: "cat-1",
        code: "QVN",
        name: "Quỹ Vì Người Nghèo",
        group: "Vận động tự nguyện",
        targetAudience: "Hộ dân",
        defaultAmount: 100000,
        annualTarget: 10000000,
        openingBalance: 2000000,
        status: "Đang vận động",
      },
    ];
    const contributions: FundContribution[] = [
      {
        id: "BL-001",
        householdCode: "HK-301",
        ownerName: "Nguyễn Văn Hùng 079090123456 <script>alert(1)</script>",
        fundName: "Quỹ Vì Người Nghèo",
        amount: 500000,
        status: "Đã nộp",
        paidAt: "05/06/2026",
        payerType: "household",
      },
    ];
    const expenditures: FundExpenditure[] = [
      {
        id: "PC-001",
        fundName: "Quỹ Vì Người Nghèo",
        title: "Hỗ trợ hộ khó khăn SĐT 0909888777 <img src=x onerror=alert(2)>",
        amount: 300000,
        spentAt: "06/06/2026",
        receiver: "Hộ dân khó khăn",
        approvedBy: "Trưởng KP3",
      },
    ];

    const html = buildPublicFundTransparencyHtml({
      categories,
      contributions,
      expenditures,
      approverName: "Trưởng KP3 <b>Test</b>",
      generatedDate: "10/06/2026",
    });

    expect(html).toContain("BẢNG CÔNG KHAI THU – CHI CÁC QUỸ KHU PHỐ 3");
    expect(html).not.toContain("079090123456");
    expect(html).not.toContain("0909888777");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;b&gt;Test&lt;/b&gt;");
  });

  it("removes dead test attachment buttons, caps upload limits, and sanitizes Excel exports across Lane A files", () => {
    const partyBranch = readRepoFile("src/components/PartyBranch.tsx");
    const partyForm = readRepoFile("src/page/PartyMemberFormPage.tsx");
    expect(partyBranch).not.toContain("JVBERi0xLjQKJ");
    expect(partyBranch).not.toContain("Gắn mẫu test");
    expect(partyForm).not.toContain("JVBERi0xLjQKJ");
    expect(partyForm).not.toContain("Gắn mẫu thử");
    expect(MAX_ATTACHMENT_SIZE_MB).toBe(4);

    const citizenMgmt = readRepoFile("src/components/CitizenManagement.tsx");
    expect(citizenMgmt).not.toContain("photo-${1535713875002");

    for (const relPath of [
      "src/components/CitizenManagement.tsx",
      "src/components/HouseholdManagement.tsx",
      "src/components/BusinessManagement.tsx",
      "src/components/EnterpriseManagement.tsx",
      "src/components/FieldReflections.tsx",
      "src/components/reports/SecurityPatrolLogTab.tsx",
      "src/components/reports/SpecialSupervisionTab.tsx",
      "src/components/residents/AgeCohortScannerModal.tsx",
    ]) {
      const content = readRepoFile(relPath);
      expect(content).toContain("sanitizeSpreadsheetRow");
    }
  });
});
