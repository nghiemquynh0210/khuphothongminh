import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Bot,
  Building2,
  Calendar,
  CalendarCheck,
  Coins,
  FileText,
  Heart,
  Home,
  Info,
  LayoutDashboard,
  Map,
  MessageSquare,
  Newspaper,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Store,
  Users,
  X,
} from "lucide-react";
import {
  ActiveTab,
  AdministrativeForm,
  Association,
  Business,
  CommunityEvent,
  FieldReport,
  Household,
  LocalNews,
  Resident,
  ScheduleEvent,
  TaskItem,
} from "../../types";
import {
  getBusinessDetailPath,
  getDashboardExtensionPath,
  getEnterpriseDetailPath,
  getEventDetailPath,
  getHouseholdDetailPath,
  getNewsDetailPath,
  getPartyMemberDetailPath,
  getReportDetailPath,
  getResidentDetailPath,
  getTaskDetailPath,
  navigate,
} from "../../routes";
import {
  formatShortRecordId,
  isEnterpriseRecord,
  maskCccd,
} from "../../utils/kp3Utils";
import { normalizeSearchVietnamese } from "../../utils/specialSupervisionUtils";
import { getDaysUntilDate } from "../../utils/operationalAlerts";
import { getSlaStatus } from "../../data/reportConfig";
import { getStoredAssociations } from "../../data/associationsData";

export type QuickCommandGroup =
  | "Cư dân KP3"
  | "Sổ Hộ khẩu"
  | "Cơ sở kinh doanh & Nhà trọ"
  | "Doanh nghiệp (DNNVV)"
  | "Phản ánh 1022"
  | "Biểu mẫu hành chính"
  | "Nhiệm vụ & Lịch công tác"
  | "Chi hội & Cán bộ KP3"
  | "Tin tức & Sự kiện"
  | "Thao tác nhanh"
  | "Phân hệ điều hành";

export interface QuickCommandItem {
  id: string;
  group: QuickCommandGroup;
  label: string;
  description: string;
  path: string;
  tab: ActiveTab;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  badge?: string;
  badgeTone?: "rose" | "amber" | "emerald" | "indigo";
  staffOnly?: boolean;
}

const COMMAND_ITEMS: QuickCommandItem[] = [
  {
    id: "act-new-report",
    group: "Thao tác nhanh",
    label: "Tạo hồ sơ Phản ánh 1022 mới",
    description: "Ghi nhận sự cố hiện trường kèm ảnh Timemark GPS",
    path: "/dashboard/reports/new",
    tab: "reports",
    icon: Plus,
  },
  {
    id: "act-new-resident",
    group: "Thao tác nhanh",
    label: "Thêm Nhân khẩu mới",
    description: "Khai báo công dân thường trú / tạm trú vào CSDL KP3",
    path: "/dashboard/residents/new",
    tab: "residents",
    icon: Plus,
    staffOnly: true,
  },
  {
    id: "act-new-household",
    group: "Thao tác nhanh",
    label: "Lập Sổ Hộ khẩu điện tử mới",
    description: "Tạo mới hồ sơ hộ gia đình và trích lục địa chính",
    path: "/dashboard/households/new",
    tab: "households",
    icon: Plus,
    staffOnly: true,
  },
  {
    id: "act-new-enterprise",
    group: "Thao tác nhanh",
    label: "Đăng ký Doanh nghiệp (DNNVV) mới",
    description: "Tạo hồ sơ pháp nhân, MST và liên kết sổ đỏ OCR",
    path: "/dashboard/enterprises/new",
    tab: "enterprises",
    icon: Plus,
    staffOnly: true,
  },
  {
    id: "act-new-business",
    group: "Thao tác nhanh",
    label: "Thêm Cơ sở kinh doanh / Nhà trọ mới",
    description: "Cập nhật hộ kinh doanh cá thể hoặc cơ sở lưu trú",
    path: "/dashboard/businesses/new",
    tab: "businesses",
    icon: Plus,
    staffOnly: true,
  },
  {
    id: "act-new-task",
    group: "Thao tác nhanh",
    label: "Giao nhiệm vụ công tác mới",
    description: "Phân công việc cho các tổ tự quản và cán bộ KP3",
    path: "/dashboard/tasks/new",
    tab: "tasks",
    icon: Plus,
    staffOnly: true,
  },
  {
    id: "mod-dashboard",
    group: "Phân hệ điều hành",
    label: "Bảng Điều hành Tổng quan",
    description: "Chỉ số KPI thời gian thực toàn địa bàn Khu phố 3",
    path: getDashboardExtensionPath("dashboard"),
    tab: "dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "mod-residents",
    group: "Phân hệ điều hành",
    label: "Quản lý Dân cư",
    description: "Nhân khẩu thường trú & tạm trú toàn KP3, cảnh báo hết hạn",
    path: getDashboardExtensionPath("residents"),
    tab: "residents",
    icon: Users,
    staffOnly: true,
  },
  {
    id: "mod-households",
    group: "Phân hệ điều hành",
    label: "Quản lý Hộ khẩu",
    description: "Sổ hộ tịch điện tử, tự nhận diện hộ & cây phả hệ",
    path: getDashboardExtensionPath("households"),
    tab: "households",
    icon: Home,
    staffOnly: true,
  },
  {
    id: "mod-enterprises",
    group: "Phân hệ điều hành",
    label: "Quản lý Doanh nghiệp (DNNVV)",
    description: "Hồ sơ pháp nhân, quy mô lao động NĐ 80/2021 & kiến nghị",
    path: getDashboardExtensionPath("enterprises"),
    tab: "enterprises",
    icon: Building2,
  },
  {
    id: "mod-businesses",
    group: "Phân hệ điều hành",
    label: "Cơ sở Kinh doanh & Nhà trọ",
    description: "Hộ cá thể, PCCC và cơ sở lưu trú trên địa bàn",
    path: getDashboardExtensionPath("businesses"),
    tab: "businesses",
    icon: Store,
  },
  {
    id: "mod-gis",
    group: "Phân hệ điều hành",
    label: "Bản đồ Số GIS Khu phố 3",
    description: "Không gian địa lý, ranh giới mốc và định vị Timemark",
    path: getDashboardExtensionPath("gis"),
    tab: "gis",
    icon: Map,
  },
  {
    id: "mod-reports",
    group: "Phân hệ điều hành",
    label: "Phản ánh hiện trường 1022",
    description: "Tiếp nhận, điều phối theo SLA và nghiệm thu ảnh Trước–Sau",
    path: getDashboardExtensionPath("reports"),
    tab: "reports",
    icon: MessageSquare,
  },
  {
    id: "mod-tasks",
    group: "Phân hệ điều hành",
    label: "Lịch công tác & Nhiệm vụ",
    description: "Bảng Kanban giao việc, lịch họp và nhắc việc định kỳ",
    path: getDashboardExtensionPath("tasks"),
    tab: "tasks",
    icon: CalendarCheck,
  },
  {
    id: "mod-ai",
    group: "Phân hệ điều hành",
    label: "Trợ lý AI Khu phố 3",
    description: "Hỏi đáp thủ tục hành chính và tra cứu số liệu điều hành",
    path: getDashboardExtensionPath("ai"),
    tab: "ai",
    icon: Bot,
  },
  {
    id: "mod-party",
    group: "Phân hệ điều hành",
    label: "Quản lý Chi bộ & Đoàn thể",
    description: "Danh sách đảng viên, ban công tác mặt trận và các chi hội",
    path: getDashboardExtensionPath("party"),
    tab: "party",
    icon: ShieldAlert,
  },
  {
    id: "mod-welfare",
    group: "Phân hệ điều hành",
    label: "An sinh Xã hội",
    description: "Người có công, bảo trợ xã hội, đợt trao quà & cứu trợ nóng",
    path: getDashboardExtensionPath("welfare"),
    tab: "welfare",
    icon: Heart,
  },
  {
    id: "mod-cultural",
    group: "Phân hệ điều hành",
    label: "Tin tức & Sự kiện cộng đồng",
    description: "Bản tin khu phố, thông báo hành chính và phong trào",
    path: getDashboardExtensionPath("cultural"),
    tab: "cultural",
    icon: Newspaper,
  },
  {
    id: "mod-finance",
    group: "Phân hệ điều hành",
    label: "Quỹ Khu phố & VietQR",
    description: "Sổ thu chi minh bạch, biên lai đóng quỹ và đối soát",
    path: getDashboardExtensionPath("finance"),
    tab: "finance",
    icon: Coins,
  },
  {
    id: "mod-forms",
    group: "Phân hệ điều hành",
    label: "Kho Biểu mẫu Hành chính",
    description: "Tải biểu mẫu CT01, xác nhận cư trú, kinh doanh (.DOCX)",
    path: getDashboardExtensionPath("forms"),
    tab: "forms",
    icon: FileText,
  },
  {
    id: "mod-plan",
    group: "Phân hệ điều hành",
    label: "Kiến trúc Đề án & CSDL",
    description: "Tổng quan thiết kế hệ thống đô thị thông minh KP3",
    path: getDashboardExtensionPath("plan"),
    tab: "plan",
    icon: Info,
  },
  {
    id: "mod-settings",
    group: "Phân hệ điều hành",
    label: "Cấu hình & Phê duyệt Cán bộ",
    description: "Phân quyền RBAC, duyệt tài khoản cán bộ và cấu hình cổng",
    path: getDashboardExtensionPath("settings"),
    tab: "settings",
    icon: Settings,
    staffOnly: true,
  },
];

export interface QuickCommandModalProps {
  isOpen: boolean;
  onClose: () => void;
  isStaff: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  residents?: Resident[];
  households?: Household[];
  businesses?: Business[];
  reports?: FieldReport[];
  tasks?: TaskItem[];
  schedules?: ScheduleEvent[];
  forms?: AdministrativeForm[];
  newsList?: LocalNews[];
  communityEvents?: CommunityEvent[];
  associations?: Association[];
}

const ORDERED_GROUPS: QuickCommandGroup[] = [
  "Cư dân KP3",
  "Sổ Hộ khẩu",
  "Cơ sở kinh doanh & Nhà trọ",
  "Doanh nghiệp (DNNVV)",
  "Phản ánh 1022",
  "Biểu mẫu hành chính",
  "Nhiệm vụ & Lịch công tác",
  "Chi hội & Cán bộ KP3",
  "Tin tức & Sự kiện",
  "Thao tác nhanh",
  "Phân hệ điều hành",
];

const BADGE_TONE_CLASSES: Record<NonNullable<QuickCommandItem["badgeTone"]>, string> = {
  rose: "bg-rose-50 text-rose-700 border-rose-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
  indigo: "bg-indigo-50 text-indigo-800 border-indigo-200",
};

export function QuickCommandModal({
  isOpen,
  onClose,
  isStaff,
  onSelectTab,
  residents = [],
  households = [],
  businesses = [],
  reports = [],
  tasks = [],
  schedules = [],
  forms = [],
  newsList = [],
  communityEvents = [],
  associations,
}: QuickCommandModalProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const effectiveAssociations = useMemo(() => {
    if (associations && associations.length > 0) return associations;
    return isOpen ? getStoredAssociations() : [];
  }, [associations, isOpen]);

  const filteredItems = useMemo(() => {
    const q = normalizeSearchVietnamese(deferredQuery);

    const matchedCommands = COMMAND_ITEMS.filter((item) => {
      if (item.staffOnly && !isStaff) return false;
      if (!q) return true;
      return (
        normalizeSearchVietnamese(item.label).includes(q) ||
        normalizeSearchVietnamese(item.description).includes(q) ||
        item.path.toLowerCase().includes(q)
      );
    });

    if (q.length < 2) {
      return matchedCommands;
    }

    const liveEntityResults: QuickCommandItem[] = [];

    // 1. Cư dân KP3 (tối đa 5 kết quả, chỉ dành cho cán bộ)
    if (isStaff && residents.length > 0) {
      let resCount = 0;
      for (let i = 0; i < residents.length && resCount < 5; i++) {
        const r = residents[i];
        const match =
          normalizeSearchVietnamese(r.fullName || "").includes(q) ||
          (r.cccd || "").toLowerCase().includes(q) ||
          (r.phone ? r.phone.toLowerCase().includes(q) : false) ||
          normalizeSearchVietnamese(r.address || "").includes(q);
        if (match) {
          let badge: string | undefined;
          let badgeTone: QuickCommandItem["badgeTone"];
          if (r.status === "Tạm trú" && r.temporaryExpDate) {
            const daysLeft = getDaysUntilDate(r.temporaryExpDate);
            if (daysLeft !== null && daysLeft < 0) {
              badge = "Quá hạn TT";
              badgeTone = "rose";
            } else if (daysLeft !== null && daysLeft <= 15) {
              badge = `Khẩn ≤${daysLeft}N`;
              badgeTone = "amber";
            }
          }
          liveEntityResults.push({
            id: `res-${r.id}`,
            group: "Cư dân KP3",
            label: `${r.fullName} (${r.status})`,
            description: `CCCD: ${maskCccd(r.cccd, false)}${
              r.phone && r.phone !== "N/A" ? ` • SĐT: ${r.phone}` : ""
            } • ${r.address}`,
            path: getResidentDetailPath(r.id),
            tab: "residents",
            icon: Users,
            badge,
            badgeTone,
            staffOnly: true,
          });
          resCount++;
        }
      }
    }

    // 2. Sổ Hộ khẩu (tối đa 5 kết quả, chỉ dành cho cán bộ)
    if (isStaff && households.length > 0) {
      let hhCount = 0;
      for (let i = 0; i < households.length && hhCount < 5; i++) {
        const h = households[i];
        const match =
          normalizeSearchVietnamese(h.code || "").includes(q) ||
          normalizeSearchVietnamese(h.ownerName || "").includes(q) ||
          normalizeSearchVietnamese(h.address || "").includes(q) ||
          Boolean(
            h.members?.some(
              (m) =>
                normalizeSearchVietnamese(m.name || "").includes(q) ||
                (m.cccd || "").toLowerCase().includes(q)
            )
          );
        if (match) {
          liveEntityResults.push({
            id: `hh-${h.id}`,
            group: "Sổ Hộ khẩu",
            label: `${h.code} — Chủ hộ: ${h.ownerName}`,
            description: `${h.type || "Thường trú"} • ${h.memberCount} nhân khẩu • ${h.address}`,
            path: getHouseholdDetailPath(h.id),
            tab: "households",
            icon: Home,
            staffOnly: true,
          });
          hhCount++;
        }
      }
    }

    // 3 & 4. Cơ sở kinh doanh / Nhà trọ AND Doanh nghiệp (DNNVV) (tối đa 4 mỗi nhóm)
    if (businesses.length > 0) {
      let smallBizCount = 0;
      let enterpriseCount = 0;
      for (let i = 0; i < businesses.length && (smallBizCount < 4 || enterpriseCount < 4); i++) {
        const b = businesses[i];
        const match =
          normalizeSearchVietnamese(b.name || "").includes(q) ||
          Boolean(b.taxCode && b.taxCode.toLowerCase().includes(q)) ||
          Boolean(b.licenseNumber && b.licenseNumber.toLowerCase().includes(q)) ||
          Boolean(b.owner && normalizeSearchVietnamese(b.owner).includes(q)) ||
          Boolean(b.legalRepresentative && normalizeSearchVietnamese(b.legalRepresentative).includes(q)) ||
          normalizeSearchVietnamese(b.address || "").includes(q);
        if (!match) continue;

        const isEnt = isEnterpriseRecord(b);
        if (isEnt && enterpriseCount < 4) {
          liveEntityResults.push({
            id: `ent-${b.id}`,
            group: "Doanh nghiệp (DNNVV)",
            label: b.name,
            description: `MST: ${b.taxCode || b.licenseNumber || "—"} • ĐDPL: ${
              b.legalRepresentative || b.owner || "—"
            } • ${b.address}`,
            path: getEnterpriseDetailPath(b.id),
            tab: "enterprises",
            icon: Building2,
            badge: b.safetyCertified !== true ? "Chưa PCCC" : undefined,
            badgeTone: b.safetyCertified !== true ? "amber" : undefined,
          });
          enterpriseCount++;
        } else if (!isEnt && smallBizCount < 4) {
          liveEntityResults.push({
            id: `biz-${b.id}`,
            group: "Cơ sở kinh doanh & Nhà trọ",
            label: b.name,
            description: `${
              b.isAccommodation
                ? `Nhà trọ (${b.soPhong || 0} phòng)`
                : b.type || "Hộ KD"
            } • Chủ CS: ${b.owner || "—"} • ${b.address}`,
            path: getBusinessDetailPath(b.id),
            tab: "businesses",
            icon: Store,
            badge: b.safetyCertified !== true ? "Rà soát PCCC" : undefined,
            badgeTone: b.safetyCertified !== true ? "amber" : undefined,
          });
          smallBizCount++;
        }
      }
    }

    // 5. Phản ánh 1022 (tối đa 5 kết quả)
    if (reports.length > 0) {
      let repCount = 0;
      for (let i = 0; i < reports.length && repCount < 5; i++) {
        const rep = reports[i];
        const shortCode = formatShortRecordId(rep.id, "PA");
        const match =
          (rep.id || "").toLowerCase().includes(q) ||
          shortCode.toLowerCase().includes(q) ||
          normalizeSearchVietnamese(rep.title || "").includes(q) ||
          normalizeSearchVietnamese(rep.location || "").includes(q) ||
          normalizeSearchVietnamese(rep.category || "").includes(q);
        if (match) {
          const sla = getSlaStatus(rep);
          liveEntityResults.push({
            id: `rep-${rep.id}`,
            group: "Phản ánh 1022",
            label: `[${shortCode}] ${rep.title}`,
            description: `${rep.status} • ${rep.category} • ${rep.location}`,
            path: getReportDetailPath(rep.id),
            tab: "reports",
            icon: MessageSquare,
            badge: sla.state === "overdue" ? "Trễ SLA" : undefined,
            badgeTone: sla.state === "overdue" ? "rose" : undefined,
          });
          repCount++;
        }
      }
    }

    // 6. Biểu mẫu hành chính (tối đa 5 kết quả)
    if (forms.length > 0) {
      let formCount = 0;
      for (let i = 0; i < forms.length && formCount < 5; i++) {
        const f = forms[i];
        const match =
          normalizeSearchVietnamese(f.code || "").includes(q) ||
          normalizeSearchVietnamese(f.title || "").includes(q) ||
          normalizeSearchVietnamese(f.category || "").includes(q) ||
          normalizeSearchVietnamese(f.description || "").includes(q);
        if (match) {
          liveEntityResults.push({
            id: `form-${f.id}`,
            group: "Biểu mẫu hành chính",
            label: `[${f.code}] ${f.title}`,
            description: `${f.category} • ${f.issuingBody} • ${f.fileFormat}`,
            path: `/dashboard/forms?search=${encodeURIComponent(f.code)}`,
            tab: "forms",
            icon: FileText,
            badge: f.code,
            badgeTone: "emerald",
          });
          formCount++;
        }
      }
    }

    // 7. Nhiệm vụ & Lịch công tác (tối đa 5 kết quả, chỉ dành cho cán bộ)
    if (isStaff) {
      let taskOpsCount = 0;
      for (let i = 0; i < tasks.length && taskOpsCount < 4; i++) {
        const t = tasks[i];
        const match =
          (t.id || "").toLowerCase().includes(q) ||
          normalizeSearchVietnamese(t.title || "").includes(q) ||
          normalizeSearchVietnamese(t.unit || "").includes(q) ||
          normalizeSearchVietnamese(t.assignee?.name || "").includes(q);
        if (match) {
          liveEntityResults.push({
            id: `task-${t.id}`,
            group: "Nhiệm vụ & Lịch công tác",
            label: t.title,
            description: `${t.status} • Ưu tiên: ${t.priority} • Đơn vị: ${t.unit}${t.deadline ? ` • Hạn ${t.deadline}` : ""}`,
            path: getTaskDetailPath(t.id),
            tab: "tasks",
            icon: CalendarCheck,
            staffOnly: true,
          });
          taskOpsCount++;
        }
      }

      for (let i = 0; i < schedules.length && taskOpsCount < 6; i++) {
        const s = schedules[i];
        const match =
          normalizeSearchVietnamese(s.title || "").includes(q) ||
          normalizeSearchVietnamese(s.type || "").includes(q) ||
          normalizeSearchVietnamese(s.location || "").includes(q) ||
          normalizeSearchVietnamese(s.host || "").includes(q) ||
          (s.date || "").toLowerCase().includes(q);
        if (match) {
          liveEntityResults.push({
            id: `sch-${s.id}`,
            group: "Nhiệm vụ & Lịch công tác",
            label: `[Lịch] ${s.title}`,
            description: `${s.date}${s.time ? ` (${s.time})` : ""} • ${s.location} • Chủ trì: ${s.host}`,
            path: "/dashboard/tasks?subtab=schedules",
            tab: "tasks",
            icon: Calendar,
            badge: "Lịch họp",
            badgeTone: "indigo",
            staffOnly: true,
          });
          taskOpsCount++;
        }
      }
    }

    // 8. Chi hội & Cán bộ KP3 (tối đa 5 kết quả)
    if (effectiveAssociations.length > 0) {
      let assocCount = 0;
      for (let i = 0; i < effectiveAssociations.length && assocCount < 5; i++) {
        const assoc = effectiveAssociations[i];
        const assocMatched =
          normalizeSearchVietnamese(assoc.name || "").includes(q) ||
          normalizeSearchVietnamese(assoc.leaderName || "").includes(q);

        if (assocMatched) {
          liveEntityResults.push({
            id: `assoc-${assoc.id}`,
            group: "Chi hội & Cán bộ KP3",
            label: assoc.name,
            description: `${assoc.category} • Phụ trách: ${assoc.leaderName} (${assoc.members?.length || 0} thành viên)`,
            path: "/dashboard/party",
            tab: "party",
            icon: ShieldAlert,
          });
          assocCount++;
        }

        for (const m of assoc.members || []) {
          if (assocCount >= 5) break;
          const memMatch =
            normalizeSearchVietnamese(m.fullName || "").includes(q) ||
            normalizeSearchVietnamese(m.role || "").includes(q) ||
            (m.phone ? m.phone.toLowerCase().includes(q) : false);
          if (memMatch) {
            liveEntityResults.push({
              id: `mem-${assoc.id}-${m.id}`,
              group: "Chi hội & Cán bộ KP3",
              label: `${m.fullName} — ${m.role}`,
              description: `${assoc.name}${m.phone ? ` • SĐT: ${m.phone}` : ""}`,
              path:
                isStaff && m.cccd
                  ? getPartyMemberDetailPath(m.cccd, assoc.id)
                  : "/dashboard/party",
              tab: "party",
              icon: Users,
            });
            assocCount++;
          }
        }
      }
    }

    // 9. Tin tức & Sự kiện cộng đồng (tối đa 5 kết quả)
    {
      let mediaCount = 0;
      for (let i = 0; i < newsList.length && mediaCount < 3; i++) {
        const n = newsList[i];
        const match =
          normalizeSearchVietnamese(n.title || "").includes(q) ||
          normalizeSearchVietnamese(n.category || "").includes(q) ||
          normalizeSearchVietnamese(n.summary || "").includes(q) ||
          normalizeSearchVietnamese(n.author || "").includes(q);
        if (match) {
          liveEntityResults.push({
            id: `news-${n.id}`,
            group: "Tin tức & Sự kiện",
            label: n.title,
            description: `Bản tin • ${n.category} • ${n.date}`,
            path: getNewsDetailPath(n.id),
            tab: "cultural",
            icon: Newspaper,
            badge: "Tin tức",
            badgeTone: "emerald",
          });
          mediaCount++;
        }
      }
      for (let i = 0; i < communityEvents.length && mediaCount < 5; i++) {
        const ev = communityEvents[i];
        const match =
          normalizeSearchVietnamese(ev.title || "").includes(q) ||
          normalizeSearchVietnamese(ev.organizer || "").includes(q) ||
          normalizeSearchVietnamese(ev.location || "").includes(q) ||
          normalizeSearchVietnamese(ev.description || "").includes(q);
        if (match) {
          liveEntityResults.push({
            id: `ev-${ev.id}`,
            group: "Tin tức & Sự kiện",
            label: ev.title,
            description: `Sự kiện (${ev.status}) • ${ev.dateTime} • ${ev.location}`,
            path: getEventDetailPath(ev.id),
            tab: "cultural",
            icon: Calendar,
            badge: "Sự kiện",
            badgeTone: "indigo",
          });
          mediaCount++;
        }
      }
    }

    return [...liveEntityResults, ...matchedCommands];
  }, [
    deferredQuery,
    isStaff,
    residents,
    households,
    businesses,
    reports,
    tasks,
    schedules,
    forms,
    newsList,
    communityEvents,
    effectiveAssociations,
  ]);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
      const t = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleTrigger = (item: QuickCommandItem) => {
    onSelectTab(item.tab);
    navigate(item.path);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((idx) =>
          filteredItems.length > 0 ? (idx + 1) % filteredItems.length : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((idx) =>
          filteredItems.length > 0
            ? (idx - 1 + filteredItems.length) % filteredItems.length
            : 0
        );
      } else if (e.key === "Enter" && filteredItems[activeIndex]) {
        e.preventDefault();
        handleTrigger(filteredItems[activeIndex]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, filteredItems, activeIndex]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm liên thông toàn hệ thống và chuyển nhanh phân hệ"
      className="fixed inset-0 z-[110] flex items-start justify-center pt-12 sm:pt-20 px-3 sm:px-4 bg-slate-950/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
          <Search size={18} className="text-emerald-700 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            id="quick-command-search-input"
            name="quickCommandQuery"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm xuyên 9 phân hệ: cư dân, hộ khẩu, nhà trọ, DN, 1022, CT01, nhiệm vụ, cán bộ, tin tức..."
            aria-label="Nhập từ khóa tìm kiếm liên thông toàn hệ thống"
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none min-w-0"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại tìm nhanh"
            className="min-w-11 min-h-11 sm:min-w-9 sm:min-h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[62vh] overflow-y-auto p-2 space-y-3 evon-scroll">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Không tìm thấy hồ sơ, biểu mẫu, cán bộ hoặc phân hệ khớp với &quot;{query}&quot;.
            </div>
          ) : (
            ORDERED_GROUPS.map((groupName) => {
              const groupItems = filteredItems.filter((i) => i.group === groupName);
              if (groupItems.length === 0) return null;
              return (
                <div key={groupName} className="space-y-1">
                  <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <span>{groupName}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {groupItems.length}
                    </span>
                  </div>
                  {groupItems.map((item) => {
                    const globalIdx = filteredItems.indexOf(item);
                    const isHighlighted = globalIdx === activeIndex;
                    const IconComp = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                        onClick={() => handleTrigger(item)}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                          isHighlighted
                            ? "bg-emerald-50 text-emerald-950 border border-emerald-200"
                            : "text-slate-800 hover:bg-slate-50 border border-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                              isHighlighted
                                ? "bg-emerald-600 text-white border-emerald-700"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            <IconComp size={15} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs sm:text-sm font-semibold truncate">
                                {item.label}
                              </span>
                              {item.badge && (
                                <span
                                  className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    BADGE_TONE_CLASSES[item.badgeTone || "emerald"]
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {item.description}
                            </div>
                          </div>
                        </div>
                        <ArrowRight
                          size={14}
                          className={`shrink-0 ${
                            isHighlighted ? "text-emerald-700" : "text-slate-400"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>↑↓ Di chuyển • Enter Mở ngay • Esc Đóng • Tìm liên thông 9 phân hệ</span>
          <span className="font-mono font-semibold text-slate-600">Ctrl + K</span>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}

export default QuickCommandModal;
