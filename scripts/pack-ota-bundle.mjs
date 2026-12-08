#!/usr/bin/env node
/**
 * Self-Hosted OTA Bundle Packager for @capgo/capacitor-updater
 * Packages `dist/` into `ota-dist/kp3-ota-v<version>.zip` (with `index.html` at zip root)
 * and outputs SHA-256 + updated manifest metadata.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const rootDir = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf-8"));
const version = (process.argv[2] || process.env.OTA_VERSION || pkg.version || "4.0.2").replace(/^v/i, "");
const distDir = path.join(rootDir, "dist");
const outDir = path.join(rootDir, "ota-dist");
const zipName = `kp3-ota-v${version}.zip`;
const zipPath = path.join(outDir, zipName);

if (!fs.existsSync(path.join(distDir, "index.html"))) {
  console.error("ERROR: dist/index.html not found. Run `npm run build` first.");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(zipPath)) {
  fs.rmSync(zipPath, { force: true });
}

// Stage dist/ excluding dist/ota/ so previous self-hosted OTA zips inside public/ota/
// are never recursively nested into the new OTA bundle.
const stageDir = path.join(outDir, `_staging_${version}`);
fs.rmSync(stageDir, { recursive: true, force: true });
fs.cpSync(distDir, stageDir, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(distDir, src).replace(/\\/g, "/");
    return rel !== "ota" && !rel.startsWith("ota/");
  },
});

try {
  if (process.platform === "win32") {
    // PowerShell Compress-Archive puts staged dist/* directly at archive root (index.html at root)
    const psScript = `Compress-Archive -Path '${stageDir.replace(/'/g, "''")}\\*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -CompressionLevel Optimal -Force`;
    execFileSync("powershell.exe", ["-NoProfile", "-Command", psScript], { stdio: "inherit" });
  } else {
    execFileSync("zip", ["-rq", zipPath, "."], { cwd: stageDir, stdio: "inherit" });
  }
} finally {
  fs.rmSync(stageDir, { recursive: true, force: true });
}

const fileBuf = fs.readFileSync(zipPath);
const sha256 = crypto.createHash("sha256").update(fileBuf).digest("hex");
const sizeKb = (fileBuf.length / 1024).toFixed(1);

const baseReleaseUrl = (process.env.OTA_BASE_URL || "").replace(/\/+$/, "");
const bundleUrl = baseReleaseUrl ? `${baseReleaseUrl}/${zipName}` : "";

const otaMeta = {
  version,
  fileName: zipName,
  sizeBytes: fileBuf.length,
  sha256,
  bundleUrl,
  minNativeVersion: process.env.OTA_MIN_NATIVE_VERSION || pkg.version || "4.0.2",
  mandatory: process.env.OTA_MANDATORY === "true",
  releaseNotes:
    process.env.OTA_RELEASE_NOTES || `Cập nhật OTA KP3 An Phú phiên bản ${version}.`,
  generatedAt: new Date().toISOString(),
};

fs.writeFileSync(
  path.join(outDir, "ota-release.json"),
  JSON.stringify(otaMeta, null, 2) + "\n",
  "utf-8"
);

console.log(`✅ OTA bundle packed: ${zipPath} (${sizeKb} KB)`);
console.log(`🔐 SHA-256: ${sha256}`);
console.log(`📄 Metadata: ${path.join(outDir, "ota-release.json")}`);
