const DEFAULT_ALLOWED_ORIGINS = [
  "https://bdhkp3.vercel.app",
  "https://bdhkp3-khupho3-s-projects.vercel.app",
  "https://khuphothongminh-six.vercel.app",
  "https://h5.zdn.vn",
  "https://zalo.me",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "capacitor://localhost",
  "https://localhost",
];

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "").toLowerCase();
}

export function getAllowedOrigins(): Set<string> {
  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS.map(normalizeOrigin));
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
  return getAllowedOrigins().has(normalized);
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
