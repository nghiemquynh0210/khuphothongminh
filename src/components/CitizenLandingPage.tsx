import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  Calendar,
  ChevronRight,
  Clock,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  Home,
  Info,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquare,
  Newspaper,
  Phone,
  Play,
  PlayCircle,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import {
  AdministrativeForm,
  CommunityEvent,
  FieldReport,
  LandingConfig,
  LocalNews,
  ScheduleEvent,
} from "../types";
import { loadSchedulesFromDb } from "../utils/supabaseSync";
import { normalizeSearchVietnamese } from "../utils/specialSupervisionUtils";
import { downloadOfficialDocx } from "../utils/docxExport";
import CitizenFooter from "./landing/CitizenFooter";
import CitizenFormsSection from "./landing/CitizenFormsSection";
import CitizenHeader from "./landing/CitizenHeader";
import CitizenLeadershipSection from "./landing/CitizenLeadershipSection";
import CitizenAboutKP3Section from "./landing/CitizenAboutKP3Section";
import CitizenModals from "./landing/CitizenModals";
import { PublicHostelCheckinModal } from "./landing/PublicHostelCheckinModal";
import CitizenNewsSection from "./landing/CitizenNewsSection";
import CitizenQuickServices from "./landing/CitizenQuickServices";
import CitizenReflectionSection from "./landing/CitizenReflectionSection";
import CitizenScheduleSection from "./landing/CitizenScheduleSection";
import {
  getNewsImage,
  getNewsReadTime,
  getNewsSummary,
  hasYouTubeVideo,
  normalizeNewsAuthor,
} from "./news/newsHelpers";
import {
  DEFAULT_LANDING_CONFIG,
  LandingRoute,
  NAV_ITEMS,
  VERIFIED_LEADERSHIP,
  ROUTES,
  Link,
  getRouteFromPath,
  getPathFromRoute,
  navigate,
  useCurrentPath,
} from "./landing/landingConstants";
import { Button } from "./ui/Button";
import { Badge } from "./ui/badge";
import { cn } from "../lib/utils";

export interface CitizenLandingPageProps {
  reports: FieldReport[];
  forms: AdministrativeForm[];
  events: CommunityEvent[];
  publicSchedules?: ScheduleEvent[];
  news?: LocalNews[];
  residents?: any[];
  households?: any[];
  businesses?: any[];
  onAddReport: (newReport: FieldReport) => void | Promise<boolean | void>;
  onOpenStaffLogin?: () => void;
  onSwitchToCanBo?: () => void;
  onNavigateToTab: (tab: any) => void;
  isAdmin?: boolean;
  isStaff?: boolean;
  adminName?: string;
  landingConfig?: LandingConfig;
  onUpdateLandingConfig?: (next: LandingConfig) => void;
  onAddNews?: (item: LocalNews) => void;
  onUpdateNews?: (item: LocalNews) => void;
  onDeleteNews?: (id: string) => void;
  onRefreshNews?: () => void;
  onAddEvent?: (item: CommunityEvent) => void;
  onUpdateEvent?: (item: CommunityEvent) => void;
  onDeleteEvent?: (id: string) => void;
  onOpenDashboard?: () => void;
  onLogoutAdmin?: () => void;
}

const UPPER_AGENCY_LINKS = [
  {
    title: "Không gian số Đảng ủy Phường An Phú",
    desc: "Cổng thông tin chuyển đổi số nhiệm kỳ 2025–2030",
    href: "https://danguy.phuonganphu.gov.vn/",
  },
  {
    title: "Cổng Dịch vụ công Quốc gia",
    desc: "Nộp hồ sơ, tra cứu thủ tục hành chính trực tuyến",
    href: "https://dichvucong.gov.vn/",
  },
  {
    title: "Cổng Dịch vụ công TP. Hồ Chí Minh",
    desc: "Giải quyết hồ sơ hành chính công cấp Thành phố",
    href: "https://dichvucong.hochiminhcity.gov.vn/",
  },
  {
    title: "Cổng Thông tin 1022 TP. Hồ Chí Minh",
    desc: "Kênh tiếp nhận phản ánh hạ tầng & đô thị 24/7",
    href: "https://1022.tphcm.gov.vn/",
  },
] as const;

function resolveDynamicEventStatus(ev: CommunityEvent): CommunityEvent["status"] {
  const raw = String(ev.dateTime || "").trim();
  let parsedDate: Date | null = null;
  const dmy = raw.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    parsedDate = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
  } else {
    const ymd = raw.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (ymd) {
      parsedDate = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    }
  }
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    return ev.status;
  }
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (parsedDate.getTime() < startOfToday.getTime()) {
    return "Đã kết thúc";
  }
  return ev.status;
}

export default function CitizenLandingPage({
  reports,
  forms,
  events,
  publicSchedules,
  news = [],
  residents = [],
  households = [],
  businesses = [],
  onAddReport,
  onOpenStaffLogin,
  onSwitchToCanBo,
  onNavigateToTab,
  isAdmin = false,
  isStaff = false,
  adminName,
  landingConfig = DEFAULT_LANDING_CONFIG,
  onAddNews,
  onUpdateNews,
  onDeleteNews,
  onRefreshNews,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onOpenDashboard,
  onLogoutAdmin,
}: CitizenLandingPageProps) {
  const canManage = isStaff === true || isAdmin === true;
  const [zaloBannerQrError, setZaloBannerQrError] = useState(false);

  const handleOpenStaff = () => {
    if (canManage && onOpenDashboard) {
      onOpenDashboard();
      return;
    }
    if (onOpenStaffLogin) {
      onOpenStaffLogin();
    } else if (onSwitchToCanBo) {
      onSwitchToCanBo();
    }
  };

  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  const currentPath = useCurrentPath();
  const activeRoute = useMemo(() => getRouteFromPath(currentPath), [currentPath]);

  useEffect(() => {
    if (window.location.hash) {
      const legacyHash = window.location.hash.replace("#", "").trim();
      const matched = NAV_ITEMS.find((n) => n.id === legacyHash);
      if (matched) {
        navigate(matched.path, { replace: true });
      } else {
        window.history.replaceState({}, "", window.location.pathname);
      }
    }
  }, []);

  const [portalSearch, setPortalSearch] = useState("");
  const [previewForm, setPreviewForm] = useState<AdministrativeForm | null>(null);
  const [eventDetail, setEventDetail] = useState<CommunityEvent | null>(null);
  const [newsDetail, setNewsDetailState] = useState<LocalNews | null>(null);
  const prevPathBeforeNewsRef = useRef<string>(ROUTES.HOME);

  const setNewsDetail = (next: LocalNews | null) => {
    setNewsDetailState(next);
    if (!next && typeof window !== "undefined" && window.location.pathname.startsWith("/news/detail/")) {
      const fallback =
        prevPathBeforeNewsRef.current && !prevPathBeforeNewsRef.current.startsWith("/news/detail/")
          ? prevPathBeforeNewsRef.current
          : ROUTES.NEWS;
      navigate(fallback, { replace: true, scrollToTop: false });
    }
  };

  const openNewsArticle = (item: LocalNews) => {
    if (!currentPath.startsWith("/news/detail/")) {
      prevPathBeforeNewsRef.current = currentPath || ROUTES.HOME;
    }
    setNewsDetailState(null);
    navigate(`/news/detail/${encodeURIComponent(item.id)}`, { scrollToTop: true });
  };

  const [fetchedPublicSchedules, setFetchedPublicSchedules] = useState<ScheduleEvent[]>([]);
  useEffect(() => {
    if (publicSchedules !== undefined) return;
    let cancelled = false;
    loadSchedulesFromDb()
      .then((rows) => {
        if (cancelled) return;
        if (Array.isArray(rows)) {
          setFetchedPublicSchedules(rows.filter((s) => s.isPublicCitizenVisible === true));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [publicSchedules]);

  const effectivePublicSchedules = useMemo(
    () =>
      (publicSchedules ?? fetchedPublicSchedules).filter(
        (s) => s.isPublicCitizenVisible === true
      ),
    [publicSchedules, fetchedPublicSchedules]
  );

  const [newsEditorState, setNewsEditorState] = useState<{
    open: boolean;
    item: LocalNews | null;
  }>({ open: false, item: null });
  const [eventEditorState, setEventEditorState] = useState<{
    open: boolean;
    item: CommunityEvent | null;
  }>({ open: false, item: null });
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "news" | "event";
    id: string;
    title: string;
  } | null>(null);

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    window.setTimeout(() => setToast(null), 4000);
  };

  const goTo = (idOrPath: string) => {
    const targetPath = idOrPath.startsWith("/") ? idOrPath : getPathFromRoute(idOrPath as LandingRoute);
    navigate(targetPath);
  };

  const currentNavItem = useMemo(
    () => NAV_ITEMS.find((n) => n.id === activeRoute),
    [activeRoute]
  );

  const normalizedEvents = useMemo(
    () =>
      events.map((ev) => ({
        ...ev,
        status: resolveDynamicEventStatus(ev),
      })),
    [events]
  );

  const upcomingEvents = useMemo(
    () =>
      normalizedEvents.filter(
        (e) => e.status === "Sắp diễn ra" || e.status === "Đang diễn ra"
      ),
    [normalizedEvents]
  );

  const displayNews = useMemo(() => {
    if (news && news.length > 0) {
      return [...news].sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
          return a.isPinned ? -1 : 1;
        }
        return String(b.id || "").localeCompare(String(a.id || ""));
      });
    }
    return [];
  }, [news]);

  const urgentDirectiveNews = useMemo(() => {
    return (
      displayNews.find((n) => n.category === "Thông báo khẩn" && n.isPinned) ||
      displayNews.find((n) => n.category === "Thông báo khẩn") ||
      displayNews.find((n) => n.isPinned) ||
      displayNews[0] ||
      null
    );
  }, [displayNews]);

  const resolvedReportsCount = useMemo(
    () =>
      reports.filter(
        (r) =>
          r.status === "Đã giải quyết" ||
          String(r.status || "").toLowerCase().includes("hoàn thành")
      ).length,
    [reports]
  );

  const safeHotline =
    landingConfig.hotline && !/x{3,}/i.test(landingConfig.hotline)
      ? landingConfig.hotline
      : "Liên hệ UBND Phường An Phú / Ban Điều hành KP3";

  const isNativeCapacitorApp =
    typeof window !== "undefined" &&
    Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );

  useEffect(() => {
    if (currentPath.startsWith("/news/detail/")) {
      setNewsDetailState(null);
    }
  }, [currentPath]);

  const searchResults = useMemo(() => {
    const q = normalizeSearchVietnamese(portalSearch);
    if (q.length < 2) return null;
    return {
      forms: forms
        .filter(
          (f) =>
            normalizeSearchVietnamese(f.title).includes(q) ||
            normalizeSearchVietnamese(f.code).includes(q)
        )
        .slice(0, 5),
      events: events
        .filter(
          (e) =>
            normalizeSearchVietnamese(e.title).includes(q) ||
            normalizeSearchVietnamese(e.description).includes(q)
        )
        .slice(0, 5),
      leaders: (landingConfig.leadership && landingConfig.leadership.length > 0
        ? landingConfig.leadership
        : VERIFIED_LEADERSHIP
      ).filter(
        (l) =>
          normalizeSearchVietnamese(l.name).includes(q) ||
          normalizeSearchVietnamese(l.role).includes(q)
      ),
      news: (news || [])
        .filter(
          (n) =>
            normalizeSearchVietnamese(n.title).includes(q) ||
            Boolean(n.content && normalizeSearchVietnamese(n.content).includes(q))
        )
        .slice(0, 5),
    };
  }, [portalSearch, forms, events, news, landingConfig.leadership]);

  const handleDownloadForm = async (form: AdministrativeForm) => {
    const realFileUrl = (form as any).fileUrl as string | undefined;
    const realFileName = (form as any).fileName as string | undefined;

    if (realFileUrl) {
      const a = document.createElement("a");
      a.href = realFileUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      if (realFileName) a.download = realFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Đang tải tệp biểu mẫu "${realFileName || form.code}"`);
      return;
    }

    const safeCode = form.code.replace(/[^a-zA-Z0-9_-]/g, "_");
    const filename = `${safeCode}_KhuPho3_AnPhu.docx`;
    try {
      await downloadOfficialDocx(
        {
          title: form.title,
          rawContent: form.templateContent,
          documentNumber: `Mẫu số: ${form.code}/BĐH-KP3`,
        },
        filename
      );
      showToast(`Đã tải biểu mẫu Word (.docx) chuẩn: ${form.code}`);
      return;
    } catch (err) {
      console.warn("Lỗi xuất docx, dùng fallback .doc:", err);
    }

    const blob = new Blob(["\uFEFF" + form.templateContent], {
      type: "application/msword;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${form.code}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Đã tải biểu mẫu ${form.code}`);
  };

  const isNewsSubPage = activeRoute === "news" || activeRoute === "notices";
  const isAboutOrLeadership = activeRoute === "about" || activeRoute === "leadership";

  const heroNews = displayNews[0] || null;
  const dispatchListNews = displayNews.slice(1, 6);
  const secondaryStripNews = displayNews.slice(6, 9);

  // Ô tra cứu toàn cổng gắn trực tiếp trên Masthead Hành chính
  const mastheadSearchSlot = (
    <div className="relative z-50 w-full">
      <div className="flex items-stretch">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#4B5563] pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="portal-quick-search-input"
            name="portalQuickSearch"
            type="search"
            value={portalSearch}
            onChange={(e) => setPortalSearch(e.target.value)}
            placeholder="Tra cứu tin tức, biểu mẫu, cán bộ KP3..."
            aria-label="Tra cứu nhanh cổng thông tin"
            className="w-full h-10 pl-9 pr-8 rounded-[6px] border border-[#C7CDD8] bg-white text-xs sm:text-sm text-[#111827] focus:outline-none focus:border-[#9E1B1E] focus:ring-2 focus:ring-[#9E1B1E]/20 transition-all placeholder:text-[#6B7280]"
          />
          {portalSearch && (
            <button
              type="button"
              onClick={() => setPortalSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] p-0.5 rounded cursor-pointer"
              aria-label="Xóa nội dung tìm kiếm"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {searchResults && (
        <div className="absolute left-0 right-0 sm:left-auto sm:min-w-[440px] mt-1.5 bg-white border border-[#D8DCE3] rounded-[6px] shadow-xl z-[60] p-2.5 space-y-1 max-h-80 overflow-y-auto text-xs">
          {searchResults.news.length === 0 &&
          searchResults.events.length === 0 &&
          searchResults.forms.length === 0 &&
          searchResults.leaders.length === 0 ? (
            <p className="text-[#4B5563] py-3 text-center font-medium">
              Không tìm thấy kết quả phù hợp cho &quot;{portalSearch}&quot;.
            </p>
          ) : (
            <>
              {searchResults.news.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    openNewsArticle(n);
                    setPortalSearch("");
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-[4px] hover:bg-[#FAF8F3] font-medium text-[#111827] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-[3px] font-bold uppercase bg-[#FEF2F2] text-[#9E1B1E] border border-[#FECACA]">
                      Tin tức
                    </span>
                    <span className="truncate">{n.title}</span>
                  </div>
                  <ChevronRight size={13} className="text-[#6B7280] shrink-0" />
                </button>
              ))}
              {searchResults.events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setEventDetail(ev);
                    setPortalSearch("");
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-[4px] hover:bg-[#FAF8F3] font-medium text-[#111827] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-[3px] font-bold uppercase bg-[#EFF6FF] text-[#0B3B70] border border-[#BFDBFE]">
                      Sự kiện
                    </span>
                    <span className="truncate">{ev.title}</span>
                  </div>
                  <ChevronRight size={13} className="text-[#6B7280] shrink-0" />
                </button>
              ))}
              {searchResults.forms.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setPreviewForm(f);
                    setPortalSearch("");
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-[4px] hover:bg-[#FAF8F3] font-medium text-[#111827] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-[3px] font-bold uppercase bg-[#FEF9E7] text-[#92400E] border border-[#E6C875]">
                      Biểu mẫu
                    </span>
                    <span className="truncate">{f.code} — {f.title}</span>
                  </div>
                  <ChevronRight size={13} className="text-[#6B7280] shrink-0" />
                </button>
              ))}
              {searchResults.leaders.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => {
                    goTo("leadership");
                    setPortalSearch("");
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-[4px] hover:bg-[#FAF8F3] font-medium text-[#111827] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-[3px] font-bold uppercase bg-slate-100 text-[#0B3B70] border border-slate-300">
                      Cán bộ
                    </span>
                    <span className="truncate">{l.name} — {l.role}</span>
                  </div>
                  <ChevronRight size={13} className="text-[#6B7280] shrink-0" />
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="gov-portal-root min-h-screen overflow-x-clip antialiased flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-white focus:px-4 focus:py-2 focus:rounded-[4px] focus:border-2 focus:border-[#9E1B1E] focus:text-[#111827] focus:font-bold"
      >
        Bỏ qua đến nội dung chính
      </a>

      {/* 1. Đầu trang Hành chính 3 Tầng (Top Utility Bar + Official Masthead + Sticky Primary Nav) */}
      <CitizenHeader
        activeRoute={activeRoute}
        onOpenStaff={handleOpenStaff}
        goTo={goTo}
        isAdmin={canManage}
        landingConfig={landingConfig}
        searchSlot={mastheadSearchSlot}
      />

      {/* Thanh trạng thái phiên làm việc Cán bộ (nếu đã đăng nhập) */}
      {canManage && (
        <div className="border-b border-[#E6C875] bg-[#FEF9E7] text-[#111827]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck size={14} className="text-[#9E1B1E] shrink-0" aria-hidden="true" />
              <span>
                Phiên làm việc Cán bộ: <strong className="text-[#9E1B1E]">{adminName || "Cán bộ KP3"}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onNavigateToTab("settings")}
                className="px-2.5 py-1 rounded-[4px] bg-white hover:bg-[#FAF8F3] border border-[#D8DCE3] text-[#111827] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Settings size={12} /> Cài đặt Cổng
              </button>
              {onOpenDashboard && (
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="px-2.5 py-1 rounded-[4px] bg-[#0B3B70] hover:bg-[#072A54] text-white font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <LayoutDashboard size={12} /> Bảng Điều hành
                </button>
              )}
              {onLogoutAdmin && (
                <button
                  type="button"
                  onClick={onLogoutAdmin}
                  className="px-2 py-1 rounded-[4px] hover:bg-[#FEF2F2] text-[#9E1B1E] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  title="Đăng xuất phiên Cán bộ"
                >
                  <LogOut size={12} /> Đăng xuất
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Khu vực Nội dung Chính */}
      <main id="main-content" tabIndex={-1} className="outline-none flex-1">
        {/* Thanh Breadcrumb cho các chuyên trang con */}
        {activeRoute !== "all" && !isNewsSubPage && currentNavItem && (
          <div className="bg-white border-b border-[#D8DCE3]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-semibold text-[#4B5563]">
                <Link
                  to={ROUTES.HOME}
                  className="hover:text-[#9E1B1E] inline-flex items-center gap-1 min-h-[28px] py-1 px-1 -ml-1 rounded-[4px] cursor-pointer transition-colors"
                >
                  <Home size={13} aria-hidden="true" /> Trang chủ
                </Link>
                <ChevronRight size={13} className="text-[#9CA3AF]" aria-hidden="true" />
                <span className="text-[#9E1B1E] font-bold">
                  {isAboutOrLeadership ? "Giới thiệu & Danh bạ Cán bộ KP3" : currentNavItem.label}
                </span>
              </nav>

              {isAboutOrLeadership && (
                <div className="inline-flex items-center p-0.5 rounded-[5px] bg-[#F6F5F0] border border-[#D8DCE3] text-xs">
                  <Link
                    to={ROUTES.ABOUT}
                    className={cn(
                      "px-3 py-1 rounded-[4px] font-bold transition-colors inline-flex items-center gap-1.5",
                      activeRoute === "about"
                        ? "bg-[#9E1B1E] text-white"
                        : "text-[#374151] hover:text-[#9E1B1E]"
                    )}
                  >
                    <Info size={13} /> Giới thiệu Khu phố 3
                  </Link>
                  <Link
                    to={ROUTES.LEADERSHIP}
                    className={cn(
                      "px-3 py-1 rounded-[4px] font-bold transition-colors inline-flex items-center gap-1.5",
                      activeRoute === "leadership"
                        ? "bg-[#9E1B1E] text-white"
                        : "text-[#374151] hover:text-[#9E1B1E]"
                    )}
                  >
                    <Users size={13} /> Danh bạ Ban Điều hành
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ROUTE 0: TRANG CHỦ CỔNG THÔNG TIN HÀNH CHÍNH 12 CỘT (PHƯƠNG ÁN A) */}
        {activeRoute === "all" ? (
          <div
            className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5"
            data-gov-portal-home="phuong-an-a"
          >
            <h1 className="sr-only">
              {landingConfig.siteTitle || "Cổng Thông tin Điện tử Khu phố 3 – Phường An Phú"} — TP. Hồ Chí Minh
            </h1>

            {/* DẢI THÔNG BÁO / CHỈ ĐẠO MỚI (Chuẩn Cổng TTĐT Hành chính) */}
            {(landingConfig.bannerNotice?.trim() || urgentDirectiveNews) && (
              <div
                role="status"
                className="bg-[#FEF9E7] border border-[#E6C875] rounded-[6px] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-[13px]"
              >
                <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#9E1B1E] text-white text-[10px] font-extrabold uppercase tracking-wider shrink-0 mt-0.5 sm:mt-0">
                    <BellRing size={11} aria-hidden="true" />
                    <span>
                      {landingConfig.bannerNotice?.trim() ? "Thông báo" : "Chỉ đạo mới"}
                    </span>
                  </span>
                  {landingConfig.bannerNotice?.trim() ? (
                    <p className="font-semibold text-[#111827] leading-snug">
                      {landingConfig.bannerNotice}
                    </p>
                  ) : urgentDirectiveNews ? (
                    <button
                      type="button"
                      onClick={() => openNewsArticle(urgentDirectiveNews)}
                      className="text-left font-semibold text-[#111827] hover:text-[#9E1B1E] truncate transition-colors cursor-pointer"
                    >
                      {urgentDirectiveNews.title}
                    </button>
                  ) : null}
                </div>

                {!landingConfig.bannerNotice?.trim() && urgentDirectiveNews && (
                  <button
                    type="button"
                    onClick={() => openNewsArticle(urgentDirectiveNews)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#9E1B1E] hover:underline shrink-0 self-end sm:self-center cursor-pointer whitespace-nowrap"
                  >
                    <span>Xem chi tiết</span>
                    <ChevronRight size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {/* HÀNG 1 (12 CỘT): 8 CỘT TIN TỨC TIÊU ĐIỂM | 4 CỘT DỊCH VỤ CƯ DÂN TRỰC TUYẾN & ĐƯỜNG DÂY NÓNG */}
            <section aria-label="Tin tức tiêu điểm và Dịch vụ cư dân" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* 8 CỘT TRÁI: TIN TỨC – SỰ KIỆN NỔI BẬT */}
              <div className="lg:col-span-8 gov-panel-red p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                  <h2 className="font-gov-serif text-base sm:text-[17px] font-black uppercase text-[#9E1B1E] flex items-center gap-2">
                    <Newspaper size={18} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                    <span>Tin tức – Sự kiện nổi bật</span>
                  </h2>

                  <div className="flex items-center gap-2">
                    {canManage && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setNewsEditorState({ open: true, item: null })}
                        leftIcon={<Plus size={14} aria-hidden="true" />}
                        className="h-8 px-2.5 rounded-[4px] bg-[#9E1B1E] hover:bg-[#7F1518] text-white text-xs font-bold"
                      >
                        Đăng bản tin
                      </Button>
                    )}
                    <Link
                      to={ROUTES.NEWS}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] transition-colors whitespace-nowrap"
                    >
                      <span>Xem tất cả</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                {!heroNews ? (
                  <div className="py-10 text-center space-y-2 text-sm text-[#4B5563]">
                    <p className="font-semibold text-[#111827]">
                      Chưa có bản tin điều hành nào được công bố.
                    </p>
                    <p className="text-xs">
                      Thông tin chính thức từ Ban Điều hành Khu phố 3 sẽ được cập nhật tại đây.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                      {/* Bản tin tiêu điểm chính (7/12) */}
                      <article className="md:col-span-7 flex flex-col justify-between">
                        <div>
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => openNewsArticle(heroNews)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openNewsArticle(heroNews);
                              }
                            }}
                            className="group cursor-pointer space-y-3"
                          >
                            <div className="relative aspect-[16/10] w-full rounded-[4px] overflow-hidden border border-[#D8DCE3] bg-[#F6F5F0]">
                              <img
                                src={getNewsImage(heroNews)}
                                alt={heroNews.title}
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-[3px] bg-[#9E1B1E] text-white text-[10px] font-extrabold uppercase tracking-wider">
                                  Tiêu điểm
                                </span>
                                {hasYouTubeVideo(heroNews) && (
                                  <span className="px-2 py-0.5 rounded-[3px] bg-[#111827]/90 text-[#FDE68A] text-[10px] font-bold inline-flex items-center gap-1">
                                    <PlayCircle size={11} aria-hidden="true" />
                                    <span>Video tuyên truyền</span>
                                  </span>
                                )}
                              </div>
                              {hasYouTubeVideo(heroNews) && (
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/30 transition-colors"
                                >
                                  <span className="w-12 h-12 rounded-full bg-[#9E1B1E]/95 text-white border-2 border-[#FDE68A] flex items-center justify-center shadow-md">
                                    <Play size={20} className="fill-current ml-0.5" />
                                  </span>
                                </span>
                              )}
                            </div>

                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                <span className="uppercase tracking-wide text-[#9E1B1E] font-bold">
                                  {heroNews.category}
                                </span>
                                <span className="text-[#9CA3AF]">&bull;</span>
                                <span className="text-[#4B5563] tabular-nums">{heroNews.date}</span>
                                <span className="text-[#9CA3AF]">&bull;</span>
                                <span className="text-[#4B5563] inline-flex items-center gap-1 tabular-nums">
                                  <Clock size={11} aria-hidden="true" />
                                  {getNewsReadTime(heroNews)}
                                </span>
                              </div>

                              <h3 className="font-gov-serif text-base sm:text-[18px] font-black text-[#111827] group-hover:text-[#9E1B1E] transition-colors leading-snug">
                                {heroNews.title}
                              </h3>

                              <p className="text-xs sm:text-[13.5px] text-[#374151] leading-relaxed line-clamp-3">
                                {getNewsSummary(heroNews)}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-[#E5E7EB] flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-[#4B5563] font-medium truncate">
                            <User size={12} className="text-[#0B3B70] shrink-0" aria-hidden="true" />
                            <span className="truncate">{normalizeNewsAuthor(heroNews.author)}</span>
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setNewsEditorState({ open: true, item: heroNews })}
                                  className="p-1.5 rounded-[4px] text-[#4B5563] hover:text-[#111827] hover:bg-[#F6F5F0] cursor-pointer"
                                  title="Sửa bản tin"
                                  aria-label="Sửa bản tin tiêu điểm"
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({ kind: "news", id: heroNews.id, title: heroNews.title })
                                  }
                                  className="p-1.5 rounded-[4px] text-[#9E1B1E] hover:bg-[#FEF2F2] cursor-pointer"
                                  title="Xóa bản tin"
                                  aria-label="Xóa bản tin tiêu điểm"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => openNewsArticle(heroNews)}
                              className="inline-flex items-center gap-1 font-bold text-[#9E1B1E] hover:underline cursor-pointer whitespace-nowrap"
                            >
                              <span>{hasYouTubeVideo(heroNews) ? "Xem video" : "Đọc tiếp"}</span>
                              <ChevronRight size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </article>

                      {/* Danh sách Điểm tin mới nhất (5/12 — chuẩn cột tin báo chính thống) */}
                      <div className="md:col-span-5 md:border-l md:border-[#E5E7EB] md:pl-4 flex flex-col divide-y divide-[#E5E7EB]">
                        {dispatchListNews.length === 0 ? (
                          <p className="text-xs text-[#4B5563] py-4">
                            Đang cập nhật các tin tức tiếp theo của Khu phố 3.
                          </p>
                        ) : (
                          dispatchListNews.map((item, idx) => (
                            <article
                              key={item.id}
                              className={cn(
                                "group py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1.5"
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => openNewsArticle(item)}
                                className="text-left w-full cursor-pointer flex items-start gap-2.5"
                              >
                                {idx === 0 ? (
                                  <div className="relative w-20 h-14 rounded-[4px] overflow-hidden border border-[#D8DCE3] bg-[#F6F5F0] shrink-0 mt-0.5">
                                    <img
                                      src={getNewsImage(item)}
                                      alt={item.title}
                                      className="w-full h-full object-cover"
                                    />
                                    {hasYouTubeVideo(item) && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute inset-0 bg-black/25 flex items-center justify-center"
                                      >
                                        <Play size={14} className="text-white fill-current" />
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="w-1.5 h-1.5 bg-[#9E1B1E] shrink-0 mt-2"
                                  />
                                )}
                                <div className="min-w-0 flex-1 space-y-1">
                                  <h3 className="text-[13px] font-semibold text-[#111827] group-hover:text-[#9E1B1E] transition-colors leading-snug line-clamp-2">
                                    {item.title}
                                  </h3>
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#4B5563] tabular-nums">
                                    <span>{item.date}</span>
                                    {hasYouTubeVideo(item) && (
                                      <span className="inline-flex items-center gap-0.5 text-[#9E1B1E] font-bold">
                                        <PlayCircle size={11} aria-hidden="true" />
                                        <span>Video</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>

                              {canManage && (
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setNewsEditorState({ open: true, item })}
                                    className="px-1.5 py-0.5 rounded-[3px] text-[11px] text-[#4B5563] hover:text-[#111827] hover:bg-[#F6F5F0] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit2 size={11} /> Sửa
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteTarget({ kind: "news", id: item.id, title: item.title })
                                    }
                                    className="px-1.5 py-0.5 rounded-[3px] text-[11px] text-[#9E1B1E] hover:bg-[#FEF2F2] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 size={11} /> Xóa
                                  </button>
                                </div>
                              )}
                            </article>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Dải 3 tin phụ phía dưới (nếu có > 6 tin) */}
                    {secondaryStripNews.length > 0 && (
                      <div className="pt-4 border-t border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        {secondaryStripNews.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => openNewsArticle(item)}
                            className="group text-left bg-[#FAF8F3] hover:bg-white border border-[#D8DCE3] hover:border-[#9E1B1E]/60 rounded-[5px] p-3 space-y-1.5 transition-colors cursor-pointer flex flex-col justify-between"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-[#0B3B70] uppercase truncate">
                                  {item.category}
                                </span>
                                <span className="text-[#4B5563] tabular-nums shrink-0">{item.date}</span>
                              </div>
                              <h4 className="text-xs sm:text-[13px] font-bold text-[#111827] group-hover:text-[#9E1B1E] line-clamp-2 leading-snug">
                                {item.title}
                              </h4>
                            </div>
                            {hasYouTubeVideo(item) && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9E1B1E]">
                                <PlayCircle size={12} aria-hidden="true" />
                                <span>Có video tuyên truyền</span>
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 4 CỘT PHẢI: DỊCH VỤ CƯ DÂN TRỰC TUYẾN & ĐƯỜNG DÂY NÓNG */}
              <aside className="lg:col-span-4 space-y-4">
                {/* Khối 6 Dịch vụ Cư dân 1 chạm (Kiểu Danh mục Công vụ sắc nét) */}
                <div className="gov-panel-navy p-4 space-y-3">
                  <div className="pb-2.5 border-b border-[#E5E7EB]">
                    <h2 className="font-gov-serif text-[15px] font-black uppercase text-[#0B3B70]">
                      Dịch vụ cư dân trực tuyến
                    </h2>
                    <p className="text-[11px] text-[#4B5563] mt-0.5">
                      Truy cập nhanh thủ tục &amp; tiện ích Khu phố 3
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Link
                      to={ROUTES.REFLECTION}
                      className="group flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[5px] border border-[#D8DCE3] border-l-[3px] border-l-[#9E1B1E] bg-[#FAF8F3] hover:bg-white hover:border-[#9E1B1E] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[4px] bg-[#9E1B1E] text-white flex items-center justify-center shrink-0">
                          <MessageSquare size={15} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111827] group-hover:text-[#9E1B1E] truncate">
                            Gửi / Tra cứu Phản ánh 1022
                          </p>
                          <p className="text-[11px] text-[#4B5563] truncate">
                            Kiến nghị hạ tầng, môi trường, ANTT
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={15} className="text-[#4B5563] group-hover:text-[#9E1B1E] shrink-0" aria-hidden="true" />
                    </Link>

                    <Link
                      to={ROUTES.FORMS}
                      className="group flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[5px] border border-[#D8DCE3] border-l-[3px] border-l-[#0B3B70] bg-white hover:bg-[#FAF8F3] hover:border-[#0B3B70] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[4px] bg-[#0B3B70] text-white flex items-center justify-center shrink-0">
                          <FileText size={15} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111827] group-hover:text-[#0B3B70] truncate">
                            Biểu mẫu Thủ tục Cư trú ({forms.length})
                          </p>
                          <p className="text-[11px] text-[#4B5563] truncate">
                            Tờ khai CT01, xác nhận cư trú, mẫu chuẩn
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={15} className="text-[#4B5563] group-hover:text-[#0B3B70] shrink-0" aria-hidden="true" />
                    </Link>

                    <Link
                      to={ROUTES.SCHEDULE}
                      className="group flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[5px] border border-[#D8DCE3] border-l-[3px] border-l-[#0B3B70] bg-white hover:bg-[#FAF8F3] hover:border-[#0B3B70] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[4px] bg-[#EFF6FF] text-[#0B3B70] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                          <Calendar size={15} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111827] group-hover:text-[#0B3B70] truncate">
                            Lịch Tiếp dân &amp; Họp Khu phố
                          </p>
                          <p className="text-[11px] text-[#4B5563] truncate">
                            Lịch trực ban, sinh hoạt &amp; sự kiện
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={15} className="text-[#4B5563] group-hover:text-[#0B3B70] shrink-0" aria-hidden="true" />
                    </Link>

                    <Link
                      to={ROUTES.LEADERSHIP}
                      className="group flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[5px] border border-[#D8DCE3] border-l-[3px] border-l-[#C8921F] bg-white hover:bg-[#FAF8F3] hover:border-[#C8921F] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[4px] bg-[#FEF9E7] text-[#92400E] border border-[#E6C875] flex items-center justify-center shrink-0">
                          <Users size={15} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111827] group-hover:text-[#9E1B1E] truncate">
                            Danh bạ Ban Điều hành &amp; Cấp ủy
                          </p>
                          <p className="text-[11px] text-[#4B5563] truncate">
                            Liên hệ cán bộ phụ trách và CSKV
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={15} className="text-[#4B5563] shrink-0" aria-hidden="true" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => onNavigateToTab("gis")}
                      className="w-full text-left group flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[5px] border border-[#D8DCE3] border-l-[3px] border-l-[#0B3B70] bg-white hover:bg-[#FAF8F3] hover:border-[#0B3B70] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[4px] bg-[#EFF6FF] text-[#0B3B70] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                          <MapPin size={15} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111827] group-hover:text-[#0B3B70] truncate">
                            Bản đồ số Địa bàn GIS
                          </p>
                          <p className="text-[11px] text-[#4B5563] truncate">
                            Tuyến đường, cụm PCCC &amp; nhà văn hóa
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={15} className="text-[#4B5563] group-hover:text-[#0B3B70] shrink-0" aria-hidden="true" />
                    </button>

                    <a
                      href="https://zalo.me/s/30172911027069915/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[5px] border border-[#D8DCE3] border-l-[3px] border-l-[#0B3B70] bg-[#F8FAFC] hover:bg-white hover:border-[#0B3B70] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[4px] bg-[#0B3B70] text-white flex items-center justify-center shrink-0">
                          <MessageCircle size={15} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#111827] group-hover:text-[#0B3B70] truncate">
                            Mở Zalo Mini App Khu phố 3
                          </p>
                          <p className="text-[11px] text-[#4B5563] truncate">
                            Tiện ích cư dân 1 chạm trên Zalo
                          </p>
                        </div>
                      </div>
                      <ExternalLink size={14} className="text-[#4B5563] group-hover:text-[#0B3B70] shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {/* Khối Đường dây nóng & Giờ Tiếp dân Hành chính */}
                <div className="gov-panel-red p-4 space-y-2.5">
                  <h2 className="font-gov-serif text-sm font-black uppercase text-[#9E1B1E] flex items-center gap-1.5">
                    <Phone size={15} aria-hidden="true" />
                    <span>Đường dây nóng &amp; Tiếp dân</span>
                  </h2>
                  <div className="space-y-1.5 text-xs text-[#374151]">
                    <p className="font-bold text-[#111827] text-[13px]">{safeHotline}</p>
                    <p className="flex items-start gap-1.5">
                      <Clock size={13} className="text-[#9E1B1E] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{landingConfig.workingHours}</span>
                    </p>
                    <p className="flex items-start gap-1.5">
                      <MapPin size={13} className="text-[#0B3B70] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{landingConfig.contactAddress}</span>
                    </p>
                  </div>
                </div>
              </aside>
            </section>

            {/* HÀNG 2 (12 CỘT): 7 CỘT BIỂU MẪU & LỊCH TIẾP DÂN | 5 CỘT CÔNG KHAI SỐ LIỆU, ZALO/APP & LIÊN KẾT */}
            <section aria-label="Văn bản biểu mẫu, lịch công tác và công khai số liệu" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* 7 CỘT TRÁI: VĂN BẢN BIỂU MẪU + LỊCH TIẾP DÂN & SỰ KIỆN */}
              <div className="lg:col-span-7 space-y-5">
                {/* Bảng Văn bản & Biểu mẫu Hành chính */}
                <div className="gov-panel-red p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
                    <h2 className="font-gov-serif text-base font-black uppercase text-[#9E1B1E] flex items-center gap-2">
                      <FileText size={17} strokeWidth={2} aria-hidden="true" />
                      <span>Văn bản &amp; Biểu mẫu hành chính</span>
                    </h2>
                    <Link
                      to={ROUTES.FORMS}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] whitespace-nowrap"
                    >
                      <span>Tất cả biểu mẫu ({forms.length})</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </Link>
                  </div>

                  {forms.length === 0 ? (
                    <p className="text-xs text-[#4B5563] py-4">
                      Hiện chưa có biểu mẫu công khai trong danh mục.
                    </p>
                  ) : (
                    <>
                      {/* Mobile Stacked List (< sm): thoáng, không bị bóp cột tên biểu mẫu */}
                      <div className="sm:hidden divide-y divide-[#E5E7EB]">
                        {forms.slice(0, 5).map((form) => (
                          <div key={`m-${form.id}`} className="py-3 first:pt-0 last:pb-0 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-block px-1.5 py-0.5 rounded-[3px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#0B3B70] font-bold text-[11px] tabular-nums">
                                {form.code}
                              </span>
                              <span className="text-[11px] text-[#4B5563] truncate">
                                {form.category}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewForm(form)}
                              className="text-left text-[13px] font-semibold text-[#111827] hover:text-[#9E1B1E] leading-snug cursor-pointer block w-full"
                            >
                              {form.title}
                            </button>
                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => setPreviewForm(form)}
                                className="h-8 px-3 rounded-[4px] border border-[#D8DCE3] bg-white hover:bg-[#FAF8F3] text-[#374151] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Eye size={13} aria-hidden="true" />
                                <span>Xem trước</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadForm(form)}
                                className="h-8 px-3 rounded-[4px] bg-[#0B3B70] hover:bg-[#072A54] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Download size={13} aria-hidden="true" />
                                <span>Tải biểu mẫu</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop / Tablet Official Table (sm+) */}
                      <div className="hidden sm:block overflow-x-auto -mx-1 px-1">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b-2 border-[#D8DCE3] bg-[#FAF8F3] text-[#374151] uppercase text-[11px]">
                              <th scope="col" className="py-2 px-2.5 font-bold w-28">
                                Mã hiệu
                              </th>
                              <th scope="col" className="py-2 px-2.5 font-bold">
                                Tên biểu mẫu / Thủ tục
                              </th>
                              <th scope="col" className="py-2 px-2.5 font-bold text-right w-32">
                                Tài liệu
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E7EB]">
                            {forms.slice(0, 5).map((form) => (
                              <tr
                                key={form.id}
                                className="hover:bg-[#FAF8F3]/80 transition-colors"
                              >
                                <td className="py-2.5 px-2.5 align-top">
                                  <span className="inline-block px-1.5 py-0.5 rounded-[3px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#0B3B70] font-bold text-[11px] tabular-nums whitespace-nowrap">
                                    {form.code}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2.5 align-top">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewForm(form)}
                                    className="text-left font-semibold text-[#111827] hover:text-[#9E1B1E] leading-snug cursor-pointer block"
                                  >
                                    {form.title}
                                  </button>
                                  <span className="text-[11px] text-[#4B5563] block mt-0.5">
                                    {form.category}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2.5 align-top text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setPreviewForm(form)}
                                      className="h-7 px-2 rounded-[4px] border border-[#D8DCE3] bg-white hover:bg-[#FAF8F3] text-[#374151] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      title={`Xem trước ${form.code}`}
                                    >
                                      <Eye size={12} aria-hidden="true" />
                                      <span>Xem</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadForm(form)}
                                      className="h-7 px-2 rounded-[4px] bg-[#0B3B70] hover:bg-[#072A54] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      title={`Tải xuống ${form.code}`}
                                    >
                                      <Download size={12} aria-hidden="true" />
                                      <span>Tải</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>

                {/* Lịch Tiếp dân & Sự kiện Cộng đồng */}
                <div className="gov-panel-navy p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5E7EB]">
                    <h2 className="font-gov-serif text-base font-black uppercase text-[#0B3B70] flex items-center gap-2">
                      <Calendar size={17} strokeWidth={2} aria-hidden="true" />
                      <span>Lịch tiếp dân &amp; Sự kiện cộng đồng</span>
                    </h2>
                    <div className="flex items-center gap-2">
                      {canManage && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setEventEditorState({ open: true, item: null })}
                          leftIcon={<Plus size={14} aria-hidden="true" />}
                          className="h-8 px-2.5 rounded-[4px] bg-[#0B3B70] hover:bg-[#072A54] text-white text-xs font-bold"
                        >
                          Tạo sự kiện
                        </Button>
                      )}
                      <Link
                        to={ROUTES.SCHEDULE}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0B3B70] hover:text-[#9E1B1E] whitespace-nowrap"
                      >
                        <span>Xem lịch đầy đủ</span>
                        <ChevronRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  {normalizedEvents.length === 0 ? (
                    <p className="text-xs text-[#4B5563] py-4">
                      Chưa có sự kiện cộng đồng nào được công bố trong tuần này.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E5E7EB]">
                      {normalizedEvents.slice(0, 4).map((ev) => (
                        <div
                          key={ev.id}
                          className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => setEventDetail(ev)}
                            className="text-left space-y-1.5 flex-1 min-w-0 cursor-pointer group"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "px-2 py-0.5 rounded-[3px] text-[11px] font-bold border",
                                  ev.status === "Đang diễn ra"
                                    ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]"
                                    : ev.status === "Sắp diễn ra"
                                    ? "bg-[#EFF6FF] text-[#0B3B70] border-[#BFDBFE]"
                                    : "bg-slate-100 text-[#4B5563] border-[#D8DCE3]"
                                )}
                              >
                                {ev.status}
                              </span>
                              {hasYouTubeVideo(ev) && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#FEF2F2] text-[#9E1B1E] border border-[#FECACA] text-[11px] font-bold">
                                  <PlayCircle size={11} aria-hidden="true" /> Video
                                </span>
                              )}
                              <span className="text-[11px] text-[#4B5563] font-medium tabular-nums">
                                ~{ev.expectedAttendees} người tham dự
                              </span>
                            </div>

                            <h3 className="font-bold text-sm text-[#111827] group-hover:text-[#9E1B1E] transition-colors leading-snug">
                              {ev.title}
                            </h3>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4B5563]">
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock size={12} className="text-[#0B3B70] shrink-0" aria-hidden="true" />
                                <span>{ev.dateTime}</span>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin size={12} className="text-[#9E1B1E] shrink-0" aria-hidden="true" />
                                <span>{ev.location}</span>
                              </span>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEventEditorState({ open: true, item: ev })}
                                  className="p-1.5 rounded-[4px] text-[#4B5563] hover:text-[#111827] hover:bg-[#F6F5F0] cursor-pointer"
                                  title="Sửa sự kiện"
                                  aria-label={`Sửa sự kiện ${ev.title}`}
                                >
                                  <Edit2 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({ kind: "event", id: ev.id, title: ev.title })
                                  }
                                  className="p-1.5 rounded-[4px] text-[#9E1B1E] hover:bg-[#FEF2F2] cursor-pointer"
                                  title="Xóa sự kiện"
                                  aria-label={`Xóa sự kiện ${ev.title}`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setEventDetail(ev)}
                              className="h-8 px-2.5 rounded-[4px] border border-[#D8DCE3] bg-white hover:bg-[#FAF8F3] text-[#0B3B70] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <span>Chi tiết</span>
                              <ChevronRight size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {effectivePublicSchedules.length > 0 && (
                    <div className="pt-2.5 border-t border-[#E5E7EB] flex items-center justify-between gap-2 text-xs text-[#374151]">
                      <span>
                        Có <strong className="text-[#0B3B70] tabular-nums">{effectivePublicSchedules.length}</strong> lịch công tác / tiếp dân công khai đang mở.
                      </span>
                      <Link
                        to={ROUTES.SCHEDULE}
                        className="font-bold text-[#9E1B1E] hover:underline whitespace-nowrap"
                      >
                        Mở lịch công tác
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              {/* 5 CỘT PHẢI: CÔNG KHAI SỐ LIỆU + KÊNH SỐ ZALO/APP + LIÊN KẾT CƠ QUAN CẤP TRÊN */}
              <div className="lg:col-span-5 space-y-5">
                {/* Công khai Số liệu Địa bàn Khu phố 3 (Dữ liệu thực, tabular-nums) */}
                <div className="gov-panel-navy p-4 sm:p-5 space-y-3.5">
                  <div className="pb-2.5 border-b border-[#E5E7EB]">
                    <h2 className="font-gov-serif text-base font-black uppercase text-[#0B3B70]">
                      Công khai số liệu địa bàn
                    </h2>
                    <p className="text-[11px] text-[#4B5563] mt-0.5">
                      Cập nhật trực tiếp từ Cổng dữ liệu Khu phố 3, Phường An Phú
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-[5px] bg-[#FAF8F3] border border-[#D8DCE3]">
                      <p className="text-[11px] font-bold uppercase text-[#4B5563]">
                        Biểu mẫu công khai
                      </p>
                      <p className="font-gov-serif text-2xl font-black text-[#0B3B70] tabular-nums mt-1">
                        {forms.length}
                      </p>
                      <p className="text-[11px] text-[#4B5563] mt-0.5">
                        Thủ tục cư trú &amp; hành chính
                      </p>
                    </div>

                    <div className="p-3 rounded-[5px] bg-[#FAF8F3] border border-[#D8DCE3]">
                      <p className="text-[11px] font-bold uppercase text-[#4B5563]">
                        Bản tin &amp; Thông báo
                      </p>
                      <p className="font-gov-serif text-2xl font-black text-[#9E1B1E] tabular-nums mt-1">
                        {displayNews.length}
                      </p>
                      <p className="text-[11px] text-[#4B5563] mt-0.5">
                        Tin điều hành chính thức
                      </p>
                    </div>

                    <div className="p-3 rounded-[5px] bg-[#FAF8F3] border border-[#D8DCE3]">
                      <p className="text-[11px] font-bold uppercase text-[#4B5563]">
                        Phản ánh 1022
                      </p>
                      <p className="font-gov-serif text-2xl font-black text-[#111827] tabular-nums mt-1">
                        {reports.length}
                      </p>
                      <p className="text-[11px] text-[#4B5563] mt-0.5 tabular-nums">
                        {resolvedReportsCount > 0
                          ? `Đã giải quyết ${resolvedReportsCount} kiến nghị`
                          : "Tiếp nhận trực tuyến 24/7"}
                      </p>
                    </div>

                    <div className="p-3 rounded-[5px] bg-[#FAF8F3] border border-[#D8DCE3]">
                      <p className="text-[11px] font-bold uppercase text-[#4B5563]">
                        Đô thị văn minh
                      </p>
                      <p className="font-gov-serif text-2xl font-black text-[#0B3B70] tabular-nums mt-1">
                        {landingConfig.about?.civilizedStatValue || "100%"}
                      </p>
                      <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">
                        {landingConfig.about?.civilizedStatLabel || "Tuyến đường xanh - sạch - đẹp"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Kênh Tương tác Số Chính thức: Zalo Mini App, Zalo OA & Ứng dụng Android (Gọn trang trọng, không gradient tím) */}
                <div className="gov-panel-red p-4 sm:p-5 space-y-3.5">
                  <div className="pb-2.5 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
                    <h2 className="font-gov-serif text-base font-black uppercase text-[#9E1B1E]">
                      Kênh tương tác số chính thức
                    </h2>
                    <Badge
                      variant="outline"
                      className="rounded-[3px] border-[#C8921F] bg-[#FEF9E7] text-[#7F1518] text-[10px] font-bold uppercase"
                    >
                      Zalo &amp; App
                    </Badge>
                  </div>

                  <div className="flex items-start gap-3.5">
                    {!zaloBannerQrError ? (
                      <img
                        src="/zalo_mini_app_v2_qr_code.png"
                        alt="QR Code Zalo Mini App Khu phố 3"
                        className="w-20 h-20 rounded-[4px] border border-[#D8DCE3] bg-white p-1 shrink-0 object-contain"
                        onError={() => setZaloBannerQrError(true)}
                      />
                    ) : (
                      <div
                        className="w-20 h-20 rounded-[4px] border border-[#D8DCE3] bg-[#FAF8F3] flex items-center justify-center shrink-0 text-[#0B3B70]"
                        aria-hidden="true"
                      >
                        <MessageCircle size={28} />
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-bold text-[#111827] leading-snug">
                        Khu Phố 3 – Phường An Phú trên Zalo
                      </h3>
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        Quét mã QR bằng Zalo hoặc chọn kênh bên dưới để gửi phản ánh 1022, tải biểu mẫu hành chính và nhận nhắc gia hạn tạm trú.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href="https://zalo.me/s/30172911027069915/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-[5px] bg-[#0B3B70] hover:bg-[#072A54] text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <MessageCircle size={14} aria-hidden="true" />
                      <span>Mở Zalo Mini App</span>
                      <ExternalLink size={12} className="opacity-80" aria-hidden="true" />
                    </a>

                    <a
                      href="https://zalo.me/bdhkhupho3"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-[5px] border border-[#0B3B70] bg-white hover:bg-[#EFF6FF] text-[#0B3B70] font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <span>Quan tâm Zalo OA</span>
                    </a>

                    {!isNativeCapacitorApp && (
                      <a
                        href="https://github.com/nghiemquynh0210/khuphothongminh/releases/latest/download/KP3-AnPhu.apk"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3 rounded-[5px] bg-[#9E1B1E] hover:bg-[#7F1518] text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Smartphone size={14} aria-hidden="true" />
                        <span>Tải App Android (.APK)</span>
                        <Download size={12} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Khối Liên kết Cổng Thông tin Cơ quan Cấp trên */}
                <div className="gov-panel p-4 space-y-2.5">
                  <h2 className="font-gov-serif text-sm font-black uppercase text-[#111827] pb-2 border-b border-[#E5E7EB] flex items-center gap-1.5">
                    <Landmark size={15} className="text-[#9E1B1E]" aria-hidden="true" />
                    <span>Liên kết cơ quan cấp trên</span>
                  </h2>
                  <ul className="divide-y divide-[#E5E7EB]">
                    {UPPER_AGENCY_LINKS.map((agency) => (
                      <li key={agency.href} className="py-2 first:pt-0 last:pb-0">
                        <a
                          href={agency.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#0B3B70] group-hover:text-[#9E1B1E] transition-colors leading-snug">
                              {agency.title}
                            </p>
                            <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">
                              {agency.desc}
                            </p>
                          </div>
                          <ExternalLink
                            size={13}
                            className="text-[#6B7280] group-hover:text-[#9E1B1E] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          </div>
        ) : (
          /* CÁC CHUYÊN TRANG CON (Bảo toàn 100% nghiệp vụ hiện hữu) */
          <div className="pb-16 min-h-[60vh]">
            {activeRoute === "about" && (
              <CitizenAboutKP3Section
                landingConfig={landingConfig}
                residents={residents}
                households={households}
                businesses={businesses}
              />
            )}

            {activeRoute === "services" && (
              <div className="pt-6">
                <CitizenQuickServices
                  formsCount={forms.length}
                  goTo={goTo}
                  onNavigateToTab={onNavigateToTab}
                />
              </div>
            )}

            {activeRoute === "reflection" && (
              <CitizenReflectionSection
                reports={reports}
                onAddReport={onAddReport}
                showToast={showToast}
                headingAs="h1"
              />
            )}

            {activeRoute === "forms" && (
              <CitizenFormsSection
                forms={forms}
                onNavigateToTab={onNavigateToTab}
                setPreviewForm={setPreviewForm}
                handleDownloadForm={handleDownloadForm}
                headingAs="h1"
              />
            )}

            {(activeRoute === "news" || activeRoute === "notices") && (
              <CitizenNewsSection
                displayNews={displayNews}
                upcomingEvents={upcomingEvents}
                initialCategory={activeRoute === "notices" ? "Thông báo khẩn" : "Tất cả"}
                setNewsDetail={setNewsDetail}
                onSelectEvent={(ev) => setEventDetail(ev)}
                onNavigateToTab={onNavigateToTab}
                isAdmin={isAdmin}
                isStaff={canManage}
                onAddNews={canManage ? () => setNewsEditorState({ open: true, item: null }) : undefined}
                onEditNews={canManage ? (item) => setNewsEditorState({ open: true, item }) : undefined}
                onDeleteNews={
                  canManage
                    ? (item) =>
                        setDeleteTarget({ kind: "news", id: item.id, title: item.title })
                    : undefined
                }
                onRefreshNews={onRefreshNews}
              />
            )}

            {activeRoute === "leadership" && (
              <CitizenLeadershipSection landingConfig={landingConfig} headingAs="h1" />
            )}

            {activeRoute === "schedule" && (
              <CitizenScheduleSection
                upcomingEvents={upcomingEvents}
                allEvents={normalizedEvents}
                publicSchedules={effectivePublicSchedules}
                setEventDetail={setEventDetail}
                onNavigateToTab={onNavigateToTab}
                isAdmin={isAdmin}
                isStaff={canManage}
                headingAs="h1"
                onAddEvent={canManage ? () => setEventEditorState({ open: true, item: null }) : undefined}
                onEditEvent={canManage ? (ev) => setEventEditorState({ open: true, item: ev }) : undefined}
                onDeleteEvent={
                  canManage
                    ? (ev) =>
                        setDeleteTarget({ kind: "event", id: ev.id, title: ev.title })
                    : undefined
                }
              />
            )}
          </div>
        )}
      </main>

      {/* 3. Footer Hành chính chuẩn Thông tư 22/2023/TT-BTTTT */}
      <CitizenFooter
        onOpenStaff={handleOpenStaff}
        isAdmin={isAdmin}
        isStaff={canManage}
        landingConfig={landingConfig}
      />

      {/* 4. Modals & Notifications */}
      <CitizenModals
        previewForm={previewForm}
        setPreviewForm={setPreviewForm}
        allForms={forms}
        eventDetail={eventDetail}
        setEventDetail={setEventDetail}
        allEvents={normalizedEvents}
        newsDetail={currentPath.startsWith("/news/detail/") ? null : newsDetail}
        setNewsDetail={setNewsDetail}
        allNews={displayNews}
        toast={toast}
        handleDownloadForm={handleDownloadForm}
        isAdmin={canManage}
        newsEditorState={newsEditorState}
        onCloseNewsEditor={() => setNewsEditorState({ open: false, item: null })}
        onSaveNews={(saved, isEdit) => {
          if (isEdit) {
            onUpdateNews?.(saved);
            if (newsDetail?.id === saved.id) setNewsDetail(saved);
            showToast(`Đã cập nhật bài viết "${saved.title}".`);
          } else {
            onAddNews?.(saved);
            showToast(`Đã đăng bài viết "${saved.title}".`);
          }
        }}
        onRequestEditNews={(item) => {
          setNewsDetail(null);
          setNewsEditorState({ open: true, item });
        }}
        onRequestDeleteNews={(item) =>
          setDeleteTarget({ kind: "news", id: item.id, title: item.title })
        }
        eventEditorState={eventEditorState}
        onCloseEventEditor={() => setEventEditorState({ open: false, item: null })}
        onSaveEvent={(saved, isEdit) => {
          if (isEdit) {
            onUpdateEvent?.(saved);
            if (eventDetail?.id === saved.id) setEventDetail(saved);
            showToast(`Đã cập nhật sự kiện "${saved.title}".`);
          } else {
            onAddEvent?.(saved);
            showToast(`Đã tạo sự kiện "${saved.title}".`);
          }
        }}
        onRequestEditEvent={(ev) => {
          setEventDetail(null);
          setEventEditorState({ open: true, item: ev });
        }}
        onRequestDeleteEvent={(ev) =>
          setDeleteTarget({ kind: "event", id: ev.id, title: ev.title })
        }
        deleteTarget={deleteTarget}
        onCloseDeleteConfirm={() => setDeleteTarget(null)}
        onConfirmDelete={() => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === "news") {
            onDeleteNews?.(deleteTarget.id);
            if (newsDetail?.id === deleteTarget.id) setNewsDetail(null);
            showToast(`Đã xóa bài viết "${deleteTarget.title}".`);
          } else {
            onDeleteEvent?.(deleteTarget.id);
            if (eventDetail?.id === deleteTarget.id) setEventDetail(null);
            showToast(`Đã xóa sự kiện "${deleteTarget.title}".`);
          }
          setDeleteTarget(null);
        }}
      />
      <PublicHostelCheckinModal />
    </div>
  );
}
