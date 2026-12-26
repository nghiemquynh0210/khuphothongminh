import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Building2,
  CheckSquare,
  ChevronRight,
  Coins,
  Flame,
  MessageSquare,
  PieChart as PieChartIcon,
} from "lucide-react";
import { FieldReport, TaskItem } from "../../types";
import { formatVNNumber } from "../../utils/numberFormat";
import { formatDecimalVN } from "../../utils/kp3Utils";

export const GOV_CHART_COLORS = {
  navy: "#0B3B70",
  blue: "#2563EB",
  gold: "#C8921F",
  green: "#15803D",
  red: "#9E1B1E",
  slate: "#475569",
  grid: "#E5E7EB",
  axis: "#374151",
} as const;

function formatCompactMillions(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${formatDecimalVN(value / 1_000_000_000, 1)} tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${formatDecimalVN(value / 1_000_000, 1)} tr`;
  }
  if (abs >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(value);
}

/* ============================================================================
   1. BIỂU ĐỒ CƠ CẤU CƯ TRÚ (DONUT + BẢNG A11Y) & CƠ CẤU ĐỘ TUỔI (BAR NGANG AAA)
   ============================================================================ */
export interface ResidencyAndAgeChartsProps {
  totalDigitized: number;
  thuongTruCount: number;
  tamTruCount: number;
  tamVangCount: number;
  foreignCount: number;
  childrenCount: number;
  workingAgeCount: number;
  elderlyCount: number;
  welfareCount: number;
  onFilterResidents?: (query?: string) => void;
  onOpenWelfare?: () => void;
}

export const ResidencyAndAgeCharts: React.FC<ResidencyAndAgeChartsProps> = ({
  totalDigitized,
  thuongTruCount,
  tamTruCount,
  tamVangCount,
  foreignCount,
  childrenCount,
  workingAgeCount,
  elderlyCount,
  welfareCount,
  onFilterResidents,
  onOpenWelfare,
}) => {
  const residencyRows = useMemo(() => {
    const denom = Math.max(1, thuongTruCount + tamTruCount + tamVangCount + foreignCount);
    const items = [
      {
        key: "thuong_tru",
        name: "Thường trú",
        value: thuongTruCount,
        color: GOV_CHART_COLORS.navy,
        pct: (thuongTruCount / denom) * 100,
        filter: "status=Thường trú",
      },
      {
        key: "tam_tru",
        name: "Tạm trú",
        value: tamTruCount,
        color: GOV_CHART_COLORS.gold,
        pct: (tamTruCount / denom) * 100,
        filter: "status=Tạm trú",
      },
      {
        key: "tam_vang",
        name: "Tạm vắng",
        value: tamVangCount,
        color: GOV_CHART_COLORS.slate,
        pct: (tamVangCount / denom) * 100,
        filter: "status=Tạm vắng",
      },
      {
        key: "foreign",
        name: "Nước ngoài",
        fullLabel: "Người nước ngoài",
        value: foreignCount,
        color: GOV_CHART_COLORS.red,
        pct: (foreignCount / denom) * 100,
        filter: "foreign=1",
      },
    ];
    return items;
  }, [thuongTruCount, tamTruCount, tamVangCount, foreignCount]);

  const activePieData = useMemo(
    () => residencyRows.filter((item) => item.value > 0),
    [residencyRows]
  );

  const ageCohortData = useMemo(
    () => [
      {
        name: "Lao động (14–59t)",
        value: workingAgeCount,
        color: GOV_CHART_COLORS.navy,
      },
      {
        name: "Trẻ em (<14t)",
        value: childrenCount,
        color: GOV_CHART_COLORS.blue,
      },
      {
        name: "Cao tuổi (≥60t)",
        value: elderlyCount,
        color: GOV_CHART_COLORS.gold,
      },
      {
        name: "An sinh xã hội",
        value: welfareCount,
        color: GOV_CHART_COLORS.red,
      },
    ],
    [workingAgeCount, childrenCount, elderlyCount, welfareCount]
  );

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1"
      data-testid="gov-chart-residency-age"
    >
      {/* Donut Cơ cấu Cư trú + Bảng đối chiếu tiếp cận (WCAG A11y Fallback) */}
      <div className="lg:col-span-6 p-3.5 rounded-[6px] border border-[#D8DCE3] bg-[#FAF8F3]/60 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#0B3B70] inline-flex items-center gap-1.5">
            <PieChartIcon size={14} aria-hidden="true" />
            <span>Tỷ trọng Cư trú</span>
          </h3>
          <span className="text-[11px] font-semibold text-[#4B5563] tabular-nums">
            {formatVNNumber(totalDigitized)} hồ sơ số hóa
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
          <div
            className="sm:col-span-4 h-[144px] relative"
            role="img"
            aria-label={`Biểu đồ tỷ trọng cư trú: Thường trú ${thuongTruCount}, Tạm trú ${tamTruCount}, Tạm vắng ${tamVangCount}, Người nước ngoài ${foreignCount}`}
          >
            {activePieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={144}>
                <PieChart>
                  <Pie
                    data={activePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={36}
                    outerRadius={56}
                    paddingAngle={1.5}
                    startAngle={90}
                    endAngle={-270}
                    isAnimationActive={false}
                  >
                    {activePieData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} stroke="#FFFFFF" strokeWidth={1.5} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any, name: any) => [
                      `${formatVNNumber(Number(val) || 0)} người`,
                      String(name || ""),
                    ]}
                    contentStyle={{
                      fontSize: "12px",
                      borderRadius: "6px",
                      borderColor: "#D8DCE3",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#4B5563]">
                Chưa có số liệu
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[9px] font-semibold text-[#4B5563] uppercase">
                Số hóa
              </span>
              <span className="text-sm font-black text-[#111827] tabular-nums">
                {formatVNNumber(totalDigitized)}
              </span>
            </div>
          </div>

          {/* Bảng số liệu đối chiếu bắt buộc (chuẩn ui-ux-pro-max A11y cho Donut) */}
          <div className="sm:col-span-8 space-y-1.5 min-w-0">
            {residencyRows.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => onFilterResidents?.(row.filter)}
                title={(row as { fullLabel?: string }).fullLabel || row.name}
                className="w-full px-2 py-1 rounded-[4px] hover:bg-white border border-transparent hover:border-[#D8DCE3] flex items-center justify-between gap-3 text-xs transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 shrink-0">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: row.color }}
                    aria-hidden="true"
                  />
                  <span className="text-[#374151] font-medium whitespace-nowrap">{row.name}</span>
                </span>
                <span className="inline-flex items-center gap-2 shrink-0 tabular-nums pl-2">
                  <strong className="text-[#111827]">{formatVNNumber(row.value)}</strong>
                  <span className="text-[11px] text-[#4B5563] w-11 text-right">
                    {formatDecimalVN(row.pct, 1)}%
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bar Ngang Cơ cấu Độ tuổi & An sinh (WCAG AAA với LabelList) */}
      <div className="lg:col-span-6 p-3.5 rounded-[6px] border border-[#D8DCE3] bg-[#FAF8F3]/60 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#0B3B70] inline-flex items-center gap-1.5">
            <BarChart3 size={14} aria-hidden="true" />
            <span>Nhóm tuổi &amp; Chính sách</span>
          </h3>
          <button
            type="button"
            onClick={() => onOpenWelfare?.()}
            className="text-[11px] font-bold text-[#9E1B1E] hover:underline cursor-pointer"
          >
            An sinh XH
          </button>
        </div>

        <div
          className="h-[154px] w-full"
          role="img"
          aria-label={`Biểu đồ nhóm tuổi: Lao động ${workingAgeCount}, Trẻ em ${childrenCount}, Cao tuổi ${elderlyCount}, An sinh xã hội ${welfareCount}`}
        >
          <ResponsiveContainer width="100%" height={154}>
            <BarChart
              data={ageCohortData}
              layout="vertical"
              margin={{ top: 4, right: 48, left: 4, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={GOV_CHART_COLORS.grid} horizontal={false} />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="name"
                width={108}
                tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis, fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(val: any) => [`${formatVNNumber(Number(val) || 0)} người`, "Số lượng"]}
                contentStyle={{
                  fontSize: "12px",
                  borderRadius: "6px",
                  borderColor: "#D8DCE3",
                }}
              />
              <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={18} isAnimationActive={false}>
                {ageCohortData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
                <LabelList
                  dataKey="value"
                  position="right"
                  formatter={(v: any) => formatVNNumber(Number(v) || 0)}
                  style={{ fontSize: 11, fontWeight: 700, fill: "#111827" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. BIỂU ĐỒ PHẢN ÁNH 1022 THEO LĨNH VỰC & TRẠNG THÁI (STACKED BAR NGANG)
   ============================================================================ */
export interface Reports1022BreakdownChartProps {
  reports: FieldReport[];
  overdueReportsCount: number;
  onOpenReports: () => void;
}

export const Reports1022BreakdownChart: React.FC<Reports1022BreakdownChartProps> = ({
  reports,
  overdueReportsCount,
  onOpenReports,
}) => {
  const { categoryData, total, resolved, inProgress, received, resolvedRate } = useMemo(() => {
    const map = new Map<
      string,
      { category: string; resolved: number; inProgress: number; received: number; total: number }
    >();
    let resCount = 0;
    let progCount = 0;
    let newCount = 0;

    for (const r of reports || []) {
      const cat = r.category || "Khác";
      if (!map.has(cat)) {
        map.set(cat, { category: cat, resolved: 0, inProgress: 0, received: 0, total: 0 });
      }
      const bucket = map.get(cat)!;
      bucket.total += 1;
      if (r.status === "Đã giải quyết") {
        bucket.resolved += 1;
        resCount += 1;
      } else if (r.status === "Đang xử lý") {
        bucket.inProgress += 1;
        progCount += 1;
      } else {
        bucket.received += 1;
        newCount += 1;
      }
    }

    const sorted = Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
    const totalCount = (reports || []).length;

    return {
      categoryData: sorted,
      total: totalCount,
      resolved: resCount,
      inProgress: progCount,
      received: newCount,
      resolvedRate: totalCount > 0 ? Math.round((resCount / totalCount) * 100) : 100,
    };
  }, [reports]);

  return (
    <section
      aria-labelledby="gov-chart-reports-heading"
      data-testid="gov-chart-reports-1022"
      className="gov-dash-card-red p-4 sm:p-5 flex flex-col justify-between gap-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
        <div>
          <h2
            id="gov-chart-reports-heading"
            className="font-gov-serif text-[15px] font-black uppercase text-[#9E1B1E] inline-flex items-center gap-2"
          >
            <MessageSquare size={16} aria-hidden="true" />
            <span>Phản ánh 1022 theo Lĩnh vực</span>
          </h2>
          <p className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
            Tỷ lệ giải quyết: <strong className="text-[#15803D]">{resolvedRate}%</strong> ({resolved}/{total} hồ sơ)
            {overdueReportsCount > 0 && (
              <span className="text-[#9E1B1E] font-bold"> • {overdueReportsCount} quá hạn SLA</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenReports}
          className="text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <span>Chi tiết 1022</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>

      {/* Dải tóm tắt số liệu A11y */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="px-2.5 py-2 rounded-[4px] bg-[#FAF8F3] border border-[#D8DCE3]">
          <span className="text-[11px] text-[#4B5563] block">Đã giải quyết</span>
          <strong className="text-base font-black text-[#15803D] tabular-nums">{resolved}</strong>
        </div>
        <div className="px-2.5 py-2 rounded-[4px] bg-[#FAF8F3] border border-[#D8DCE3]">
          <span className="text-[11px] text-[#4B5563] block">Đang xử lý</span>
          <strong className="text-base font-black text-[#B45309] tabular-nums">{inProgress}</strong>
        </div>
        <div className="px-2.5 py-2 rounded-[4px] bg-[#FAF8F3] border border-[#D8DCE3]">
          <span className="text-[11px] text-[#4B5563] block">Mới tiếp nhận</span>
          <strong className="text-base font-black text-[#9E1B1E] tabular-nums">{received}</strong>
        </div>
      </div>

      <div
        className="h-[210px] w-full"
        role="img"
        aria-label={`Biểu đồ phản ánh 1022: Tổng ${total}, Đã giải quyết ${resolved}, Đang xử lý ${inProgress}, Mới tiếp nhận ${received}`}
      >
        {categoryData.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#4B5563] bg-[#FAF8F3] rounded-[6px] border border-dashed border-[#D8DCE3]">
            Chưa có hồ sơ phản ánh hiện trường 1022 nào.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={210}>
            <BarChart
              data={categoryData}
              layout="vertical"
              margin={{ top: 6, right: 20, left: 6, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={GOV_CHART_COLORS.grid} horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis }}
              />
              <YAxis
                type="category"
                dataKey="category"
                width={122}
                tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis, fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  fontSize: "12px",
                  borderRadius: "6px",
                  borderColor: "#D8DCE3",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Bar
                dataKey="resolved"
                name="Đã giải quyết"
                stackId="a"
                fill={GOV_CHART_COLORS.green}
                barSize={16}
                isAnimationActive={false}
              />
              <Bar
                dataKey="inProgress"
                name="Đang xử lý"
                stackId="a"
                fill={GOV_CHART_COLORS.gold}
                barSize={16}
                isAnimationActive={false}
              />
              <Bar
                dataKey="received"
                name="Mới tiếp nhận"
                stackId="a"
                fill={GOV_CHART_COLORS.red}
                radius={[0, 3, 3, 0]}
                barSize={16}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
};

/* ============================================================================
   3. BIỂU ĐỒ KINH TẾ, CƠ SỞ LƯU TRÚ & TUÂN THỦ PCCC (BAR ĐỨNG AAA)
   ============================================================================ */
export interface EconomyAndPcccChartProps {
  enterprisesCount: number;
  establishmentsCount: number;
  hostelsCount: number;
  roomsCount: number;
  pcccTotalAlertCount: number;
  pcccNotCertifiedCount: number;
  pcccOverdue180dCount: number;
  onOpenPccc: () => void;
}

export const EconomyAndPcccChart: React.FC<EconomyAndPcccChartProps> = ({
  enterprisesCount,
  establishmentsCount,
  hostelsCount,
  roomsCount,
  pcccTotalAlertCount,
  pcccNotCertifiedCount,
  pcccOverdue180dCount,
  onOpenPccc,
}) => {
  const totalBusinesses = enterprisesCount + establishmentsCount;
  const pcccCompliantCount = Math.max(0, totalBusinesses - pcccTotalAlertCount);
  const pcccRate =
    totalBusinesses > 0 ? Math.round((pcccCompliantCount / totalBusinesses) * 100) : 100;

  const chartData = useMemo(
    () => [
      { name: "Doanh nghiệp", value: enterprisesCount, color: GOV_CHART_COLORS.navy },
      { name: "Hộ kinh doanh", value: establishmentsCount, color: GOV_CHART_COLORS.blue },
      { name: "Nhà trọ lưu trú", value: hostelsCount, color: GOV_CHART_COLORS.gold },
      { name: "Cần rà soát PCCC", value: pcccTotalAlertCount, color: GOV_CHART_COLORS.red },
    ],
    [enterprisesCount, establishmentsCount, hostelsCount, pcccTotalAlertCount]
  );

  return (
    <section
      aria-labelledby="gov-chart-economy-heading"
      data-testid="gov-chart-economy-pccc"
      className="gov-dash-card-navy p-4 sm:p-5 flex flex-col justify-between gap-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
        <div>
          <h2
            id="gov-chart-economy-heading"
            className="font-gov-serif text-[15px] font-black uppercase text-[#0B3B70] inline-flex items-center gap-2"
          >
            <Building2 size={16} aria-hidden="true" />
            <span>Kinh tế Địa bàn &amp; An toàn PCCC</span>
          </h2>
          <p className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
            Đạt chuẩn PCCC: <strong className="text-[#15803D]">{pcccRate}%</strong> •{" "}
            {formatVNNumber(hostelsCount)} cơ sở trọ ({formatVNNumber(roomsCount)} phòng)
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenPccc}
          className="text-xs font-bold text-[#9E1B1E] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <Flame size={13} aria-hidden="true" />
          <span>Rà soát PCCC</span>
        </button>
      </div>

      <div
        className="h-[210px] w-full"
        role="img"
        aria-label={`Biểu đồ kinh tế và PCCC: Doanh nghiệp ${enterprisesCount}, Hộ kinh doanh ${establishmentsCount}, Nhà trọ ${hostelsCount}, Cần rà soát PCCC ${pcccTotalAlertCount}`}
      >
        <ResponsiveContainer width="100%" height={210}>
          <BarChart data={chartData} margin={{ top: 22, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GOV_CHART_COLORS.grid} vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis, fontWeight: 600 }}
              axisLine={{ stroke: "#D8DCE3" }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis }}
              axisLine={false}
              tickLine={false}
              width={36}
            />
            <Tooltip
              formatter={(val: any) => [`${formatVNNumber(Number(val) || 0)} cơ sở`, "Số lượng"]}
              contentStyle={{
                fontSize: "12px",
                borderRadius: "6px",
                borderColor: "#D8DCE3",
              }}
            />
            <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}>
              {chartData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
              <LabelList
                dataKey="value"
                position="top"
                formatter={(v: any) => formatVNNumber(Number(v) || 0)}
                style={{ fontSize: 11, fontWeight: 700, fill: "#111827" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="pt-2 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563] tabular-nums">
        <span>
          Chưa đạt PCCC: <strong className="text-[#9E1B1E]">{pcccNotCertifiedCount}</strong> • Quá hạn tái kiểm &gt;180 ngày:{" "}
          <strong className="text-[#B45309]">{pcccOverdue180dCount}</strong>
        </span>
        <span className="font-semibold text-[#0B3B70]">
          Tổng: {formatVNNumber(totalBusinesses)} cơ sở
        </span>
      </div>
    </section>
  );
};

/* ============================================================================
   4. BIỂU ĐỒ TIẾN ĐỘ NHIỆM VỤ KP3 & CÔNG KHAI THU – CHI – TỒN QUỸ KHU PHỐ
   ============================================================================ */
export interface TasksAndFinanceChartsProps {
  tasks: TaskItem[];
  overdueTasksCount: number;
  totalFundCollected: number;
  totalFundSpent: number;
  netFundBalance: number;
  onOpenTasks: () => void;
  onOpenFinance: () => void;
}

export const TasksAndFinanceCharts: React.FC<TasksAndFinanceChartsProps> = ({
  tasks,
  overdueTasksCount,
  totalFundCollected,
  totalFundSpent,
  netFundBalance,
  onOpenTasks,
  onOpenFinance,
}) => {
  const { taskStatusData, totalTasks, completedTasks, completionRate } = useMemo(() => {
    let completed = 0;
    let awaitingReview = 0;
    let inProgress = 0;
    let pending = 0;

    for (const t of tasks || []) {
      if (t.status === "Hoàn thành") completed += 1;
      else if (t.status === "Chờ nghiệm thu") awaitingReview += 1;
      else if (t.status === "Đang thực hiện") inProgress += 1;
      else pending += 1;
    }

    const total = (tasks || []).length;
    return {
      totalTasks: total,
      completedTasks: completed,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 100,
      taskStatusData: [
        { name: "Hoàn thành", value: completed, color: GOV_CHART_COLORS.green },
        { name: "Chờ nghiệm thu", value: awaitingReview, color: GOV_CHART_COLORS.navy },
        { name: "Đang thực hiện", value: inProgress, color: GOV_CHART_COLORS.gold },
        { name: "Chưa thực hiện", value: pending, color: GOV_CHART_COLORS.slate },
      ],
    };
  }, [tasks]);

  const financeData = useMemo(
    () => [
      {
        name: "Tổng Thu Quỹ",
        value: Math.max(0, totalFundCollected),
        color: GOV_CHART_COLORS.navy,
      },
      {
        name: "Tổng Chi Quỹ",
        value: Math.max(0, totalFundSpent),
        color: GOV_CHART_COLORS.red,
      },
      {
        name: "Tồn Quỹ Hiện tại",
        value: netFundBalance,
        color: netFundBalance >= 0 ? GOV_CHART_COLORS.green : GOV_CHART_COLORS.red,
      },
    ],
    [totalFundCollected, totalFundSpent, netFundBalance]
  );

  const hasNegativeBalance = netFundBalance < 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 4A: Biểu đồ Tiến độ Nhiệm vụ Khu phố 3 */}
      <section
        aria-labelledby="gov-chart-tasks-heading"
        data-testid="gov-chart-tasks"
        className="lg:col-span-6 gov-dash-card-navy p-4 sm:p-5 flex flex-col justify-between gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
          <div>
            <h2
              id="gov-chart-tasks-heading"
              className="font-gov-serif text-[15px] font-black uppercase text-[#0B3B70] inline-flex items-center gap-2"
            >
              <CheckSquare size={16} aria-hidden="true" />
              <span>Tiến độ Nhiệm vụ Khu phố 3</span>
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
              Hoàn thành: <strong className="text-[#15803D]">{completionRate}%</strong> ({completedTasks}/{totalTasks} đầu việc)
              {overdueTasksCount > 0 && (
                <span className="text-[#9E1B1E] font-bold"> • {overdueTasksCount} trễ hạn</span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTasks}
            className="text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>Quản lý Nhiệm vụ</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        <div
          className="h-[195px] w-full"
          role="img"
          aria-label={`Biểu đồ tiến độ nhiệm vụ: Tổng ${totalTasks}, Hoàn thành ${completedTasks}, Tỷ lệ ${completionRate}%`}
        >
          <ResponsiveContainer width="100%" height={195}>
            <BarChart data={taskStatusData} margin={{ top: 20, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={GOV_CHART_COLORS.grid} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis, fontWeight: 600 }}
                axisLine={{ stroke: "#D8DCE3" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis }}
                axisLine={false}
                tickLine={false}
                width={32}
              />
              <Tooltip
                formatter={(val: any) => [`${formatVNNumber(Number(val) || 0)} đầu việc`, "Số lượng"]}
                contentStyle={{
                  fontSize: "12px",
                  borderRadius: "6px",
                  borderColor: "#D8DCE3",
                }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={42} isAnimationActive={false}>
                {taskStatusData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
                <LabelList
                  dataKey="value"
                  position="top"
                  formatter={(v: any) => formatVNNumber(Number(v) || 0)}
                  style={{ fontSize: 11, fontWeight: 700, fill: "#111827" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 4B: Biểu đồ Công khai Thu – Chi – Tồn Quỹ Khu phố */}
      <section
        aria-labelledby="gov-chart-finance-heading"
        data-testid="gov-chart-finance"
        className="lg:col-span-6 gov-dash-card-red p-4 sm:p-5 flex flex-col justify-between gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
          <div>
            <h2
              id="gov-chart-finance-heading"
              className="font-gov-serif text-[15px] font-black uppercase text-[#9E1B1E] inline-flex items-center gap-2"
            >
              <Coins size={16} aria-hidden="true" />
              <span>Công khai Thu – Chi Quỹ Khu phố</span>
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
              Số dư tồn quỹ hiện hành:{" "}
              <strong className={netFundBalance >= 0 ? "text-[#15803D]" : "text-[#9E1B1E]"}>
                {formatVNNumber(netFundBalance)}đ
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenFinance}
            className="text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>Sổ Quỹ &amp; VietQR</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        <div
          className="h-[195px] w-full"
          role="img"
          aria-label={`Biểu đồ Quỹ Khu phố: Tổng thu ${formatVNNumber(totalFundCollected)} đồng, Tổng chi ${formatVNNumber(totalFundSpent)} đồng, Tồn quỹ ${formatVNNumber(netFundBalance)} đồng`}
        >
          <ResponsiveContainer width="100%" height={195}>
            <BarChart
              data={financeData}
              margin={{ top: 20, right: 12, left: 6, bottom: hasNegativeBalance ? 16 : 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={GOV_CHART_COLORS.grid} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis, fontWeight: 600 }}
                axisLine={{ stroke: "#D8DCE3" }}
                tickLine={false}
              />
              <YAxis
                domain={hasNegativeBalance ? ["auto", "auto"] : [0, "auto"]}
                tickFormatter={(v) => formatCompactMillions(Number(v) || 0)}
                tick={{ fontSize: 11, fill: GOV_CHART_COLORS.axis }}
                axisLine={false}
                tickLine={false}
                width={54}
              />
              {hasNegativeBalance && (
                <ReferenceLine y={0} stroke="#374151" strokeWidth={1.25} />
              )}
              <Tooltip
                formatter={(val: any) => [`${formatVNNumber(Number(val) || 0)}đ`, "Số tiền"]}
                contentStyle={{
                  fontSize: "12px",
                  borderRadius: "6px",
                  borderColor: "#D8DCE3",
                }}
              />
              <Bar
                dataKey="value"
                radius={[4, 4, 0, 0]}
                maxBarSize={52}
                isAnimationActive={false}
              >
                {financeData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
                <LabelList
                  dataKey="value"
                  position="top"
                  formatter={(v: any) => formatCompactMillions(Number(v) || 0)}
                  style={{ fontSize: 11, fontWeight: 700, fill: "#111827" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
