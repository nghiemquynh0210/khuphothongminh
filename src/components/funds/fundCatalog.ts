import { FundCategory, FundContribution, FundExpenditure } from "../../types";
import { sanitizeSpreadsheetRow } from "../../utils/kp3Utils";
import { escapeHtml } from "../../utils/sanitizeHtml";

export const FUND_CATEGORIES_STORAGE_KEY = "kp3_fund_categories_v2";
export const FUND_EXPENDITURES_STORAGE_KEY = "kp3_fund_expenditures_v2";

export const DEFAULT_FUND_CATEGORIES: FundCategory[] = [
  {
    id: "FUND-KH",
    code: "KH",
    name: "Quỹ Khuyến học",
    group: "Vận động tự nguyện",
    targetAudience: "Hộ dân & Tổ chức",
    defaultAmount: 200000,
    annualTarget: 15000000,
    openingBalance: 0,
    status: "Đang vận động",
    description: "Trao học bổng, khen thưởng học sinh giỏi vượt khó tại Khu phố 3 nhân dịp hè và khai giảng.",
    isDefault: true,
    createdAt: "01/01/2026",
  },
  {
    id: "FUND-VNN",
    code: "VNN",
    name: "Quỹ Vì người nghèo",
    group: "Vận động tự nguyện",
    targetAudience: "Hộ dân & Tổ chức",
    defaultAmount: 200000,
    annualTarget: 15000000,
    openingBalance: 0,
    status: "Đang vận động",
    description: "Chăm lo hộ nghèo, cận nghèo, hỗ trợ viện phí đột xuất và tặng quà Tết hộ khó khăn.",
    isDefault: true,
    createdAt: "01/01/2026",
  },
  {
    id: "FUND-ANQP",
    code: "ANQP",
    name: "Quỹ Quốc phòng an ninh",
    aliases: ["Quỹ An ninh Quốc phòng"],
    group: "Bắt buộc / Chỉ tiêu",
    targetAudience: "Hộ dân & Tổ chức",
    defaultAmount: 120000,
    annualTarget: 12000000,
    openingBalance: 0,
    status: "Đang vận động",
    description: "Trang bị công cụ tuần tra, bồi dưỡng lực lượng ANTT cơ sở, bảo vệ dân phố tuần tra đêm.",
    isDefault: true,
    createdAt: "01/01/2026",
  },
  {
    id: "FUND-PCTT",
    code: "PCTT",
    name: "Quỹ Phòng chống thiên tai",
    group: "Bắt buộc / Chỉ tiêu",
    targetAudience: "Hộ dân & Tổ chức",
    defaultAmount: 100000,
    annualTarget: 10000000,
    openingBalance: 0,
    status: "Đang vận động",
    description: "Quỹ dự phòng ứng phó giông lốc, ngập úng, hỗ trợ khẩn cấp hộ bị thiệt hại do thiên tai.",
    isDefault: true,
    createdAt: "01/01/2026",
  },
  {
    id: "FUND-BTH",
    code: "BTH",
    name: "Quỹ Bảo trì hẻm",
    group: "Quỹ tự quản khu phố",
    targetAudience: "Hộ dân",
    defaultAmount: 500000,
    annualTarget: 20000000,
    openingBalance: 0,
    status: "Đang vận động",
    description: "Duy tu mặt đường, nâng cấp cống thoát nước, chiếu sáng và camera an ninh các tuyến hẻm tự quản.",
    isDefault: true,
    createdAt: "01/01/2026",
  },
  {
    id: "FUND-DODN",
    code: "DODN",
    name: "Quỹ Đền ơn đáp nghĩa",
    group: "Vận động tự nguyện",
    targetAudience: "Hộ dân & Tổ chức",
    defaultAmount: 150000,
    annualTarget: 10000000,
    openingBalance: 0,
    status: "Đang vận động",
    description: "Thăm hỏi gia đình chính sách, thương binh liệt sĩ, Mẹ Việt Nam Anh hùng dịp 27/7 và lễ Tết.",
    isDefault: true,
    createdAt: "01/01/2026",
  },
  {
    id: "FUND-HDKP",
    code: "HDKP",
    name: "Quỹ Hoạt động Khu phố",
    group: "Quỹ tự quản khu phố",
    targetAudience: "Hộ dân & Tổ chức",
    defaultAmount: 100000,
    annualTarget: 12000000,
    openingBalance: 0,
    status: "Đang vận động",
    description: "Phục vụ Ngày hội Đại đoàn kết, sinh hoạt cộng đồng tại Nhà văn hóa và công tác tự quản KP3.",
    isDefault: true,
    createdAt: "01/01/2026",
  },
];

export const MOCK_INITIAL_EXPENDITURES: FundExpenditure[] = [
  {
    id: "EXP001",
    voucherCode: "PC-2026-001",
    fundName: "Quỹ Khuyến học",
    title: "Chi mua tập vở, dụng cụ học tập phát thưởng cho các học sinh đạt thành tích cao trong Lễ tổng kết hè",
    amount: 2500000,
    spentAt: "15/06/2026",
    receiver: "Nhà sách Nguyễn Văn Cừ",
    evidence: "HĐ-2026-045",
    approvedBy: "Nguyễn Văn Hùng",
  },
  {
    id: "EXP002",
    voucherCode: "PC-2026-002",
    fundName: "Quỹ Vì người nghèo",
    title: "Chi hỗ trợ đột xuất viện phí cho hộ nghèo bà Trần Thị Lan điều trị bệnh tim",
    amount: 3000000,
    spentAt: "18/06/2026",
    receiver: "Bà Trần Thị Lan (Hộ nghèo hẻm 42)",
    evidence: "PT-0987-BV",
    approvedBy: "Nguyễn Văn Hùng",
  },
  {
    id: "EXP003",
    voucherCode: "PC-2026-003",
    fundName: "Quỹ Quốc phòng an ninh",
    title: "Chi mua trang thiết bị tuần tra (đèn pin siêu sáng, công cụ hỗ trợ) cho lực lượng ANCS giữ gìn trật tự đêm",
    amount: 1200000,
    spentAt: "02/07/2026",
    receiver: "Cửa hàng Thiết bị Bảo hộ An Bình",
    evidence: "HĐ-1209",
    approvedBy: "Lê Văn Sơn",
  },
  {
    id: "EXP004",
    voucherCode: "PC-2026-004",
    fundName: "Quỹ Bảo trì hẻm",
    title: "Chi mua xi măng, cát đá sửa chữa đoạn vỉa hè bị sụt lún trước đầu hẻm 42 An Phú",
    amount: 1800000,
    spentAt: "08/07/2026",
    receiver: "Cửa hàng VLXD Hùng Cường",
    evidence: "HĐ-6752",
    approvedBy: "Nguyễn Văn Hùng",
  },
  {
    id: "EXP005",
    voucherCode: "PC-2026-005",
    fundName: "Quỹ Phòng chống thiên tai",
    title: "Chi hỗ trợ nhu yếu phẩm khẩn cấp cho hộ gia đình bị tốc mái do giông lốc lớn đêm 05/07",
    amount: 1500000,
    spentAt: "06/07/2026",
    receiver: "Gia đình ông Trần Văn Thanh",
    evidence: "BB-0607-KP",
    approvedBy: "Nguyễn Văn Hùng",
  },
];

export function normalizeFundKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function findCategoryByFundName(
  categories: FundCategory[],
  fundName: string
): FundCategory | undefined {
  const target = normalizeFundKey(fundName);
  const exact = categories.find((c) => normalizeFundKey(c.name) === target);
  if (exact) return exact;
  return categories.find((c) =>
    (c.aliases || []).some((alias) => normalizeFundKey(alias) === target)
  );
}

export function doesRecordMatchCategory(
  recordFundName: string,
  category: FundCategory,
  allCategories?: FundCategory[]
): boolean {
  const recKey = normalizeFundKey(recordFundName);
  if (recKey === normalizeFundKey(category.name)) return true;
  if ((category.aliases || []).some((a) => normalizeFundKey(a) === recKey)) {
    // Only match via alias if no other category owns that exact canonical name
    const ownedByOther = (allCategories || []).some(
      (other) => other.id !== category.id && normalizeFundKey(other.name) === recKey
    );
    return !ownedByOther;
  }
  return false;
}

export function mergeDiscoveredFundCategories(
  baseCategories: FundCategory[],
  contributions: FundContribution[],
  expenditures: FundExpenditure[]
): FundCategory[] {
  const result = [...baseCategories];
  const seenNames = new Set<string>();
  result.forEach((c) => {
    seenNames.add(normalizeFundKey(c.name));
    (c.aliases || []).forEach((a) => seenNames.add(normalizeFundKey(a)));
  });

  const extraNames = new Set<string>();
  contributions.forEach((c) => {
    if (c.fundName && !seenNames.has(normalizeFundKey(c.fundName))) {
      extraNames.add(c.fundName.trim());
    }
  });
  expenditures.forEach((e) => {
    if (e.fundName && !seenNames.has(normalizeFundKey(e.fundName))) {
      extraNames.add(e.fundName.trim());
    }
  });

  extraNames.forEach((name, idx) => {
    const words = name
      .replace(/quỹ\s*/i, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const shortCode =
      words
        .map((w) => w.charAt(0).toUpperCase())
        .join("")
        .slice(0, 5) || `Q${idx + 1}`;
    result.push({
      id: `FUND-AUTO-${shortCode}-${Date.now() + idx}`,
      code: shortCode,
      name,
      group: "Vận động tự nguyện",
      targetAudience: "Hộ dân & Tổ chức",
      defaultAmount: 100000,
      annualTarget: 10000000,
      openingBalance: 0,
      status: "Đang vận động",
      description: "Loại quỹ được tự động nhận diện từ chứng từ thu/chi đã phát sinh.",
      isDefault: false,
      createdAt: new Date().toLocaleDateString("vi-VN"),
    });
  });

  return result;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function formatReceiptCode(
  rawId: string,
  receiptCode?: string,
  prefix: "BL" | "PC" = "BL"
): string {
  if (receiptCode && receiptCode.trim() && !UUID_REGEX.test(receiptCode.trim())) {
    return receiptCode.trim();
  }
  if (UUID_REGEX.test(rawId.trim())) {
    return `${prefix}-${rawId.trim().slice(0, 8).toUpperCase()}`;
  }
  return rawId;
}

export interface PayerMeta {
  isHousehold: boolean;
  label: string;
  codeLabel: string;
}

export function inferPayerMeta(cont: FundContribution): PayerMeta {
  if (cont.payerType === "enterprise") {
    return {
      isHousehold: false,
      label: "Doanh nghiệp / Cơ sở",
      codeLabel: cont.householdCode && cont.householdCode !== "N/A" ? `Mã DN: ${cont.householdCode}` : "Đơn vị ngoài hộ khẩu",
    };
  }
  if (cont.payerType === "organization" || cont.payerType === "sponsor") {
    return {
      isHousehold: false,
      label: "Tổ chức / Tài trợ",
      codeLabel: cont.householdCode && cont.householdCode !== "N/A" ? `Mã ĐV: ${cont.householdCode}` : "Nguồn tài trợ / Hội đoàn",
    };
  }

  const code = (cont.householdCode || "").trim();
  const ownerLower = cont.ownerName.toLowerCase();
  const looksLikeOrg =
    !code ||
    code.toUpperCase() === "N/A" ||
    /công ty|cty|doanh nghiệp|hội |ubnd|phường|tổ chức|ngân hàng|trường |bệnh viện/i.test(ownerLower);

  if (looksLikeOrg) {
    const isEnterprise = /công ty|cty|doanh nghiệp|tnhh|cổ phần|cửa hàng|ngân hàng/i.test(ownerLower);
    return {
      isHousehold: false,
      label: isEnterprise ? "Doanh nghiệp / Cơ sở" : "Tổ chức / Hội đoàn",
      codeLabel: isEnterprise ? "Đơn vị kinh doanh / Ủng hộ" : "Tổ chức / Đơn vị tài trợ",
    };
  }

  return {
    isHousehold: true,
    label: "Hộ dân KP3",
    codeLabel: `Mã HK: ${code}`,
  };
}

export function docSoTiengViet(number: number): string {
  const absNum = Math.abs(Math.round(number));
  if (absNum === 0) return "Không đồng";
  const units = ["", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
  const unitsTen = [
    "",
    "mười",
    "hai mươi",
    "ba mươi",
    "bốn mươi",
    "năm mươi",
    "sáu mươi",
    "bảy mươi",
    "tám mươi",
    "chín mươi",
  ];

  const readGroup3 = (num: number, showZeroUnit: boolean): string => {
    let s = "";
    const hundreds = Math.floor(num / 100);
    const tens = Math.floor((num % 100) / 10);
    const ones = num % 10;

    if (hundreds > 0 || showZeroUnit) {
      s += units[hundreds] + " trăm ";
    }

    if (tens > 0) {
      s += unitsTen[tens] + " ";
    } else if (hundreds > 0 && ones > 0) {
      s += "lẻ ";
    }

    if (tens > 1 && ones === 1) {
      s += "mốt";
    } else if (tens > 0 && ones === 5) {
      s += "lăm";
    } else if (ones > 0) {
      s += units[ones];
    }
    return s.trim();
  };

  let str = "";
  let temp = absNum;
  const groups: number[] = [];
  while (temp > 0) {
    groups.push(temp % 1000);
    temp = Math.floor(temp / 1000);
  }

  const groupUnits = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ"];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g > 0) {
      const showZero = i < groups.length - 1;
      str += readGroup3(g, showZero) + " " + groupUnits[i] + " ";
    }
  }

  const text = str.trim();
  return `${number < 0 ? "Âm " : ""}${text.charAt(0).toUpperCase() + text.slice(1)} đồng chẵn`;
}

export async function exportFundsWorkbookXlsx({
  categories,
  contributions,
  expenditures,
}: {
  categories: FundCategory[];
  contributions: FundContribution[];
  expenditures: FundExpenditure[];
}) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();

  // Sheet 1: Cân đối Thu Chi từng Quỹ
  const balanceRows = categories.map((cat) => {
    const thuPaid = contributions
      .filter((c) => doesRecordMatchCategory(c.fundName, cat, categories) && c.status === "Đã nộp")
      .reduce((sum, c) => sum + c.amount, 0);
    const thuPending = contributions
      .filter((c) => doesRecordMatchCategory(c.fundName, cat, categories) && c.status === "Chưa nộp")
      .reduce((sum, c) => sum + c.amount, 0);
    const chiTotal = expenditures
      .filter((e) => doesRecordMatchCategory(e.fundName, cat, categories))
      .reduce((sum, e) => sum + e.amount, 0);
    const ending = cat.openingBalance + thuPaid - chiTotal;
    return {
      "Mã Quỹ": cat.code,
      "Tên Quỹ": cat.name,
      "Nhóm Quỹ": cat.group,
      "Trạng thái": cat.status,
      "Số dư đầu kỳ (VNĐ)": cat.openingBalance,
      "Thực thu trong kỳ (VNĐ)": thuPaid,
      "Chờ thu / Vận động (VNĐ)": thuPending,
      "Tổng chi quyết toán (VNĐ)": chiTotal,
      "Tồn quỹ cuối kỳ (VNĐ)": ending,
      "Chỉ tiêu năm (VNĐ)": cat.annualTarget,
      "Tỉ lệ đạt chỉ tiêu (%)":
        cat.annualTarget > 0 ? Math.round((thuPaid / cat.annualTarget) * 100) : 0,
    };
  });
  const wsBalance = XLSX.utils.json_to_sheet(balanceRows.map(sanitizeSpreadsheetRow));
  XLSX.utils.book_append_sheet(wb, wsBalance, "CanDoi_TheoQuy");

  // Sheet 2: Danh mục Quỹ
  const catRows = categories.map((cat) => ({
    "Mã Quỹ": cat.code,
    "Tên Quỹ": cat.name,
    "Phân nhóm": cat.group,
    "Đối tượng nộp": cat.targetAudience,
    "Định mức gợi ý (VNĐ)": cat.defaultAmount,
    "Chỉ tiêu năm (VNĐ)": cat.annualTarget,
    "Số dư đầu kỳ (VNĐ)": cat.openingBalance,
    "Trạng thái": cat.status,
    "Mô tả / Mục đích": cat.description || "",
  }));
  const wsCat = XLSX.utils.json_to_sheet(catRows.map(sanitizeSpreadsheetRow));
  XLSX.utils.book_append_sheet(wb, wsCat, "DanhMuc_Quy");

  // Sheet 3: Sổ Thu Quỹ
  const thuRows = contributions.map((c) => {
    const payer = inferPayerMeta(c);
    return {
      "Số Biên Lai": formatReceiptCode(c.id, c.receiptCode, "BL"),
      "ID Hệ Thống": c.id,
      "Phân loại nộp": payer.label,
      "Mã Hộ Khẩu / Đơn vị": c.householdCode,
      "Người / Đơn vị Nộp": c.ownerName,
      "Tên Quỹ": c.fundName,
      "Số Tiền (VNĐ)": c.amount,
      "Trạng thái": c.status,
      "Hình thức": c.paymentMethod || "Tiền mặt / VietQR",
      "Ngày Nộp": c.paidAt || "Chưa nộp",
    };
  });
  const wsThu = XLSX.utils.json_to_sheet(thuRows.map(sanitizeSpreadsheetRow));
  XLSX.utils.book_append_sheet(wb, wsThu, "SoChiTiet_Thu");

  // Sheet 4: Sổ Chi Quyết Toán
  const chiRows = expenditures.map((e) => ({
    "Số Phiếu Chi": formatReceiptCode(e.id, e.voucherCode, "PC"),
    "Quỹ Trích Chi": e.fundName,
    "Nội Dung Chi Tiêu": e.title,
    "Số Tiền Chi (VNĐ)": e.amount,
    "Ngày Chi": e.spentAt,
    "Đơn Vị / Người Thụ Hưởng": e.receiver,
    "Chứng Từ / Hóa Đơn": e.evidence || "",
    "Người Phê Duyệt": e.approvedBy,
  }));
  const wsChi = XLSX.utils.json_to_sheet(chiRows.map(sanitizeSpreadsheetRow));
  XLSX.utils.book_append_sheet(wb, wsChi, "SoChiTiet_Chi");

  const todayTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `BaoCao_TaiChinh_KP3_AnPhu_${todayTag}.xlsx`);
}

const SENSITIVE_DIGIT_SEQUENCE_RE = /\b\d{9,12}\b/g;

/**
 * Ẩn thông tin định danh cá nhân (NĐ 13/2023/NĐ-CP) cho Bảng Công khai Quỹ dán tại Nhà văn hóa:
 * - Gỡ bỏ mọi chuỗi 9-12 chữ số (CCCD / SĐT).
 * - Giữ nguyên tên tổ chức/doanh nghiệp tài trợ; viết tắt & che tên hộ/cá nhân (VD: "Nguyễn Văn Hùng" -> "Nguyễn V. H***").
 */
export function maskPublicDonorName(
  rawName?: string,
  payerType?: FundContribution["payerType"]
): string {
  const cleaned = (rawName || "")
    .replace(SENSITIVE_DIGIT_SEQUENCE_RE, "[đã ẩn]")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Hộ dân ẩn danh";

  const isOrg =
    payerType === "enterprise" ||
    payerType === "organization" ||
    payerType === "sponsor" ||
    /công ty|cty|doanh nghiệp|tnhh|cổ phần|hội |ubnd|phường|tổ chức|ngân hàng|trường |bệnh viện/i.test(
      cleaned
    );
  if (isOrg) return cleaned;

  const words = cleaned.split(" ").filter(Boolean);
  if (words.length === 1) {
    return `${words[0].charAt(0)}***`;
  }
  if (words.length === 2) {
    return `${words[0]} ${words[1].charAt(0)}***`;
  }
  const first = words[0];
  const middles = words.slice(1, -1).map((w) => `${w.charAt(0)}.`).join(" ");
  const last = words[words.length - 1];
  return `${first} ${middles} ${last.charAt(0)}***`;
}

export function redactPiiDigits(text?: string): string {
  return (text || "").replace(SENSITIVE_DIGIT_SEQUENCE_RE, "***");
}

/**
 * Tạo HTML trang in A4 "Bảng Công khai Tài chính Quỹ Khu phố 3 (Không lộ PII)"
 * Tuân thủ Nghị định 13/2023/NĐ-CP: không chứa số CCCD, SĐT hay địa chỉ chi tiết hộ dân, escape HTML 100%.
 */
export function buildPublicFundTransparencyHtml({
  categories,
  contributions,
  expenditures,
  approverName = "Ban Điều hành Khu phố 3",
  generatedDate = new Date().toLocaleDateString("vi-VN"),
}: {
  categories: FundCategory[];
  contributions: FundContribution[];
  expenditures: FundExpenditure[];
  approverName?: string;
  generatedDate?: string;
}): string {
  const formatVnd = (n: number) =>
    `${Math.round(n || 0).toLocaleString("vi-VN")} đ`;

  const fundSummaryRows = categories.map((cat) => {
    const thuPaid = contributions
      .filter(
        (c) =>
          doesRecordMatchCategory(c.fundName, cat, categories) &&
          c.status === "Đã nộp"
      )
      .reduce((sum, c) => sum + (c.amount || 0), 0);
    const chiTotal = expenditures
      .filter((e) => doesRecordMatchCategory(e.fundName, cat, categories))
      .reduce((sum, e) => sum + (e.amount || 0), 0);
    const ending = (cat.openingBalance || 0) + thuPaid - chiTotal;
    return {
      name: cat.name,
      opening: cat.openingBalance || 0,
      thuPaid,
      chiTotal,
      ending,
    };
  });

  const grandOpening = fundSummaryRows.reduce((s, r) => s + r.opening, 0);
  const grandThu = fundSummaryRows.reduce((s, r) => s + r.thuPaid, 0);
  const grandChi = fundSummaryRows.reduce((s, r) => s + r.chiTotal, 0);
  const grandEnding = fundSummaryRows.reduce((s, r) => s + r.ending, 0);

  const paidContributions = contributions.filter((c) => c.status === "Đã nộp");

  const summaryHtml = fundSummaryRows
    .map(
      (r, idx) => `<tr>
        <td class="c">${idx + 1}</td>
        <td><strong>${escapeHtml(r.name)}</strong></td>
        <td class="r">${escapeHtml(formatVnd(r.opening))}</td>
        <td class="r pos">${escapeHtml(formatVnd(r.thuPaid))}</td>
        <td class="r neg">${escapeHtml(formatVnd(r.chiTotal))}</td>
        <td class="r"><strong>${escapeHtml(formatVnd(r.ending))}</strong></td>
      </tr>`
    )
    .join("");

  const paidHtml =
    paidContributions.length === 0
      ? `<tr><td colspan="6" class="c muted">Chưa ghi nhận khoản đóng góp nào ở trạng thái Đã nộp.</td></tr>`
      : paidContributions
          .map((c, idx) => {
            const maskedName = maskPublicDonorName(c.ownerName, c.payerType);
            const receipt = formatReceiptCode(c.id, c.receiptCode, "BL");
            return `<tr>
              <td class="c">${idx + 1}</td>
              <td class="mono">${escapeHtml(receipt)}</td>
              <td>${escapeHtml(maskedName)}</td>
              <td>${escapeHtml(c.fundName)}</td>
              <td class="r"><strong>${escapeHtml(formatVnd(c.amount))}</strong></td>
              <td class="c">${escapeHtml(c.paidAt || "—")}</td>
            </tr>`;
          })
          .join("");

  const chiHtml =
    expenditures.length === 0
      ? `<tr><td colspan="6" class="c muted">Chưa phát sinh khoản chi nào trong kỳ báo cáo.</td></tr>`
      : expenditures
          .map((e, idx) => {
            const voucher = formatReceiptCode(e.id, e.voucherCode, "PC");
            return `<tr>
              <td class="c">${idx + 1}</td>
              <td class="mono">${escapeHtml(voucher)}</td>
              <td>${escapeHtml(e.fundName)}</td>
              <td>${escapeHtml(redactPiiDigits(e.title))}</td>
              <td class="r neg"><strong>${escapeHtml(formatVnd(e.amount))}</strong></td>
              <td class="c">${escapeHtml(e.spentAt || "—")}</td>
            </tr>`;
          })
          .join("");

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Bảng Công khai Quỹ Khu phố 3 (A4 — Không lộ PII)</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 15mm; }
    body { font-family: "Times New Roman", Georgia, serif; color: #0f172a; font-size: 12.5px; line-height: 1.45; margin: 0; padding: 16px; }
    .hdr { display: flex; justify-content: space-between; text-align: center; margin-bottom: 14px; }
    .hdr-left { width: 46%; }
    .hdr-right { width: 50%; }
    .upper { text-transform: uppercase; font-weight: bold; }
    .line { width: 110px; border-bottom: 1px solid #0f172a; margin: 4px auto 0; }
    h1 { text-align: center; font-size: 16px; text-transform: uppercase; margin: 14px 0 4px; }
    .sub { text-align: center; font-style: italic; font-size: 12px; color: #334155; margin-bottom: 12px; }
    .privacy-note { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; font-size: 11.5px; margin-bottom: 12px; }
    h2 { font-size: 13px; text-transform: uppercase; margin: 14px 0 6px; border-left: 3px solid #047857; padding-left: 8px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 11.5px; }
    th, td { border: 1px solid #94a3b8; padding: 5px 7px; vertical-align: top; }
    th { background: #e2e8f0; font-weight: bold; text-align: center; }
    .c { text-align: center; }
    .r { text-align: right; white-space: nowrap; }
    .mono { font-family: Consolas, monospace; font-size: 11px; }
    .pos { color: #047857; }
    .neg { color: #be123c; }
    .muted { color: #64748b; font-style: italic; }
    .tot td { background: #f8fafc; font-weight: bold; }
    .signs { display: flex; justify-content: space-between; margin-top: 22px; page-break-inside: avoid; }
    .sign-col { width: 44%; text-align: center; }
    .sign-space { height: 58px; }
    .no-print { text-align: right; margin-bottom: 10px; }
    @media print { .no-print { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding:7px 14px;background:#047857;color:#fff;border:none;border-radius:6px;font-weight:bold;cursor:pointer;">In Bảng Công khai A4</button>
  </div>
  <div class="hdr">
    <div class="hdr-left">
      <div class="upper">UBND PHƯỜNG AN PHÚ</div>
      <div class="upper">BAN ĐIỀU HÀNH KHU PHỐ 3</div>
      <div class="line"></div>
    </div>
    <div class="hdr-right">
      <div class="upper">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
      <div><strong>Độc lập – Tự do – Hạnh phúc</strong></div>
      <div class="line"></div>
      <div style="font-style:italic;margin-top:4px;">TP. Hồ Chí Minh, ngày ${escapeHtml(generatedDate)}</div>
    </div>
  </div>

  <h1>BẢNG CÔNG KHAI THU – CHI CÁC QUỸ KHU PHỐ 3</h1>
  <div class="sub">(Bản niêm yết công khai tại Nhà Văn hóa Khu phố — Đã ẩn dữ liệu định danh cá nhân theo NĐ 13/2023/NĐ-CP)</div>

  <div class="privacy-note">
    <strong>Lưu ý bảo vệ dữ liệu cá nhân:</strong> Danh sách niêm yết công khai này chỉ hiển thị tổng hợp thu–chi từng quỹ, mã biên lai rút gọn và tên người đóng góp đã viết tắt/ẩn định danh; tuyệt đối <strong>không</strong> hiển thị số CCCD, số điện thoại hay số nhà chi tiết. Cư dân có nhu cầu đối chiếu biên lai gốc vui lòng liên hệ Thủ quỹ Ban Điều hành Khu phố 3.
  </div>

  <h2>I. Tổng hợp cân đối Thu – Chi – Tồn quỹ (${categories.length} quỹ)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:34px;">STT</th>
        <th>Tên Quỹ</th>
        <th>Tồn đầu kỳ</th>
        <th>Thực thu đã nộp</th>
        <th>Tổng chi quyết toán</th>
        <th>Tồn quỹ hiện tại</th>
      </tr>
    </thead>
    <tbody>
      ${summaryHtml}
      <tr class="tot">
        <td colspan="2" class="c">TỔNG CỘNG TOÀN KHU PHỐ</td>
        <td class="r">${escapeHtml(formatVnd(grandOpening))}</td>
        <td class="r pos">${escapeHtml(formatVnd(grandThu))}</td>
        <td class="r neg">${escapeHtml(formatVnd(grandChi))}</td>
        <td class="r">${escapeHtml(formatVnd(grandEnding))}</td>
      </tr>
    </tbody>
  </table>

  <h2>II. Bảng kê đóng góp đã tiếp nhận (${paidContributions.length} lượt — Đã ẩn danh tính cá nhân)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:34px;">STT</th>
        <th style="width:92px;">Số biên lai</th>
        <th>Người / Đơn vị đóng góp (Ẩn PII)</th>
        <th>Loại Quỹ</th>
        <th style="width:105px;">Số tiền</th>
        <th style="width:82px;">Ngày nộp</th>
      </tr>
    </thead>
    <tbody>
      ${paidHtml}
    </tbody>
  </table>

  <h2>III. Bảng kê các khoản chi quyết toán (${expenditures.length} phiếu chi)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:34px;">STT</th>
        <th style="width:92px;">Số phiếu chi</th>
        <th>Quỹ trích chi</th>
        <th>Nội dung chi tiêu</th>
        <th style="width:105px;">Số tiền chi</th>
        <th style="width:82px;">Ngày chi</th>
      </tr>
    </thead>
    <tbody>
      ${chiHtml}
    </tbody>
  </table>

  <div class="signs">
    <div class="sign-col">
      <div class="upper">THỦ QUỸ KHU PHỐ 3</div>
      <div style="font-style:italic;font-size:11px;">(Ký, ghi rõ họ tên)</div>
      <div class="sign-space"></div>
      <div><strong>Ban Điều hành KP3</strong></div>
    </div>
    <div class="sign-col">
      <div class="upper">TM. BAN ĐIỀU HÀNH KHU PHỐ 3</div>
      <div style="font-style:italic;font-size:11px;">(Ký duyệt công khai niêm yết)</div>
      <div class="sign-space"></div>
      <div><strong>${escapeHtml(approverName)}</strong></div>
    </div>
  </div>
</body>
</html>`;
}

