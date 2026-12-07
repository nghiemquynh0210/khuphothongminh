import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  MapPin,
  Save,
  Users,
  X,
} from "lucide-react";
import { CommunityEvent } from "../types";
import { COVER_PRESETS, findVenueScheduleConflicts } from "../components/news/newsHelpers";
import { YouTubeLinkField } from "../components/common/YouTubeVideoPlayer";
import {
  getYouTubeThumbnailUrl,
  getYouTubeValidationError,
  normalizeYouTubeUrl,
} from "../utils/youtubeUtils";
import { PageHeader } from "../components/common/PageHeader";
import { ReportSelect } from "../components/reports/ReportSelect";
import { LoadingFade } from "../components/common/LoadingFade";
import { InlineNotice } from "../components/ui/ConfirmModal";
import {
  ROUTES,
  getEventDetailPath,
  navigate,
} from "../routes";

export const CULTURAL_VENUES = [
  "Nhà Văn hóa Khu phố 3 (Hội trường 80 chỗ)",
  "Phòng Sinh hoạt Chi bộ KP3 (30 chỗ)",
  "Sân Nhà Văn hóa Khu phố 3 (120 chỗ)",
  "Điểm sinh hoạt cụm dân cư KP3",
];

export interface EventFormPageProps {
  mode: "create" | "edit";
  eventId?: string;
  events: CommunityEvent[];
  initialVenue?: string;
  isDataLoading?: boolean;
  basePath?: string;
  onAddEvent?: (newEvent: CommunityEvent) => void;
  onUpdateEvent?: (updatedEvent: CommunityEvent) => void;
  onCancel?: () => void;
  onSaved?: (savedEvent: CommunityEvent, mode: "create" | "edit") => void;
}

export default function EventFormPage({
  mode,
  eventId,
  events,
  initialVenue,
  isDataLoading = false,
  basePath = ROUTES.DASHBOARD_CULTURAL,
  onAddEvent,
  onUpdateEvent,
  onCancel,
  onSaved,
}: EventFormPageProps) {
  const existingEvent = useMemo(() => {
    if (mode === "edit" && eventId) {
      return events.find((e) => e.id === eventId) || null;
    }
    return null;
  }, [mode, eventId, events]);

  const [title, setTitle] = useState("");
  const [organizer, setOrganizer] = useState("Ban Điều hành Khu phố 3");
  const [expectedAttendees, setExpectedAttendees] = useState(50);
  const [dateTime, setDateTime] = useState("");
  const [location, setLocation] = useState(CULTURAL_VENUES[0]);
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [status, setStatus] = useState<CommunityEvent["status"]>("Sắp diễn ra");

  const [notice, setNotice] = useState<{
    type: "success" | "error" | "warning";
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [allowConflictOverride, setAllowConflictOverride] = useState(false);

  useEffect(() => {
    if (mode === "edit" && existingEvent) {
      setTitle(existingEvent.title || "");
      setOrganizer(existingEvent.organizer || "Ban Điều hành Khu phố 3");
      setExpectedAttendees(existingEvent.expectedAttendees || 50);
      setDateTime(existingEvent.dateTime || "");
      setLocation(existingEvent.location || CULTURAL_VENUES[0]);
      setDescription(existingEvent.description || "");
      setImageUrl(existingEvent.imageUrl || "");
      setYoutubeUrl(existingEvent.youtubeUrl || "");
      setStatus(existingEvent.status || "Sắp diễn ra");
      setAllowConflictOverride(false);
    } else if (mode === "create") {
      let resolvedVenue = initialVenue?.trim() || "";
      if (!resolvedVenue) {
        try {
          resolvedVenue = (sessionStorage.getItem("kp3_preselected_venue") || "").trim();
          sessionStorage.removeItem("kp3_preselected_venue");
        } catch {}
      } else {
        try {
          sessionStorage.removeItem("kp3_preselected_venue");
        } catch {}
      }
      setTitle("");
      setOrganizer("Ban Điều hành Khu phố 3");
      setExpectedAttendees(50);
      setDateTime("");
      setLocation(resolvedVenue || CULTURAL_VENUES[0]);
      setDescription("");
      setImageUrl("");
      setYoutubeUrl("");
      setStatus("Sắp diễn ra");
      setAllowConflictOverride(false);
    }
  }, [mode, existingEvent, initialVenue]);

  const conflictingEvents = useMemo(
    () =>
      findVenueScheduleConflicts(
        location,
        dateTime,
        events,
        mode === "edit" ? eventId : undefined
      ),
    [location, dateTime, events, mode, eventId]
  );

  useEffect(() => {
    setAllowConflictOverride(false);
  }, [location, dateTime]);

  const venueOptions = useMemo(() => {
    const list = [...CULTURAL_VENUES];
    if (location && !list.includes(location)) {
      list.unshift(location);
    }
    return list.map((v) => ({ value: v, label: v }));
  }, [location]);

  const handleBack = () => {
    if (onCancel) {
      onCancel();
      return;
    }
    if (mode === "edit" && eventId) {
      navigate(getEventDetailPath(eventId, basePath));
    } else {
      navigate(basePath);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setNotice({
        type: "error",
        message: "Vui lòng nhập tên sự kiện / hoạt động phong trào.",
      });
      return;
    }
    if (!dateTime.trim()) {
      setNotice({
        type: "error",
        message: "Vui lòng nhập thời gian tổ chức sự kiện.",
      });
      return;
    }
    if (!description.trim()) {
      setNotice({
        type: "error",
        message: "Vui lòng nhập nội dung chi tiết chương trình.",
      });
      return;
    }
    const ytError = getYouTubeValidationError(youtubeUrl);
    if (ytError) {
      setNotice({
        type: "error",
        message: ytError,
      });
      return;
    }
    if (conflictingEvents.length > 0 && !allowConflictOverride) {
      setNotice({
        type: "warning",
        message: `Cảnh báo trùng lịch hội trường (Double-booking)! Địa điểm "${location}" đã được đăng ký cho sự kiện "${conflictingEvents[0].title}" (${conflictingEvents[0].dateTime}). Vui lòng chọn phòng/khung giờ khác hoặc xác nhận ghép lịch bên dưới.`,
      });
      return;
    }

    const normalizedYoutube = normalizeYouTubeUrl(youtubeUrl) || undefined;
    const ytThumb = normalizedYoutube
      ? getYouTubeThumbnailUrl(normalizedYoutube) || ""
      : "";
    const resolvedImageUrl =
      imageUrl.trim() || ytThumb || COVER_PRESETS[6]?.url || "";

    setIsSubmitting(true);

    try {
      if (mode === "edit" && existingEvent) {
        const updatedEvent: CommunityEvent = {
          ...existingEvent,
          title: title.trim(),
          organizer: organizer.trim() || "Ban Điều hành Khu phố 3",
          dateTime: dateTime.trim(),
          location,
          expectedAttendees: Number(expectedAttendees) || 50,
          description: description.trim(),
          imageUrl: resolvedImageUrl,
          youtubeUrl: normalizedYoutube,
          status,
        };

        if (onUpdateEvent) {
          onUpdateEvent(updatedEvent);
        }
        if (onSaved) {
          onSaved(updatedEvent, "edit");
        } else {
          navigate(getEventDetailPath(updatedEvent.id, basePath));
        }
      } else {
        const generatedId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;

        const newEvent: CommunityEvent = {
          id: generatedId,
          title: title.trim(),
          organizer: organizer.trim() || "Ban Điều hành Khu phố 3",
          dateTime: dateTime.trim(),
          location,
          status: "Sắp diễn ra",
          expectedAttendees: Number(expectedAttendees) || 50,
          description: description.trim(),
          imageUrl: resolvedImageUrl,
          youtubeUrl: normalizedYoutube,
        };

        if (onAddEvent) {
          onAddEvent(newEvent);
        }
        if (onSaved) {
          onSaved(newEvent, "create");
        } else {
          navigate(getEventDetailPath(newEvent.id, basePath));
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isDataLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={mode === "edit" ? "Chỉnh sửa Sự Kiện" : "Lên Lịch Hoạt Động & Mượn Hội Trường"}
          description="Quản lý không gian sinh hoạt cộng đồng, hội họp dân cư"
          badgeText="Sự kiện KP3"
        />
        <LoadingFade
          title="Đang tải dữ liệu sự kiện..."
          subtitle="Vui lòng chờ trong giây lát"
        />
      </div>
    );
  }

  if (mode === "edit" && !existingEvent) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Không tìm thấy sự kiện"
          description="Sự kiện có thể đã bị xóa hoặc đường dẫn không hợp lệ"
          badgeText="Lỗi sự kiện"
        />
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <AlertTriangle size={32} />
          </div>
          <h2 className="text-lg font-bold text-slate-800">
            Không tìm thấy sự kiện có mã #{eventId}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Vui lòng kiểm tra lại liên kết hoặc quay lại trang danh sách Bản tin &amp; Sự kiện.
          </p>
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft size={16} /> Quay lại danh sách
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {notice && (
        <InlineNotice
          type={notice.type}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}

      {/* Page Header */}
      <PageHeader
        title={
          mode === "edit"
            ? `Chỉnh sửa sự kiện: ${existingEvent?.title || ""}`
            : "Lên lịch hoạt động & Đặt chỗ Nhà văn hóa"
        }
        description="Quản lý không gian sinh hoạt cộng đồng, hội họp dân cư Khu phố 3"
        badgeText="Sự kiện KP3"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer transition-colors shadow-sm"
            >
              <ArrowLeft size={15} /> Quay lại
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow-sm cursor-pointer transition-colors disabled:opacity-50"
            >
              <Save size={15} />
              {mode === "edit" ? "Lưu cập nhật" : "Đăng ký Đặt chỗ"}
            </button>
          </div>
        }
      />

      {/* Main Form Container */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6 text-xs"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="p-2.5 rounded-2xl bg-emerald-100 text-emerald-700">
            <CalendarDays size={22} />
          </div>
          <div>
            <h3 className="font-black text-base text-slate-800">
              {mode === "edit"
                ? "Thông tin sự kiện & Lịch mượn hội trường"
                : "Đăng ký lịch hội họp & Sinh hoạt cộng đồng"}
            </h3>
            <p className="text-xs text-slate-500 font-normal">
              Đảm bảo cơ sở vật chất, âm thanh ánh sáng và bàn giao đúng quy chế KP3
            </p>
          </div>
        </div>

        {/* Event Title */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 block">
            Tên sự kiện / Hoạt động phong trào <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="Ví dụ: Họp chi bộ định kỳ tháng 8, Lớp sinh hoạt kỹ năng hè thiếu nhi..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-500 font-medium"
          />
        </div>

        {/* Organizer & Expected Attendees */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Đơn vị chủ trì <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ví dụ: Ban Điều hành KP3, Chi hội Phụ nữ, Đoàn Thanh niên..."
              value={organizer}
              onChange={(e) => setOrganizer(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Dự kiến số người tham dự <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="number"
                required
                min={1}
                max={500}
                value={expectedAttendees}
                onChange={(e) => setExpectedAttendees(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 font-mono"
              />
              <span className="absolute right-3.5 top-2.5 text-xs text-slate-400 font-medium pointer-events-none">
                người
              </span>
            </div>
          </div>
        </div>

        {/* Date Time & Cultural Venue Location */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Thời gian tổ chức <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ví dụ: 25/07/2026 - 19:00"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Địa điểm / Phòng Nhà Văn hóa <span className="text-rose-500">*</span>
            </label>
            <ReportSelect
              aria-label="Chọn phòng Nhà Văn hóa"
              value={location || CULTURAL_VENUES[0]}
              onChange={(val) => setLocation(val)}
              options={venueOptions}
            />
          </div>
        </div>

        {/* Double-booking Warning Box */}
        {conflictingEvents.length > 0 && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2.5 text-xs"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={17} className="text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="font-bold text-amber-950">
                  Cảnh báo trùng lịch hội trường (Double-booking): Phát hiện {conflictingEvents.length} sự kiện đã đặt cùng phòng &amp; khung giờ!
                </p>
                <ul className="list-disc list-inside space-y-1 text-amber-900">
                  {conflictingEvents.map((cEv) => (
                    <li key={cEv.id}>
                      <strong>{cEv.title}</strong> — <span className="font-mono">{cEv.dateTime}</span> ({cEv.organizer})
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <label className="flex items-center gap-2 pt-2 border-t border-amber-200 cursor-pointer font-semibold text-amber-950">
              <input
                type="checkbox"
                checked={allowConflictOverride}
                onChange={(e) => setAllowConflictOverride(e.target.checked)}
                className="rounded border-amber-400 accent-amber-700"
              />
              <span>Xác nhận vẫn đăng ký sử dụng chung / ghép lịch hội trường cho khung giờ này</span>
            </label>
          </div>
        )}

        {/* Status (when editing) */}
        {mode === "edit" && (
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Trạng thái sự kiện
            </label>
            <ReportSelect
              aria-label="Trạng thái sự kiện"
              value={status}
              onChange={(val) => setStatus(val as CommunityEvent["status"])}
              options={[
                { value: "Sắp diễn ra", label: "Sắp diễn ra" },
                { value: "Đang diễn ra", label: "Đang diễn ra" },
                { value: "Đã kết thúc", label: "Đã kết thúc" },
                { value: "Đã hủy", label: "Đã hủy" },
              ]}
            />
          </div>
        )}

        {/* Detailed Description */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 block">
            Nội dung chi tiết chương trình <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={5}
            required
            placeholder="Ghi rõ chương trình nghị sự, mục đích, cơ sở vật chất cần mượn (loa kéo, bàn ghế, tivi trình chiếu...)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 leading-relaxed font-sans"
          />
        </div>

        {/* YouTube Propaganda Video Link */}
        <YouTubeLinkField
          id="event-youtube-url-input"
          value={youtubeUrl}
          onChange={(nextUrl) => {
            const prevYtThumb = getYouTubeThumbnailUrl(youtubeUrl);
            setYoutubeUrl(nextUrl);
            const ytThumb = getYouTubeThumbnailUrl(nextUrl);
            if (
              ytThumb &&
              (!imageUrl.trim() ||
                (prevYtThumb && imageUrl.trim() === prevYtThumb))
            ) {
              setImageUrl(ytThumb);
            }
          }}
          currentCoverUrl={imageUrl}
          onUseThumbnailAsCover={(thumbUrl) => setImageUrl(thumbUrl)}
        />

        {/* Optional Cover Image */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="event-cover-url-input"
              className="text-xs font-bold text-slate-700 block"
            >
              Đường dẫn ảnh bìa sự kiện (URL tùy chọn)
            </label>
            {imageUrl && (
              <button
                type="button"
                onClick={() => setImageUrl("")}
                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Xóa ảnh bìa
              </button>
            )}
          </div>
          <input
            id="event-cover-url-input"
            type="text"
            placeholder="Để trống để tự dùng ảnh đại diện video YouTube hoặc ảnh mặc định..."
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500 font-mono"
          />
        </div>

        {/* Rules Reminder Notice */}
        <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-800 flex gap-3">
          <AlertTriangle size={18} className="shrink-0 text-amber-600 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Quy định sử dụng cơ sở vật chất Nhà văn hóa KP3:</p>
            <p className="text-amber-700 leading-relaxed">
              Các tổ chức, ban ngành có trách nhiệm giữ gìn vệ sinh chung, tắt toàn bộ điều hòa, thiết bị âm thanh, điện trước khi bàn giao chìa khóa cho Tổ quản lý Nhà văn hóa.
            </p>
          </div>
        </div>

        {/* Form Footer Actions */}
        <div className="pt-6 border-t border-slate-200 flex flex-col-reverse sm:flex-row justify-end gap-3 text-xs">
          <button
            type="button"
            onClick={handleBack}
            className="px-4 py-2.5 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer font-semibold text-center"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl transition-colors cursor-pointer text-center shadow-sm disabled:opacity-50"
          >
            {mode === "edit" ? "Lưu cập nhật sự kiện" : "Đăng ký Đặt chỗ"}
          </button>
        </div>
      </form>
    </div>
  );
}
