# BÁO CÁO KIỂM TOÁN DEVOPS, GIT, CONTAINER & HẠ TẦNG TRIỂN KHAI (DEVOPS AUDIT REPORT)

- **Dự án:** Hệ thống Quản lý Thông minh & Cổng Cư dân số Khu phố 3, Phường An Phú (`khuphothongminh-v4`)
- **Kho mã nguồn:** `D:\khuphothongminh-v4` (`https://github.com/nghiemquynh0210/khuphothongminh.git`)
- **Nhánh cục bộ tại thời điểm kiểm toán:** `fix/v4-security-hardening` (HEAD: `4eab887`, tracking `origin/main`)
- **Ngày kiểm toán:** 07/12/2026 (UTC+7)
- **Vai trò:** DevOps, CI/CD, Production & Operational Readiness Auditor (Independent QA/QC Audit V2 — Chế độ READ-ONLY)
- **Đánh giá tổng thể DevOps:** 🔴 **KHÔNG ĐẠT (HIGH RISK — NOT PRODUCTION-HARDENED)**

---

## 1. Tóm tắt Điều hành (Executive Summary)

Qua kiểm toán độc lập trực tiếp trên kho Git, tập tin cấu hình hạ tầng (`Dockerfile`, `docker-compose.yml`, `vercel.json`, `.vercelignore`, `.env.example`, `.gitignore`, `.gitleaks.toml`, `capacitor.config.ts`, `android/`, `ios/`, `zalo-mini-app/`), dữ liệu Vercel MCP (read-only) và kiểm chứng thực tế trên môi trường Production, hệ thống tồn tại nhiều lỗ hổng nghiêm trọng về quản trị bí mật (secrets), quy trình Git, đóng gói container và nhất quán phiên bản:

| Mức độ | Số phát hiện (Module 10) | Tiêu biểu |
|---|---:|---|
| **P0 (Critical)** | **4** | Lộ `SUPABASE_SERVICE_ROLE_KEY` + PAT Supabase/Vercel trong lịch sử Git (`8562f55`); 15 ảnh PII lộ công khai trên Prod; Android CI sinh keystore ngẫu nhiên với mật khẩu hardcoded; `SUPABASE_SERVICE_ROLE_KEY` bị gắn cờ `readable-secret` trên Vercel `bdhkp3` |
| **P1 (High)** | **6** | Không có Web CI/CD & PR gate; 3 bản Production split-brain lệch 1–41 commits; `Dockerfile` lỗi `npm ci --frozen-lockfile`, thiếu `.dockerignore`, Nginx mất toàn bộ `/api/*`; `api/_cors.ts` thiếu `khuphothongminh.vercel.app`; Keep-Alive cron auth bị hỏng; Actions chưa pin SHA |
| **P2 (Medium)** | **5** | `.env.example` lệch nghiêm trọng với 19 biến env thực tế; dual lockfiles (`package-lock.json` + `yarn.lock`); `.vercelignore` quá sơ sài; nhánh & working tree bẩn/biến động song song; `minifyEnabled false` trên Android & `armv7` trên iOS |
| **P3 (Low)** | **1** | `docker-compose.yml` dùng `version: '3.8'` lỗi thời và `mailhog/mailhog:latest` không được app sử dụng |

---

## 2. Kiểm toán Kho Git & Chiến lược Nhánh (Git Repository Audit)

### 2.1. Hiện trạng Nhánh, Commit & Working Tree

Bằng chứng lệnh trực tiếp (`git status --short --branch`, `git branch -a`, `git tag -l`, `git config --list --local`, `git rev-list --count HEAD`):

- **Tổng số commit trên `HEAD` (`4eab887`):** `93` commits.
- **Nhánh cục bộ & từ xa:**
  - `* fix/v4-security-hardening` → trỏ tại `4eab887`, nhưng **tracking trực tiếp `origin/main`** (`branch.fix/v4-security-hardening.merge=refs/heads/main`). Rủi ro cực cao: một lệnh `git push` vô ý có thể đẩy trực tiếp lên nhánh `main` mà không qua Pull Request.
  - `main` → đồng bộ `origin/main` (`4eab887`).
  - `remotes/origin/devcanhg` → nhánh cũ đã tách nhánh, có 1 commit chưa merge (`9991c42`) và tụt hậu hơn 55 commits so với `origin/main`.
- **Tags hiện có:** `android-v1.0.0`, `android-v1.1.0`, `android-v1.1.1`, `v4.0.1` (thiếu tag `v4.0.2` dù commit `08b3904` & `4eab887` đã nâng lên `v4.0.2`).
- **Trạng thái Working Tree bẩn & biến động đồng thời (Moving-Target Drift):**
  - Tại thời điểm kiểm toán, `D:\khuphothongminh-v4` có **47 tệp thay đổi chưa commit** (`1891 insertions(+), 1098 deletions(-)`) cùng 2 tệp mới chưa track (`api/_cors.ts`, `api/health.ts`) và 15 ảnh PII trong `public/` ở trạng thái `D` (chỉ mới xóa cục bộ, chưa commit/deploy).
  - Trong suốt quá trình kiểm toán Wave 1 (14:34–14:37 UTC+7), một phiên bên ngoài tiếp tục chỉnh sửa trực tiếp trên cùng working tree (`App.tsx`, `AiAssistant.tsx`, `SocialWelfare.tsx`, v.v., tổng cộng tăng lên 54 dòng `git status --short`).
  - Xuất hiện nhiều cảnh báo chuyển đổi dòng cuối (`LF will be replaced by CRLF`) do thiếu tệp `.gitattributes`.

### 2.2. Kiểm toán `.gitignore`, Git Hooks & Quét Bí mật trong Lịch sử Git (Secrets Audit)

> [!CAUTION]
> **CHỨNG MINH BÁC BỎ BÁO CÁO CŨ:** Tài liệu cũ `QA_AUDIT/10_RELEASE_READINESS.md:16` khẳng định *"Không lộ Service Role Key / Secret trong Git — Đã xác minh sạch 100%"*, `QA_AUDIT/04_SUPABASE_DEEP_AUDIT.md:77` khẳng định *"HOÀN TOÀN KHÔNG TỒN TẠI... không bị commit lên GitHub"*, và `README.md:136` khẳng định *"Gitleaks scan tự động trước commit"*. **Tất cả 3 khẳng định này ĐỀU SAI SỰ THẬT.**

1. **Git Hooks (`D:\khuphothongminh-v4\.git\hooks\`):**
   - Chỉ có các tệp mẫu `*.sample` (không có `pre-commit`, không có Husky, không có `.pre-commit-config.yaml`). `.gitleaks.toml` tồn tại ở thư mục gốc nhưng **không hề được kích hoạt** ở local hook lẫn GitHub Actions.
2. **Lộ Bí mật Cấp Độ Cao Nhất (Tier-0 Secrets) Vĩnh Viễn Trong Lịch Sử Git (`DEVOPS-P0-02`):**
   Kiểm tra an toàn chỉ trích xuất metadata (KHÔNG in giá trị khóa) trên toàn bộ lịch sử Git cho thấy commit **`8562f55`** (`2026-11-04`, nằm trên cả `origin/main` và `origin/devcanhg`) chứa:
   - **`SUPABASE_SERVICE_ROLE_KEY`** (quyền superuser bỏ qua toàn bộ RLS trên CSDL `wjdgaobhipkgzveidtra`): bị **tách chuỗi qua 3 dòng Python** (nên lọt qua regex 1 dòng của `.gitleaks.toml`) tại 4 tệp:
     - `scripts/fast_import_residents.py:32-34`
     - `scripts/sync_all_resident_data.py:12-14`
     - `scripts/test_upsert.py:6-10`
     - `scripts/upload_residents_to_supabase.py:27-29`
   - **Supabase Personal Access Token (`sbp_*`, độ dài 44 ký tự, không phải placeholder):** `AGENTS.md:38` (commit `8562f55`).
   - **2× Vercel Personal Access Token (`vcp_*`, độ dài 60 ký tự, không phải placeholder):** `AGENTS.md:53` và `AGENTS.md:61` (commit `8562f55`).
   - Dù đã xóa khỏi `HEAD` ở commit `b0a1fef` (`2026-11-20`), toàn bộ các bí mật này vẫn tồn tại nguyên vẹn trong Git object history.
   - *Lưu ý xác minh không báo dương tính giả:* Chuỗi `AIza` tại `8562f55:src/components/GisMap.tsx:73` có độ dài 6 ký tự (`AIzaSy`), chỉ là chuỗi kiểm tra tiền tố, **không phải** Google API Key rò rỉ.
3. **Bí mật & Keystore Password Hardcoded Hiện Hành Trong Working Tree / `HEAD`:**
   - `.github/workflows/build-android.yml:63,64,82,83`: mật khẩu keystore Android dạng plaintext (`len=12`) bị hardcode công khai.
   - `.github/workflows/build-android.yml:45-46`, `.github/workflows/build-ios.yml:33-34`, `zalo-mini-app/src/supabase.ts:4-7`: hardcode URL `https://wjdgaobhipkgzveidtra.supabase.co` và Supabase `anon` JWT (`len=208`, `ref=wjdgaobhipkgzveidtra`, `role=anon`). Dù `anon` key là khóa công khai phía client, việc hardcode trực tiếp trong workflow/source phá vỡ tách biệt môi trường Staging/Production và khó xoay khóa.
4. **Kiểm toán `.gitignore`:**
   - Đã chặn `.env*` (trừ `.env.example`), `.vercel`, `*.apk`, `*.aab`, `*.jks`, `*.keystore`, `keystore.properties`, `*.xlsx`, `*.csv`, và mới bổ sung cục bộ (chưa commit) các mẫu chặn `public/auto_hostel*.png`, `public/business_*_view*.png`, `public/business_hostel_*.png`, `public/business_accommodation_*.png`.
   - Tuy nhiên, các tệp ảnh PII trên **đã từng được commit vào Git** trước khi thêm vào `.gitignore` (commit `09e6254` & `4eab887` vẫn còn đầy đủ 15 ảnh trong `public/`). Do `.gitignore` không tự xóa tệp đã tracked, 15 ảnh PII vẫn đang phục vụ công khai trên Production!

---

## 3. Kiểm toán Containerization (`Dockerfile` & `docker-compose.yml`)

### 3.1. Các lỗi nghiêm trọng trong `Dockerfile` (`DEVOPS-P1-07`)

| Dòng | Cấu hình hiện tại | Lỗi / Rủi ro | Mức độ |
|---|---|---|---|
| `Dockerfile:1,33` | `FROM node:20-alpine`, `FROM nginx:alpine` | Image tag trôi nổi (unpinned digest/minor version), không đảm bảo build tái lập (reproducible build) | P2 |
| `Dockerfile:6` | `RUN npm ci --frozen-lockfile` | **`--frozen-lockfile` là cờ của Yarn/pnpm, KHÔNG hợp lệ với `npm ci`** (npm cảnh báo/bỏ qua hoặc lỗi tùy phiên bản) | P1 |
| Thiếu tệp | Không tồn tại `.dockerignore` | `COPY . .` (dòng 12, 21) sao chép cả `.git/`, `.env.local`, `node_modules/`, `android/`, `ios/`, `QA_AUDIT/` vào build context và image layers — **nguy cơ rò rỉ `.env.local` vào Docker image** | P1 |
| `Dockerfile:15` | `CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]` | `npm run dev` gọi `tsx server.ts` (`package.json:11`), không phải `vite` — cờ `--host 0.0.0.0` bị thừa/sai ngữ nghĩa | P2 |
| `Dockerfile:24,27` | `ARG/ENV VITE_GEMINI_API_KEY` | Lệch tên biến (`api/chat.ts` & `.env.example` dùng `GEMINI_API_KEY`, không có tiền tố `VITE_`). Truyền key AI qua `ARG`/`VITE_*` sẽ lưu plaintext trong `docker history` và có nguy cơ nhúng vào bundle client | P1 |
| `Dockerfile:33-45` | `FROM nginx:alpine AS production` chỉ phục vụ `/app/dist` | **Phá hỏng hoàn toàn toàn bộ Backend `/api/*`!** `npm run build` biên dịch `build-server/server.cjs` nhưng stage `production` không chạy Node server và không proxy `/api/*` → mọi request `/api/*` bị Nginx trả về `index.html`! Ngoài ra thiếu rewrite `/privacy` → `/privacy-policy.html` và **0 HTTP security headers** (không HSTS, CSP, X-Frame-Options, nosniff) | P1 |
| `Dockerfile:33-45` | Thiếu `USER` & `HEALTHCHECK` | Container chạy bằng quyền `root`, không có `HEALTHCHECK` cho orchestrator | P2 |

### 3.2. Kiểm toán `docker-compose.yml` (`DEVOPS-P3-01`)

- `docker-compose.yml:1`: khai báo `version: '3.8'` (đã deprecated trong Docker Compose V2).
- `docker-compose.yml:18`: yêu cầu `env_file: .env.local` — sẽ lỗi khởi chạy nếu developer mới clone repo chưa tạo `.env.local`.
- `docker-compose.yml:28-34`: định nghĩa service `mailhog` với tag `mailhog/mailhog:latest` (unpinned, dự án gốc MailHog đã ngừng bảo trì từ 2020), nhưng toàn bộ mã nguồn ứng dụng gửi email qua HTTP API của **Resend** (`RESEND_API_KEY`), hoàn toàn không kết nối SMTP `1025` của MailHog!

---

## 4. Kiểm toán Đóng gói, Dependency, Biến Môi trường & Nền tảng Di động

### 4.1. Reproducible Builds, Scripts & Lockfiles (`DEVOPS-P2-02`)

- **Xung đột Dual Lockfiles:** Kho mã nguồn commit song song cả `package-lock.json` (`367,882 bytes`) và `yarn.lock` (`188,445 bytes`), cả hai đều đang ở trạng thái modified chưa commit. Điều này dễ gây lệch cây dependency giữa local, Docker, Vercel và GitHub Actions.
- **Lệch phiên bản toàn hệ thống (Version Drift):**
  - `package.json:4`: `"version": "1.0.0"`
  - `zalo-mini-app/package.json:3`: `"version": "1.0.0"`
  - Git tag mới nhất: `v4.0.1` / `android-v1.1.1`
  - `android/app/build.gradle:10-11`: `versionCode 11`, `versionName "4.0.2"`
  - `ios/App/App.xcodeproj/project.pbxproj:303,310`: `CURRENT_PROJECT_VERSION = 11`, `MARKETING_VERSION = 4.0.2`
  - `.github/workflows/build-android.yml:105,111`: hardcode `v1.1.1` (`versionCode: 3`)!
- **Lỗi cấu hình `package.json` scripts:**
  - `package.json:14`: `"clean": "rm -rf dist build-server server.js coverage"` — lệnh POSIX thuần, thất bại trên Windows PowerShell/CMD (môi trường phát triển chính của dự án).
  - `package.json:15,17,18`: `"eslint . --ext .ts,.tsx"` — **không tương thích với ESLint v10 (`^10.13.0`) Flat Config (`eslint.config.js`)**, vốn đã gỡ bỏ tùy chọn `--ext`!
  - `package.json:28`: `"deploy": "npx vercel --prod --yes"` — đẩy trực tiếp lên Production không qua bất kỳ kiểm tra `lint`, `test` hay `build` nào.

### 4.2. Kiểm toán Đối chiếu Biến Môi trường (`.env.example` vs Code vs Vercel) (`DEVOPS-P2-01`)

Quét toàn bộ `src/`, `api/`, `server.ts`, `vite.config.ts`, `zalo-mini-app/src/` phát hiện **19 biến môi trường** đang được mã nguồn sử dụng, nhưng `.env.example` chỉ liệt kê đúng 5 biến app và trộn lẫn 4 token MCP:

| Biến môi trường | Có trong Code | Có trong `.env.example` | Có trên Vercel `bdhkp3` | Có trên Vercel `khuphothongminh` | Nhận xét |
|---|:-:|:-:|:-:|:-:|---|
| `VITE_SUPABASE_URL` | ✅ | ✅ | ✅ (prod only!) | ✅ (prod+prev) | `bdhkp3` thiếu target `preview`/`development` |
| `VITE_SUPABASE_ANON_KEY` | ✅ | ✅ | ✅ (all) | ✅ (prod+prev) | Công khai phía client |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | ❌ **Thiếu** | ⚠️ **encrypted / readable-secret / all targets!** | ❌ **Thiếu** | **P0** trên `bdhkp3`; thiếu ở `.env.example` & `khuphothongminh` |
| `GEMINI_API_KEY` | ✅ | ✅ | ✅ (prod only) | ✅ (prod+prev) | Cần thêm `preview` nếu muốn test AI trên PR preview |
| `CRON_SECRET` | ✅ (`api/keepalive.ts:853`) | ❌ **Thiếu** | ❌ **Thiếu** | ❌ **Thiếu** | Khiến bảo vệ endpoint cron không đồng nhất |
| `ALLOWED_ORIGINS` | ✅ (`api/_cors.ts:23`) | ❌ **Thiếu** | ❌ **Thiếu** | ❌ **Thiếu** | Thiếu sẽ chặn origin ngoài `DEFAULT_ALLOWED_ORIGINS` |
| `RESEND_API_KEY` | ✅ (`api/notifications.ts`) | ❌ **Thiếu** | ❌ **Thiếu** | ❌ **Thiếu** | Kênh Email tự động không thể gửi nếu không có key |
| `ZALO_APP_ID`, `ZALO_APP_SECRET`, `ZALO_OA_ACCESS_TOKEN`, `ZALO_OA_REFRESH_TOKEN` | ✅ (`api/keepalive.ts`, `api/notifications.ts`) | ❌ **Thiếu** | ❌ **Thiếu** | ❌ **Thiếu** | Đang phụ thuộc fallback lưu token trong bảng `portal_settings` |
| `GOOGLE_MAPS_PLATFORM_KEY` | ✅ (`vite.config.ts:12`) | ✅ | ❌ **Thiếu** | ✅ (prod+prev) | Bị nhúng vào client bundle qua `vite.config.ts:12` |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | ✅ (`api/keepalive.ts:841,847`) | ❌ **Thiếu** | ❌ | ❌ | Fallback phụ cho server |
| `APP_URL`, `KEEPALIVE_*`, `DATABASE_URL` | ❌ (chỉ `APP_URL` trong `.env.example`) | 1/7 | ❌ | ✅ (rác cũ) | Biến rác tồn đọng trên project `khuphothongminh` |

### 4.3. Kiểm toán Cấu hình Mobile (`capacitor.config.ts`, `android/`, `ios/`) & `zalo-mini-app/` (`DEVOPS-P2-06`)

1. **`capacitor.config.ts`:**
   - `allowNavigation` (dòng 9-14) chỉ cho phép `bdhkp3.vercel.app`, `*.supabase.co`, `*.zalo.me`, `*.zadn.vn` — khớp `src/utils/nativeRuntime.ts:5` (`PRODUCTION_API_BASE = "https://bdhkp3.vercel.app"`), nhưng **không bao gồm `khuphothongminh.vercel.app`**.
   - Tích cực: `androidScheme: "https"`, `allowMixedContent: false`, `android:allowBackup="false"` (`AndroidManifest.xml:5`) — tuân thủ chuẩn bảo mật cơ bản trên Android.
2. **`android/`:**
   - `compileSdkVersion = 36`, `targetSdkVersion = 36`, `minSdkVersion = 24` (`android/variables.gradle:2-4`), Gradle `8.14.3`, AGP `8.13.0`.
   - `android/app/build.gradle:52`: **`minifyEnabled false`** cho bản `release` → không bật R8 shrinking/obfuscation, tăng kích thước gói APK/AAB và để lộ mã Java/Capacitor plugin rõ ràng.
   - `android/app/build.gradle:27-32`: Đã sửa đọc keystore từ `keystore.properties` hoặc biến môi trường `KP3_KEYSTORE_*`, nhưng **không khớp** với `.github/workflows/build-android.yml` (xem báo cáo `CI_CD_AUDIT.md`).
3. **`ios/`:**
   - `MARKETING_VERSION = 4.0.2`, `CURRENT_PROJECT_VERSION = 11`, `IPHONEOS_DEPLOYMENT_TARGET = 15.0`, `PRODUCT_BUNDLE_IDENTIFIER = vn.tphcm.anphu.khupho3`.
   - `ios/App/App/Info.plist:50-53`: khai báo `UIRequiredDeviceCapabilities` là `armv7` (kiến trúc 32-bit đã bị Apple loại bỏ từ iOS 11; chuẩn iOS 15+ phải là `arm64`).
   - `ios/App/App/Info.plist:69-76`: Đã có `ITSAppUsesNonExemptEncryption = false` và mô tả tiếng Việt rõ ràng cho quyền Camera, Photo Library, Location.
   - `project.pbxproj:302,324`: `CODE_SIGN_STYLE = Automatic` nhưng `build-ios.yml:125` xuất archive với `signingStyle: manual` — cần đồng bộ `CODE_SIGN_STYLE=Manual` khi ký phát hành App Store.
4. **`zalo-mini-app/`:**
   - Phụ thuộc cũ: `@supabase/supabase-js: ^2.49.1` (chính app đang dùng `^2.117.3`), `vite: ^6.2.0`, không có CI workflow, không có unit test.
   - `zalo-mini-app/src/supabase.ts:4-7`: hardcode fallback URL và anon JWT trực tiếp trong mã nguồn.
   - `zalo-mini-app/app-config.json:14,17`: hardcode tên tệp bundle có hash (`assets/index.HaOLmn7h.css`, `assets/index.Br9eUzVZ.js`), phụ thuộc chạy thủ công `zmp-cli sync-config`.

---

## 5. Danh mục Lỗi & Khuyến nghị Khắc phục (Module 10 — DevOps)

| Mã lỗi | Mức độ | Tóm tắt vấn đề | Vị trí / Bằng chứng | Execution Gate |
|---|---|---|---|---|
| `DEVOPS-P0-01` | **P0** | 15 ảnh chụp PII cư dân trong `public/` đang công khai trên Production (`HTTP 200`) | `public/auto_hostel_*.png`, `public/business_*.png` (live trên `bdhkp3` & `khuphothongminh`) | **REQUIRES APPROVAL** |
| `DEVOPS-P0-02` | **P0** | Rò rỉ `SUPABASE_SERVICE_ROLE_KEY` (chia 3 dòng), `sbp_*` PAT, 2× `vcp_*` PAT trong lịch sử Git `8562f55` | `8562f55`: `scripts/*.py`, `AGENTS.md:38,53,61` | **REQUIRES APPROVAL** |
| `DEVOPS-P0-04` | **P0** | `SUPABASE_SERVICE_ROLE_KEY` trên Vercel `bdhkp3` bị gắn `readable-secret` và lộ sang `preview`/`development` | Vercel MCP `prj_YXcH4xvUses42aYf0evQslEXtbMO` | **REQUIRES APPROVAL** |
| `DEVOPS-P1-07` | **P1** | `Dockerfile` lỗi `npm ci --frozen-lockfile`, thiếu `.dockerignore`, Nginx mất toàn bộ `/api/*` & thiếu security headers | `Dockerfile:6,12,21,24-27,33-45` | **AUTO-FIX SAFE** |
| `DEVOPS-P2-01` | **P2** | `.env.example` thiếu 12+ biến backend thực tế; lệch cấu hình giữa `bdhkp3` và `khuphothongminh` | `.env.example`, `api/*.ts`, Vercel MCP | **AUTO-FIX SAFE** (`.env.example`) / **REQUIRES APPROVAL** (Vercel env) |
| `DEVOPS-P2-02` | **P2** | Dual lockfiles (`package-lock.json` + `yarn.lock`), lệch version (`1.0.0` vs `4.0.2`), `eslint --ext` lỗi trên ESLint 10, `rm -rf` lỗi Windows | `package.json:4,14,15,17,18,28`, `yarn.lock` | **AUTO-FIX SAFE** |
| `DEVOPS-P2-03` | **P2** | `.vercelignore` thiếu loại trừ `QA_AUDIT/`, `scripts/`, `supabase/`, `bruno/`, `zalo-mini-app/`, `*.md` | `.vercelignore:1-5` | **AUTO-FIX SAFE** |
| `DEVOPS-P2-05` | **P2** | Nhánh `fix/v4-security-hardening` track thẳng `origin/main`, thiếu `.gitattributes`, nhánh cũ `origin/devcanhg` phân kỳ, working tree có sửa đổi ngoài luồng | `.git/config`, `git status` | **AUTO-FIX SAFE** (`.gitattributes`) / **REQUIRES APPROVAL** (branch protection) |
| `DEVOPS-P2-06` | **P2** | Android `minifyEnabled false`, iOS `armv7`, Zalo Mini App dùng `@supabase/supabase-js` cũ & hardcode JWT | `android/app/build.gradle:52`, `ios/.../Info.plist:52`, `zalo-mini-app/` | **AUTO-FIX SAFE** |
| `DEVOPS-P3-01` | **P3** | `docker-compose.yml` dùng `version: '3.8'` lỗi thời và `mailhog/mailhog:latest` không dùng | `docker-compose.yml:1,28-34` | **AUTO-FIX SAFE** |
