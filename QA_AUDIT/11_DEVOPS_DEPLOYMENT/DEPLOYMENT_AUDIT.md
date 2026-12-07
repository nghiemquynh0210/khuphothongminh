# BÁO CÁO KIỂM TOÁN TRIỂN KHAI & QUẢN TRỊ MÔI TRƯỜNG (DEPLOYMENT AUDIT REPORT)

- **Dự án:** `khuphothongminh-v4` (`nghiemquynh0210/khuphothongminh`)
- **Nền tảng Cloud:** Vercel Team `khupho3-s-projects` (`team_0aH5pSGQSKz3aNd18h6C5TbA`) + Team phụ `nghiemquynh0210s-projects` (`team_5JdtH3l3j0wix2LsdMJVs7kZ`)
- **Ngày kiểm toán:** 07/12/2026 (UTC+7)
- **Nguồn bằng chứng:** Vercel MCP (read-only từ Coordinator #9), kiểm tra HTTP/TLS thực tế (read-only), đối chiếu Git history & `vercel.json`
- **Kết luận Triển khai:** 🔴 **KHÔNG ĐẠT (CRITICAL SPLIT-BRAIN, ENV MISCONFIG & UNDEPLOYED SECURITY HARDENING)**

---

## 1. Phát hiện Trọng yếu: Ba Dự án Production Tách Rời (3-Way Split-Brain) & Độ Lệch Git (Git Drift)

Qua đối chiếu Vercel MCP, `AGENTS.md`, `DEPLOYMENT_REPORT.md`, `.github/workflows/supabase-keepalive.yml` và kiểm chứng trực tiếp bằng HTTP GET/HEAD tới cả 3 tên miền đang hoạt động, tồn tại **3 bản triển khai Production công khai hoàn toàn khác nhau** từ cùng một kho mã nguồn:

| Thuộc tính | Prod 1 — **CHÍNH THỨC (`bdhkp3`)** | Prod 2 — **CŨ / LỆCH NGHIÊM TRỌNG (`khuphothongminh`)** | Prod 3 — **DỰ PHÒNG ORG 2 (`khuphothongminh-six`)** | Cục bộ (`D:\khuphothongminh-v4`) |
|---|---|---|---|---|
| **Vercel Team** | `team_0aH5pSGQSKz3aNd18h6C5TbA` | `team_0aH5pSGQSKz3aNd18h6C5TbA` | `team_5JdtH3l3j0wix2LsdMJVs7kZ` | Local Windows |
| **Project ID** | `prj_YXcH4xvUses42aYf0evQslEXtbMO` | `prj_VXOnIHNYu3aR7BKBK2Ohf5QmD0YR` | `prj_iOn1m5kCkk7su1X4qP1k47y5AU0C` | — |
| **Live URL** | `https://bdhkp3.vercel.app` | `https://khuphothongminh.vercel.app` | `https://khuphothongminh-six.vercel.app` | `http://localhost:3000` |
| **Deployment ID** | `dpl_AjAwdHNFyBbD2uMfRxfCS8Ex9Et2` | `dpl_12wmwLEbGZQrAeRKjW6twh3hjSkM` | *(Ngoài team MCP, xác minh qua HTTP)* | Working tree chưa commit |
| **Commit triển khai** | **`09e6254`** (`2026-11-27`) | **`a9a93b4`** (CLI deploy) | Build khác (`index-BZscxxU1.js`) | `HEAD 4eab887` + **47+ tệp chưa commit** |
| **Độ lệch so với `HEAD 4eab887`** | **Lệch 1 commit** + 47+ tệp hardening chưa commit | **Lệch 41 commits** + 47+ tệp hardening chưa commit | Lệch bundle so với `bdhkp3` (`2418B` vs `2451B` HTML) | Đang có chỉnh sửa song song |
| **JS Bundle chính** | `/assets/index-DNoWK0D7.js` (`426 KB`, `immutable`) | `/assets/index-BdK1Gpya.js` (**`3.61 MB`**, `max-age=0`) | `/assets/index-BZscxxU1.js` | Chưa deploy |
| **Region Serverless** | `sin1` (Singapore — xác nhận qua `x-vercel-id: hkg1::sin1::...`) | Không cấu hình `regions` | `sin1` | — |
| **Trang `/privacy`** | ✅ `200 OK` (11.3 KB HTML chuẩn) | ❌ Trả về `index.html` (`1642 B`) | *(Chưa test)* | Có `public/privacy-policy.html` |
| **API `/api/keepalive`** | ✅ `200 OK` JSON (`hasServiceRole: true`, `latencyMs: 187`) | ❌ **HỎNG** — trả về `index.html` (`1642 B`) | ✅ `200 OK` JSON (`hasServiceRole: true`, `latencyMs: 171`) | Đã thêm CORS allowlist cục bộ |
| **API `/api/health`** | ❌ **`404 NOT_FOUND`** | ❌ Trả về `index.html` (`1642 B`) | *(Chưa test)* | Tệp mới `api/health.ts` (untracked) |
| **HTTP Security Headers** | Thiếu **CSP, COOP, CORP**; có HSTS/XFO/XCTO/RP/PP | **THIẾU TOÀN BỘ** trừ HSTS mặc định của Vercel | Thiếu CSP, COOP, CORP | `vercel.json` cục bộ đã thêm CSP/COOP/CORP/HSTS (chưa deploy!) |
| **15 Ảnh PII trong `public/`** | 🔴 **LỘ CÔNG KHAI (`200 OK`)** | 🔴 **LỘ CÔNG KHAI (`200 OK`)** | *(Cần xác minh)* | Đã xóa cục bộ (`D`), chưa commit/deploy |
| **Vercel Firewall / WAF** | `configured: false` (Mặc định, 0 rule WAF/rate-limit) | `configured: false` | *(Ngoài team MCP)* | — |

---

## 2. Kiểm toán Bảo mật Biến Môi trường & Cấu hình Vercel (`DEVOPS-P0-04`)

### 2.1. Project Chính thức `bdhkp3` (`prj_YXcH4xvUses42aYf0evQslEXtbMO`)

Dữ liệu đọc từ Vercel MCP `get_project_env` (chỉ kiểm tra khóa, kiểu và mục tiêu — tuyệt đối không ghi giá trị bí mật):

1. **🔴 P0 — `SUPABASE_SERVICE_ROLE_KEY` bị cảnh báo `readable-secret` và chia sẻ sai phạm vi:**
   - **Trạng thái thực tế:** `type = "encrypted"`, **`securityIssues = ["readable-secret"]`**, `targets = ["production", "preview", "development"]`.
   - **Rủi ro:** Bất kỳ ai có quyền đọc cấu hình dự án hoặc chạy `vercel env pull` ở môi trường phát triển/preview đều lấy được khóa **Service Role Production** (toàn quyền đọc/sửa/xóa dữ liệu 11.229+ nhân khẩu, vượt qua hoàn toàn RLS!). Khóa tối mật này bắt buộc phải đặt `type = "sensitive"` (không thể đọc ngược qua API/CLI) và **chỉ gán `target = ["production"]`** (môi trường preview/dev phải dùng dự án Supabase staging riêng).
2. **🟠 P1 — Thiếu Parity giữa Production và Preview:**
   - `VITE_SUPABASE_URL` và `GEMINI_API_KEY` chỉ gán cho `production` (thiếu `preview` và `development`), trong khi `VITE_SUPABASE_ANON_KEY` và `SUPABASE_SERVICE_ROLE_KEY` lại gán cho cả 3 môi trường! Kết quả: mọi bản Preview deployment đều chạy ở chế độ fallback Mock Data (`isSupabaseConfigured = false`) nhưng lại mang theo `SUPABASE_SERVICE_ROLE_KEY` thật!
3. **🟠 P1 — Thiếu các biến bảo mật & vận hành quan trọng trên `bdhkp3`:**
   - Thiếu `CRON_SECRET` (làm gãy cơ chế xác thực cron trong `api/keepalive.ts:853-862`).
   - Thiếu `ALLOWED_ORIGINS` (cần thiết nếu dùng nhiều domain hoặc custom domain sau khi triển khai `api/_cors.ts`).
   - Thiếu `RESEND_API_KEY`, `ZALO_APP_SECRET`, `GOOGLE_MAPS_PLATFORM_KEY`, `APP_URL`.
4. **Vercel Security Review:** `list_security_vulnerabilities` trả về **HTTP 404** (chưa bật / không hỗ trợ trên gói team hiện tại).

### 2.2. Project Cũ `khuphothongminh` (`prj_VXOnIHNYu3aR7BKBK2Ohf5QmD0YR`)

- **Deployment Protection (`ssoProtection.enabled: true`, `all_except_custom_domains`):** Chỉ chặn Preview URL, **KHÔNG bảo vệ** domain production `https://khuphothongminh.vercel.app` (kiểm chứng thực tế trả về HTTP 200 công khai, `IS_VERCEL_SSO_LOGIN: false`).
- **Quy trình deploy thủ công không kiểm soát:** 10 bản deploy gần nhất đều xuất phát từ `source = "cli"` (9 bản trước thậm chí có git `meta: {}` trống rỗng — không truy vết được commit nguồn!).
- **Tồn đọng 11 biến môi trường cũ/rác:** `KEEPALIVE_ENABLED`, `KEEPALIVE_INTERVAL_MINUTES`, `KEEPALIVE_RETRY`, `KEEPALIVE_TIMEOUT`, `KEEPALIVE_LOG`, `DATABASE_URL` không còn được dùng trong mã nguồn hiện tại; đồng thời thiếu `SUPABASE_SERVICE_ROLE_KEY`.
- **Rủi ro an ninh mạng:** Người dùng hoặc công cụ tìm kiếm truy cập `https://khuphothongminh.vercel.app` sẽ nhận bản mã lỗi thời 41 commits, không có CSP/X-Frame-Options/X-Content-Type-Options, lộ 15 ảnh PII, và mọi API `/api/keepalive`, `/api/health`, `/privacy` đều hỏng!

---

## 3. Đánh giá Tách biệt Staging vs Production, Pre-deploy Check & Rollback

### 3.1. Tách biệt Môi trường (Staging vs Production Separation) — ❌ KHÔNG ĐẠT

- **Không tồn tại môi trường Staging độc lập:** Cả `bdhkp3`, `khuphothongminh-six`, Android, iOS, Zalo Mini App và bản phát triển cục bộ đều trỏ chung vào **MỘT cơ sở dữ liệu Supabase Production duy nhất** (`wjdgaobhipkgzveidtra`)!
- Bất kỳ thao tác kiểm thử ghi dữ liệu nào ở Preview/Dev đều có nguy cơ làm ô nhiễm hoặc xóa nhầm dữ liệu dân cư thực tế.
- Không có Custom Domain chính thức (ví dụ `khupho3.phuonganphu.gov.vn` hoặc domain riêng); cả 3 ứng dụng phụ thuộc tên miền miễn phí `*.vercel.app`.

### 3.2. Kiểm tra Trước Triển khai (Pre-deploy Gates) — ❌ KHÔNG ĐẠT

- Lệnh triển khai được ghi trong `package.json:28` và `README.md:150` là `npx vercel --prod --yes` — không chạy `tsc`, `eslint`, `vitest`, không kiểm tra trạng thái git sạch, cho phép đẩy thẳng mã chưa commit lên Production.
- `.vercelignore` chỉ có 5 dòng (`android/`, `ios/`, `*.apk`, `*.aab`, `*.mp4`), tải lên cả `QA_AUDIT/`, `scripts/`, `supabase/`, `bruno/`, `zalo-mini-app/` trong mỗi lần deploy CLI.

### 3.3. Quy trình Rollback (Rollback Readiness) — ⚠️ MỘT PHẦN (CHỈ CÓ WEB, THIẾU DB/MOBILE)

- **Web (Vercel):** Có khả năng rollback nhanh qua Instant Rollback trên `bdhkp3` (`dpl_exzub8YpcWiDYEMH7Cs8cMzanXYD` ở commit `11218d6` và `dpl_CQWppbroUVPoSZNgqKfeicKhFHaK` ở `9165172` đều có cờ `rollbackCandidate = true`).
- **Điểm yếu nghiêm trọng:**
  1. Tài liệu rollback `QA_AUDIT/10_RELEASE_READINESS.md:47` dẫn sai Deployment ID cũ (`dpl_5TQVhdsGtDxuoYFPvM9Xr9W29uJ1`) và `DEPLOYMENT_REPORT.md:11` dẫn sai commit `cb6cd8e` (`dpl_61tPscuLgEv6JJNncg4d7WX33bQa`).
  2. **Không có quy trình rollback Database Migration:** Các file trong `supabase/migrations/` chỉ có chiều tiến (forward-only), không có script `down.sql` và không có snapshot backup trước khi migrate.
  3. **Không có quy trình rollback Mobile/Zalo Mini App:** Do khóa ký Android tạo ngẫu nhiên mỗi lần build, không thể phát hành bản hotfix vá lỗi để người dùng cài đè.

---

## 4. So sánh Chi tiết Độ Lệch `vercel.json` (Production vs `HEAD` vs Working Tree)

| Cấu hình `vercel.json` | `a9a93b4` (Live trên `khuphothongminh`) | `09e6254` / `4eab887` (Live trên `bdhkp3`) | Working Tree `fix/v4-security-hardening` (Chưa deploy) |
|---|---|---|---|
| `regions: ["sin1"]` | ❌ Không có | ✅ Có | ✅ Có |
| `crons` (`/api/keepalive`) | ❌ Không có | ✅ Có (`0 1 * * *`) | ✅ Có |
| `Strict-Transport-Security` | ⚠️ Chỉ mặc định Vercel | ⚠️ Chỉ mặc định Vercel | ✅ Khai báo tường minh `max-age=63072000; includeSubDomains; preload` |
| `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` | ❌ Không có | ✅ Có | ✅ Có |
| `Content-Security-Policy` (CSP) | ❌ Không có | ❌ Không có | ✅ Có (nhưng vẫn dùng `'unsafe-inline'` cho `script-src` & `style-src`) |
| `COOP` / `CORP` (`same-origin`) | ❌ Không có | ❌ Không có | ✅ Có |
| `/assets/*` `immutable` cache | ❌ Không có (`max-age=0`) | ✅ `max-age=31536000, immutable` | ✅ Có |
| `/privacy` → `/privacy-policy.html` | ❌ Không có (bị SPA nuốt) | ✅ Có | ✅ Có |

---

## 5. Khuyến nghị Hành động Ưu tiên (Triển khai)

1. **[REQUIRES APPROVAL — KHẨN CẤP P0]:**
   - Chuyển `SUPABASE_SERVICE_ROLE_KEY` trên `bdhkp3` sang kiểu **`sensitive`** và giới hạn chỉ `target = production` (sau khi đã xoay khóa mới do rò rỉ trong git history `8562f55`).
   - Dừng hoặc cấu hình redirect `301` từ `khuphothongminh.vercel.app` (và `khuphothongminh-six.vercel.app`) về tên miền chính thức duy nhất `https://bdhkp3.vercel.app` (hoặc tên miền tùy chỉnh chính thức) để xóa bỏ tình trạng split-brain và bản build cũ thiếu bảo mật.
   - Xóa 15 tệp ảnh PII trong `public/`, hoàn thiện & kiểm thử bản hardening `fix/v4-security-hardening` (bổ sung `khuphothongminh.vercel.app` vào `api/_cors.ts` nếu còn duy trì domain), sau đó mới triển khai có kiểm soát lên Production.
2. **[REQUIRES APPROVAL — P1]:** Tách dự án Supabase Staging riêng cho môi trường Preview/Development; bật Vercel Firewall rate-limiting cho `/api/chat`, `/api/ocr-document`, `/api/staff-admin`.
3. **[AUTO-FIX SAFE — P2]:** Mở rộng `.vercelignore` để loại trừ tài liệu kiểm toán, scripts Python, SQL migrations, Bruno, Zalo Mini App.
