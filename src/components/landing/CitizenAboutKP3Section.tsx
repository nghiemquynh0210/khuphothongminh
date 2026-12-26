import React, { useState } from "react";
import { 
  Building2, 
  Compass, 
  ExternalLink, 
  Images,
  MapPin, 
  Phone, 
  Users, 
  Landmark, 
  Award, 
  CheckCircle2, 
  ChevronRight, 
  Share2, 
  Maximize2, 
  X,
  Globe,
  Home,
  Briefcase
} from "lucide-react";
import { Business, Household, LandingConfig, Resident } from "../../types";
import { KP3_OFFICIAL_BASELINE, computeKp3PopulationMetrics } from "../../utils/kp3Utils";
import {
  DEFAULT_LANDING_CONFIG,
  DEFAULT_LEADERSHIP_MEMBERS,
  mergeLandingConfig,
} from "./landingConstants";
import { enforcePartySecretaryFirst } from "../../utils/leadershipSync";

export interface CitizenAboutKP3SectionProps {
  landingConfig?: LandingConfig;
  residents?: Resident[];
  households?: Household[];
  businesses?: Business[];
}

export default function CitizenAboutKP3Section({
  landingConfig = DEFAULT_LANDING_CONFIG,
  residents = [],
  households = [],
  businesses = [],
}: CitizenAboutKP3SectionProps) {
  const [showMapZoom, setShowMapZoom] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const activeHouseholds = (households || []).filter((h) => !(h as { deletedAt?: string }).deletedAt);
  const permanentHouseholds = activeHouseholds.filter((h) => (h.type || "Thường trú") === "Thường trú");
  const temporaryHouseholds = activeHouseholds.filter((h) => h.type === "Tạm trú");
  const hasLiveStats = residents.length > 0 || activeHouseholds.length > 0 || businesses.length > 0;
  const popMetrics = computeKp3PopulationMetrics(residents, permanentHouseholds);
  const displayTotalHouseholds =
    activeHouseholds.length > 0 ? activeHouseholds.length : KP3_OFFICIAL_BASELINE.households;
  const displayPopulation =
    residents.length > 0 ? popMetrics.officialPopulation : KP3_OFFICIAL_BASELINE.population;
  const displayBusinesses =
    businesses.length > 0 ? businesses.length : KP3_OFFICIAL_BASELINE.activeBusinessesTotal;

  const merged = mergeLandingConfig(landingConfig);
  const about = merged.about || DEFAULT_LANDING_CONFIG.about!;
  const leadership = enforcePartySecretaryFirst(
    merged.leadership && merged.leadership.length > 0
      ? merged.leadership
      : DEFAULT_LEADERSHIP_MEMBERS
  );
  const associationDirectory = (
    merged.associationLeaders && merged.associationLeaders.length > 0
      ? merged.associationLeaders
      : DEFAULT_LANDING_CONFIG.associationLeaders || []
  ).filter((a) => a.assocId !== "ASC_DANG" && a.assocId !== "ASC_BDH");
  const galleryImages = merged.galleryImages || [];

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <section id="about" tabIndex={-1} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-16 outline-none">
      <div className="space-y-8">

        {/* 1. Header Banner Giới Thiệu Trang Trọng */}
        <div className="bg-gov-navy border border-blue-950 rounded-2xl text-white p-6 sm:p-10 relative overflow-hidden">
          <div className="relative z-10 max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-red-700 border border-red-500 text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5">
                <Landmark size={13} aria-hidden="true" /> KHU PHỐ 03 / 14 KHU PHỐ
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-blue-100 text-xs font-semibold border border-white/25 inline-flex items-center gap-1">
                <Globe size={13} aria-hidden="true" /> DỮ LIỆU ĐẢNG BỘ PHƯỜNG AN PHÚ
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
              Giới Thiệu Khu Phố 3 – Phường An Phú
            </h1>

            <p className="text-blue-100 text-sm sm:text-base leading-relaxed font-normal">
              {about.summaryText}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3 text-xs">
              <a 
                href="https://danguy.phuonganphu.gov.vn/ban-do" 
                target="_blank" 
                rel="noreferrer"
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-gov-navy font-bold hover:bg-blue-50 transition-colors inline-flex items-center gap-2 border border-white"
              >
                <Compass size={15} aria-hidden="true" /> Xem trên Cổng Đảng ủy Phường <ExternalLink size={13} aria-hidden="true" />
              </a>
              <button 
                type="button"
                onClick={handleShare}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold transition-colors inline-flex items-center gap-2 border border-white/25 cursor-pointer"
              >
                <Share2 size={15} aria-hidden="true" /> {copiedLink ? "Đã sao chép liên kết!" : "Chia sẻ trang"}
              </button>
            </div>
          </div>
        </div>

        {/* 2. Quy Mô Địa Bàn & Chỉ Số Phát Triển (KPI Cards — đồng bộ CSDL thực với Dashboard) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-1">
            <span className="text-slate-600 text-xs font-semibold flex items-center gap-1.5">
              <Home size={15} className="text-blue-700" aria-hidden="true" /> Hộ gia đình quản lý
            </span>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
              {displayTotalHouseholds.toLocaleString("vi-VN")}
            </div>
            <p className="text-xs text-slate-600">
              {activeHouseholds.length > 0
                ? `${permanentHouseholds.length.toLocaleString("vi-VN")} thường trú (CT01) • ${temporaryHouseholds.length.toLocaleString("vi-VN")} tạm trú (CT08)`
                : "Hộ thường trú (CT01) & tạm trú"}
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-1">
            <span className="text-slate-600 text-xs font-semibold flex items-center gap-1.5">
              <Users size={15} className="text-emerald-700" aria-hidden="true" /> Dân số khu phố
            </span>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
              {displayPopulation.toLocaleString("vi-VN")}
            </div>
            <p className="text-xs text-slate-600">
              {hasLiveStats && residents.length > 0
                ? `Đồng bộ trực tiếp (${residents.length.toLocaleString("vi-VN")} hồ sơ số hóa)`
                : "Nhân khẩu quản lý trên VNeID"}
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-1">
            <span className="text-slate-600 text-xs font-semibold flex items-center gap-1.5">
              <Briefcase size={15} className="text-amber-700" aria-hidden="true" /> Cơ sở kinh doanh
            </span>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
              {displayBusinesses.toLocaleString("vi-VN")}
            </div>
            <p className="text-xs text-slate-600">Hộ KD cá thể &amp; doanh nghiệp</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-1">
            <span className="text-slate-600 text-xs font-semibold flex items-center gap-1.5">
              <Award size={15} className="text-purple-700" aria-hidden="true" /> Đô thị văn minh
            </span>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">
              {about.civilizedStatValue}
            </div>
            <p className="text-xs text-slate-600">{about.civilizedStatLabel}</p>
          </div>
        </div>

        {/* 3. Bản Đồ Số Hóa Địa Giới Hành Chính Khu Phố 3 */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <span className="text-xs font-black text-rose-700 uppercase tracking-widest block">
                BẢN ĐỒ ĐỊA GIỚI HÀNH CHÍNH
              </span>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 mt-0.5">
                Bản Đồ Số Hóa Vị Trí Địa Lý Khu Phố 3
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button 
                type="button"
                onClick={() => setShowMapZoom(true)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Maximize2 size={14} aria-hidden="true" /> Phóng to bản đồ
              </button>
              <a 
                href="https://danguy.phuonganphu.gov.vn/ban-do" 
                target="_blank" 
                rel="noreferrer"
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gov-blue hover:bg-gov-navy text-white text-xs font-bold transition-colors flex items-center gap-1.5"
              >
                Bản đồ 14 KP Phường <ExternalLink size={13} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Cột Trái: Ảnh Bản đồ số KP3 */}
            <div className="lg:col-span-7">
              <button 
                type="button"
                onClick={() => setShowMapZoom(true)}
                aria-label="Nhấn để phóng to bản đồ địa giới Khu phố 3"
                className="group relative w-full block text-left rounded-2xl overflow-hidden border border-slate-200 cursor-pointer aspect-video bg-slate-100"
              >
                {!brokenImages["about-map"] ? (
                  <img 
                    src={about.mapImageUrl} 
                    alt="Bản đồ địa giới hành chính Khu phố 3 - Phường An Phú" 
                    className="w-full h-full object-cover"
                    onError={() => setBrokenImages((prev) => ({ ...prev, "about-map": true }))}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-500 p-6 text-center">
                    <Compass size={32} className="text-gov-blue" aria-hidden="true" />
                    <span className="text-xs font-bold text-slate-700">Bản đồ địa giới Khu phố 3 – Phường An Phú</span>
                  </div>
                )}
                <div className="absolute bottom-3 right-3 px-3.5 py-2 rounded-xl bg-slate-950 text-white text-xs font-bold inline-flex items-center gap-1.5 border border-white/25">
                  <Maximize2 size={14} aria-hidden="true" /> Phóng to bản đồ chi tiết
                </div>
                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-rose-700 text-white text-xs font-black tracking-wider uppercase border border-rose-500">
                  SỐ HÓA: KHU PHỐ 3
                </div>
              </button>
            </div>

            {/* Cột Phải: Miêu tả địa giới & Trục đường giao thông */}
            <div className="lg:col-span-5 space-y-4 text-xs sm:text-sm text-slate-600">
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100 space-y-2">
                <span className="font-bold text-gov-navy flex items-center gap-1.5 text-xs">
                  <MapPin size={15} className="text-rose-500" /> {about.transportTitle}:
                </span>
                <p className="leading-relaxed">
                  {about.transportIntro}
                </p>
                <ul className="space-y-1 font-medium text-slate-700 pl-2">
                  {about.transportRoutes
                    .filter((route, idx, arr) => {
                      const norm = route.trim().toLowerCase();
                      if (!norm) return false;
                      // Bỏ qua mục tên ngắn trùng lặp (vd: "X1" khi đã có "Đường X1 (...)")
                      return !arr.some(
                        (other, oIdx) =>
                          oIdx !== idx &&
                          other.trim().length > norm.length &&
                          other.toLowerCase().includes(norm)
                      );
                    })
                    .map((route, idx) => (
                      <li key={idx}>• {route}</li>
                    ))}
                </ul>
              </div>

              <div className="p-4 rounded-[6px] bg-[#FEF9E7] border border-[#E6C875] space-y-1.5">
                <span className="font-bold text-[#9E1B1E] flex items-center gap-1.5 text-xs">
                  <CheckCircle2 size={15} className="text-[#9E1B1E]" /> {about.selfGovTitle}:
                </span>
                <p className="leading-relaxed text-[#111827]">
                  {about.selfGovDescription}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 3B. Thư Viện Hình Ảnh Hoạt Động Khu Phố 3 */}
        {galleryImages.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-4">
            <div>
              <span className="text-xs font-black text-[#9E1B1E] uppercase tracking-widest block">
                HÌNH ẢNH HOẠT ĐỘNG THỰC TẾ
              </span>
              <h2 className="font-gov-serif text-lg sm:text-xl font-black text-[#0B3B70] mt-0.5 flex items-center gap-2">
                <Images size={20} className="text-[#9E1B1E]" aria-hidden="true" />
                Thư viện Ảnh Cộng đồng Khu Phố 3
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {galleryImages.map((img) => (
                <figure
                  key={img.id}
                  className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 flex flex-col"
                >
                  <div className="aspect-video w-full bg-slate-100 overflow-hidden">
                    {!brokenImages[img.id] ? (
                      <img
                        src={img.url}
                        alt={img.caption}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={() => setBrokenImages((prev) => ({ ...prev, [img.id]: true }))}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Images size={28} aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <figcaption className="p-3 text-xs font-medium text-slate-700 bg-white border-t border-slate-100">
                    {img.caption}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}

        {/* 4. Cấp Ủy & Cơ cấu Cán bộ Khu Phố 3 */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-5">
          <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-black text-rose-700 uppercase tracking-widest block">
                TỔ CHỨC CƠ SỞ ĐẢNG &amp; BAN ĐIỀU HÀNH
              </span>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 mt-0.5">
                Cấp Ủy &amp; Cán bộ Khu Phố 3 ({leadership.length} nhân sự)
              </h2>
            </div>
            <a 
              href="https://danguy.phuonganphu.gov.vn/chi-bo" 
              target="_blank" 
              rel="noreferrer"
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-bold transition-colors flex items-center gap-1.5 self-start sm:self-auto"
            >
              Tra cứu danh sách 39 Chi bộ Phường <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {leadership.map((cu, idx) => {
              const isTop = idx === 0 || Boolean(cu.isTopLeader);
              return (
                <div 
                  key={cu.id}
                  className={`p-5 rounded-2xl border transition-colors flex flex-col justify-between space-y-3 ${
                    isTop
                      ? "bg-rose-50/70 border-rose-300 ring-1 ring-rose-200/80"
                      : cu.isHighlight 
                      ? "bg-rose-50/40 border-rose-200" 
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="space-y-2">
                    {isTop && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-rose-800 bg-rose-100 border border-rose-200 px-2.5 py-0.5 rounded-full">
                        ★ Người đứng đầu Khu phố 3
                      </span>
                    )}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      {cu.avatar && !brokenImages[`leader-${cu.id}`] ? (
                        <img
                          src={cu.avatar}
                          alt={cu.name}
                          className="w-14 h-[84px] rounded-xl object-cover object-top border border-slate-200 bg-slate-100 shrink-0"
                          onError={() => setBrokenImages((prev) => ({ ...prev, [`leader-${cu.id}`]: true }))}
                        />
                      ) : (
                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          #{String(idx + 1).padStart(2, "0")}
                        </span>
                      )}
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                        isTop || cu.isHighlight 
                          ? "bg-red-700 text-white border-red-700" 
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}>
                        {cu.role}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-extrabold text-base text-slate-900">
                        {cu.name}
                      </h3>
                      {cu.subRole && (
                        <span className="text-xs font-bold text-emerald-700 block mt-0.5">
                          {cu.subRole}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {cu.description || cu.scope}
                    </p>
                  </div>

                  {cu.phone && (
                    <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 font-medium">Điện thoại:</span>
                      <a 
                        href={`tel:${cu.phone}`} 
                        className="min-h-[36px] text-xs font-black font-mono text-gov-blue hover:text-gov-navy flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors"
                      >
                        <Phone size={12} aria-hidden="true" /> {cu.phone}
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Trưởng / Phó các Chi hội Đoàn thể & Tổ tự quản tại Khu Phố 3 */}
          {associationDirectory.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div>
                <span className="text-xs font-black text-emerald-700 uppercase tracking-widest block">
                  MẶT TRẬN, ĐOÀN THỂ &amp; TỰ QUẢN CƠ SỞ
                </span>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                  Trưởng / Phó các Ban, Chi hội &amp; Tổ chuyên trách ({associationDirectory.length} đơn vị)
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {associationDirectory.map((assoc) => (
                  <div
                    key={assoc.assocId}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                        {assoc.assocName}
                      </h4>
                      <span className="text-[11px] font-mono font-semibold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200 shrink-0">
                        {assoc.memberCount} TV
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">
                      {assoc.headRole}: <strong className="text-slate-900">{assoc.headName}</strong>
                    </p>
                    {assoc.deputyList && assoc.deputyList.length > 0 && (
                      <p className="text-xs text-slate-600">
                        {assoc.deputyList[0].role}:{" "}
                        <span className="font-semibold text-slate-800">
                          {assoc.deputyList.map((d) => d.name).join(", ")}
                        </span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 5. Cổng Liên Kết Số Hóa Đảng Ủy Phường An Phú (Inter-portal Navigation) */}
        <div className="bg-slate-800 border border-slate-700 text-white rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-700 pb-4">
            <div>
              <span className="text-xs font-extrabold text-teal-300 uppercase tracking-wider block">
                HỆ SINH THÁI CHUYỂN ĐỔI SỐ
              </span>
              <h2 className="text-lg sm:text-xl font-black text-white mt-0.5">
                Cổng Không Gian Số Đảng Ủy Phường An Phú
              </h2>
            </div>
            <a 
              href="https://danguy.phuonganphu.gov.vn/" 
              target="_blank" 
              rel="noreferrer"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-black text-xs transition-colors flex items-center gap-2 self-start sm:self-auto"
            >
              Mở Cổng Đảng ủy Phường <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <a 
              href="https://danguy.phuonganphu.gov.vn/ban-do" 
              target="_blank" 
              rel="noreferrer"
              className="p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all space-y-1.5 group"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-teal-300 text-sm flex items-center gap-1.5">
                  <Compass size={16} /> Bản đồ số 14 Khu phố
                </span>
                <ChevronRight size={14} className="text-white/60" />
              </div>
              <p className="text-slate-300 leading-relaxed">
                Tra cứu trực quan toàn bộ bản đồ địa giới hành chính 14 khu phố Phường An Phú sau khi sắp xếp theo Nghị quyết 34-NQ/ĐU.
              </p>
            </a>

            <a 
              href="https://danguy.phuonganphu.gov.vn/chi-bo" 
              target="_blank" 
              rel="noreferrer"
              className="p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all space-y-1.5 group"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-teal-300 text-sm flex items-center gap-1.5">
                  <Building2 size={16} /> 39 Chi, Đảng bộ trực thuộc
                </span>
                <ChevronRight size={14} className="text-white/60" />
              </div>
              <p className="text-slate-300 leading-relaxed">
                Danh sách lãnh đạo cấp ủy, điện thoại liên hệ và địa chỉ của 14 Chi bộ Khu phố, Khối trường học, LLVT và Doanh nghiệp.
              </p>
            </a>

            <a 
              href="https://www.facebook.com/share/1DX3AibKtJ/?mibextid=wwXIfr" 
              target="_blank" 
              rel="noreferrer"
              className="p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all space-y-1.5 group"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-teal-300 text-sm flex items-center gap-1.5">
                  <Globe size={16} /> Fanpage Phường An Phú
                </span>
                <ChevronRight size={14} className="text-white/60" />
              </div>
              <p className="text-slate-300 leading-relaxed">
                Kênh thông tin tuyên truyền chính thức của Đảng ủy – HĐND – UBND Phường An Phú trên mạng xã hội Facebook.
              </p>
            </a>
          </div>
        </div>

      </div>

      {/* MODAL PHÓNG TO BẢN ĐỒ CHI TIẾT */}
      {showMapZoom && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-slate-50">
              <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                <span className="font-black px-2.5 py-0.5 rounded-full bg-rose-700 text-white">
                  KHU PHỐ 3
                </span>
                <span className="font-bold text-slate-800 truncate">Bản đồ số địa giới hành chính Phường An Phú</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a 
                  href={about.mapImageUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-colors flex items-center gap-1"
                >
                  Mở ảnh gốc <ExternalLink size={12} aria-hidden="true" />
                </a>
                <button 
                  type="button"
                  onClick={() => setShowMapZoom(false)}
                  aria-label="Đóng bản đồ phóng to"
                  className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer flex items-center justify-center"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-slate-100">
              <img 
                src={about.mapImageUrl} 
                alt="Bản đồ Khu phố 3 phóng to" 
                className="max-h-[75vh] w-auto object-contain rounded-xl border border-slate-200"
              />
            </div>

            <div className="p-3 bg-white border-t border-slate-200 text-center text-xs text-slate-600">
              {about.mapCaption}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

