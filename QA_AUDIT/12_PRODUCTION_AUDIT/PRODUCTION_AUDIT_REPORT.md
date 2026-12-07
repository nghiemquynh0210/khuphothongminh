# BÁO CÁO KIỂM CHỨNG PRODUCTION SAU TRIỂN KHAI (POST-DEPLOY PRODUCTION AUDIT REPORT)

- **Dự án:** Hệ thống Quản lý Thông minh & Cổng Cư dân số Khu phố 3, Phường An Phú (`khuphothongminh-v4`)
- **Môi trường kiểm chứng (STRICTLY READ-ONLY):**
  1. **Active Production:** `https://bdhkp3.vercel.app` (`prj_YXcH4xvUses42aYf0evQslEXtbMO`, commit `09e6254`, `dpl_AjAwdHNFyBbD2uMfRxfCS8Ex9Et2`)
  2. **Stale Legacy Production (theo scope nhiệm vụ):** `https://khuphothongminh.vercel.app` (`prj_VXOnIHNYu3aR7BKBK2Ohf5QmD0YR`, commit `a9a93b4`, `dpl_12wmwLEbGZQrAeRKjW6twh3hjSkM`)
  3. **Backup Org Production (đối chiếu):** `https://khuphothongminh-six.vercel.app` (`prj_iOn1m5kCkk7su1X4qP1k47y5AU0C`)
- **Thời điểm thực hiện:** 07/12/2026 07:38 UTC (14:38 UTC+7)
- **Nguyên tắc an toàn đã tuân thủ:** 100% READ-ONLY (chỉ gửi HTTP `GET`/`HEAD`/`OPTIONS` nhẹ và đọc Vercel MCP; KHÔNG gửi form, KHÔNG gọi `?check_meetings=1`, KHÔNG chỉnh sửa/xóa dữ liệu, KHÔNG load-test, KHÔNG pentest, KHÔNG deploy/rollback).
- **Kết luận Production:** 🔴 **KHÔNG ĐẠT AN TOÀN SẢN XUẤT (CRITICAL PII LEAK + CORS REFLECTION + STALE DOMAIN DRIFT)**

---

## 1. Kiểm chứng Chứng chỉ SSL/TLS & Chuyển hướng HTTPS

### 1.1. Kết quả Bắt tay TLS (TLS Handshake Verification)

Kiểm chứng trực tiếp qua socket TLS (`System.Net.Security.SslStream` và Node.js OpenSSL `https` với xác thực chứng chỉ đầy đủ, không bỏ qua kiểm tra chuỗi tin cậy):

| Tên miền | Giao thức & Mã hóa | Subject / SAN | Tổ chức cấp (Issuer) | Hiệu lực (UTC) | Trạng thái |
|---|---|---|---|---|---|
| `khuphothongminh.vercel.app` | TLS 1.3 (`TLS_AES_128_GCM_SHA256`) | `CN=*.vercel.app` / `DNS:*.vercel.app` | `CN=WR1, O=Google Trust Services, C=US` | `2026-10-31 11:46Z` → `2027-01-29 11:46Z` (còn ~53 ngày) | ✅ Hợp lệ (OpenSSL `authorized: true`) |
| `bdhkp3.vercel.app` | TLS 1.3 (`TLS_AES_128_GCM_SHA256`) | `CN=*.vercel.app` / `DNS:*.vercel.app` | `CN=WR1, O=Google Trust Services, C=US` | `2026-10-31 11:46Z` → `2027-01-29 11:46Z` (còn ~53 ngày) | ✅ Hợp lệ (OpenSSL `authorized: true`) |
| `khuphothongminh-six.vercel.app` | TLS 1.3 (`TLS_AES_128_GCM_SHA256`) | `CN=*.vercel.app` / `DNS:*.vercel.app` | `CN=WR1, O=Google Trust Services, C=US` | `2026-10-31 11:46Z` → `2027-01-29 11:46Z` (còn ~53 ngày) | ✅ Hợp lệ (OpenSSL `authorized: true`) |

*Ghi chú kỹ thuật môi trường kiểm thử:* `curl.exe` tích hợp trên Windows dùng Schannel báo `SEC_E_UNTRUSTED_ROOT` với Google Trust Services `WR1` do kho chứng chỉ gốc cục bộ của Windows trên máy kiểm thử, trong khi Node.js OpenSSL (Mozilla CA bundle) xác thực thành công 100% và `SslStream` xác nhận đúng chuỗi chứng chỉ Google Trust Services `WR1` của Vercel. Chứng chỉ wildcard `*.vercel.app` được Vercel gia hạn tự động. Tuy nhiên, hệ thống chưa có tên miền tùy chỉnh riêng (`DEVOPS-P3-02`).

### 1.2. Chuyển hướng HTTP → HTTPS

| URL kiểm tra | HTTP Status | Header `Location` | Thời gian | Đánh giá |
|---|---:|---|---:|---|
| `http://khuphothongminh.vercel.app/` | `308 Permanent Redirect` | `https://khuphothongminh.vercel.app/` | 165 ms | ✅ ĐẠT |
| `http://bdhkp3.vercel.app/` | `308 Permanent Redirect` | `https://bdhkp3.vercel.app/` | 1246 ms | ✅ ĐẠT |

---

## 2. Kiểm toán HTTP Security Headers trên Production Thực tế

| Header bảo mật | `https://khuphothongminh.vercel.app/` (Live `a9a93b4`) | `https://bdhkp3.vercel.app/` (Live `09e6254`) | `vercel.json` Cục bộ (Chưa deploy) | Đánh giá Live |
|---|---|---|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | `max-age=63072000; includeSubDomains; preload` | `max-age=63072000; includeSubDomains; preload` | ✅ ĐẠT (mặc định Vercel) |
| `Content-Security-Policy` | ❌ **KHÔNG CÓ** | ❌ **KHÔNG CÓ** | ✅ Có (cần rà soát `'unsafe-inline'`) | 🔴 **FAIL (P1)** |
| `X-Frame-Options` | ❌ **KHÔNG CÓ** | ✅ `SAMEORIGIN` | ✅ `SAMEORIGIN` | ⚠️ `khuphothongminh` FAIL |
| `X-Content-Type-Options` | ❌ **KHÔNG CÓ** | ✅ `nosniff` | ✅ `nosniff` | ⚠️ `khuphothongminh` FAIL |
| `Referrer-Policy` | ❌ **KHÔNG CÓ** | ✅ `strict-origin-when-cross-origin` | ✅ `strict-origin-when-cross-origin` | ⚠️ `khuphothongminh` FAIL |
| `Permissions-Policy` | ❌ **KHÔNG CÓ** | ✅ `camera=(self), microphone=(), geolocation=(self)` | ✅ Có | ⚠️ `khuphothongminh` FAIL |
| `Cross-Origin-Opener-Policy` | ❌ **KHÔNG CÓ** | ❌ **KHÔNG CÓ** | ✅ `same-origin` | 🟠 **FAIL (P1)** |
| `Cross-Origin-Resource-Policy` | ❌ **KHÔNG CÓ** | ❌ **KHÔNG CÓ** | ✅ `same-origin` | 🟠 **FAIL (P1)** |
| `Access-Control-Allow-Origin` (Static/HTML) | ⚠️ `*` | ⚠️ `*` | — | ⚠️ Cho phép đọc cross-origin tài nguyên tĩnh |
| `Access-Control-Allow-Origin` (`OPTIONS /api/chat` với `Origin: https://evil.example.com`) | *(Chưa test OPTIONS)* | 🔴 **`https://evil.example.com` (HTTP 200!)** | Sửa trong `api/_cors.ts` (chưa deploy) | 🔴 **CRITICAL CORS REFLECTION (P1)** |

---

## 3. Kiểm chứng Khả dụng Tuyến Đường, API, Tài nguyên & Rò rỉ PII (Live Read-Only Matrix)

### 3.1. Kết quả Kiểm tra `https://khuphothongminh.vercel.app` (Stale Prod — Commit `a9a93b4`)

| Đường dẫn kiểm tra | Method | HTTP | Thời gian | Kích thước | Content-Type | Cache-Control | Kết quả & Bất thường phát hiện |
|---|---|---:|---:|---:|---|---|---|
| `/` | GET | `200` | 854 ms | 1,642 B | `text/html` | `max-age=0, must-revalidate` | Tải SPA cũ (`index-BdK1Gpya.js`), không bị chặn SSO (`IS_VERCEL_SSO_LOGIN: false`) |
| `/assets/index-BdK1Gpya.js` | GET | `200` | — | **3,610,892 B (3.61 MB!)** | `application/javascript` | **`max-age=0, must-revalidate`** | ❌ Bundle nguyên khối 3.61 MB không code-splitting, không cache `immutable`! |
| `/assets/index-Cu194UHS.css` | GET | `200` | — | 491,818 B | `text/css` | `max-age=0, must-revalidate` | ❌ Không cache `immutable` |
| `/privacy` | GET | `200` | 377 ms | **1,642 B** | `text/html` | `max-age=0` | ❌ **HỎNG:** Trả về `index.html` thay vì Chính sách quyền riêng tư! |
| `/privacy-policy.html` | GET | `200` | 61 ms | **1,642 B** | `text/html` | `max-age=0` | ❌ **HỎNG:** Trả về `index.html` (file chưa tồn tại ở `a9a93b4`) |
| `/login` | GET | `200` | 56 ms | 1,642 B | `text/html` | `max-age=0` | SPA fallback hoạt động |
| `/dashboard` | GET | `200` | 558 ms | 1,642 B | `text/html` | `max-age=0` | SPA fallback hoạt động (client-side auth guard) |
| `/nonexistent-spa-route-audit` | GET | `200` | 64 ms | 1,642 B | `text/html` | `max-age=0` | SPA catch-all trả `200` |
| `/robots.txt` | GET | `200` | 1583 ms | **1,642 B** | **`text/html`** | `max-age=0` | ❌ **HỎNG:** Trả về `index.html` thay vì `text/plain` |
| `/manifest.webmanifest` | GET | `200` | 60 ms | **1,642 B** | **`text/html`** | `max-age=0` | ❌ **HỎNG:** Trả về `index.html` thay vì PWA manifest JSON |
| `/api/health` | GET | `200` | 297 ms | **1,642 B** | **`text/html`** | `max-age=0` | ❌ **HỎNG:** Trả về `index.html` (endpoint chưa tồn tại) |
| `/api/keepalive` | GET | `200` | 533 ms | **1,642 B** | **`text/html`** | `max-age=0` | ❌ **HỎNG:** Trả về `index.html` (endpoint chưa tồn tại ở `a9a93b4`) |
| `/api/chat` | GET | `405` | 911 ms | 30 B | `application/json` | — | Trả đúng `{"error":"Method not allowed"}` |
| `/auto_hostel_modal_detail_79_residents.png` | GET | **`200`** | 573 ms | **635,020 B** | **`image/png`** | `max-age=0` | 🔴 **P0 LỘ PII CÔNG KHAI!** |
| `/business_hostel_residents_table.png` | HEAD | **`200`** | 569 ms | **509,435 B** | **`image/png`** | — | 🔴 **P0 LỘ PII CÔNG KHAI!** |

### 3.2. Kết quả Kiểm tra `https://bdhkp3.vercel.app` (Active Prod — Commit `09e6254`)

| Đường dẫn kiểm tra | Method | HTTP | Thời gian | Kích thước | Content-Type | Cache-Control | Kết quả & Bất thường phát hiện |
|---|---|---:|---:|---:|---|---|---|
| `/` | GET | `200` | 431 ms | 2,451 B | `text/html` | `max-age=0, must-revalidate` | ✅ Tải nhanh, có Zalo site verification, `IS_VERCEL_SSO_LOGIN: false` |
| `/assets/index-DNoWK0D7.js` | GET | `200` | — | **426,790 B** | `application/javascript` | **`max-age=31536000, immutable`** | ✅ Code-splitting & cache immutable tối ưu |
| `/assets/index-XCa5JI6I.css` | GET | `200` | — | 527,926 B | `text/css` | `max-age=31536000, immutable` | ✅ ĐẠT |
| `/privacy` | GET | `200` | 338 ms | 11,334 B | `text/html` | `max-age=0` | ✅ Trả đúng trang *"Chính sách Quyền riêng tư — Ứng dụng KP3 An Phú"* |
| `/privacy-policy.html` | GET | `200` | 60 ms | 11,334 B | `text/html` | `max-age=0` | ✅ ĐẠT |
| `/login` | GET | `200` | 61 ms | 2,451 B | `text/html` | `max-age=0` | ✅ SPA fallback hoạt động |
| `/nonexistent-spa-route-audit` | GET | `200` | 57 ms | 2,451 B | `text/html` | `max-age=0` | ✅ SPA catch-all hoạt động |
| `/robots.txt` | GET | `200` | 785 ms | 61 B | `text/plain` | — | ✅ Disallow `/dashboard/`, `/api/` |
| `/manifest.webmanifest` | GET | `200` | 61 ms | 700 B | `application/manifest+json` | — | ✅ PWA Manifest hợp lệ |
| `/icons/icon-192.png` | HEAD | `200` | 61 ms | 184,667 B | `image/png` | — | ✅ Icon PWA tải thành công |
| `/api/health` | GET | **`404`** | 622 ms | 79 B | `text/plain` | `max-age=0` | ⚠️ **`NOT_FOUND`** (`api/health.ts` chỉ mới tạo cục bộ, chưa deploy) |
| `/api/keepalive` | GET | `200` | 968 ms | 289 B | `application/json` | `no-store, no-cache` | ✅ `ok: true`, `hasServiceRole: true`, `supabaseStatus: 200`, `rowsChecked: 2`, `latencyMs: 187`, region `sin1` |
| `/api/chat` | GET | `405` | 671 ms | 30 B | `application/json` | — | Trả `405`, nhưng vẫn có `ACAO: *` |
| `/api/chat` (`Origin: https://evil.example.com`) | OPTIONS | **`200`** | 112 ms | 0 B | — | — | 🔴 **P1 LỖ HỔNG CORS:** Phản chiếu `Access-Control-Allow-Origin: https://evil.example.com`! |
| `/api/keepalive` (`Origin: https://evil.example.com`) | OPTIONS | `405` | 491 ms | 41 B | `application/json` | — | `09e6254` chưa hỗ trợ `OPTIONS` cho `/api/keepalive` (không phản chiếu origin) |
| `/auto_hostel_modal_detail_79_residents.png` | GET | **`200`** | 199 ms | **635,020 B** | **`image/png`** | `max-age=0` | 🔴 **P0 LỘ PII CÔNG KHAI!** (`ACAO: *`) |
| `/business_hostel_residents_table.png` | HEAD | **`200`** | 327 ms | **509,435 B** | **`image/png`** | — | 🔴 **P0 LỘ PII CÔNG KHAI!** |
| `/business_accommodation_fixed.png` | HEAD | **`200`** | 60 ms | **450,088 B** | **`image/png`** | — | 🔴 **P0 LỘ PII CÔNG KHAI!** |

---

## 4. Kiểm tra Deployment Protection, CSP & Runtime Errors trên Production

1. **Vercel Deployment Protection / SSO:**
   - Trên `khuphothongminh` (`prj_VXOnIHNYu3aR7BKBK2Ohf5QmD0YR`): `ssoProtection.enabled = true` (`all_except_custom_domains`) chỉ áp dụng cho Preview URL, không chặn người dùng công khai vào `https://khuphothongminh.vercel.app`.
   - Trên `bdhkp3` (`prj_YXcH4xvUses42aYf0evQslEXtbMO`): không có SSO chặn truy cập công khai trên `https://bdhkp3.vercel.app` (đúng yêu cầu đối với Cổng Cư dân số).
2. **Đánh giá CSP & Nguy cơ Chặn Tài nguyên khi Deploy bản Hardening:**
   - Hiện tại cả hai trang Production đều **chưa bật CSP**, nên không có tài nguyên nào bị CSP chặn.
   - Tuy nhiên, khi triển khai `vercel.json` mới (working tree dòng `44-45`), cần lưu ý:
     - `connect-src` chỉ liệt kê `https://*.supabase.co wss://*.supabase.co https://maps.googleapis.com https://nominatim.openstreetmap.org https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://generativelanguage.googleapis.com`. **Cảnh báo:** Nếu tính năng đồng bộ Zalo OA trực tiếp từ trình duyệt (commit `2f8f1df` *"đồng bộ Zalo OA trực tiếp từ trình duyệt IP Việt Nam"*) gọi trực tiếp `https://openapi.zalo.me` từ client, CSP mới **sẽ chặn** kết nối đó! Cần kiểm thử E2E trên Preview trước khi lên Production.
     - `script-src` và `style-src` vẫn dùng `'unsafe-inline'` (giảm hiệu lực chống XSS) và tin cậy toàn bộ `https://unpkg.com` (nên giới hạn nguồn script nội bộ hoặc SRI hash).
3. **Runtime Errors thực tế trên Production (Vercel MCP — 7 ngày gần nhất):**
   - **`bdhkp3` (`dpl_AjAwdHNFyBbD2uMfRxfCS8Ex9Et2`):** Ghi nhận **1 nhóm lỗi Runtime thực tế**:
     - Lỗi: `Gemini API error: fe [Error]: Invalid JSON` (`HTTP 400`, `count = 1`, `route = /api/chat`, `first = 2026-12-07T04:38:45.000Z`).
     - Nguyên nhân gốc (`09e6254:api/chat.ts:46:73`): `const { messages, ... } = req.body || {};` — trong Vercel Node runtime, getter `req.body` ném ngoại lệ `Invalid JSON` khi nhận payload JSON sai cú pháp; khối `catch` ghi log sai ngữ cảnh là `Gemini API error`.
   - **`khuphothongminh`:** 0 runtime error trong 7 ngày (do hầu như không có traffic API thực tế và `/api/keepalive` bị nuốt thành `index.html`).

---

## 5. Minh bạch Phạm vi & Khoảng trống Kiểm chứng (Verification Coverage & Gaps)

- **Đã xác minh trực tiếp (Layer 4 Live HTTP/TLS + Vercel MCP):** TLS handshake, HTTP→HTTPS redirect, toàn bộ HTTP response headers, status code, asset loading (`JS`/`CSS`/`icons`), API read-only (`/api/keepalive`, `/api/health`, `/api/chat` GET/OPTIONS), xác nhận lộ công khai ảnh PII, và Vercel Runtime Error logs.
- **Khoảng trống kiểm chứng (Honest Disclosure):**
  - Không thực thi thao tác trình duyệt ghi dữ liệu, đăng nhập bằng tài khoản thật, gửi biểu mẫu phản ánh 1022 hay kiểm thử tải (load test) trên Production để tuân thủ nghiêm ngặt giới hạn an toàn READ-ONLY.
  - Không mở trình duyệt Headless ghi nhận runtime JS console trên Live Production trong phạm vi worker này (lỗi giao diện/console cục bộ được kiểm chứng bởi `browser-qa`; lỗi server runtime Production đã xác minh qua Vercel MCP).
  - Không thể kiểm tra bảng/log trực tiếp của CSDL Supabase Production `wjdgaobhipkgzveidtra` vì token Supabase MCP chỉ gắn với dự án khác (`icorkgeistricxhgszak` — `Trolybithu2026`).
