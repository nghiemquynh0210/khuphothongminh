import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarDays,
  Clock,
  ExternalLink,
  FileText,
  Home,
  Info,
  Landmark,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  MessageSquare,
  Newspaper,
  Phone,
  X,
} from "lucide-react";
import { LandingConfig } from "../../types";
import { DEFAULT_LANDING_CONFIG, ROUTES, Link } from "./landingConstants";
import { Button } from "../ui/Button";
import { Separator } from "../ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetClose,
  SheetTrigger,
} from "../ui/sheet";
import { cn } from "../../lib/utils";

export type GovFontScale = "sm" | "md" | "lg";

const FONT_SCALE_STORAGE_KEY = "kp3_gov_font_scale";

export interface CitizenHeaderProps {
  activeRoute?: string;
  onOpenStaff?: () => void;
  goTo?: (id: string) => void;
  isAdmin?: boolean;
  landingConfig?: LandingConfig;
  /** Optional inline search slot displayed inside the official Masthead on desktop/mobile */
  searchSlot?: React.ReactNode;
}

const PRIMARY_CITIZEN_NAV = [
  { id: "all", label: "Trang chủ", path: ROUTES.HOME, matchIds: ["all"], icon: Home },
  { id: "news", label: "Tin tức – Sự kiện", path: ROUTES.NEWS, matchIds: ["news", "notices"], icon: Newspaper },
  { id: "forms", label: "Biểu mẫu hành chính", path: ROUTES.FORMS, matchIds: ["forms"], icon: FileText },
  { id: "reflection", label: "Phản ánh 1022", path: ROUTES.REFLECTION, matchIds: ["reflection"], icon: MessageSquare },
  { id: "schedule", label: "Lịch tiếp dân", path: ROUTES.SCHEDULE, matchIds: ["schedule"], icon: Calendar },
  { id: "about", label: "Giới thiệu & Cán bộ", path: ROUTES.ABOUT, matchIds: ["about", "leadership"], icon: Info },
] as const;

const EXTERNAL_GOV_LINKS = [
  { label: "Đảng ủy P. An Phú", href: "https://danguy.phuonganphu.gov.vn/" },
  { label: "DVC Quốc gia", href: "https://dichvucong.gov.vn/" },
  { label: "Cổng 1022 TP.HCM", href: "https://1022.tphcm.gov.vn/" },
] as const;

function formatVietnameseOfficialDate(date: Date): string {
  const days = [
    "Chủ Nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy",
  ];
  const dayName = days[date.getDay()] || "";
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dayName}, ngày ${dd}/${mm}/${yyyy}`;
}

function readStoredFontScale(): GovFontScale {
  if (typeof window === "undefined") return "md";
  try {
    const stored = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY);
    if (stored === "sm" || stored === "md" || stored === "lg") return stored;
  } catch {
    // Ignore storage restriction errors
  }
  return "md";
}

function applyFontScaleToDocument(scale: GovFontScale) {
  if (typeof document === "undefined") return;
  if (scale === "md") {
    delete document.documentElement.dataset.govFontScale;
  } else {
    document.documentElement.dataset.govFontScale = scale;
  }
}

export default function CitizenHeader({
  activeRoute = "all",
  onOpenStaff,
  goTo,
  isAdmin = false,
  landingConfig = DEFAULT_LANDING_CONFIG,
  searchSlot,
}: CitizenHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fontScale, setFontScale] = useState<GovFontScale>(() => readStoredFontScale());
  const [logoError, setLogoError] = useState(false);

  const formattedDate = useMemo(() => formatVietnameseOfficialDate(new Date()), []);

  const safeHotline =
    landingConfig.hotline && !/x{3,}/i.test(landingConfig.hotline)
      ? landingConfig.hotline
      : "UBND Phường An Phú / Ban Điều hành KP3";

  const activeNavLabel = useMemo(() => {
    const matched = PRIMARY_CITIZEN_NAV.find((item) =>
      (item.matchIds as readonly string[]).includes(activeRoute)
    );
    return matched ? matched.label : "Trang chủ";
  }, [activeRoute]);

  useEffect(() => {
    applyFontScaleToDocument(fontScale);
    try {
      window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, fontScale);
    } catch {
      // Ignore storage write errors
    }
  }, [fontScale]);

  const handleNavClick = (id: string) => {
    setMobileMenuOpen(false);
    if (goTo) goTo(id);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024 && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mobileMenuOpen]);

  return (
    <>
      <header className="w-full" data-gov-header="official-3tier">
        {/* TẦNG 1: DẢI TIỆN ÍCH HÀNH CHÍNH (Top Utility Bar — Chuẩn NĐ 42/2022 & TT 22/2023) */}
        <div className="bg-[#7F1518] text-white border-b border-[#661013] text-[12px]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-[34px] py-1 flex flex-wrap items-center justify-between gap-2">
            {/* Ngày hành chính & Liên kết Cổng Cấp trên */}
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-white/95 font-medium whitespace-nowrap tabular-nums">
                <CalendarDays size={13} className="text-[#FDE68A] shrink-0" aria-hidden="true" />
                <span>{formattedDate}</span>
              </span>

              <span className="hidden lg:inline-block w-px h-3.5 bg-white/25" aria-hidden="true" />

              <div className="hidden lg:flex items-center gap-3">
                {EXTERNAL_GOV_LINKS.map((ext) => (
                  <a
                    key={ext.href}
                    href={ext.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-white/90 hover:text-[#FDE68A] transition-colors whitespace-nowrap underline-offset-2 hover:underline"
                  >
                    <span>{ext.label}</span>
                    <ExternalLink size={11} className="opacity-75 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>

            {/* Điều chỉnh cỡ chữ A- / A / A+ & Cổng Cán bộ */}
            <div className="flex items-center gap-2 shrink-0">
              <div
                role="group"
                aria-label="Điều chỉnh cỡ chữ hiển thị"
                data-testid="gov-font-scale-controls"
                className="inline-flex items-center gap-1"
              >
                <span className="hidden sm:inline text-white/80 text-[11px] mr-0.5">Cỡ chữ:</span>
                {(
                  [
                    { id: "sm", label: "A-", title: "Thu nhỏ cỡ chữ" },
                    { id: "md", label: "A", title: "Cỡ chữ mặc định" },
                    { id: "lg", label: "A+", title: "Phóng to cỡ chữ hỗ trợ người cao tuổi" },
                  ] as const
                ).map((btn) => {
                  const active = fontScale === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => {
                        applyFontScaleToDocument(btn.id);
                        setFontScale(btn.id);
                      }}
                      aria-pressed={active}
                      title={btn.title}
                      className={cn(
                        "h-6 min-w-[26px] px-1.5 rounded-[3px] text-[11px] font-bold transition-colors cursor-pointer",
                        active
                          ? "bg-[#C8921F] text-[#111827]"
                          : "bg-white/10 text-white/90 hover:bg-white/20"
                      )}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>

              <span className="hidden sm:inline-block w-px h-3.5 bg-white/25" aria-hidden="true" />

              <button
                type="button"
                onClick={() => onOpenStaff?.()}
                aria-label={isAdmin ? "Quản trị KP3" : "Cổng cán bộ"}
                title={
                  isAdmin
                    ? "Vào Bảng Điều Hành Quản Trị KP3 (/dashboard/cultural)"
                    : "Đến Cổng Đăng nhập Cán bộ (/login)"
                }
                className={cn(
                  "hidden sm:inline-flex items-center gap-1.5 h-6 px-2.5 rounded-[3px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap",
                  isAdmin
                    ? "bg-[#FDE68A] text-[#661013] hover:bg-white"
                    : "bg-white/15 hover:bg-white/25 text-white border border-white/25"
                )}
              >
                {isAdmin ? (
                  <>
                    <LayoutDashboard size={12} aria-hidden="true" />
                    <span>Quản trị KP3</span>
                  </>
                ) : (
                  <>
                    <LockKeyhole size={12} aria-hidden="true" />
                    <span>Cổng Cán bộ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* TẦNG 2: QUỐC HIỆU & MASTHEAD HÀNH CHÍNH TRANG NGHIÊM */}
        <div className="bg-[#FAF8F3] border-b-2 border-[#C8921F]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
            <Link
              to={ROUTES.HOME}
              onClick={() => handleNavClick("all")}
              className="flex items-center gap-3 sm:gap-4 text-left group min-w-0 flex-1"
              title="Về Trang chủ Cổng Thông tin Khu phố 3"
            >
              {/* Biểu trưng hành chính */}
              <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-[6px] border-2 border-[#C8921F] bg-[#9E1B1E] text-[#FDE68A] flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                {landingConfig.logoUrl && !logoError ? (
                  <img
                    src={landingConfig.logoUrl}
                    alt={landingConfig.siteTitle}
                    className="w-full h-full object-cover bg-white"
                    onError={() => setLogoError(true)}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center leading-none">
                    <Landmark size={24} strokeWidth={1.8} aria-hidden="true" />
                    <span className="text-[9px] font-black tracking-wider text-white mt-0.5">
                      KP3
                    </span>
                  </div>
                )}
              </div>

              {/* Tiêu đề 2 cấp cơ quan hành chính */}
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.07em] text-[#0B3B70] leading-tight">
                  Phường An Phú &bull; Thành phố Hồ Chí Minh
                </p>
                <p className="font-gov-serif text-base sm:text-xl lg:text-[22px] font-black uppercase text-[#9E1B1E] group-hover:text-[#7F1518] transition-colors leading-snug tracking-tight">
                  {landingConfig.siteTitle || "Cổng Thông tin Khu phố 3 – Phường An Phú"}
                </p>
                <p className="text-xs text-[#4B5563] font-medium truncate">
                  {landingConfig.siteSubtitle || "Công khai · Minh bạch · Phục vụ Nhân dân"}
                </p>
              </div>
            </Link>

            {/* Cột phải Masthead: Ô tra cứu nhanh toàn cổng hoặc Khối Trực ban hành chính */}
            {searchSlot ? (
              <div className="w-full lg:w-[340px] xl:w-[380px] shrink-0">{searchSlot}</div>
            ) : (
              <div className="hidden lg:flex items-center gap-3 border border-[#D8DCE3] bg-white px-3.5 py-2 rounded-[6px] shrink-0 max-w-xs">
                <div className="w-9 h-9 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-[#9E1B1E] flex items-center justify-center shrink-0">
                  <Phone size={17} strokeWidth={1.9} aria-hidden="true" />
                </div>
                <div className="min-w-0 text-xs leading-snug">
                  <p className="font-bold uppercase text-[10px] tracking-wider text-[#9E1B1E]">
                    Đường dây nóng hành chính
                  </p>
                  <p className="font-bold text-[#111827] truncate" title={safeHotline}>
                    {safeHotline}
                  </p>
                  <p className="text-[11px] text-[#4B5563] flex items-center gap-1 truncate">
                    <Clock size={11} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{landingConfig.workingHours}</span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* TẦNG 3: THANH ĐIỀU HƯỚNG CHÍNH (Sticky Đỏ Quốc kỳ thẫm — Contrast WCAG AAA 8.1:1) */}
      <nav
        aria-label="Điều hướng chính"
        className="sticky top-0 z-40 w-full bg-[#9E1B1E] text-white border-b border-[#7F1518] shadow-xs"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          {/* Desktop Primary Nav */}
          <div className="hidden lg:flex items-center justify-between h-11">
            <ul className="flex items-center h-full">
              {PRIMARY_CITIZEN_NAV.map((item) => {
                const isActive = (item.matchIds as readonly string[]).includes(activeRoute);
                const IconComp = item.icon;
                return (
                  <li key={item.id} className="h-full flex">
                    <Link
                      to={item.path}
                      onClick={() => handleNavClick(item.id)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "h-full px-3 xl:px-4 inline-flex items-center gap-1.5 text-[12px] xl:text-[13px] font-bold uppercase tracking-[0.02em] whitespace-nowrap transition-colors border-b-[3px]",
                        isActive
                          ? "bg-[#7F1518] text-[#FDE68A] border-[#C8921F]"
                          : "text-white/95 hover:bg-[#7F1518]/80 hover:text-white border-transparent"
                      )}
                    >
                      <IconComp size={14} strokeWidth={2} className="shrink-0 opacity-90" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <a
              href="https://danguy.phuonganphu.gov.vn/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden xl:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[4px] bg-[#7F1518] hover:bg-[#661013] border border-[#C8921F]/60 text-[11px] font-bold text-[#FDE68A] transition-colors whitespace-nowrap"
              title="Mở Không Gian Số Đảng Ủy Phường An Phú"
            >
              <Landmark size={12} aria-hidden="true" />
              <span>Không gian số Đảng ủy Phường</span>
              <ExternalLink size={11} className="opacity-80" aria-hidden="true" />
            </a>
          </div>

          {/* Mobile Compact Sticky Bar + Drawer */}
          <div className="flex lg:hidden items-center justify-between h-11 gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#FDE68A] truncate">
              {activeNavLabel}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenStaff?.()}
                aria-label={isAdmin ? "Quản trị KP3" : "Cổng cán bộ"}
                className="sm:hidden inline-flex items-center gap-1 h-8 px-2.5 rounded-[4px] bg-[#7F1518] border border-white/20 text-white text-[11px] font-bold cursor-pointer"
              >
                {isAdmin ? (
                  <>
                    <LayoutDashboard size={13} aria-hidden="true" />
                    <span>Quản trị</span>
                  </>
                ) : (
                  <>
                    <LockKeyhole size={13} aria-hidden="true" />
                    <span>Cán bộ</span>
                  </>
                )}
              </button>

              <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2.5 rounded-[4px] text-white hover:text-white hover:bg-[#7F1518] border border-white/25 inline-flex items-center gap-1.5 text-xs font-bold"
                    aria-label={mobileMenuOpen ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
                  >
                    {mobileMenuOpen ? (
                      <X size={16} aria-hidden="true" />
                    ) : (
                      <Menu size={16} aria-hidden="true" />
                    )}
                    <span>Danh mục</span>
                  </Button>
                </SheetTrigger>

                <SheetContent
                  side="top"
                  showClose={true}
                  className="lg:hidden border-b-2 border-[#C8921F] bg-[#FAF8F3] px-4 py-5 shadow-xl space-y-4 max-h-[88vh] overflow-y-auto"
                >
                  <SheetHeader className="pb-3 border-b border-[#D8DCE3]">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-[4px] bg-[#9E1B1E] border border-[#C8921F] text-[#FDE68A] flex items-center justify-center shrink-0">
                        <Landmark size={16} aria-hidden="true" />
                      </div>
                      <SheetTitle className="font-gov-serif text-sm font-black uppercase text-[#9E1B1E] truncate">
                        {landingConfig.siteTitle}
                      </SheetTitle>
                    </div>
                    <SheetDescription className="text-xs text-[#4B5563]">
                      Cổng thông tin &amp; dịch vụ cư dân số Khu phố 3, Phường An Phú
                    </SheetDescription>
                  </SheetHeader>

                  <nav aria-label="Điều hướng di động" className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {PRIMARY_CITIZEN_NAV.map((item) => {
                      const isActive = (item.matchIds as readonly string[]).includes(activeRoute);
                      const IconComp = item.icon;
                      return (
                        <SheetClose asChild key={item.id}>
                          <Link
                            to={item.path}
                            onClick={() => handleNavClick(item.id)}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                              "flex items-center gap-2.5 px-3 py-2.5 rounded-[6px] text-sm font-semibold text-left cursor-pointer transition-colors border",
                              isActive
                                ? "bg-white text-[#9E1B1E] border-[#D8DCE3] border-l-[3px] border-l-[#9E1B1E]"
                                : "bg-white/70 text-[#111827] hover:bg-white border-transparent hover:border-[#D8DCE3]"
                            )}
                          >
                            <IconComp
                              size={16}
                              className={isActive ? "text-[#9E1B1E]" : "text-[#4B5563]"}
                              aria-hidden="true"
                            />
                            <span>{item.label}</span>
                          </Link>
                        </SheetClose>
                      );
                    })}
                  </nav>

                  <Separator className="bg-[#D8DCE3]" />

                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#4B5563]">
                      Liên kết cơ quan cấp trên
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {EXTERNAL_GOV_LINKS.map((ext) => (
                        <a
                          key={ext.href}
                          href={ext.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[#D8DCE3] bg-white px-3 text-xs font-semibold text-[#0B3B70] hover:border-[#0B3B70] transition-colors"
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <Landmark size={13} className="shrink-0 text-[#9E1B1E]" aria-hidden="true" />
                            <span className="truncate">{ext.label}</span>
                          </span>
                          <ExternalLink size={12} className="shrink-0 opacity-70" aria-hidden="true" />
                        </a>
                      ))}
                    </div>

                    <SheetClose asChild>
                      <Button
                        variant="default"
                        onClick={() => onOpenStaff?.()}
                        className="w-full h-11 justify-center gap-2 rounded-[6px] text-sm font-bold bg-[#0B3B70] text-white hover:bg-[#072A54]"
                      >
                        {isAdmin ? (
                          <span className="inline-flex items-center gap-2 whitespace-nowrap">
                            <LayoutDashboard size={16} aria-hidden="true" />
                            <span>Quản trị KP3 (/dashboard/cultural)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 whitespace-nowrap">
                            <LockKeyhole size={16} aria-hidden="true" />
                            <span>Cổng dành cho Cán bộ</span>
                          </span>
                        )}
                      </Button>
                    </SheetClose>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
      </nav>
    </>
  );
}
