# BÁO CÁO KIỂM TOÁN PIPELINE CI/CD (CI/CD AUDIT REPORT)

- **Dự án:** `khuphothongminh-v4` (`nghiemquynh0210/khuphothongminh`)
- **Phạm vi:** `.github/workflows/` (`build-android.yml`, `build-ios.yml`, `supabase-keepalive.yml`), `supabase/migrations/20261120_enable_auto_zalo_cron.sql`, `vercel.json` crons, `package.json` scripts
- **Ngày kiểm toán:** 07/12/2026 (UTC+7)
- **Kết luận CI/CD:** 🔴 **KHÔNG ĐẠT (CRITICAL GAPS — KHÔNG CÓ WEB CI & LỖI KÝ SỐ ANDROID)**

---

## 1. Kiến trúc CI/CD Hiện trạng & Khoảng trống Nghiêm trọng

```mermaid
flowchart LR
    DEV["Developer Local<br/>(KHÔNG có pre-commit hook)"] -->|git push main trực tiếp| GH["GitHub Repo<br/>(KHÔNG có Web CI/PR Gate)"]
    DEV -->|npx vercel --prod --yes| VERCEL["Vercel Production<br/>(3 project tách rời!)"]
    GH -->|chỉ khi sửa android/**| AND["build-android.yml<br/>(Keystore ngẫu nhiên + pass hardcoded<br/>+ AAB chưa ký + tag v1.1.1 cũ)"]
    GH -->|workflow_dispatch thủ công| IOS["build-ios.yml<br/>(Không permissions block<br/>+ fallback npm install)"]
    GH -->|cron */15 23,0-14 UTC| KA["supabase-keepalive.yml<br/>(KHÔNG có CRON_SECRET header<br/>→ bị hạ quyền http-probe!)"]
```

### Đánh giá Tổng quan Cổng Kiểm soát Chất lượng (Quality Gates)

| Cổng kiểm soát (Gate) | Yêu cầu tiêu chuẩn | Hiện trạng trong `.github/workflows/` | Trạng thái |
|---|---|---|---|
| TypeScript Check (`tsc --noEmit`) | Chạy tự động trên mọi PR & push `main` | **KHÔNG TỒN TẠI** | ❌ FAIL |
| Linting (`eslint`) | Chạy tự động trên mọi PR | **KHÔNG TỒN TẠI** (và script `eslint --ext` lỗi trên ESLint 10) | ❌ FAIL |
| Unit & Integration Tests (`vitest run`) | Bắt buộc pass trước khi merge/deploy | **KHÔNG TỒN TẠI** | ❌ FAIL |
| Production Web Build (`npm run build`) | Xác minh build trước khi deploy | Chỉ chạy phụ trong `build-android.yml` / `build-ios.yml` | ❌ FAIL |
| Secret Scanning (`gitleaks`) | Chạy cả pre-commit lẫn CI PR check | **KHÔNG TỒN TẠI** (dù có `.gitleaks.toml` và `README.md:136` tuyên bố có!) | ❌ FAIL |
| Dependency Vulnerability Scan (`npm audit`) | Cảnh báo CVE cao/nghiêm trọng trên CI | **KHÔNG TỒN TẠI** (`build-ios.yml:36` thậm chí tắt bằng `--no-audit`!) | ❌ FAIL |
| Action Pinning (Supply Chain Security) | Pin third-party actions theo full commit SHA | Tất cả dùng tag mutable (`@v4`, `@v2`, `@v5`) | ❌ FAIL |
| Least-Privilege `permissions:` | Khai báo tối thiểu ở cấp job | `build-android.yml:13` cấp `contents: write` ở cấp workflow; `build-ios.yml` & `supabase-keepalive.yml` không khai báo | ❌ FAIL |

---

## 2. Phân tích Chi tiết Từng Workflow

### 2.1. `.github/workflows/build-android.yml` — 🔴 CRITICAL (P0)

1. **P0 — Mật khẩu Keystore Hardcoded & Sinh Keystore Ngẫu Nhiên Mỗi Lần Build (`DEVOPS-P0-03`):**
   - Dòng `56-65`: chạy `rm -f app/kp3-release.jks` rồi `keytool -genkeypair ... -storepass <hardcoded> -keypass <hardcoded>`.
   - Dòng `82-83`: tiếp tục truyền plaintext password qua `--ks-pass` và `--key-pass`.
   - **Hậu quả nghiêm trọng:**
     - Mỗi lần CI chạy sẽ tạo ra một cặp khóa RSA hoàn toàn mới → **Google Play Console sẽ từ chối mọi bản cập nhật** (sai Upload Key SHA-1/SHA-256).
     - Thiết bị Android của cán bộ/cư dân **không thể cài đè cập nhật (in-place upgrade)** vì sai chữ ký ứng dụng, buộc phải gỡ cài đặt và mất dữ liệu cục bộ.
     - Kẻ tấn công biết mật khẩu và quy trình tạo khóa; hoàn toàn không có kiểm soát khóa phát hành thực.
2. **P0 — Sản phẩm Google Play `.aab` Bị Xuất Ở Trạng Thái CHƯA KÝ SỐ (UNSIGNED AAB):**
   - Commit `11218d6` đã sửa `android/app/build.gradle:27-32` chỉ kích hoạt `signingConfig signingConfigs.release` khi có tệp `keystore.properties` hoặc biến môi trường `KP3_KEYSTORE_PATH` + `KP3_KEYSTORE_PASSWORD` + `KP3_KEY_ALIAS` + `KP3_KEY_PASSWORD`.
   - Tuy nhiên, `build-android.yml` **KHÔNG tạo `keystore.properties` và KHÔNG truyền bất kỳ biến `KP3_KEYSTORE_*` nào**!
   - Do đó, khi dòng `68` chạy `./gradlew clean assembleRelease bundleRelease`, cờ `hasReleaseSigning` là `false` → Gradle xuất APK không ký (nên dòng `73-90` rơi vào nhánh fallback ký thủ công bằng `apksigner`), nhưng tệp **`app-release.aab` tại dòng `98-99` KHÔNG HỀ ĐƯỢC KÝ** rồi vẫn bị đóng gói thành `release-artifacts/KP3-AnPhu.aab` và phát hành lên GitHub Release!
3. **P1 — Ghi đè Nhầm Tag Release Cũ `android-v1.1.1` (`DEVOPS-P1-08`):**
   - Dòng `105`: `name: KP3-AnPhu-Android-Signed-v1.1.1`
   - Dòng `111-118`: hardcode `tag_name: android-v1.1.1`, tiêu đề `v1.1.1`, nội dung `versionCode: 3`, trong khi `android/app/build.gradle:10-11` đã là **`versionCode 11`, `versionName "4.0.2"`**.
   - Mỗi lần push vào `main` sửa thư mục `android/**`, workflow sẽ âm thầm **ghi đè bản phát hành `android-v1.1.1`** với mã v4.0.2 và chữ ký RSA ngẫu nhiên mới!
4. **P1 — Hardcode Supabase Credentials & Bypass Lockfile:**
   - Dòng `45-46`: hardcode trực tiếp `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (không dùng `${{ secrets.* }}`).
   - Dòng `48`: `npm ci --legacy-peer-deps || npm install` — tự động rơi về `npm install` nếu lockfile lệch, phá vỡ tính tái lập (reproducibility) của bản build.
5. **P1 — Quyền rộng & Unpinned Third-Party Actions:**
   - Dòng `13-14`: đặt `permissions: contents: write` ở cấp workflow thay vì cấp job.
   - Dòng `24,27,33,103,109`: dùng tag mutable `actions/checkout@v4`, `actions/setup-node@v4`, `actions/setup-java@v4`, `actions/upload-artifact@v4`, `softprops/action-gh-release@v2` (chưa pin commit SHA).

### 2.2. `.github/workflows/build-ios.yml` — 🟠 HIGH (P1)

1. **Thiếu khai báo `permissions:`:** Không giới hạn quyền `GITHUB_TOKEN` (vi phạm nguyên tắc đặc quyền tối thiểu).
2. **Hardcode Fallback Supabase Credentials (dòng `33-34`):** Có `${{ secrets.VITE_SUPABASE_URL || '...' }}` và fallback thẳng JWT `anon` vào file YAML.
3. **Tắt kiểm tra bảo mật & bỏ qua Lockfile (dòng `36`):** `npm ci --legacy-peer-deps --no-audit --no-fund || npm install --no-audit --no-fund`.
4. **Hardcode phiên bản `v4.0.2` (dòng `80, 165`):** Không đọc động từ `project.pbxproj` / `package.json`.
5. **Unpinned Actions & Runner:** `macos-latest` (thay đổi phiên bản Xcode ngoài dự kiến), `apple-actions/upload-testflight-build@v5` chưa pin SHA.
6. **Xung đột chế độ ký số khi bật Mode 2 Signed IPA:** `ios/App/App.xcodeproj/project.pbxproj:302,324` để `CODE_SIGN_STYLE = Automatic`, trong khi `build-ios.yml:125` tạo `ExportOptions.plist` với `signingStyle = manual` và dòng `136-143` không truyền `CODE_SIGN_STYLE=Manual` hoặc `PROVISIONING_PROFILE_SPECIFIER` cho `xcodebuild archive` → có thể lỗi archive khi nạp chứng chỉ Apple Developer thật.
7. **Điểm tích cực:** Chế độ ký số đọc chứng chỉ `.p12` và `.mobileprovision` từ GitHub Secrets vào keychain tạm trong `$RUNNER_TEMP` (không commit cert vào repo) và có `timeout-minutes: 30`.

### 2.3. `.github/workflows/supabase-keepalive.yml` & Cron đa tầng — 🟠 HIGH (P1)

Kiểm toán đối chiếu 3 lớp lập lịch tự động (`vercel.json` crons, `supabase-keepalive.yml`, và `supabase/migrations/20261120_enable_auto_zalo_cron.sql`) phát hiện **lỗi thiết kế xác thực nghiêm trọng (`DEVOPS-P1-03`)**:

| Tầng Cron | Lịch chạy | URL gọi | Header gửi đi | Trạng thái xác thực trong `api/keepalive.ts:853-885` |
|---|---|---|---|---|
| **Vercel Cron** (`vercel.json:5-10`) | `0 1 * * *` (08:00 ICT, 1 lần/ngày) | `/api/keepalive` | `x-vercel-cron: 1` (tự động từ Vercel) | `isVercelCron = true` (vì `CRON_SECRET` chưa set) → chạy được `heartbeat-upsert` & `zalo-15d-scheduled` 1 lần/ngày |
| **GitHub Actions** (`supabase-keepalive.yml:16-23`) | `*/15 23,0-14 * * *` (mỗi 15 phút, 06:00–21:45 ICT) | `https://bdhkp3.vercel.app/api/keepalive?check_meetings=1` | Chỉ `Cache-Control: no-cache` (**KHÔNG có Bearer/Secret!**) | **BỊ TỪ CHỐI `isAuthorizedMeetingProbe = false`!** Vì `bdhkp3` có `hasServiceRole: true` (`api/keepalive.ts:868-885`) → bị hạ xuống `trigger: "http-probe"`, dính throttle 60s và **KHÔNG ghi `system_heartbeat`**! |
| **Supabase `pg_cron`** (`20261120_enable_auto_zalo_cron.sql:14-24`) | `*/15 23,0-14 * * *` | `https://bdhkp3.vercel.app/api/keepalive?check_meetings=1` | Chỉ `{"Cache-Control":"no-cache"}` (**KHÔNG có Secret!**) | **Tương tự: `isAuthorizedMeetingProbe = false`!** Ghi chú comment ở `keepalive.test.ts:88` giả định `?check_meetings=1` miễn throttle, nhưng chỉ đúng khi `!serviceRoleKey` (unit test) — **SAI trên Production!** |
| **Backup Ping** (`supabase-keepalive.yml:24-27`) | `*/15 23,0-14 * * *` | `https://khuphothongminh-six.vercel.app/api/keepalive` | `Cache-Control: no-cache` | Vẫn ping dự án backup ở org thứ 2 (`continue-on-error: true`), gây nhiễu nguồn gọi lên cùng Supabase DB |

> [!WARNING]
> **Rủi ro vòng lặp gửi nhắc họp (Race / Partial Degradation):** Khi `isScheduledProbe = false` trên Production, nhánh `api/keepalive.ts:951-955` vẫn có thể chạy kiểm tra nhắc họp 60 phút nếu đã qua `MIN_MEETING_60M_CHECK_MS` (5 phút) trên cùng warm instance và không dính throttle 60s (`api/keepalive.ts:890`), nhưng **nếu một người dùng/bot bất kỳ hoặc GitHub Actions + `pg_cron` cùng ping trong vòng 60 giây**, lời gọi thứ hai bị trả về cache `throttled: true` và **bỏ qua toàn bộ chu kỳ nhắc họp & không cập nhật `system_heartbeat`**!

---

## 3. Kế hoạch Khắc phục CI/CD Đề xuất

1. **[AUTO-FIX SAFE]** Tạo `.github/workflows/ci.yml` chạy bắt buộc trên mọi `pull_request` và `push` vào `main`: `npm ci` → `npm run lint:ts` → `npx eslint .` → `npm run test:vitest` → `npm run build` → `gitleaks detect` → `npm audit --audit-level=high`.
2. **[REQUIRES APPROVAL]** Chuyển khóa ký phát hành Android cố định vào GitHub Secrets (`KP3_KEYSTORE_BASE64`, `KP3_KEYSTORE_PASSWORD`, `KP3_KEY_ALIAS`, `KP3_KEY_PASSWORD`), xóa hoàn toàn `keytool -genkeypair` và mật khẩu hardcoded khỏi `build-android.yml`, đồng bộ biến môi trường với `android/app/build.gradle:27-32` để cả `.apk` và `.aab` đều được ký hợp lệ; đọc version động từ `android/app/build.gradle`.
3. **[REQUIRES APPROVAL]** Cấu hình `CRON_SECRET` thống nhất trên Vercel (`bdhkp3`), GitHub Actions Secrets (`supabase-keepalive.yml`) và Supabase Vault (`pg_cron`), gửi qua header `Authorization: Bearer <CRON_SECRET>` hoặc `x-kp3-cron-secret`.
4. **[AUTO-FIX SAFE]** Pin toàn bộ third-party GitHub Actions theo commit SHA, giới hạn `permissions: contents: read` ở cấp workflow, xóa fallback `|| npm install`, và sửa `package.json` (`eslint .` không `--ext`, `clean` dùng Node cross-platform).
