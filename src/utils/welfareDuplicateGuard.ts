import type {
  EmergencySupportRecord,
  Resident,
  WelfareCampaign,
  WelfareRecipient,
} from "../types";
import { escapeHtml } from "./sanitizeHtml";
import { parseFlexibleDate } from "./operationalAlerts";

export const LONGEVITY_MILESTONES = [70, 75, 80, 85, 90, 95, 100] as const;

export interface EligibleCampaignSplit {
  eligible: WelfareRecipient[];
  excludedSuspended: WelfareRecipient[];
  excludedPending: WelfareRecipient[];
  inBatchDuplicates: WelfareRecipient[];
}

export interface DuplicateBenefitMatch {
  recipientId: string;
  recipientName: string;
  cccd: string;
  sourceType: "same_batch_duplicate" | "existing_campaign" | "existing_emergency";
  sourceId: string;
  sourceTitle: string;
  sourceDate: string;
  daysGap: number | null;
}

export interface LongevityCandidate {
  recipient: WelfareRecipient;
  birthYear: number;
  age: number;
  milestoneBucket: number; // 70, 75, 80, 85, 90, 95, or 100 (for 100+)
  milestoneLabel: string;
}

function normalizeVietnameseKeyText(raw?: string | null): string {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Generates a normalized person key preferring CCCD (when >= 6 alphanumeric chars)
 * and falling back to normalized fullName + address.
 */
export function normalizeWelfarePersonKey(
  cccd?: string | null,
  fullName?: string | null,
  address?: string | null
): string {
  const cleanCccd = String(cccd || "")
    .replace(/[\s.-]/g, "")
    .toUpperCase()
    .trim();
  if (cleanCccd.length >= 6 && !/^0+$/.test(cleanCccd) && cleanCccd !== "N/A") {
    return `CCCD:${cleanCccd}`;
  }
  const normName = normalizeVietnameseKeyText(fullName);
  const normAddr = normalizeVietnameseKeyText(address);
  if (!normName) return "";
  return `NAME:${normName}|ADDR:${normAddr}`;
}

/**
 * Filters recipients eligible for a welfare gift campaign:
 * - Strictly EXCLUDES "Đã tạm ngưng" and "Chờ duyệt hồ sơ"
 * - Only keeps status === "Đang nhận trợ cấp"
 * - Detects and separates in-batch duplicate CCCD/person entries
 */
export function filterEligibleCampaignRecipients(
  recipients: WelfareRecipient[],
  targetCategories: string[]
): EligibleCampaignSplit {
  const categorySet = new Set(targetCategories);
  const eligible: WelfareRecipient[] = [];
  const excludedSuspended: WelfareRecipient[] = [];
  const excludedPending: WelfareRecipient[] = [];
  const inBatchDuplicates: WelfareRecipient[] = [];
  const seenKeys = new Set<string>();

  for (const rec of recipients || []) {
    if (!categorySet.has(rec.category)) continue;

    if (rec.status === "Đã tạm ngưng") {
      excludedSuspended.push(rec);
      continue;
    }
    if (rec.status === "Chờ duyệt hồ sơ") {
      excludedPending.push(rec);
      continue;
    }

    const key = normalizeWelfarePersonKey(rec.cccd, rec.fullName, rec.address);
    if (key && seenKeys.has(key)) {
      inBatchDuplicates.push(rec);
      continue;
    }
    if (key) seenKeys.add(key);
    eligible.push(rec);
  }

  return {
    eligible,
    excludedSuspended,
    excludedPending,
    inBatchDuplicates,
  };
}

/**
 * Detects duplicate benefit/gift disbursements across:
 * 1. Duplicate CCCD within the same candidate batch
 * 2. Existing WelfareCampaigns within `windowDays` (default 60 days) or same calendar year (when `checkSameYear` is true)
 * 3. Existing EmergencySupportRecords within `windowDays`
 */
export function detectDuplicateBenefitRecipients(params: {
  candidates: Array<{
    id: string;
    fullName: string;
    cccd?: string;
    address?: string;
  }>;
  allRecipients: WelfareRecipient[];
  existingCampaigns: WelfareCampaign[];
  existingEmergencyRecords: EmergencySupportRecord[];
  targetDate?: string;
  windowDays?: number;
  includeSameYearCampaigns?: boolean;
}): DuplicateBenefitMatch[] {
  const {
    candidates,
    allRecipients,
    existingCampaigns,
    existingEmergencyRecords,
    targetDate,
    windowDays = 60,
    includeSameYearCampaigns = true,
  } = params;

  const targetDt =
    parseFlexibleDate(targetDate) || new Date();
  const targetMs = targetDt.getTime();
  const targetYear = targetDt.getFullYear();

  const recipientById = new Map<string, WelfareRecipient>();
  for (const r of allRecipients || []) {
    recipientById.set(r.id, r);
  }

  const matches: DuplicateBenefitMatch[] = [];
  const seenCandidateKeys = new Map<string, { id: string; fullName: string }>();

  // Build lookup of historical disbursements by normalized person key
  const historyByKey = new Map<
    string,
    Array<{
      sourceType: "existing_campaign" | "existing_emergency";
      sourceId: string;
      sourceTitle: string;
      sourceDate: string;
      daysGap: number | null;
    }>
  >();

  const pushHistory = (
    key: string,
    entry: {
      sourceType: "existing_campaign" | "existing_emergency";
      sourceId: string;
      sourceTitle: string;
      sourceDate: string;
      daysGap: number | null;
    }
  ) => {
    if (!key) return;
    const list = historyByKey.get(key) || [];
    list.push(entry);
    historyByKey.set(key, list);
  };

  for (const cam of existingCampaigns || []) {
    const camDt = parseFlexibleDate(cam.disbursementDate) || parseFlexibleDate(cam.createdAt);
    const daysGap = camDt
      ? Math.round(Math.abs(targetMs - camDt.getTime()) / (24 * 3600 * 1000))
      : null;
    const sameYear = camDt ? camDt.getFullYear() === targetYear : false;
    const isOverlapping =
      (daysGap !== null && daysGap <= windowDays) ||
      (includeSameYearCampaigns && sameYear);
    if (!isOverlapping) continue;

    const camRecs: WelfareRecipient[] =
      Array.isArray(cam.recipientIds) && cam.recipientIds.length > 0
        ? cam.recipientIds
            .map((id) => recipientById.get(id))
            .filter((r): r is WelfareRecipient => Boolean(r))
        : (allRecipients || []).filter(
            (r) =>
              cam.targetCategories.includes(r.category) &&
              r.status === "Đang nhận trợ cấp"
          );

    for (const r of camRecs) {
      const key = normalizeWelfarePersonKey(r.cccd, r.fullName, r.address);
      pushHistory(key, {
        sourceType: "existing_campaign",
        sourceId: cam.id,
        sourceTitle: cam.title,
        sourceDate: cam.disbursementDate || cam.createdAt || "",
        daysGap,
      });
    }
  }

  for (const emg of existingEmergencyRecords || []) {
    const emgDt = parseFlexibleDate(emg.disbursedDate);
    const daysGap = emgDt
      ? Math.round(Math.abs(targetMs - emgDt.getTime()) / (24 * 3600 * 1000))
      : null;
    if (daysGap !== null && daysGap > windowDays) continue;

    const linked = recipientById.get(emg.recipientId);
    const key = normalizeWelfarePersonKey(
      emg.cccd || linked?.cccd,
      emg.recipientName || linked?.fullName,
      emg.address || linked?.address
    );
    pushHistory(key, {
      sourceType: "existing_emergency",
      sourceId: emg.id,
      sourceTitle: `Cứu trợ khẩn cấp: ${emg.reason}`,
      sourceDate: emg.disbursedDate || "",
      daysGap,
    });
  }

  for (const cand of candidates || []) {
    const key = normalizeWelfarePersonKey(cand.cccd, cand.fullName, cand.address);
    if (!key) continue;

    // 1. Check same-batch duplicate
    const prevInBatch = seenCandidateKeys.get(key);
    if (prevInBatch) {
      matches.push({
        recipientId: cand.id,
        recipientName: cand.fullName,
        cccd: cand.cccd || "",
        sourceType: "same_batch_duplicate",
        sourceId: prevInBatch.id,
        sourceTitle: `Trùng ngay trong đợt với hồ sơ "${prevInBatch.fullName}"`,
        sourceDate: targetDate || "",
        daysGap: 0,
      });
    } else {
      seenCandidateKeys.set(key, { id: cand.id, fullName: cand.fullName });
    }

    // 2. Check existing campaigns & emergency records
    const hist = historyByKey.get(key);
    if (hist && hist.length > 0) {
      // Pick closest match
      const sorted = [...hist].sort(
        (a, b) => (a.daysGap ?? 9999) - (b.daysGap ?? 9999)
      );
      const top = sorted[0];
      matches.push({
        recipientId: cand.id,
        recipientName: cand.fullName,
        cccd: cand.cccd || "",
        sourceType: top.sourceType,
        sourceId: top.sourceId,
        sourceTitle: top.sourceTitle,
        sourceDate: top.sourceDate,
        daysGap: top.daysGap,
      });
    }
  }

  return matches;
}

/**
 * Removes flagged duplicate recipients from a batch candidate list cleanly.
 */
export function excludeDuplicateRecipients<T extends { id: string }>(
  candidates: T[],
  warnings: DuplicateBenefitMatch[]
): T[] {
  const flaggedIds = new Set(warnings.map((w) => w.recipientId));
  return candidates.filter((c) => !flaggedIds.has(c.id));
}

export function extractBirthYearSafe(rawDate?: string | null): number | null {
  if (!rawDate) return null;
  const match = String(rawDate).match(/\b(19\d{2}|20\d{2})\b/);
  if (!match) return null;
  const year = Number(match[1]);
  const maxYear = new Date().getFullYear();
  return year >= 1900 && year <= maxYear ? year : null;
}

/**
 * Computes longevity milestone age (70, 75, 80, 85, 90, 95, or >=100) for `targetYear`.
 * Returns null if birthDate is missing or age is not a milestone.
 */
export function getLongevityMilestoneAge(
  birthDate?: string | null,
  targetYear: number = new Date().getFullYear()
): number | null {
  const birthYear = extractBirthYearSafe(birthDate);
  if (birthYear === null) return null;
  const age = targetYear - birthYear;
  if (
    age === 70 ||
    age === 75 ||
    age === 80 ||
    age === 85 ||
    age === 90 ||
    age === 95 ||
    age >= 100
  ) {
    return age;
  }
  return null;
}

/**
 * Filters recipients reaching a round-age longevity milestone (70, 75, 80, 85, 90, 95, 100+)
 * in `targetYear`, resolving birth dates from linked `residents` when missing on recipient.
 */
export function filterLongevityRecipients(params: {
  recipients: WelfareRecipient[];
  residents?: Resident[];
  targetYear?: number;
  milestoneFilter?: "all" | 70 | 75 | 80 | 85 | 90 | 95 | 100;
  excludeSuspended?: boolean;
}): LongevityCandidate[] {
  const {
    recipients,
    residents = [],
    targetYear = new Date().getFullYear(),
    milestoneFilter = "all",
    excludeSuspended = true,
  } = params;

  const residentByCccd = new Map<string, Resident>();
  for (const r of residents) {
    const key = String(r.cccd || "").trim();
    if (key) residentByCccd.set(key, r);
  }

  const result: LongevityCandidate[] = [];

  for (const rec of recipients || []) {
    if (excludeSuspended && rec.status === "Đã tạm ngưng") continue;
    const matchedRes = residentByCccd.get(String(rec.cccd || "").trim());
    const effectiveBirth = rec.birthDate || matchedRes?.birthDate;
    const age = getLongevityMilestoneAge(effectiveBirth, targetYear);
    if (age === null) continue;

    const bucket = age >= 100 ? 100 : age;
    if (milestoneFilter !== "all" && bucket !== milestoneFilter) continue;

    const birthYear = extractBirthYearSafe(effectiveBirth);
    if (birthYear === null) continue;
    const milestoneLabel =
      age >= 100
        ? `Đại thọ ${age} tuổi (≥100t)`
        : age >= 90
          ? `Thượng thọ ${age} tuổi`
          : `Chúc thọ tròn ${age} tuổi`;

    result.push({
      recipient: rec,
      birthYear,
      age,
      milestoneBucket: bucket,
      milestoneLabel,
    });
  }

  return result.sort((a, b) => {
    if (b.age !== a.age) return b.age - a.age;
    return a.recipient.fullName.localeCompare(b.recipient.fullName, "vi");
  });
}

/**
 * Builds a clean, XSS-safe (100% HTML-escaped) A4 printable HTML document
 * for "Danh sách Chúc thọ – Mừng thọ tròn tuổi" (Luật Người cao tuổi).
 */
export function buildLongevityPrintHtml(
  items: LongevityCandidate[],
  options: {
    year: number;
    milestoneLabel?: string;
    neighborhoodHeadName?: string;
    partySecretaryName?: string;
    now?: Date;
  }
): string {
  const now = options.now ?? new Date();
  const dayStr = String(now.getDate()).padStart(2, "0");
  const monthStr = String(now.getMonth() + 1).padStart(2, "0");
  const yearStr = String(now.getFullYear());

  const title = `DANH SÁCH CHÚC THỌ – MỪNG THỌ NGƯỜI CAO TUỔI TRÒN TUỔI NĂM ${options.year}`;
  const subtitle = options.milestoneLabel
    ? `Khu phố 3, Phường An Phú, TP. Hồ Chí Minh • Nhóm tuổi: ${options.milestoneLabel}`
    : "Khu phố 3, Phường An Phú, TP. Hồ Chí Minh • Các mốc tuổi tròn 70, 75, 80, 85, 90, 95 và từ 100 tuổi trở lên";

  const rowsHtml = items
    .map(
      (item, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td style="font-weight:bold;">${escapeHtml(item.recipient.fullName)}</td>
        <td style="text-align:center;">${escapeHtml(item.recipient.gender || "—")}</td>
        <td style="text-align:center;">${escapeHtml(String(item.birthYear))}</td>
        <td style="text-align:center;font-weight:bold;">${escapeHtml(String(item.age))} tuổi</td>
        <td style="text-align:center;font-family:'Courier New',monospace;">${escapeHtml(item.recipient.cccd || "—")}</td>
        <td>${escapeHtml(item.recipient.address || "—")}</td>
        <td>${escapeHtml(item.milestoneLabel)}</td>
        <td style="height:38px;"></td>
      </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 landscape; margin: 14mm 12mm 14mm 16mm; }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 12pt;
      color: #000;
      margin: 0;
      padding: 0;
      line-height: 1.35;
    }
    .gov-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 14px;
    }
    .gov-org, .gov-motto { text-align: center; }
    .gov-org .upper { font-size: 11.5pt; text-transform: uppercase; }
    .gov-org .bold { font-size: 11.5pt; font-weight: bold; text-transform: uppercase; }
    .gov-motto .country { font-size: 12pt; font-weight: bold; text-transform: uppercase; }
    .gov-motto .motto { font-size: 12pt; font-weight: bold; }
    .underline-bar { width: 130px; border-bottom: 1px solid #000; margin: 3px auto 0; }
    .doc-title { text-align: center; margin: 12px 0; }
    .doc-title h1 { font-size: 14pt; font-weight: bold; text-transform: uppercase; margin: 0 0 4px; }
    .doc-title p { font-size: 11.5pt; font-style: italic; margin: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11pt; margin-top: 8px; }
    th, td { border: 1px solid #000; padding: 5px 6px; vertical-align: middle; }
    th { background: #f8fafc; font-weight: bold; text-align: center; }
    tr { page-break-inside: avoid; }
    .summary-line { margin-top: 10px; font-size: 12pt; font-weight: bold; }
    .date-line { text-align: right; font-style: italic; margin-top: 10px; margin-bottom: 6px; }
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      text-align: center;
      margin-top: 8px;
      page-break-inside: avoid;
    }
    .sig-role { font-weight: bold; text-transform: uppercase; font-size: 11pt; }
    .sig-sub { font-style: italic; font-size: 10.5pt; }
    .sig-name { margin-top: 56px; font-weight: bold; font-size: 11.5pt; }
  </style>
</head>
<body>
  <div class="gov-header">
    <div class="gov-org">
      <div class="upper">UBND PHƯỜNG AN PHÚ</div>
      <div class="bold">BAN ĐIỀU HÀNH KHU PHỐ 3</div>
      <div class="underline-bar" style="width:90px;"></div>
    </div>
    <div class="gov-motto">
      <div class="country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
      <div class="motto">Độc lập - Tự do - Hạnh phúc</div>
      <div class="underline-bar" style="width:160px;"></div>
    </div>
  </div>
  <div class="doc-title">
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(subtitle)}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:36px;">STT</th>
        <th style="width:155px;">Họ và tên cụ</th>
        <th style="width:58px;">Giới tính</th>
        <th style="width:62px;">Năm sinh</th>
        <th style="width:68px;">Tuổi tròn</th>
        <th style="width:108px;">Số CCCD</th>
        <th>Địa chỉ cư trú</th>
        <th style="width:140px;">Mốc chúc thọ</th>
        <th style="width:115px;">Ký nhận / Ghi chú</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
  <div class="summary-line">
    Tổng cộng danh sách chúc thọ – mừng thọ năm ${escapeHtml(String(options.year))}: ${items.length} cụ.
  </div>
  <div class="date-line">
    An Phú, ngày ${dayStr} tháng ${monthStr} năm ${yearStr}
  </div>
  <div class="signatures">
    <div>
      <div class="sig-role">NGƯỜI LẬP DANH SÁCH</div>
      <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
      <div class="sig-name">&nbsp;</div>
    </div>
    <div>
      <div class="sig-role">TRƯỞNG KHU PHỐ 3</div>
      <div class="sig-sub">(Ký, xác nhận)</div>
      <div class="sig-name">${escapeHtml(options.neighborhoodHeadName || "")}</div>
    </div>
    <div>
      <div class="sig-role">BÍ THƯ CHI BỘ KP3</div>
      <div class="sig-sub">(Ký, phê duyệt)</div>
      <div class="sig-name">${escapeHtml(options.partySecretaryName || "")}</div>
    </div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.focus(); window.print(); }, 250);
    };
  </script>
</body>
</html>`;
}
