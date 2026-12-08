// @vitest-environment jsdom
import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import appVersionHandler, {
  compareSemver,
  evaluateAppUpdate,
  isTrustedDownloadUrl,
  sanitizeSha256,
  type AppReleaseManifest,
} from "../../api/app-version";
import { isTrustedClientUpdateUrl } from "../utils/appUpdater";
import { AppUpdateBanner } from "../components/common/AppUpdateBanner";

const SAMPLE_SHA = "a".repeat(64);

const BASE_MANIFEST: AppReleaseManifest = {
  appId: "vn.tphcm.anphu.khupho3",
  ota: {
    version: "4.0.3",
    bundleUrl: "https://github.com/nghiemquynh0210/khuphothongminh/releases/download/ota-v4.0.3/kp3-ota-v4.0.3.zip",
    sha256: SAMPLE_SHA,
    minNativeVersion: "4.0.2",
    mandatory: false,
    releaseNotes: "Cập nhật video YouTube & đồng bộ SĐT cán bộ.",
  },
  android: {
    latestNativeVersion: "4.0.2",
    latestVersionCode: 11,
    minNativeVersion: "4.0.0",
    playStoreUrl: "https://play.google.com/store/apps/details?id=vn.tphcm.anphu.khupho3",
    directApkUrl: "https://github.com/nghiemquynh0210/khuphothongminh/releases/download/android-v4.1.0/KP3-AnPhu-v4.1.0-directApk.apk",
    directApkSha256: SAMPLE_SHA,
    mandatory: false,
    releaseNotes: "Nâng cấp Capacitor & quyền hệ thống mới.",
  },
  ios: {
    latestNativeVersion: "4.0.2",
    minNativeVersion: "4.0.0",
    appStoreUrl: "https://apps.apple.com/app/id1234567890",
    testFlightUrl: "https://testflight.apple.com/join/abcdefgh",
    mandatory: false,
    releaseNotes: "Bản iOS mới trên App Store / TestFlight.",
  },
};

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  return {
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
      return this;
    },
    end() {
      return this;
    },
    get result() {
      return { statusCode, headers, body };
    },
  };
}

describe("2-Tier Mobile Auto-Update (OTA + Play Store + App Store + Direct APK)", () => {
  it("compares semver strings accurately", () => {
    expect(compareSemver("4.0.3", "4.0.2")).toBe(1);
    expect(compareSemver("4.0.2", "4.0.2")).toBe(0);
    expect(compareSemver("4.0.1", "4.0.2")).toBe(-1);
    expect(compareSemver("v4.10.0", "4.2.9")).toBe(1);
  });

  it("enforces strict HTTPS & trusted host allowlist on both server and client", () => {
    const validGh = "https://github.com/nghiemquynh0210/khuphothongminh/releases/download/ota-v4.0.3/kp3-ota-v4.0.3.zip";
    const validVercel = "https://bdhkp3.vercel.app/ota/kp3-ota-v4.0.3.zip";
    const validSupa = "https://wjdgaobhipkgzveidtra.supabase.co/storage/v1/object/public/ota/bundle.zip";

    expect(isTrustedDownloadUrl(validGh)).toBe(true);
    expect(isTrustedDownloadUrl(validVercel)).toBe(true);
    expect(isTrustedDownloadUrl(validSupa)).toBe(true);
    expect(isTrustedClientUpdateUrl(validGh)).toBe(true);

    // Reject HTTP, untrusted hosts, javascript:, credentialed URLs
    for (const bad of [
      "http://bdhkp3.vercel.app/ota/bundle.zip",
      "https://evil.example.com/malicious.apk",
      "javascript:alert(1)",
      "https://user:pass@bdhkp3.vercel.app/ota/bundle.zip",
      "https://wjdgaobhipkgzveidtra.supabase.co/rest/v1/residents",
    ]) {
      expect(isTrustedDownloadUrl(bad)).toBe(false);
      expect(isTrustedClientUpdateUrl(bad)).toBe(false);
    }

    expect(sanitizeSha256(SAMPLE_SHA)).toBe(SAMPLE_SHA);
    expect(sanitizeSha256("not-a-sha")).toBe("");
  });

  it("selects ota_update for both iOS and Android when newer OTA bundle is compatible with native version", () => {
    const androidRes = evaluateAppUpdate(BASE_MANIFEST, {
      platform: "android",
      channel: "playStore",
      nativeVersion: "4.0.2",
      bundleVersion: "4.0.2",
      versionCode: 11,
    });
    expect(androidRes.action).toBe("ota_update");
    expect(androidRes.latestBundleVersion).toBe("4.0.3");
    expect(androidRes.sha256).toBe(SAMPLE_SHA);

    const iosRes = evaluateAppUpdate(BASE_MANIFEST, {
      platform: "ios",
      channel: "appStore",
      nativeVersion: "4.0.2",
      bundleVersion: "4.0.2",
    });
    expect(iosRes.action).toBe("ota_update");
    expect(iosRes.latestBundleVersion).toBe("4.0.3");
  });

  it("routes Android playStore to native_store_update and directApk to native_direct_apk when native upgrade is needed", () => {
    const nativeBumpManifest: AppReleaseManifest = {
      ...BASE_MANIFEST,
      android: { ...BASE_MANIFEST.android, latestNativeVersion: "4.1.0", latestVersionCode: 12 },
      ios: { ...BASE_MANIFEST.ios, latestNativeVersion: "4.1.0" },
    };

    const playRes = evaluateAppUpdate(nativeBumpManifest, {
      platform: "android",
      channel: "playStore",
      nativeVersion: "4.0.2",
      bundleVersion: "4.0.3",
      versionCode: 11,
    });
    expect(playRes.action).toBe("native_store_update");
    expect(playRes.storeUrl).toContain("play.google.com");

    const directRes = evaluateAppUpdate(nativeBumpManifest, {
      platform: "android",
      channel: "directApk",
      nativeVersion: "4.0.2",
      bundleVersion: "4.0.3",
      versionCode: 11,
    });
    expect(directRes.action).toBe("native_direct_apk");
    expect(directRes.downloadUrl).toContain("directApk.apk");
    expect(directRes.sha256).toBe(SAMPLE_SHA);

    const iosRes = evaluateAppUpdate(nativeBumpManifest, {
      platform: "ios",
      channel: "appStore",
      nativeVersion: "4.0.2",
      bundleVersion: "4.0.3",
    });
    expect(iosRes.action).toBe("native_store_update");
    expect(iosRes.storeUrl).toContain("apps.apple.com");
  });

  it("rejects untrusted OTA/APK URLs and returns action='none' safely", () => {
    const poisonedManifest: AppReleaseManifest = {
      ...BASE_MANIFEST,
      ota: { ...BASE_MANIFEST.ota, bundleUrl: "https://evil.example.com/evil.zip" },
    };
    const res = evaluateAppUpdate(poisonedManifest, {
      platform: "ios",
      channel: "appStore",
      nativeVersion: "4.0.2",
      bundleVersion: "4.0.2",
    });
    expect(res.action).toBe("none");
  });

  it("serves GET /api/app-version with CORS for capacitor://localhost and https://localhost", async () => {
    const res = createMockRes();
    await appVersionHandler(
      {
        method: "GET",
        headers: { origin: "capacitor://localhost" },
        query: { platform: "ios", nativeVersion: "4.0.2", bundleVersion: "4.0.2" },
      },
      res
    );
    expect(res.result.statusCode).toBe(200);
    expect(res.result.headers["access-control-allow-origin"]).toBe("capacitor://localhost");
    expect(res.result.headers["cache-control"]).toContain("no-store");
    expect(res.result.body.ok).toBe(true);
    expect(res.result.body.appId).toBe("vn.tphcm.anphu.khupho3");
  });

  it("guarantees Google Play flavor isolation (no REQUEST_INSTALL_PACKAGES in main/playStore, present only in directApk)", () => {
    const mainManifest = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/main/AndroidManifest.xml"),
      "utf-8"
    );
    const directManifest = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/directApk/AndroidManifest.xml"),
      "utf-8"
    );
    const playPlugin = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/playStore/java/vn/tphcm/anphu/khupho3/DirectApkUpdaterPlugin.java"),
      "utf-8"
    );
    const directPlugin = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/directApk/java/vn/tphcm/anphu/khupho3/DirectApkUpdaterPlugin.java"),
      "utf-8"
    );
    const gradle = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/build.gradle"),
      "utf-8"
    );
    const capConfig = fs.readFileSync(
      path.resolve(process.cwd(), "capacitor.config.ts"),
      "utf-8"
    );

    expect(mainManifest).not.toContain("REQUEST_INSTALL_PACKAGES");
    expect(directManifest).toContain("REQUEST_INSTALL_PACKAGES");
    expect(playPlugin).not.toContain("ACTION_VIEW");
    expect(playPlugin).toContain('"playStore"');
    expect(directPlugin).toContain("SHA-256");
    expect(directPlugin).toContain("canRequestPackageInstalls");
    expect(gradle).toContain("playStore");
    expect(gradle).toContain("directApk");
    expect(capConfig).toContain("www.youtube-nocookie.com");
    expect(capConfig).toContain("CapacitorUpdater");
  });

  it("renders AppUpdateBanner cleanly as null when idle on web", () => {
    const { container } = render(<AppUpdateBanner />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
