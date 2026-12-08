import fs from "node:fs";
import path from "node:path";
import { applyApiCors, fetchWithTimeout } from "./_cors.js";

export interface AppReleaseManifest {
  appId: string;
  updatedAt?: string;
  ota: {
    version: string;
    bundleUrl: string;
    sha256: string;
    minNativeVersion: string;
    mandatory: boolean;
    releaseNotes: string;
  };
  android: {
    latestNativeVersion: string;
    latestVersionCode: number;
    minNativeVersion: string;
    playStoreUrl: string;
    directApkUrl: string;
    directApkSha256: string;
    mandatory: boolean;
    releaseNotes: string;
  };
  ios: {
    latestNativeVersion: string;
    minNativeVersion: string;
    appStoreUrl: string;
    testFlightUrl: string;
    mandatory: boolean;
    releaseNotes: string;
  };
}

export type AppUpdateAction =
  | "none"
  | "ota_update"
  | "native_store_update"
  | "native_direct_apk";

export interface AppVersionCheckResult {
  ok: boolean;
  appId: string;
  platform: "android" | "ios" | "web";
  channel: "playStore" | "directApk" | "appStore" | "web";
  action: AppUpdateAction;
  mandatory: boolean;
  currentNativeVersion: string;
  currentBundleVersion: string;
  latestNativeVersion: string;
  latestBundleVersion: string;
  minNativeVersion: string;
  downloadUrl: string;
  sha256: string;
  storeUrl: string;
  releaseNotes: string;
  checkedAt: string;
}

const TRUSTED_DOWNLOAD_HOSTS = new Set([
  "bdhkp3.vercel.app",
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

const TRUSTED_STORE_HOSTS = new Set([
  "play.google.com",
  "apps.apple.com",
  "testflight.apple.com",
  "github.com",
  "bdhkp3.vercel.app",
]);

const SHA256_REGEX = /^[0-9a-f]{64}$/i;

const DEFAULT_MANIFEST: AppReleaseManifest = {
  appId: "vn.tphcm.anphu.khupho3",
  ota: {
    version: "4.0.2",
    bundleUrl: "",
    sha256: "",
    minNativeVersion: "4.0.2",
    mandatory: false,
    releaseNotes: "",
  },
  android: {
    latestNativeVersion: "4.0.2",
    latestVersionCode: 11,
    minNativeVersion: "4.0.0",
    playStoreUrl: "https://play.google.com/store/apps/details?id=vn.tphcm.anphu.khupho3",
    directApkUrl: "",
    directApkSha256: "",
    mandatory: false,
    releaseNotes: "",
  },
  ios: {
    latestNativeVersion: "4.0.2",
    minNativeVersion: "4.0.0",
    appStoreUrl: "",
    testFlightUrl: "",
    mandatory: false,
    releaseNotes: "",
  },
};

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    String(v || "0")
      .trim()
      .replace(/^v/i, "")
      .split("-")[0]
      .split(".")
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function isTrustedDownloadUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (TRUSTED_DOWNLOAD_HOSTS.has(host)) return true;
    // Allow Supabase public storage over HTTPS if configured explicitly via host suffix
    if (host.endsWith(".supabase.co") && parsed.pathname.startsWith("/storage/v1/object/public/")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isTrustedStoreUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    return TRUSTED_STORE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function sanitizeSha256(raw: string): string {
  const s = String(raw || "").trim().toLowerCase();
  return SHA256_REGEX.test(s) ? s : "";
}

function loadStaticManifest(): AppReleaseManifest {
  try {
    const candidates = [
      path.resolve(process.cwd(), "public/ota/manifest.json"),
      path.resolve(process.cwd(), "dist/ota/manifest.json"),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, "utf-8"));
        return mergeManifest(DEFAULT_MANIFEST, parsed);
      }
    }
  } catch {
    // Fallback to default manifest cleanly
  }
  return { ...DEFAULT_MANIFEST };
}

function mergeManifest(
  base: AppReleaseManifest,
  override: Partial<AppReleaseManifest> | null | undefined
): AppReleaseManifest {
  if (!override || typeof override !== "object") return base;
  return {
    appId: String(override.appId || base.appId),
    updatedAt: override.updatedAt || base.updatedAt,
    ota: { ...base.ota, ...(override.ota || {}) },
    android: { ...base.android, ...(override.android || {}) },
    ios: { ...base.ios, ...(override.ios || {}) },
  };
}

function applyEnvOverrides(manifest: AppReleaseManifest): AppReleaseManifest {
  const env = process.env;
  const next = mergeManifest(manifest, {});
  if (env.APP_OTA_VERSION) next.ota.version = env.APP_OTA_VERSION.trim();
  if (env.APP_OTA_BUNDLE_URL) next.ota.bundleUrl = env.APP_OTA_BUNDLE_URL.trim();
  if (env.APP_OTA_SHA256) next.ota.sha256 = env.APP_OTA_SHA256.trim();
  if (env.APP_OTA_MIN_NATIVE_VERSION) next.ota.minNativeVersion = env.APP_OTA_MIN_NATIVE_VERSION.trim();
  if (env.APP_OTA_MANDATORY) next.ota.mandatory = env.APP_OTA_MANDATORY === "true";
  if (env.APP_OTA_RELEASE_NOTES) next.ota.releaseNotes = env.APP_OTA_RELEASE_NOTES.trim();

  if (env.APP_ANDROID_LATEST_VERSION) next.android.latestNativeVersion = env.APP_ANDROID_LATEST_VERSION.trim();
  if (env.APP_ANDROID_LATEST_VERSION_CODE) {
    const code = Number.parseInt(env.APP_ANDROID_LATEST_VERSION_CODE, 10);
    if (Number.isFinite(code) && code > 0) next.android.latestVersionCode = code;
  }
  if (env.APP_ANDROID_MIN_NATIVE_VERSION) next.android.minNativeVersion = env.APP_ANDROID_MIN_NATIVE_VERSION.trim();
  if (env.APP_ANDROID_DIRECT_APK_URL) next.android.directApkUrl = env.APP_ANDROID_DIRECT_APK_URL.trim();
  if (env.APP_ANDROID_DIRECT_APK_SHA256) next.android.directApkSha256 = env.APP_ANDROID_DIRECT_APK_SHA256.trim();
  if (env.APP_PLAY_STORE_URL) next.android.playStoreUrl = env.APP_PLAY_STORE_URL.trim();
  if (env.APP_ANDROID_MANDATORY) next.android.mandatory = env.APP_ANDROID_MANDATORY === "true";

  if (env.APP_IOS_LATEST_VERSION) next.ios.latestNativeVersion = env.APP_IOS_LATEST_VERSION.trim();
  if (env.APP_IOS_MIN_NATIVE_VERSION) next.ios.minNativeVersion = env.APP_IOS_MIN_NATIVE_VERSION.trim();
  if (env.APP_IOS_STORE_URL) next.ios.appStoreUrl = env.APP_IOS_STORE_URL.trim();
  if (env.APP_IOS_TESTFLIGHT_URL) next.ios.testFlightUrl = env.APP_IOS_TESTFLIGHT_URL.trim();
  if (env.APP_IOS_MANDATORY) next.ios.mandatory = env.APP_IOS_MANDATORY === "true";
  return next;
}

async function loadCloudManifestOverride(): Promise<Partial<AppReleaseManifest> | null> {
  const supabaseUrl = String(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const anonKey = String(process.env.VITE_SUPABASE_ANON_KEY || "").trim();
  if (!supabaseUrl || !anonKey) return null;
  try {
    const url = `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/portal_settings?select=value&key=eq.app_release_manifest_v1&limit=1`;
    const resp = await fetchWithTimeout(
      url,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          Accept: "application/json",
        },
      },
      3500
    );
    if (!resp.ok) return null;
    const rows = (await resp.json()) as Array<{ value?: unknown }>;
    const raw = rows?.[0]?.value;
    if (!raw) return null;
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === "object" ? (parsed as Partial<AppReleaseManifest>) : null;
  } catch {
    return null;
  }
}

export function evaluateAppUpdate(
  manifest: AppReleaseManifest,
  params: {
    platform: "android" | "ios" | "web";
    channel: "playStore" | "directApk" | "appStore" | "web";
    nativeVersion: string;
    bundleVersion: string;
    versionCode?: number;
  }
): AppVersionCheckResult {
  const { platform, channel, nativeVersion, bundleVersion, versionCode } = params;
  const checkedAt = new Date().toISOString();

  const platformMeta = platform === "ios" ? manifest.ios : manifest.android;
  const latestNativeVersion = platformMeta.latestNativeVersion || "4.0.2";
  const minNativeVersion = platformMeta.minNativeVersion || "4.0.0";
  const latestBundleVersion = manifest.ota.version || latestNativeVersion;

  const storeUrl =
    platform === "ios"
      ? (isTrustedStoreUrl(manifest.ios.appStoreUrl) ? manifest.ios.appStoreUrl : "") ||
        (isTrustedStoreUrl(manifest.ios.testFlightUrl) ? manifest.ios.testFlightUrl : "")
      : isTrustedStoreUrl(manifest.android.playStoreUrl)
        ? manifest.android.playStoreUrl
        : "";

  const baseResult: AppVersionCheckResult = {
    ok: true,
    appId: manifest.appId,
    platform,
    channel,
    action: "none",
    mandatory: false,
    currentNativeVersion: nativeVersion,
    currentBundleVersion: bundleVersion,
    latestNativeVersion,
    latestBundleVersion,
    minNativeVersion,
    downloadUrl: "",
    sha256: "",
    storeUrl,
    releaseNotes: "",
    checkedAt,
  };

  if (platform === "web") {
    return baseResult;
  }

  // 1. Check whether Native binary upgrade is required or newer Native binary exists
  const belowMinNative = compareSemver(nativeVersion, minNativeVersion) < 0;
  const otaNeedsNewerNative =
    Boolean(manifest.ota.bundleUrl) &&
    compareSemver(manifest.ota.version, bundleVersion) > 0 &&
    compareSemver(nativeVersion, manifest.ota.minNativeVersion || "4.0.0") < 0;
  const hasNewerNativeBySemver = compareSemver(latestNativeVersion, nativeVersion) > 0;
  const hasNewerAndroidCode =
    platform === "android" &&
    typeof versionCode === "number" &&
    Number.isFinite(versionCode) &&
    versionCode > 0 &&
    manifest.android.latestVersionCode > versionCode;

  if (belowMinNative || otaNeedsNewerNative || hasNewerNativeBySemver || hasNewerAndroidCode) {
    if (platform === "android" && channel === "directApk") {
      const apkUrl = isTrustedDownloadUrl(manifest.android.directApkUrl)
        ? manifest.android.directApkUrl
        : "";
      const apkSha = sanitizeSha256(manifest.android.directApkSha256);
      if (apkUrl && apkSha) {
        return {
          ...baseResult,
          action: "native_direct_apk",
          mandatory: Boolean(belowMinNative || otaNeedsNewerNative || manifest.android.mandatory),
          downloadUrl: apkUrl,
          sha256: apkSha,
          releaseNotes: manifest.android.releaseNotes || "Có phiên bản ứng dụng Android mới.",
        };
      }
    }

    if (storeUrl || platform === "android") {
      return {
        ...baseResult,
        action: "native_store_update",
        mandatory: Boolean(belowMinNative || otaNeedsNewerNative || platformMeta.mandatory),
        releaseNotes: platformMeta.releaseNotes || "Có phiên bản ứng dụng mới trên kho ứng dụng.",
      };
    }
  }

  // 2. Otherwise check Self-Hosted OTA Web Bundle update (works identically on iOS & Android)
  const otaUrl = isTrustedDownloadUrl(manifest.ota.bundleUrl) ? manifest.ota.bundleUrl : "";
  const otaSha = sanitizeSha256(manifest.ota.sha256);
  const hasNewerOta = compareSemver(latestBundleVersion, bundleVersion) > 0;
  const nativeSupportsOta =
    compareSemver(nativeVersion, manifest.ota.minNativeVersion || "4.0.0") >= 0;

  if (hasNewerOta && nativeSupportsOta && otaUrl && otaSha) {
    return {
      ...baseResult,
      action: "ota_update",
      mandatory: Boolean(manifest.ota.mandatory),
      downloadUrl: otaUrl,
      sha256: otaSha,
      releaseNotes: manifest.ota.releaseNotes || `Cập nhật giao diện & tính năng v${latestBundleVersion}.`,
    };
  }

  return baseResult;
}

export default async function handler(req: any, res: any) {
  if (applyApiCors(req, res, { methods: "GET, OPTIONS" })) return;
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");

  if (String(req.method || "GET").toUpperCase() !== "GET") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  const query = req.query || {};
  const rawPlatform = String(query.platform || "web").toLowerCase();
  const platform: "android" | "ios" | "web" =
    rawPlatform === "android" || rawPlatform === "ios" ? rawPlatform : "web";

  const rawChannel = String(query.channel || "").trim();
  const channel: "playStore" | "directApk" | "appStore" | "web" =
    platform === "android"
      ? rawChannel === "directApk"
        ? "directApk"
        : "playStore"
      : platform === "ios"
        ? "appStore"
        : "web";

  const nativeVersion = String(query.nativeVersion || "4.0.2").trim().slice(0, 32);
  const bundleVersion = String(query.bundleVersion || nativeVersion).trim().slice(0, 32);
  const parsedCode = Number.parseInt(String(query.versionCode || ""), 10);
  const versionCode = Number.isFinite(parsedCode) && parsedCode > 0 ? parsedCode : undefined;

  let manifest = loadStaticManifest();
  const cloudOverride = await loadCloudManifestOverride();
  if (cloudOverride) {
    manifest = mergeManifest(manifest, cloudOverride);
  }
  manifest = applyEnvOverrides(manifest);

  const decision = evaluateAppUpdate(manifest, {
    platform,
    channel,
    nativeVersion,
    bundleVersion,
    versionCode,
  });

  return res.status(200).json(decision);
}
