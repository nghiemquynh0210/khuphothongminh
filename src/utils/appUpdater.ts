import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { AppUpdate, AppUpdateAvailability } from "@capawesome/capacitor-app-update";
import type { AppVersionCheckResult } from "../../api/app-version";

const PRODUCTION_API_BASE = "https://bdhkp3.vercel.app";
const CHECK_COOLDOWN_MS = 5 * 60 * 1000;
const FALLBACK_APP_VERSION = "4.1.0";

export const APP_CURRENT_VERSION = FALLBACK_APP_VERSION;

export function formatAppChannelLabel(
  channel?: string | null,
  platform?: string | null
): string {
  if (channel === "playStore") return "Play Store";
  if (channel === "directApk") return "APK nội bộ";
  if (channel === "appStore" || platform === "ios") return "iOS App";
  return "Web";
}

function compareClientSemver(a: string, b: string): number {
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

export function getLastUpdateCheckedAt(): number {
  return lastCheckedAt;
}

export interface DirectApkDistributionInfo {
  channel: "playStore" | "directApk";
  supportsDirectApk: boolean;
  canRequestPackageInstalls: boolean;
  versionName?: string;
  versionCode?: number;
}

export interface DirectApkUpdaterPluginInterface {
  getDistributionInfo(): Promise<DirectApkDistributionInfo>;
  openUnknownSourcesSettings(): Promise<{ opened: boolean }>;
  downloadAndInstall(options: {
    url: string;
    sha256: string;
    version: string;
  }): Promise<{
    status: "installer_launched" | "permission_required";
    message?: string;
    sha256?: string;
    bytes?: number;
  }>;
  addListener(
    eventName: "downloadProgress",
    listenerFunc: (info: { percent: number; downloadedBytes: number; totalBytes: number }) => void
  ): Promise<PluginListenerHandle>;
}

const DirectApkUpdater = registerPlugin<DirectApkUpdaterPluginInterface>("DirectApkUpdater");

export type AppUpdateUiState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "up_to_date"; currentVersion: string; channel: string }
  | {
      status: "available";
      info: AppVersionCheckResult;
      downloadedBundleId?: string;
    }
  | {
      status: "downloading";
      info: AppVersionCheckResult;
      percent: number;
    }
  | {
      status: "ready_to_reload";
      info: AppVersionCheckResult;
      bundleId: string;
    }
  | {
      status: "permission_required";
      info: AppVersionCheckResult;
      message: string;
    }
  | {
      status: "error";
      message: string;
      info?: AppVersionCheckResult;
    };

type UpdateListener = (state: AppUpdateUiState) => void;

const listeners = new Set<UpdateListener>();
let currentState: AppUpdateUiState = { status: "idle" };
let lastCheckedAt = 0;
let initialized = false;
let activeOtaBundle: { id: string; version: string } | null = null;

function setState(next: AppUpdateUiState) {
  currentState = next;
  listeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getAppUpdateState(): AppUpdateUiState {
  return currentState;
}

export function subscribeAppUpdate(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissAppUpdateBanner(): void {
  if (
    currentState.status === "available" ||
    currentState.status === "ready_to_reload" ||
    currentState.status === "permission_required"
  ) {
    if (currentState.info.mandatory) return;
  }
  setState({ status: "idle" });
}

const TRUSTED_CLIENT_DOWNLOAD_HOSTS = new Set([
  "bdhkp3.vercel.app",
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

export function isTrustedClientUpdateUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (TRUSTED_CLIENT_DOWNLOAD_HOSTS.has(host)) return true;
    if (host.endsWith(".supabase.co") && parsed.pathname.startsWith("/storage/v1/object/public/")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function getNativeRuntimeVersionInfo(): Promise<{
  platform: "android" | "ios" | "web";
  channel: "playStore" | "directApk" | "appStore" | "web";
  nativeVersion: string;
  bundleVersion: string;
  versionCode?: number;
}> {
  if (!Capacitor.isNativePlatform()) {
    return {
      platform: "web",
      channel: "web",
      nativeVersion: FALLBACK_APP_VERSION,
      bundleVersion: FALLBACK_APP_VERSION,
    };
  }

  const rawPlatform = Capacitor.getPlatform();
  const platform: "android" | "ios" = rawPlatform === "ios" ? "ios" : "android";
  let nativeVersion = FALLBACK_APP_VERSION;
  let versionCode: number | undefined;
  let channel: "playStore" | "directApk" | "appStore" =
    platform === "ios" ? "appStore" : "playStore";

  try {
    const appInfo = await CapApp.getInfo();
    if (appInfo?.version) nativeVersion = appInfo.version;
    const parsedBuild = Number.parseInt(String(appInfo?.build || ""), 10);
    if (Number.isFinite(parsedBuild) && parsedBuild > 0) versionCode = parsedBuild;
  } catch {
    // fallback safely
  }

  if (platform === "android") {
    try {
      const distInfo = await DirectApkUpdater.getDistributionInfo();
      if (distInfo?.channel === "directApk") channel = "directApk";
      if (distInfo?.versionName) nativeVersion = distInfo.versionName;
      if (typeof distInfo?.versionCode === "number" && distInfo.versionCode > 0) {
        versionCode = distInfo.versionCode;
      }
    } catch {
      // fallback to playStore
    }
  }

  let bundleVersion = nativeVersion;
  try {
    const cur = await CapacitorUpdater.current();
    if (cur?.bundle?.version && cur.bundle.version !== "builtin") {
      bundleVersion = cur.bundle.version;
    }
  } catch {
    // fallback to nativeVersion
  }

  return { platform, channel, nativeVersion, bundleVersion, versionCode };
}

export async function checkForAppUpdates(options?: {
  manual?: boolean;
}): Promise<AppVersionCheckResult | null> {
  const isManual = Boolean(options?.manual);
  const isNative = Capacitor.isNativePlatform();

  if (!isNative && !isManual) {
    return null;
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    if (isManual) {
      setState({
        status: "error",
        message: "Đang mất kết nối mạng. Vui lòng kết nối Internet để kiểm tra cập nhật.",
      });
    }
    return null;
  }

  const now = Date.now();
  if (!isManual && now - lastCheckedAt < CHECK_COOLDOWN_MS) {
    return null;
  }
  lastCheckedAt = now;

  if (isManual) {
    setState({ status: "checking" });
  }

  try {
    const info = await getNativeRuntimeVersionInfo();
    const qs = new URLSearchParams({
      platform: info.platform,
      channel: info.channel,
      nativeVersion: info.nativeVersion,
      bundleVersion: info.bundleVersion,
      ...(info.versionCode ? { versionCode: String(info.versionCode) } : {}),
    });

    const apiUrl = isNative
      ? `${PRODUCTION_API_BASE}/api/app-version?${qs.toString()}`
      : `/api/app-version?${qs.toString()}`;

    const resp = await fetch(apiUrl, {
      method: "GET",
      cache: "no-store",
    });

    if (!isNative) {
      const contentType = resp.headers?.get?.("content-type") || "";
      if (!resp.ok) {
        throw new Error(`Không thể kiểm tra phiên bản (HTTP ${resp.status}).`);
      }
      if (contentType && !contentType.toLowerCase().includes("json")) {
        setState({
          status: "up_to_date",
          currentVersion: info.bundleVersion,
          channel: info.channel,
        });
        return null;
      }
      const data = (await resp.json()) as AppVersionCheckResult;
      const latestWebVersion = data?.latestBundleVersion || data?.latestNativeVersion || info.bundleVersion;
      if (
        data?.ok &&
        compareClientSemver(latestWebVersion, info.bundleVersion) > 0
      ) {
        setState({
          status: "available",
          info: {
            ...data,
            platform: "web",
            channel: "web",
            action: "ota_update",
            releaseNotes:
              data.releaseNotes ||
              `Đã có phiên bản Web mới v${latestWebVersion}. Nhấn tải lại trang để áp dụng bản cập nhật.`,
          },
        });
        return data;
      }

      setState({
        status: "up_to_date",
        currentVersion: info.bundleVersion,
        channel: info.channel,
      });
      return data;
    }

    if (!resp.ok) {
      throw new Error(`Không thể kiểm tra phiên bản (HTTP ${resp.status}).`);
    }
    const data = (await resp.json()) as AppVersionCheckResult;
    if (!data?.ok || data.action === "none") {
      if (isManual) {
        setState({
          status: "up_to_date",
          currentVersion: info.bundleVersion,
          channel: info.channel,
        });
      }
      return data;
    }

    if (data.action === "ota_update") {
      if (!isTrustedClientUpdateUrl(data.downloadUrl) || !/^[0-9a-f]{64}$/i.test(data.sha256)) {
        throw new Error("Gói cập nhật OTA không đạt kiểm tra bảo mật.");
      }
      setState({ status: "downloading", info: data, percent: 5 });
      const progressSub = await CapacitorUpdater.addListener("download", (ev) => {
        setState({
          status: "downloading",
          info: data,
          percent: Math.max(5, Math.min(100, Math.round(ev.percent || 0))),
        });
      }).catch(() => null);

      try {
        const downloaded = await CapacitorUpdater.download({
          url: data.downloadUrl,
          version: data.latestBundleVersion,
          checksum: data.sha256,
        });
        activeOtaBundle = { id: downloaded.id, version: downloaded.version };
        if (data.mandatory) {
          await CapacitorUpdater.set({ id: downloaded.id });
        } else {
          setState({
            status: "ready_to_reload",
            info: data,
            bundleId: downloaded.id,
          });
        }
      } finally {
        await progressSub?.remove?.().catch(() => {});
      }
      return data;
    }

    // Native Store Update (Google Play In-App Update or iOS App Store) or Direct APK Update
    setState({ status: "available", info: data });
    return data;
  } catch (err: any) {
    if (isManual) {
      setState({
        status: "error",
        message: err?.message || "Không thể kiểm tra cập nhật ứng dụng lúc này.",
      });
    }
    return null;
  }
}

export async function applyPendingUpdateAction(): Promise<void> {
  const st = currentState;

  if (st.status === "ready_to_reload") {
    const bundleId = st.bundleId || activeOtaBundle?.id;
    if (bundleId) {
      await CapacitorUpdater.set({ id: bundleId });
    }
    return;
  }

  if (st.status !== "available" && st.status !== "permission_required") {
    return;
  }

  const info = st.info;

  if (!Capacitor.isNativePlatform() && info.platform === "web") {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
    return;
  }

  if (info.action === "native_direct_apk") {
    if (!isTrustedClientUpdateUrl(info.downloadUrl) || !/^[0-9a-f]{64}$/i.test(info.sha256)) {
      setState({ status: "error", message: "Liên kết hoặc mã SHA-256 APK không hợp lệ.", info });
      return;
    }

    setState({ status: "downloading", info, percent: 0 });
    const progressSub = await DirectApkUpdater.addListener("downloadProgress", (ev) => {
      setState({
        status: "downloading",
        info,
        percent: Math.max(0, Math.min(100, Math.round(ev.percent || 0))),
      });
    }).catch(() => null);

    try {
      const res = await DirectApkUpdater.downloadAndInstall({
        url: info.downloadUrl,
        sha256: info.sha256,
        version: info.latestNativeVersion,
      });
      if (res.status === "permission_required") {
        setState({
          status: "permission_required",
          info,
          message:
            res.message ||
            "Cần bật quyền 'Cài đặt ứng dụng không xác định' cho KP3 An Phú để tự cập nhật.",
        });
      } else {
        setState({ status: "idle" });
      }
    } catch (err: any) {
      setState({
        status: "error",
        message: err?.message || "Tải và cài đặt bản cập nhật APK thất bại.",
        info,
      });
    } finally {
      await progressSub?.remove?.().catch(() => {});
    }
    return;
  }

  if (info.action === "native_store_update") {
    try {
      if (info.platform === "android") {
        const playInfo = await AppUpdate.getAppUpdateInfo();
        if (playInfo.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE) {
          if (info.mandatory && playInfo.immediateUpdateAllowed) {
            await AppUpdate.performImmediateUpdate();
            return;
          }
          if (playInfo.flexibleUpdateAllowed) {
            await AppUpdate.startFlexibleUpdate();
            await AppUpdate.completeFlexibleUpdate();
            return;
          }
        }
      }
      if (info.storeUrl) {
        window.open(info.storeUrl, "_blank", "noopener,noreferrer");
      } else {
        await AppUpdate.openAppStore();
      }
    } catch {
      if (info.storeUrl) {
        window.open(info.storeUrl, "_blank", "noopener,noreferrer");
      }
    }
  }
}

export async function openDirectApkPermissionSettings(): Promise<void> {
  try {
    await DirectApkUpdater.openUnknownSourcesSettings();
  } catch {
    // ignore on non-directApk platforms
  }
}

export function initNativeAppUpdater(): void {
  if (typeof window === "undefined" || initialized) return;
  if (!Capacitor.isNativePlatform()) return;
  initialized = true;

  // CRITICAL: Confirm current OTA bundle booted successfully so Capgo does NOT auto-rollback it!
  CapacitorUpdater.notifyAppReady().catch(() => {});

  // Initial background check shortly after launch (never blocks first render)
  window.setTimeout(() => {
    void checkForAppUpdates({ manual: false });
  }, 3500);

  // Re-check gently when app resumes from background (throttled by CHECK_COOLDOWN_MS)
  CapApp.addListener("appStateChange", ({ isActive }) => {
    if (isActive) {
      void checkForAppUpdates({ manual: false });
    }
  }).catch(() => {});
}
