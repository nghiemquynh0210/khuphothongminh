import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FileDown, Loader2, Printer, Sparkles } from "lucide-react";
import {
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
} from "../../types";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { formatVNNumber } from "../../utils/numberFormat";
import { getStoredAssociations } from "../../data/associationsData";
import { extractKeyLeadersSummary } from "../../utils/leadershipSync";
import { recordAuditLog } from "../../utils/auditLogger";
import { getStaffAuthHeaders } from "../../utils/imageUpload";
import { escapeHtml } from "../../utils/sanitizeHtml";
import {
  computePeriodicReportMetrics,
  type ReportPeriodType,
} from "../../utils/periodicReportMetrics";

export type { ReportPeriodType };
export type ReportIssuerType = "bdh" | "chibo";

export interface PeriodicWordReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  residents: Resident[];
  households: Household[];
  businesses: Business[];
  reports: FieldReport[];
  tasks?: TaskItem[];
  schedules?: ScheduleEvent[];
  fundContributions?: FundContribution[];
  fundExpenditures?: FundExpenditure[];
  welfareRecipients?: WelfareRecipient[];
  communityEvents?: CommunityEvent[];
  welfareCount?: number;
  actorName?: string;
}

export function PeriodicWordReportModal({
  isOpen,
  onClose,
  residents,
  households,
  businesses,
  reports,
  tasks = [],
  schedules = [],
  fundContributions = [],
  fundExpenditures = [],
  welfareRecipients = [],
  communityEvents = [],
  welfareCount = 0,
  actorName = "Cán bộ Ban Điều hành KP3",
}: PeriodicWordReportModalProps) {
  const now = new Date();
  const [periodType, setPeriodType] = useState<ReportPeriodType>("month");
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedQuarter, setSelectedQuarter] = useState<number>(
    Math.floor(now.getMonth() / 3) + 1
  );
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [issuerType, setIssuerType] = useState<ReportIssuerType>("bdh");
  const [docNumber, setDocNumber] = useState<string>("");
  const [customEvaluation, setCustomEvaluation] = useState<string>("");
  const [customNextPlan, setCustomNextPlan] = useState<string>("");
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  const leaders = useMemo(
    () => extractKeyLeadersSummary(getStoredAssociations()),
    [isOpen]
  );

  const stats = useMemo(
    () =>
      computePeriodicReportMetrics({
        periodType,
        selectedMonth,
        selectedQuarter,
        selectedYear,
        residents,
        households,
        businesses,
        reports,
        tasks,
        schedules,
        fundContributions,
        fundExpenditures,
        welfareRecipients,
        communityEvents,
        welfareCount,
      }),
    [
      periodType,
      selectedMonth,
      selectedQuarter,
      selectedYear,
      residents,
      households,
      businesses,
      reports,
      tasks,
      schedules,
      fundContributions,
      fundExpenditures,
      welfareRecipients,
      communityEvents,
      welfareCount,
    ]
  );

  const periodLabel = stats.periodLabel;

  // Seed realistic default paragraphs whenever period/issuer/metrics change
  useEffect(() => {
    const unitName = issuerType === "chibo" ? "Chi bộ Khu phố 3" : "Ban Điều hành Khu phố 3";
    setCustomEvaluation(
      `Trong ${periodLabel.toLowerCase()}, dưới sự lãnh đạo sát sao của Đảng ủy – UBND Phường An Phú, ${unitName} đã phối hợp chặt chẽ cùng Ban Công tác Mặt trận, các Chi hội đoàn thể và Cảnh sát khu vực giữ vững ổn định an ninh chính trị, trật tự an toàn xã hội trên địa bàn. Việc vận hành Hệ thống Quản lý Đô thị số Khu phố 3 theo tinh thần Nghị quyết số 57-NQ/TW đã giúp quản lý ${formatVNNumber(stats.totalRes)} nhân khẩu, tiếp nhận ${stats.periodReportsTotal} phản ánh hiện trường 1022 trong kỳ (giải quyết ${stats.periodReportsResolved}/${stats.periodReportsTotal} vụ, đạt ${stats.periodReportsResolveRate}%), triển khai ${stats.periodTasksDone}/${stats.periodTasksTotal} nhiệm vụ và ${stats.periodSchedulesCount} lịch công tác đúng tiến độ.`
    );
    setCustomNextPlan(
      `1. Phối hợp Cảnh sát khu vực rà soát ${formatVNNumber(stats.expiredTempRes)} nhân khẩu tạm trú đã quá hạn và nhắc gia hạn khẩn đối với ${formatVNNumber(stats.urgent15TempRes)} nhân khẩu sắp hết hạn ≤15 ngày tại ${formatVNNumber(stats.hostels)} cơ sở nhà trọ.\n2. Tăng cường kiểm tra, phúc kiểm an toàn PCCC cơ sở (${stats.pcccPassed}/${stats.totalBiz} cơ sở đạt chuẩn; khắc phục ${stats.pcccFailed + stats.pcccUnchecked} cơ sở chưa đạt/chưa kiểm và ${stats.pcccOverdue180d} cơ sở quá hạn tái kiểm >180 ngày).\n3. Xử lý dứt điểm 100% phản ánh hiện trường 1022 còn tồn và ${stats.periodReportsOverdueSla} hồ sơ quá hạn SLA, đồng thời đôn đốc hoàn thành ${stats.periodTasksOverdue} nhiệm vụ chậm tiến độ.\n4. Tổ chức chăm lo an sinh xã hội cho ${formatVNNumber(stats.welfareActiveCount)} đối tượng đang thụ hưởng, chuẩn bị chúc thọ tròn tuổi cho ${formatVNNumber(stats.longevityMilestoneCount)} cụ năm ${selectedYear} và công khai minh bạch Quỹ Khu phố.`
    );
  }, [
    periodLabel,
    issuerType,
    selectedYear,
    stats.totalRes,
    stats.periodReportsTotal,
    stats.periodReportsResolved,
    stats.periodReportsResolveRate,
    stats.periodReportsOverdueSla,
    stats.periodTasksDone,
    stats.periodTasksTotal,
    stats.periodTasksOverdue,
    stats.periodSchedulesCount,
    stats.expiredTempRes,
    stats.urgent15TempRes,
    stats.hostels,
    stats.pcccPassed,
    stats.totalBiz,
    stats.pcccFailed,
    stats.pcccUnchecked,
    stats.pcccOverdue180d,
    stats.welfareActiveCount,
    stats.longevityMilestoneCount,
  ]);

  const showToastMsg = (text: string, tone: "success" | "error" = "success") => {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 4500);
  };

  const handleAiRefine = async () => {
    setIsAiGenerating(true);
    setToast(null);
    try {
      const prompt = `Bạn là thư ký tổng hợp văn bản hành chính của ${
        issuerType === "chibo" ? "Chi bộ Khu phố 3" : "Ban Điều hành Khu phố 3"
      }, Phường An Phú, TP. Hồ Chí Minh (tuyệt đối không dùng từ TP. Thủ Đức).
Dựa trên số liệu thực tế trong kỳ ${periodLabel}:
- Nhân khẩu: ${stats.totalRes} người (${stats.permRes} thường trú, ${stats.tempRes} tạm trú; ${stats.expiredTempRes} quá hạn tạm trú, ${stats.urgent15TempRes} khẩn ≤15 ngày, ${stats.expiring30TempRes} sắp hạn ≤30 ngày).
- Hộ quản lý: ${stats.totalHh} hộ (${stats.permHh} hộ CT01, ${stats.tempHh} hộ tạm trú CT08).
- Kinh tế & PCCC: ${stats.totalBiz} cơ sở (${stats.enterprises} doanh nghiệp, ${stats.hostels} nhà trọ; ${stats.pcccPassed} đạt PCCC thực tế (${stats.pcccPassRate}%), ${stats.pcccFailed} chưa đạt, ${stats.pcccUnchecked} chưa kiểm tra, ${stats.pcccOverdue180d} quá hạn tái kiểm >180 ngày).
- Phản ánh 1022 trong kỳ: ${stats.periodReportsTotal} vụ (đã giải quyết ${stats.periodReportsResolved} vụ, đạt ${stats.periodReportsResolveRate}%, quá hạn SLA ${stats.periodReportsOverdueSla} vụ; lũy kế ${stats.cumulativeReportsResolved}/${stats.cumulativeReportsTotal} vụ).
- Nhiệm vụ & Lịch công tác trong kỳ: ${stats.periodTasksDone}/${stats.periodTasksTotal} nhiệm vụ hoàn thành (${stats.periodTasksOverdue} quá hạn), ${stats.periodSchedulesCount} lịch họp, ${stats.periodEventsCount} sự kiện cộng đồng.
- Quỹ Khu phố trong kỳ: Thu ${formatVNNumber(stats.periodIncome)}đ, Chi ${formatVNNumber(stats.periodExpense)}đ (tồn lũy kế ${formatVNNumber(stats.cumulativeFundBalance)}đ). An sinh: ${stats.welfareActiveCount} người đang hưởng, ${stats.longevityMilestoneCount} cụ tròn tuổi chúc thọ năm ${selectedYear}.

Hãy viết trả về JSON thuần (không bọc markdown) gồm 2 trường:
{"evaluation": "Đoạn đánh giá chung sâu sắc, trang trọng dài 4-5 câu gắn với Nghị quyết 57-NQ/TW", "nextPlan": "4 gạch đầu dòng đánh số 1..4 phương hướng nhiệm vụ trọng tâm kỳ tới sát thực tế"}`;

      const authHeaders = await getStaffAuthHeaders();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ message: prompt }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData?.error ||
            (res.status === 401
              ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để sử dụng AI biên tập."
              : `Máy chủ AI phản hồi lỗi (HTTP ${res.status}).`)
        );
      }

      const data = await res.json().catch(() => ({}));
      const rawReply = String(data?.reply || data?.text || "").trim();
      const jsonMatch = rawReply.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("AI không trả về định dạng văn bản hợp lệ. Vui lòng thử lại.");
      }
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.evaluation) setCustomEvaluation(String(parsed.evaluation).trim());
      if (parsed.nextPlan) setCustomNextPlan(String(parsed.nextPlan).trim());
      showToastMsg("AI đã biên tập lại phần Đánh giá chung & Phương hướng kỳ tới!", "success");
    } catch (err: any) {
      showToastMsg(
        err?.message || "Không thể kết nối Trợ lý AI lúc này (đang giữ nội dung báo cáo hiện tại).",
        "error"
      );
    } finally {
      setIsAiGenerating(false);
    }
  };

  const getReportMeta = () => {
    const isParty = issuerType === "chibo";
    const upperOrg = isParty ? "ĐẢNG ỦY PHƯỜNG AN PHÚ" : "UBND PHƯỜNG AN PHÚ";
    const subOrg = isParty ? "CHI BỘ KHU PHỐ 3" : "BAN ĐIỀU HÀNH KHU PHỐ 3";
    const rightMottoTop = isParty
      ? "ĐẢNG CỘNG SẢN VIỆT NAM"
      : "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM";
    const rightMottoSub = isParty ? "" : "Độc lập - Tự do - Hạnh phúc";
    const signerRoleHeader = isParty ? "T/M CHI BỘ KHU PHỐ 3" : "TM. BAN ĐIỀU HÀNH KHU PHỐ 3";
    const signerTitle = isParty ? "BÍ THƯ" : "TRƯỞNG KHU PHỐ";
    const signerName = isParty
      ? leaders.partySecretary.name
      : leaders.neighborhoodHead.name;
    const resolvedNumber =
      docNumber.trim() ||
      (isParty ? `Số: ......-BC/CBKP3` : `Số: ....../BC-BĐHKP3`);
    const dateLine = `An Phú, ngày ${now.getDate()} tháng ${
      now.getMonth() + 1
    } năm ${now.getFullYear()}`;
    return {
      isParty,
      upperOrg,
      subOrg,
      rightMottoTop,
      rightMottoSub,
      signerRoleHeader,
      signerTitle,
      signerName,
      resolvedNumber,
      dateLine,
    };
  };

  const reportMetricRows = useMemo(
    () => [
      {
        stt: "1",
        label: "Tổng số hộ gia đình quản lý",
        periodValue: `${formatVNNumber(stats.totalHh)} hộ`,
        note: `${formatVNNumber(stats.permHh)} hộ thường trú CT01; ${formatVNNumber(stats.tempHh)} hộ tạm trú CT08`,
      },
      {
        stt: "2",
        label: "Tổng số nhân khẩu trên địa bàn",
        periodValue: `${formatVNNumber(stats.totalRes)} người`,
        note: `${formatVNNumber(stats.permRes)} thường trú; ${formatVNNumber(stats.tempRes)} tạm trú`,
      },
      {
        stt: "3",
        label: "Cảnh báo biến động Tạm trú (Quá hạn & Khẩn ≤15 ngày)",
        periodValue: `${formatVNNumber(stats.expiredTempRes)} QH / ${formatVNNumber(stats.urgent15TempRes)} ≤15N`,
        note: `Tổng sắp hết hạn ≤30 ngày: ${formatVNNumber(stats.expiring30TempRes)} người (nhắc CT01 qua Zalo OA)`,
      },
      {
        stt: "4",
        label: "Kinh tế cơ sở, Nhà trọ & An toàn PCCC",
        periodValue: `${formatVNNumber(stats.pcccPassed)}/${formatVNNumber(stats.totalBiz)} đạt (${stats.pcccPassRate}%)`,
        note: `${stats.enterprises} DN; ${stats.hostels} nhà trọ • ${stats.pcccFailed} chưa đạt, ${stats.pcccUnchecked} chưa kiểm, ${stats.pcccOverdue180d} quá hạn >180N`,
      },
      {
        stt: "5",
        label: `Phản ánh hiện trường 1022 (${periodLabel})`,
        periodValue: `${stats.periodReportsResolved}/${stats.periodReportsTotal} vụ (${stats.periodReportsResolveRate}%)`,
        note: `Trong kỳ: ${stats.periodReportsProcessing} đang xử lý, ${stats.periodReportsOverdueSla} trễ SLA • Lũy kế: ${stats.cumulativeReportsResolved}/${stats.cumulativeReportsTotal} vụ`,
      },
      {
        stt: "6",
        label: `Nhiệm vụ, Lịch công tác & Sự kiện (${periodLabel})`,
        periodValue: `${stats.periodTasksDone}/${stats.periodTasksTotal} việc`,
        note: `Trong kỳ: ${stats.periodTasksOverdue} việc quá hạn, ${stats.periodSchedulesCount} lịch họp, ${stats.periodEventsCount} sự kiện • Lũy kế: ${stats.cumulativeTasksDone}/${stats.cumulativeTasksTotal} việc`,
      },
      {
        stt: "7",
        label: `Thu – Chi Quỹ Khu phố (${periodLabel})`,
        periodValue: `${formatVNNumber(stats.periodFundNet)} đ`,
        note: `Trong kỳ Thu ${formatVNNumber(stats.periodIncome)}đ / Chi ${formatVNNumber(stats.periodExpense)}đ • Tồn lũy kế: ${formatVNNumber(stats.cumulativeFundBalance)}đ`,
      },
      {
        stt: "8",
        label: "Công tác An sinh Xã hội & Chúc thọ tròn tuổi",
        periodValue: `${formatVNNumber(stats.welfareActiveCount)} đang hưởng`,
        note: `Tổng ${formatVNNumber(stats.welfareTotal)} hồ sơ (+${stats.periodNewWelfareCount} trong kỳ) • ${formatVNNumber(stats.longevityMilestoneCount)} cụ tròn tuổi năm ${selectedYear}`,
      },
    ],
    [stats, periodLabel, selectedYear]
  );

  const handlePrintA4Report = () => {
    const printWin = window.open("", "_blank", "width=1024,height=840");
    if (!printWin) {
      showToastMsg(
        "Trình duyệt đang chặn cửa sổ bật lên. Vui lòng cho phép mở cửa sổ in A4!",
        "error"
      );
      return;
    }

    const meta = getReportMeta();
    const rowsHtml = reportMetricRows
      .map(
        (row) => `
        <tr>
          <td style="text-align:center;">${escapeHtml(row.stt)}</td>
          <td>${escapeHtml(row.label)}</td>
          <td style="text-align:right;font-weight:bold;white-space:nowrap;">${escapeHtml(row.periodValue)}</td>
          <td>${escapeHtml(row.note)}</td>
        </tr>`
      )
      .join("");

    const nextPlanHtml = customNextPlan
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => `<p class="indent">${escapeHtml(line)}</p>`)
      .join("");

    const evalHtml = customEvaluation
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => `<p class="indent">${escapeHtml(line)}</p>`)
      .join("");

    const recipientLine = meta.isParty
      ? "- Đảng ủy Phường An Phú (để b/c);"
      : "- UBND, Ủy ban MTTQ Phường An Phú (để b/c);";

    const docTitle = `Báo cáo ${meta.subOrg} — ${periodLabel}`;

    const htmlDoc = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 20mm 15mm 20mm 25mm; }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 13pt;
      color: #000;
      margin: 0;
      padding: 0;
      line-height: 1.45;
    }
    .gov-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 18px;
    }
    .gov-left, .gov-right { text-align: center; }
    .gov-left { width: 44%; }
    .gov-right { width: 56%; }
    .upper { font-size: 12pt; text-transform: uppercase; }
    .bold { font-size: 12.5pt; font-weight: bold; text-transform: uppercase; }
    .motto { font-size: 13pt; font-weight: bold; }
    .underline { width: 140px; border-bottom: 1px solid #000; margin: 3px auto 6px; }
    .doc-num { font-size: 12pt; margin-top: 6px; }
    .date-italic { font-size: 12.5pt; font-style: italic; margin-top: 6px; }
    .title-block { text-align: center; margin: 16px 0 14px; }
    .title-block h1 { font-size: 15pt; font-weight: bold; margin: 0 0 4px; text-transform: uppercase; }
    .title-block h2 { font-size: 13.5pt; font-weight: bold; margin: 0; }
    h3 { font-size: 13pt; font-weight: bold; margin: 14px 0 6px; text-transform: uppercase; }
    p { margin: 4px 0 6px; text-align: justify; }
    p.indent { text-indent: 12mm; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5pt; margin: 10px 0 12px; }
    th, td { border: 1px solid #000; padding: 6px 7px; vertical-align: middle; }
    th { background: #f8fafc; font-weight: bold; text-align: center; }
    tr { page-break-inside: avoid; }
    .footer-grid {
      display: flex;
      justify-content: space-between;
      margin-top: 18px;
      page-break-inside: avoid;
    }
    .recipients { width: 48%; font-size: 11pt; line-height: 1.4; }
    .recipients .r-title { font-weight: bold; font-style: italic; font-size: 12pt; margin-bottom: 4px; }
    .signer { width: 48%; text-align: center; }
    .signer .s-role { font-weight: bold; text-transform: uppercase; font-size: 12.5pt; }
    .signer .s-name { margin-top: 64px; font-weight: bold; font-size: 13pt; }
  </style>
</head>
<body>
  <div class="gov-header">
    <div class="gov-left">
      <div class="upper">${escapeHtml(meta.upperOrg)}</div>
      <div class="bold">${escapeHtml(meta.subOrg)}</div>
      <div class="underline" style="width:90px;"></div>
      <div class="doc-num">${escapeHtml(meta.resolvedNumber)}</div>
    </div>
    <div class="gov-right">
      <div class="bold">${escapeHtml(meta.rightMottoTop)}</div>
      ${
        meta.rightMottoSub
          ? `<div class="motto">${escapeHtml(meta.rightMottoSub)}</div><div class="underline" style="width:165px;"></div>`
          : `<div class="underline" style="width:140px;"></div>`
      }
      <div class="date-italic">${escapeHtml(meta.dateLine)}</div>
    </div>
  </div>

  <div class="title-block">
    <h1>BÁO CÁO</h1>
    <h2>Kết quả công tác lãnh đạo, điều hành tại Khu phố 3 — ${escapeHtml(periodLabel)} và phương hướng nhiệm vụ kỳ tới</h2>
  </div>

  <h3>I. ĐẶC ĐIỂM TÌNH HÌNH &amp; ĐÁNH GIÁ CHUNG</h3>
  ${evalHtml}

  <h3>II. KẾT QUẢ THỰC HIỆN TRÊN CÁC MẶT CÔNG TÁC (TRONG KỲ &amp; LŨY KẾ)</h3>
  <table>
    <thead>
      <tr>
        <th style="width:36px;">TT</th>
        <th style="width:34%;">Chỉ tiêu quản lý điều hành</th>
        <th style="width:22%;">Số liệu kỳ báo cáo</th>
        <th>Ghi chú chi tiết &amp; Lũy kế</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <h3>III. PHƯƠNG HƯỚNG, NHIỆM VỤ TRỌNG TÂM TRONG KỲ TỚI</h3>
  ${nextPlanHtml}

  <p class="indent">
    Trên đây là báo cáo kết quả công tác ${escapeHtml(periodLabel.toLowerCase())} và phương hướng nhiệm vụ kỳ tới của ${escapeHtml(
      meta.isParty ? "Chi bộ Khu phố 3" : "Ban Điều hành Khu phố 3"
    )}, Phường An Phú, TP. Hồ Chí Minh, kính trình cấp trên xem xét, chỉ đạo./.
  </p>

  <div class="footer-grid">
    <div class="recipients">
      <div class="r-title">Nơi nhận:</div>
      <div>${escapeHtml(recipientLine)}</div>
      <div>- Chi ủy, BĐH, Ban CTMT Khu phố 3;</div>
      <div>- Lưu: Hồ sơ Khu phố 3.</div>
    </div>
    <div class="signer">
      <div class="s-role">${escapeHtml(meta.signerRoleHeader)}</div>
      <div class="s-role">${escapeHtml(meta.signerTitle)}</div>
      <div class="s-name">${escapeHtml(meta.signerName)}</div>
    </div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.focus(); window.print(); }, 250);
    };
  </script>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(htmlDoc);
    printWin.document.close();

    void recordAuditLog({
      actorName,
      actorRole: "Cán bộ BĐH Khu phố 3",
      category: "DATA_EXPORT",
      actionTitle: `In Báo cáo định kỳ A4 (${periodLabel})`,
      targetSummary: `${meta.subOrg} • Người ký: ${meta.signerName}`,
    });
    showToastMsg(`Đã mở bản xem trước & In Báo cáo A4 chuẩn NĐ 30/2020 (${periodLabel}).`);
  };

  const handleDownloadWord = async () => {
    setIsExporting(true);
    try {
      const {
        AlignmentType,
        BorderStyle,
        Document,
        Packer,
        Paragraph,
        Table,
        TableCell,
        TableRow,
        TextRun,
        WidthType,
      } = await import("docx");

      const noBorder = {
        top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      };
      const thinBorder = {
        top: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
        left: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
        right: { style: BorderStyle.SINGLE, size: 4, color: "334155" },
      };

      const meta = getReportMeta();

      const headerTable = new Table({
        width: { size: 9360, type: WidthType.DXA },
        columnWidths: [4200, 5160],
        borders: noBorder,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 4200, type: WidthType.DXA },
                borders: noBorder,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({ text: meta.upperOrg, font: "Times New Roman", size: 24 }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 80 },
                    children: [
                      new TextRun({
                        text: meta.subOrg,
                        font: "Times New Roman",
                        size: 25,
                        bold: true,
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({ text: meta.resolvedNumber, font: "Times New Roman", size: 24 }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 5160, type: WidthType.DXA },
                borders: noBorder,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: meta.rightMottoTop,
                        font: "Times New Roman",
                        size: 25,
                        bold: true,
                      }),
                    ],
                  }),
                  ...(meta.rightMottoSub
                    ? [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { after: 80 },
                          children: [
                            new TextRun({
                              text: meta.rightMottoSub,
                              font: "Times New Roman",
                              size: 26,
                              bold: true,
                              underline: {},
                            }),
                          ],
                        }),
                      ]
                    : []),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 80 },
                    children: [
                      new TextRun({
                        text: meta.dateLine,
                        font: "Times New Roman",
                        size: 25,
                        italics: true,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      });

      const makeMetricRow = (stt: string, label: string, val: string, note: string, isHeader = false) =>
        new TableRow({
          children: [
            { text: stt, w: 720, align: AlignmentType.CENTER },
            { text: label, w: 3200, align: AlignmentType.LEFT },
            { text: val, w: 2240, align: AlignmentType.RIGHT },
            { text: note, w: 3200, align: AlignmentType.LEFT },
          ].map(
            (col) =>
              new TableCell({
                width: { size: col.w, type: WidthType.DXA },
                borders: thinBorder,
                children: [
                  new Paragraph({
                    alignment: isHeader ? AlignmentType.CENTER : col.align,
                    spacing: { before: 80, after: 80 },
                    children: [
                      new TextRun({
                        text: col.text,
                        font: "Times New Roman",
                        size: 23,
                        bold: isHeader,
                      }),
                    ],
                  }),
                ],
              })
          ),
        });

      const metricsTable = new Table({
        width: { size: 9360, type: WidthType.DXA },
        columnWidths: [720, 3200, 2240, 3200],
        rows: [
          makeMetricRow("TT", "Chỉ tiêu quản lý điều hành", "Số liệu kỳ báo cáo", "Chi tiết & Lũy kế", true),
          ...reportMetricRows.map((row) =>
            makeMetricRow(row.stt, row.label, row.periodValue, row.note)
          ),
        ],
      });

      const pText = (text: string, opts?: { bold?: boolean; indent?: boolean; center?: boolean }) =>
        new Paragraph({
          alignment: opts?.center ? AlignmentType.CENTER : AlignmentType.JUSTIFIED,
          indent: opts?.indent ? { firstLine: 720 } : undefined,
          spacing: { line: 300, before: 100, after: 100 },
          children: [
            new TextRun({
              text,
              font: "Times New Roman",
              size: 26,
              bold: opts?.bold,
            }),
          ],
        });

      const signatureTable = new Table({
        width: { size: 9360, type: WidthType.DXA },
        columnWidths: [4560, 4800],
        borders: noBorder,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 4560, type: WidthType.DXA },
                borders: noBorder,
                children: [
                  new Paragraph({
                    spacing: { after: 60 },
                    children: [
                      new TextRun({
                        text: "Nơi nhận:",
                        font: "Times New Roman",
                        size: 24,
                        bold: true,
                        italics: true,
                      }),
                    ],
                  }),
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: meta.isParty
                          ? "- Đảng ủy Phường An Phú (để b/c);"
                          : "- UBND, Ủy ban MTTQ Phường An Phú (để b/c);",
                        font: "Times New Roman",
                        size: 22,
                      }),
                    ],
                  }),
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: "- Chi ủy, BĐH, Ban CTMT Khu phố 3;",
                        font: "Times New Roman",
                        size: 22,
                      }),
                    ],
                  }),
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: "- Lưu: Hồ sơ Khu phố 3.",
                        font: "Times New Roman",
                        size: 22,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 4800, type: WidthType.DXA },
                borders: noBorder,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: meta.signerRoleHeader,
                        font: "Times New Roman",
                        size: 25,
                        bold: true,
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 960 },
                    children: [
                      new TextRun({
                        text: meta.signerTitle,
                        font: "Times New Roman",
                        size: 25,
                        bold: true,
                      }),
                    ],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: meta.signerName,
                        font: "Times New Roman",
                        size: 26,
                        bold: true,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      });

      const nextPlanParagraphs = customNextPlan
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => pText(line, { indent: true }));

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                margin: { top: 1134, right: 1134, bottom: 1134, left: 1701 },
              },
            },
            children: [
              headerTable,
              new Paragraph({ spacing: { before: 240, after: 80 } }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: "BÁO CÁO",
                    font: "Times New Roman",
                    size: 30,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 200 },
                children: [
                  new TextRun({
                    text: `Kết quả công tác lãnh đạo, điều hành tại Khu phố 3 — ${periodLabel} và phương hướng nhiệm vụ kỳ tới`,
                    font: "Times New Roman",
                    size: 27,
                    bold: true,
                  }),
                ],
              }),
              pText("I. ĐẶC ĐIỂM TÌNH HÌNH & ĐÁNH GIÁ CHUNG", { bold: true }),
              pText(customEvaluation, { indent: true }),
              pText("II. KẾT QUẢ THỰC HIỆN TRÊN CÁC MẶT CÔNG TÁC (TRONG KỲ & LŨY KẾ)", {
                bold: true,
              }),
              metricsTable,
              new Paragraph({ spacing: { before: 160 } }),
              pText("III. PHƯƠNG HƯỚNG, NHIỆM VỤ TRỌNG TÂM TRONG KỲ TỚI", { bold: true }),
              ...nextPlanParagraphs,
              pText(
                `Trên đây là báo cáo kết quả công tác ${periodLabel.toLowerCase()} và phương hướng nhiệm vụ kỳ tới của ${
                  meta.isParty ? "Chi bộ Khu phố 3" : "Ban Điều hành Khu phố 3"
                }, Phường An Phú, TP. Hồ Chí Minh, kính trình cấp trên xem xét, chỉ đạo./.`,
                { indent: true }
              ),
              new Paragraph({ spacing: { before: 240 } }),
              signatureTable,
            ],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safePeriod = periodLabel.replace(/[^a-zA-Z0-9]/g, "_");
      const fileName = `Bao_cao_${meta.isParty ? "ChiBo" : "BDH"}_KP3_${safePeriod}.docx`;
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      void recordAuditLog({
        actorName,
        actorRole: "Cán bộ BĐH Khu phố 3",
        category: "DATA_EXPORT",
        actionTitle: `Xuất Báo cáo Word hành chính (${periodLabel})`,
        targetSummary: `${fileName} • Người ký: ${meta.signerName}`,
      });

      showToastMsg(`Đã tải xuống tệp Word chuẩn Nghị định 30/2020: ${fileName}`, "success");
    } catch (err: any) {
      showToastMsg(
        err?.message || "Không thể xuất tệp Word lúc này. Vui lòng thử In Báo cáo A4.",
        "error"
      );
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="3xl"
      title="Xuất Báo Cáo Định Kỳ Chuẩn UBND Phường (.docx & In A4)"
      description="Tự động lọc chính xác số liệu phát sinh trong kỳ Tháng / Quý / Năm đối chiếu lũy kế theo thể thức Nghị định 30/2020/NĐ-CP"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            leftIcon={
              isAiGenerating ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} className="text-amber-600" />
              )
            }
            disabled={isAiGenerating}
            onClick={handleAiRefine}
          >
            AI Biên tập Văn phong
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Đóng
            </Button>
            <Button
              type="button"
              variant="outline"
              leftIcon={<Printer size={15} className="text-slate-700" />}
              onClick={handlePrintA4Report}
            >
              In Báo cáo A4
            </Button>
            <Button
              variant="emerald"
              isLoading={isExporting}
              leftIcon={<FileDown size={15} />}
              onClick={handleDownloadWord}
            >
              Tải Báo cáo Word (.docx)
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {toast && (
          <div
            className={`px-3.5 py-2.5 rounded-lg border font-medium flex items-center gap-2 ${
              toast.tone === "error"
                ? "bg-rose-50 border-rose-200 text-rose-900"
                : "bg-emerald-50 border-emerald-200 text-emerald-900"
            }`}
          >
            {toast.tone === "error" ? (
              <AlertCircle size={14} className="text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {/* Issuer + Period Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700 block">Cơ quan ban hành &amp; Chữ ký</label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setIssuerType("bdh")}
                className={`h-9 px-2.5 rounded-lg font-semibold cursor-pointer border ${
                  issuerType === "bdh"
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                Ban Điều hành KP3
              </button>
              <button
                type="button"
                onClick={() => setIssuerType("chibo")}
                className={`h-9 px-2.5 rounded-lg font-semibold cursor-pointer border ${
                  issuerType === "chibo"
                    ? "bg-rose-700 text-white border-rose-700"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                Chi bộ Khu phố 3
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700 block">
              Kỳ báo cáo ({periodLabel})
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "month", label: "Tháng" },
                  { id: "quarter", label: "Quý" },
                  { id: "year", label: "Năm" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPeriodType(t.id)}
                  className={`h-9 px-3 rounded-lg font-semibold cursor-pointer border ${
                    periodType === t.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {t.label}
                </button>
              ))}

              {periodType === "month" && (
                <select
                  id="report-month-select"
                  name="reportMonth"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="h-9 px-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      T{m}
                    </option>
                  ))}
                </select>
              )}

              {periodType === "quarter" && (
                <select
                  id="report-quarter-select"
                  name="reportQuarter"
                  value={selectedQuarter}
                  onChange={(e) => setSelectedQuarter(Number(e.target.value))}
                  className="h-9 px-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800"
                >
                  {[1, 2, 3, 4].map((q) => (
                    <option key={q} value={q}>
                      Quý {q}
                    </option>
                  ))}
                </select>
              )}

              <select
                id="report-year-select"
                name="reportYear"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="h-9 px-2 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800"
              >
                {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Snapshot of Auto-Collected Metrics (Trong kỳ vs Lũy kế) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
            <div className="text-[11px] text-slate-500">Tạm trú Quá hạn • Khẩn ≤15N</div>
            <div className="text-sm font-extrabold text-rose-700 mt-0.5 tabular-nums">
              {formatVNNumber(stats.expiredTempRes)} QH •{" "}
              <span className="text-amber-700">{formatVNNumber(stats.urgent15TempRes)} ≤15N</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Tổng {formatVNNumber(stats.totalRes)} dân • {formatVNNumber(stats.totalHh)} hộ
            </div>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
            <div className="text-[11px] text-slate-500">PCCC Đạt chuẩn thực tế</div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums">
              {stats.pcccPassed}/{stats.totalBiz} ({stats.pcccPassRate}%)
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              {stats.hostels} trọ • {stats.pcccOverdue180d} quá hạn tái kiểm &gt;180N
            </div>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
            <div className="text-[11px] text-slate-500">Phản ánh 1022 ({periodLabel})</div>
            <div className="text-sm font-extrabold text-emerald-700 mt-0.5 tabular-nums">
              {stats.periodReportsResolved}/{stats.periodReportsTotal} ({stats.periodReportsResolveRate}%)
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Trễ SLA: {stats.periodReportsOverdueSla} • Lũy kế: {stats.cumulativeReportsTotal}
            </div>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
            <div className="text-[11px] text-slate-500">Nhiệm vụ &amp; Lịch ({periodLabel})</div>
            <div className="text-sm font-extrabold text-indigo-800 mt-0.5 tabular-nums">
              {stats.periodTasksDone}/{stats.periodTasksTotal} việc • {stats.periodSchedulesCount} lịch
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Quá hạn: {stats.periodTasksOverdue} • Sự kiện: {stats.periodEventsCount}
            </div>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
            <div className="text-[11px] text-slate-500">Thu – Chi Quỹ ({periodLabel})</div>
            <div className="text-sm font-extrabold text-emerald-800 mt-0.5 tabular-nums">
              +{formatVNNumber(stats.periodIncome)}đ / -{formatVNNumber(stats.periodExpense)}đ
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Tồn lũy kế: {formatVNNumber(stats.cumulativeFundBalance)}đ
            </div>
          </div>

          <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
            <div className="text-[11px] text-slate-500">An sinh • Người ký</div>
            <div className="text-xs font-bold text-slate-900 truncate mt-0.5">
              {issuerType === "chibo"
                ? leaders.partySecretary.name
                : leaders.neighborhoodHead.name}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              {formatVNNumber(stats.welfareActiveCount)} an sinh • {formatVNNumber(stats.longevityMilestoneCount)} cụ mừng thọ
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="report-doc-number" className="font-semibold text-slate-700 block">
            Số văn bản (tùy chọn)
          </label>
          <input
            id="report-doc-number"
            name="reportDocNumber"
            type="text"
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
            placeholder={
              issuerType === "chibo" ? "Số: 12-BC/CBKP3" : "Số: 24/BC-BĐHKP3"
            }
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="report-eval-textarea" className="font-semibold text-slate-700 block">
            I. Đánh giá chung tình hình thực hiện
          </label>
          <textarea
            id="report-eval-textarea"
            name="reportEvaluation"
            rows={3}
            value={customEvaluation}
            onChange={(e) => setCustomEvaluation(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs leading-relaxed focus:outline-none focus:border-emerald-600"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="report-plan-textarea" className="font-semibold text-slate-700 block">
            III. Phương hướng, nhiệm vụ trọng tâm kỳ tới
          </label>
          <textarea
            id="report-plan-textarea"
            name="reportNextPlan"
            rows={4}
            value={customNextPlan}
            onChange={(e) => setCustomNextPlan(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs leading-relaxed focus:outline-none focus:border-emerald-600"
          />
        </div>
      </div>
    </Modal>
  );
}
