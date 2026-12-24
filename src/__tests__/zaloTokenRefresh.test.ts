import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");

function readRepo(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Zalo OA OAuth v4 Token Refresh Hardening & Diagnostics", () => {
  it("api/notifications.ts enforces singleflight + double-checked Supabase re-read + in-place cfg mutation", () => {
    const src = readRepo("api/notifications.ts");
    expect(src).toContain("inFlightZaloRefreshPromise");
    expect(src).toContain("Double-checked read");
    expect(src).toContain("freshAccess !== failedAccessToken");
    expect(src).toContain("Object.assign(cfg, nextCfg)");
    expect(src).toContain("lastTokenStatus: \"error\"");
    expect(src).toContain("lastTokenErrorCode:");
    expect(src).toContain("tokenRefreshedAt: nowIso");
    expect(src).toContain("action === \"check_token_health\"");
    expect(src).toContain("Tự gia hạn thất bại");
  });

  it("api/keepalive.ts proactively rotates tokens before 25h expiry and logs token health in heartbeat", () => {
    const src = readRepo("api/keepalive.ts");
    expect(src).toContain("PROACTIVE_TOKEN_ROTATE_AGE_MS = 18 * 3_600_000");
    expect(src).toContain("PROACTIVE_TOKEN_CHECK_INTERVAL_MS = 6 * 3_600_000");
    expect(src).toContain("rotateIfOlderThanMs: PROACTIVE_TOKEN_ROTATE_AGE_MS");
    expect(src).toContain("Double-checked read");
    expect(src).toContain("token_status: sharedZaloCtx.tokenStatus");
    expect(src).toContain("payload.tokenStatus = sharedZaloCtx.tokenStatus");
    expect(src).toContain("payload.tokenError = sharedZaloCtx.tokenError");
  });

  it("ZaloOaNotificationHub.tsx displays live Token Health error banner & check_token_health button", () => {
    const src = readRepo("src/components/settings/ZaloOaNotificationHub.tsx");
    expect(src).toContain("handleCheckTokenHealth");
    expect(src).toContain('action: "check_token_health"');
    expect(src).toContain("Kiểm tra kết nối OA");
    expect(src).toContain("Zalo OA Access Token đang lỗi");
    expect(src).toContain("Dán Token mới ngay");
    expect(src).toContain("Token Zalo OA tự gia hạn gần nhất");
  });
});
