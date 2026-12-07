import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Play,
  PlayCircle,
  Video,
  X,
} from "lucide-react";
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  getYouTubeValidationError,
  getYouTubeWatchUrl,
} from "../../utils/youtubeUtils";

export interface YouTubeVideoPlayerProps {
  url?: string | null;
  title?: string;
  caption?: string;
  compact?: boolean;
  showHeader?: boolean;
  className?: string;
}

export const YouTubeVideoPlayer: React.FC<YouTubeVideoPlayerProps> = ({
  url,
  title = "Video tuyên truyền Khu phố 3",
  caption = "Video tuyên truyền Khu phố 3",
  compact = false,
  showHeader = true,
  className = "",
}) => {
  const videoId = extractYouTubeVideoId(url);
  const embedUrl = getYouTubeEmbedUrl(url);
  const watchUrl = getYouTubeWatchUrl(url);
  const thumbnailUrl = getYouTubeThumbnailUrl(url);

  if (!videoId || !embedUrl || !watchUrl) {
    return null;
  }

  const accessibleTitle = title?.trim()
    ? `Video YouTube: ${title.trim()}`
    : "Video tuyên truyền trên YouTube";

  return (
    <div
      data-testid="youtube-video-player"
      className={`rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-2xs ${className}`}
    >
      {showHeader && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 bg-slate-50 border-b border-slate-200/80 ${
            compact ? "px-3 py-2" : "px-4 py-2.5"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold shrink-0">
              <PlayCircle size={12} aria-hidden="true" />
              <span>Video tuyên truyền</span>
            </span>
            <span className="text-xs font-semibold text-slate-700 truncate">
              {caption}
            </span>
          </div>

          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold transition-colors shrink-0"
          >
            <span>Mở trên YouTube</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      )}

      <div className="relative w-full aspect-video bg-slate-950">
        {thumbnailUrl && (
          <img
            src={thumbnailUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none select-none"
          />
        )}
        <iframe
          src={embedUrl}
          title={accessibleTitle}
          className="relative z-10 w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>

      {!showHeader && (
        <div className="px-3 py-2 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 font-medium inline-flex items-center gap-1.5 truncate">
            <Video size={13} className="text-rose-600 shrink-0" aria-hidden="true" />
            <span className="truncate">{caption}</span>
          </span>
          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline shrink-0"
          >
            <span>Mở trên YouTube</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
};

export interface YouTubeLinkFieldProps {
  id?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  currentCoverUrl?: string;
  onUseThumbnailAsCover?: (thumbnailUrl: string) => void;
  label?: string;
  helperText?: string;
}

export const YouTubeLinkField: React.FC<YouTubeLinkFieldProps> = ({
  id = "youtube-propaganda-url",
  value,
  onChange,
  currentCoverUrl,
  onUseThumbnailAsCover,
  label = "Link video YouTube tuyên truyền",
  helperText = "Dán đường dẫn YouTube (watch, youtu.be, shorts, live, embed) để cư dân xem trực tiếp.",
}) => {
  const [showInlinePlayer, setShowInlinePlayer] = useState(false);

  const trimmed = value.trim();
  const videoId = extractYouTubeVideoId(trimmed);
  const validationError = getYouTubeValidationError(trimmed);
  const thumbnailUrl = getYouTubeThumbnailUrl(trimmed);
  const watchUrl = getYouTubeWatchUrl(trimmed);
  const isAlreadyCover = Boolean(
    thumbnailUrl && currentCoverUrl && currentCoverUrl.trim() === thumbnailUrl
  );

  const handleChange = (nextRaw: string) => {
    onChange(nextRaw);
    if (!extractYouTubeVideoId(nextRaw)) {
      setShowInlinePlayer(false);
    }
  };

  const handleClear = () => {
    onChange("");
    setShowInlinePlayer(false);
  };

  return (
    <div className="space-y-2.5 p-3.5 rounded-xl bg-rose-50/40 border border-rose-200/80">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
        >
          <Video size={14} className="text-rose-600 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </label>
        <span className="text-[11px] font-medium text-slate-500">
          Tùy chọn • Phát chuẩn YouTube bảo mật
        </span>
      </div>

      <div className="relative flex items-center gap-2">
        <input
          id={id}
          name={id}
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData?.getData("text");
            if (pasted && pasted.trim() !== pasted) {
              e.preventDefault();
              handleChange(pasted.trim());
            }
          }}
          aria-invalid={Boolean(validationError)}
          aria-describedby={validationError ? `${id}-error` : `${id}-hint`}
          placeholder="Dán link YouTube (VD: https://youtu.be/... hoặc https://www.youtube.com/watch?v=...)"
          className={`w-full pl-3 pr-9 py-2 bg-white border rounded-lg text-xs font-mono text-slate-800 focus:outline-none transition-colors ${
            validationError
              ? "border-rose-400 focus:border-rose-600"
              : videoId
                ? "border-emerald-400 focus:border-emerald-600"
                : "border-slate-200 focus:border-emerald-600"
          }`}
        />
        {value && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Xóa link video YouTube"
            title="Xóa link video YouTube"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {validationError ? (
        <div
          id={`${id}-error`}
          role="alert"
          className="flex items-start gap-1.5 px-2.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
        >
          <AlertCircle size={14} className="shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      ) : !videoId ? (
        <p id={`${id}-hint`} className="text-[11px] text-slate-600 leading-relaxed">
          {helperText}
        </p>
      ) : null}

      {videoId && thumbnailUrl && watchUrl && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
              <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" />
              <span>Link YouTube hợp lệ (ID: {videoId})</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {onUseThumbnailAsCover && (
                <button
                  type="button"
                  onClick={() => onUseThumbnailAsCover(thumbnailUrl)}
                  disabled={isAlreadyCover}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 disabled:bg-emerald-50/70 disabled:text-emerald-700 text-slate-700 border border-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-default transition-colors"
                >
                  <ImageIcon size={12} aria-hidden="true" />
                  <span>
                    {isAlreadyCover
                      ? "Đang dùng làm ảnh bìa"
                      : "Dùng làm ảnh bìa"}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowInlinePlayer((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Play size={11} className="fill-current" aria-hidden="true" />
                <span>{showInlinePlayer ? "Thu gọn trình phát" : "Xem thử video"}</span>
              </button>
              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <span>Mở trên YouTube</span>
                <ExternalLink size={11} aria-hidden="true" />
              </a>
            </div>
          </div>

          {showInlinePlayer ? (
            <YouTubeVideoPlayer
              url={trimmed}
              title="Xem trước video tuyên truyền"
              caption="Xem trước video tuyên truyền"
              compact
              showHeader={false}
            />
          ) : (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200">
              <button
                type="button"
                onClick={() => setShowInlinePlayer(true)}
                aria-label="Phát thử video YouTube"
                className="relative w-full sm:w-40 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0 group cursor-pointer border border-slate-200"
              >
                <img
                  src={thumbnailUrl}
                  alt="Ảnh xem trước video YouTube"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
                <span className="absolute inset-0 bg-black/30 group-hover:bg-black/45 transition-colors flex items-center justify-center">
                  <span className="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-md">
                    <Play size={16} className="fill-current ml-0.5" aria-hidden="true" />
                  </span>
                </span>
              </button>
              <div className="min-w-0 flex-1 space-y-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
                  <PlayCircle size={11} aria-hidden="true" />
                  Video tuyên truyền sẵn sàng phát
                </span>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Video sẽ được nhúng an toàn qua{" "}
                  <span className="font-mono text-slate-800">youtube-nocookie.com</span>{" "}
                  khi cư dân mở xem tin tức/sự kiện. Nếu không tải ảnh bìa riêng, hệ thống tự động dùng ảnh thu nhỏ của video.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
