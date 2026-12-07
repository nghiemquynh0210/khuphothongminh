export const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

const SHORT_HOSTS = new Set(["youtu.be", "www.youtu.be"]);
const NOCOOKIE_HOSTS = new Set([
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

const DANGEROUS_SCHEME_REGEX =
  /^\s*(?:javascript|vbscript|data|file|blob|about)\s*:/i;

const BARE_ALLOWED_HOST_PREFIX_REGEX =
  /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i;

export type YouTubeThumbnailQuality =
  | "hqdefault"
  | "mqdefault"
  | "sddefault"
  | "maxresdefault";

function parseSafeYouTubeUrl(rawUrl?: string | null): URL | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Reject control characters (including tabs/newlines used to obfuscate schemes)
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  // Explicitly block dangerous schemes and protocol-relative URLs
  if (DANGEROUS_SCHEME_REGEX.test(trimmed) || trimmed.startsWith("//")) {
    return null;
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    if (!BARE_ALLOWED_HOST_PREFIX_REGEX.test(candidate)) {
      return null;
    }
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  // Disallow credentialed URLs like https://evil@youtube.com/...
  if (parsed.username || parsed.password) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  return parsed;
}

/**
 * Extracts and strictly validates an 11-character YouTube video ID from standard YouTube URLs.
 * Supports:
 *  - https://www.youtube.com/watch?v=ID (&t=..., &list=..., &si=...)
 *  - https://youtu.be/ID
 *  - https://www.youtube.com/shorts/ID
 *  - https://www.youtube.com/embed/ID
 *  - https://www.youtube.com/live/ID
 *  - https://m.youtube.com/watch?v=ID
 *  - https://www.youtube-nocookie.com/embed/ID
 */
export function extractYouTubeVideoId(url?: string | null): string | null {
  const parsed = parseSafeYouTubeUrl(url);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").filter(Boolean);
  let candidateId: string | null = null;

  if (SHORT_HOSTS.has(host)) {
    if (segments.length === 1) {
      candidateId = segments[0];
    }
  } else if (NOCOOKIE_HOSTS.has(host)) {
    if (segments.length === 2 && segments[0].toLowerCase() === "embed") {
      candidateId = segments[1];
    }
  } else {
    const first = segments[0]?.toLowerCase() || "";
    if (first === "watch" && segments.length === 1) {
      candidateId = parsed.searchParams.get("v");
    } else if (
      (first === "shorts" ||
        first === "embed" ||
        first === "live" ||
        first === "v") &&
      segments.length === 2
    ) {
      candidateId = segments[1];
    }
  }

  if (!candidateId || !YOUTUBE_VIDEO_ID_REGEX.test(candidateId)) {
    return null;
  }

  return candidateId;
}

export function isValidYouTubeUrl(url?: string | null): boolean {
  return extractYouTubeVideoId(url) !== null;
}

export function getYouTubeValidationError(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();

  if (DANGEROUS_SCHEME_REGEX.test(trimmed)) {
    return "Đường dẫn không an toàn bị từ chối. Vui lòng chỉ dán liên kết video YouTube hợp lệ (https://youtube.com hoặc https://youtu.be).";
  }

  if (!isValidYouTubeUrl(trimmed)) {
    return "Link YouTube chưa hợp lệ. Hỗ trợ dạng youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/..., /live/ hoặc /embed/ với mã video 11 ký tự.";
  }

  return null;
}

export function getYouTubeEmbedUrl(
  url?: string | null,
  options?: { autoplay?: boolean }
): string | null {
  const id = extractYouTubeVideoId(url);
  if (!id) return null;
  const params = new URLSearchParams({ rel: "0" });
  if (options?.autoplay) {
    params.set("autoplay", "1");
  }
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}

export function getYouTubeWatchUrl(url?: string | null): string | null {
  const id = extractYouTubeVideoId(url);
  if (!id) return null;
  return `https://www.youtube.com/watch?v=${id}`;
}

export function getYouTubeThumbnailUrl(
  url?: string | null,
  quality: YouTubeThumbnailQuality = "hqdefault"
): string | null {
  const id = extractYouTubeVideoId(url);
  if (!id) return null;
  return `https://i.ytimg.com/vi/${id}/${quality}.jpg`;
}

export function normalizeYouTubeUrl(url?: string | null): string | null {
  return getYouTubeWatchUrl(url);
}
