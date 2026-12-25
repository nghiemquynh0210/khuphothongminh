import React from "react";
import {
  BellRing,
  ChevronRight,
  Clock,
  ExternalLink,
  Landmark,
  LayoutDashboard,
  LockKeyhole,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { LandingConfig } from "../../types";
import { DEFAULT_LANDING_CONFIG, ROUTES, Link } from "./landingConstants";

export interface CitizenFooterProps {
  onOpenStaff: () => void;
  isAdmin?: boolean;
  isStaff?: boolean;
  landingConfig?: LandingConfig;
}

const UPPER_GOV_PORTALS = [
  { label: "Không gian số Đảng ủy P. An Phú", href: "https://danguy.phuonganphu.gov.vn/" },
  { label: "Cổng Dịch vụ công Quốc gia", href: "https://dichvucong.gov.vn/" },
  { label: "Cổng DVC TP. Hồ Chí Minh", href: "https://dichvucong.hochiminhcity.gov.vn/" },
  { label: "Cổng Thông tin 1022 TP.HCM", href: "https://1022.tphcm.gov.vn/" },
] as const;

export default function CitizenFooter({
  onOpenStaff,
  isAdmin = false,
  isStaff = false,
  landingConfig = DEFAULT_LANDING_CONFIG,
}: CitizenFooterProps) {
  const canManage = isStaff === true || isAdmin === true;
  const [qrError, setQrError] = React.useState(false);

  const safeHotline =
    landingConfig.hotline && !/x{3,}/i.test(landingConfig.hotline)
      ? landingConfig.hotline
      : "Liên hệ UBND Phường An Phú / Ban Điều hành KP3";

  const responsibleLeader = React.useMemo(() => {
    const list = landingConfig.leadership || [];
    const chief =
      list.find((m) => /trưởng khu phố/i.test(m.role)) ||
      list.find((m) => m.isTopLeader) ||
      list[0];
    if (chief && chief.name) {
      return `${chief.role} ${chief.name} — Ban Điều hành Khu phố 3`;
    }
    return "Trưởng Ban Điều hành Khu phố 3, Phường An Phú";
  }, [landingConfig.leadership]);

  return (
    <footer
      className="bg-[#0B3B70] text-white border-t-[3px] border-[#C8921F]"
      data-gov-footer="tt22-2023"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-12 gap-8 text-sm">
        {/* Cột 1 (5/12): Thông tin cơ quan & Chịu trách nhiệm nội dung theo Thông tư 22/2023/TT-BTTTT */}
        <div className="md:col-span-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-[5px] bg-[#9E1B1E] border border-[#C8921F] text-[#FDE68A] flex items-center justify-center shrink-0 mt-0.5">
              <Landmark size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FDE68A]">
                Phường An Phú &bull; Thành phố Hồ Chí Minh
              </p>
              <p className="font-gov-serif font-black text-base uppercase text-white leading-snug">
                {landingConfig.siteTitle}
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-1 text-xs text-blue-100/95 leading-relaxed">
            <p className="font-medium text-white">{landingConfig.footerOperator}</p>
            <p className="flex items-start gap-2">
              <UserCheck size={14} className="shrink-0 mt-0.5 text-[#FDE68A]" aria-hidden="true" />
              <span>
                <strong className="text-white">Chịu trách nhiệm nội dung:</strong> {responsibleLeader}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <MapPin size={14} className="shrink-0 mt-0.5 text-[#FDE68A]" aria-hidden="true" />
              <span>
                <strong className="text-white">Trụ sở:</strong> {landingConfig.contactAddress}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Phone size={14} className="shrink-0 mt-0.5 text-[#FDE68A]" aria-hidden="true" />
              <span>
                <strong className="text-white">Đường dây nóng:</strong> {safeHotline}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Clock size={14} className="shrink-0 mt-0.5 text-[#FDE68A]" aria-hidden="true" />
              <span>
                <strong className="text-white">Giờ tiếp dân:</strong> {landingConfig.workingHours}
              </span>
            </p>
            <p className="flex items-center gap-2">
              <Mail size={14} className="shrink-0 text-[#FDE68A]" aria-hidden="true" />
              <a
                href={`mailto:${landingConfig.contactEmail}`}
                className="text-white hover:text-[#FDE68A] underline-offset-4 hover:underline"
              >
                {landingConfig.contactEmail}
              </a>
            </p>
          </div>
        </div>

        {/* Cột 2 (3/12): Chuyên mục & Liên kết Cổng Dịch vụ công cấp trên */}
        <div className="md:col-span-3 space-y-4">
          <div className="space-y-2.5">
            <p className="font-bold text-[#FDE68A] uppercase text-xs tracking-wider pb-1.5 border-b border-white/15">
              Chuyên mục Cổng cư dân
            </p>
            <ul className="space-y-1.5 text-xs">
              {[
                { label: "Giới thiệu Khu phố 3", to: ROUTES.ABOUT },
                { label: "Danh bạ Ban Điều hành", to: ROUTES.LEADERSHIP },
                { label: "Biểu mẫu hành chính", to: ROUTES.FORMS },
                { label: "Gửi / Tra cứu Phản ánh 1022", to: ROUTES.REFLECTION },
                { label: "Lịch tiếp dân & Sự kiện", to: ROUTES.SCHEDULE },
              ].map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-flex items-center gap-1.5 text-blue-100 hover:text-[#FDE68A] transition-colors py-0.5"
                  >
                    <ChevronRight size={12} className="text-[#C8921F] shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[#FDE68A] uppercase text-xs tracking-wider pb-1.5 border-b border-white/15">
              Liên kết cơ quan cấp trên
            </p>
            <ul className="space-y-1.5 text-xs">
              {UPPER_GOV_PORTALS.map((portal) => (
                <li key={portal.href}>
                  <a
                    href={portal.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-100 hover:text-[#FDE68A] transition-colors py-0.5"
                  >
                    <ExternalLink size={11} className="text-[#C8921F] shrink-0" aria-hidden="true" />
                    <span>{portal.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Cột 3 (4/12): Kênh Zalo OA Chính thức, Bảo vệ Dữ liệu & Cổng Cán bộ */}
        <div className="md:col-span-4 space-y-3">
          <p className="font-bold text-[#FDE68A] uppercase text-xs tracking-wider pb-1.5 border-b border-white/15 flex items-center gap-1.5">
            <BellRing size={13} className="text-[#FDE68A]" aria-hidden="true" />
            Kênh Zalo OA Chính thức &amp; Bảo vệ Dữ liệu
          </p>

          <div className="bg-[#072A54] border border-white/15 rounded-[6px] p-3 flex flex-row md:flex-col lg:flex-row items-start sm:items-center md:items-start lg:items-center gap-3">
            {!qrError ? (
              <img
                src="/zalo_mini_app_v2_qr_code.png"
                alt="QR Zalo OA Ban Điều Hành Khu Phố 3"
                className="w-16 h-16 rounded-[4px] bg-white p-1 shrink-0 object-contain"
                loading="lazy"
                onError={() => setQrError(true)}
              />
            ) : (
              <div
                className="w-16 h-16 rounded-[4px] bg-white/10 border border-white/20 flex items-center justify-center shrink-0 text-[#FDE68A]"
                aria-hidden="true"
              >
                <MessageCircle size={24} />
              </div>
            )}
            <div className="space-y-1 min-w-0 flex-1">
              <p className="font-bold text-white text-xs leading-snug">
                Ban Điều Hành Khu Phố 3 — Phường An Phú
              </p>
              <p className="text-[11px] text-blue-100/90 leading-relaxed">
                Nhận thông báo điều hành &amp; nhắc gia hạn tạm trú trước 15 ngày.
              </p>
              <a
                href="https://zalo.me/bdhkhupho3"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-wrap items-center gap-1 py-0.5 text-xs font-bold text-[#FDE68A] hover:text-white hover:underline break-words"
              >
                <MessageCircle size={12} className="shrink-0" aria-hidden="true" />
                <span>Quan tâm Zalo OA</span>
                <span className="font-normal text-blue-200/90">(zalo.me/bdhkhupho3)</span>
                <ExternalLink size={11} className="shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>

          <p className="text-xs text-blue-100/90 leading-relaxed flex items-start gap-2">
            <ShieldCheck size={14} className="shrink-0 mt-0.5 text-[#FDE68A]" aria-hidden="true" />
            <span>
              Thông tin cá nhân cư dân chỉ phục vụ tiếp nhận và giải quyết thủ tục địa bàn theo{" "}
              <strong className="text-white">Nghị định 13/2023/NĐ-CP</strong>.
            </span>
          </p>

          <Link
            to={canManage ? ROUTES.DASHBOARD_CULTURAL : ROUTES.DASHBOARD}
            onClick={(e) => {
              e.preventDefault();
              onOpenStaff();
            }}
            className="inline-flex items-center gap-2 min-h-10 px-4 rounded-[6px] bg-[#9E1B1E] hover:bg-[#7F1518] border border-[#C8921F]/70 text-white text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer"
            title={
              canManage
                ? "Đến Kênh Tin Tức & Sự Kiện (/dashboard/cultural)"
                : "Đến Bảng Điều Hành Cán Bộ (/dashboard)"
            }
          >
            {canManage ? (
              <>
                <LayoutDashboard size={15} aria-hidden="true" />
                <span>Quản trị Kênh Tin tức &amp; Sự kiện</span>
              </>
            ) : (
              <>
                <LockKeyhole size={15} aria-hidden="true" />
                <span>Cổng dành cho Cán bộ</span>
              </>
            )}
          </Link>
        </div>
      </div>

      {/* Bottom Legal & Source Attribution Bar (extra bottom pad on mobile for fixed citizen nav bar) */}
      <div className="bg-[#072A54] border-t border-white/15 pt-3.5 pb-20 lg:pb-3.5 px-4 text-center text-xs text-blue-100/90 space-y-1">
        <p>
          Ghi rõ nguồn <strong className="text-white">Cổng Thông tin Khu phố 3 – Phường An Phú</strong> khi phát hành lại thông tin từ cổng này.
        </p>
        <p className="text-[11px] text-blue-200/80">
          Cổng thông tin cộng đồng do Ban Điều hành Khu phố 3 vận hành, kết nối dữ liệu Không gian số Đảng ủy Phường An Phú (Nhiệm kỳ 2025–2030).
        </p>
      </div>
    </footer>
  );
}
