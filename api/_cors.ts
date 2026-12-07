const PROD_ALLOWED_ORIGINS = [
  "https://bdhkp3.vercel.app",
  "https://bdhkp3-khupho3-s-projects.vercel.app",
  "https://khuphothongminh-six.vercel.app",
  "https://h5.zdn.vn",
  "https://zalo.me",
  "capacitor://localhost",
  "https://localhost",
];

const DEV_LOCALHOST_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "").toLowerCase();
}

export function isProductionEnv(): boolean {
  const vercelEnv = String(process.env.VERCEL_ENV || "").trim().toLowerCase();
  const nodeEnv = String(process.env.NODE_ENV || "").trim().toLowerCase();
  return vercelEnv === "production" || nodeEnv === "production";
}

export function getAllowedOrigins(): Set<string> {
  const baseList = isProductionEnv()
    ? PROD_ALLOWED_ORIGINS
    : [...PROD_ALLOWED_ORIGINS, ...DEV_LOCALHOST_ORIGINS];
  const allowed = new Set(baseList.map(normalizeOrigin));
  const envRaw = String(process.env.ALLOWED_ORIGINS || "").trim();
  if (envRaw) {
    for (const item of envRaw.split(",")) {
      const normalized = normalizeOrigin(item);
      if (normalized && normalized !== "*") {
        allowed.add(normalized);
      }
    }
  }
  return allowed;
}

export function isOriginAllowed(origin: string): boolean {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (
    isProductionEnv() &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)
  ) {
    return false;
  }
  return getAllowedOrigins().has(normalized);
}

/**
 * Extracts client IP without blindly trusting client-spoofable x-real-ip over
 * platform-verified proxy headers or the underlying socket address.
 */
export function extractTrustedClientIp(req: any): string {
  const vercelXff = String(req?.headers?.["x-vercel-forwarded-for"] || "").trim();
  if (vercelXff) {
    const parts = vercelXff.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  const xff = String(req?.headers?.["x-forwarded-for"] || "").trim();
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  const sockAddr = String(req?.socket?.remoteAddress || "").trim();
  if (sockAddr) return sockAddr;
  const realIp = String(req?.headers?.["x-real-ip"] || "").trim();
  if (realIp) return realIp;
  return "local";
}

/**
 * Safely reads req.body even on Vercel Node runtime where accessing the lazy
 * `IncomingMessage.prototype.body` getter throws `Error: Invalid JSON` on malformed payloads.
 */
export function safeReadJsonBody(
  req: any
): { ok: boolean; data: Record<string, any>; error?: string } {
  let raw: any;
  try {
    raw = req?.body;
  } catch {
    return { ok: false, data: {}, error: "Dữ liệu JSON gửi lên không hợp lệ." };
  }

  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, data: {} };
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, data: {}, error: "Dữ liệu yêu cầu phải là đối tượng JSON hợp lệ." };
      }
      return { ok: true, data: parsed };
    } catch {
      return { ok: false, data: {}, error: "Dữ liệu JSON gửi lên không hợp lệ." };
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return { ok: true, data: raw };
  }
  return { ok: false, data: {}, error: "Dữ liệu yêu cầu không hợp lệ." };
}

/**
 * Fetch wrapper enforcing AbortSignal.timeout (with AbortController fallback)
 * so external calls cannot hang serverless functions indefinitely.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 12_000
): Promise<Response> {
  if (init.signal) {
    return fetch(url, init);
  }
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface CorsOptions {
  methods: string;
  headers?: string;
}

/**
 * Applies strict Origin-allowlisted CORS headers.
 * Returns true if the response has already been handled (OPTIONS preflight or 403 disallowed Origin).
 */
export function applyApiCors(req: any, res: any, options: CorsOptions): boolean {
  const rawOrigin = String(req?.headers?.origin || req?.headers?.Origin || "").trim();
  res?.setHeader?.("Vary", "Origin");
  res?.setHeader?.("X-Content-Type-Options", "nosniff");

  if (rawOrigin) {
    if (!isOriginAllowed(rawOrigin)) {
      // Strictly reject disallowed browser origins without reflecting Access-Control-Allow-Origin
      res?.status?.(403)?.json?.({
        ok: false,
        error: "Origin không được phép truy cập API này.",
      });
      return true;
    }
    res?.setHeader?.("Access-Control-Allow-Origin", rawOrigin);
    res?.setHeader?.("Access-Control-Allow-Methods", options.methods);
    res?.setHeader?.(
      "Access-Control-Allow-Headers",
      options.headers || "Content-Type, Authorization"
    );
    res?.setHeader?.("Access-Control-Max-Age", "600");
    res?.setHeader?.("Cross-Origin-Resource-Policy", "cross-origin");
  } else {
    res?.setHeader?.("Access-Control-Allow-Methods", options.methods);
    res?.setHeader?.(
      "Access-Control-Allow-Headers",
      options.headers || "Content-Type, Authorization"
    );
  }

  if (String(req?.method || "").toUpperCase() === "OPTIONS") {
    if (typeof res?.end === "function") {
      res.status(204).end();
    } else {
      res?.status?.(204)?.json?.({});
    }
    return true;
  }

  return false;
}
