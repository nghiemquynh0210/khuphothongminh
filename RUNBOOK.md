# SỔ TAY VẬN HÀNH & ỨNG PHÓ SỰ CỐ (OPERATIONAL RUNBOOK — KP3 AN PHÚ v4.0.2)

- **Hệ thống:** Cổng Dịch vụ Cư dân Số & Quản trị Thông minh Khu phố 3, Phường An Phú, TP. Hồ Chí Minh
- **Production chuẩn (Canonical):** `https://bdhkp3.vercel.app` (Vercel project `bdhkp3`)
- **Cơ sở dữ liệu:** Supabase PostgreSQL (`wjdgaobhipkgzveidtra`)
- **Đơn vị quản lý & đầu mối DPO:** Thường trực Chi bộ & Ban Điều hành Khu phố 3 — `bdhkhupho3.ap@gmail.com` • Trụ sở: 01 Đường D2, KP3, Phường An Phú, TP. Hồ Chí Minh

---

## 1. Phân cấp Mức độ Sự cố & SLA Phản hồi

| Mức độ | Định nghĩa | Ví dụ thực tế | Thời gian phản hồi (MTTA) | Mục tiêu cô lập |
|---|---|---|---|---|
| **Sev-1 (Khẩn cấp)** | Lộ lọt dữ liệu cá nhân (PII/CCCD), lộ khóa `SUPABASE_SERVICE_ROLE_KEY`, hoặc toàn hệ thống không truy cập được | Rò rỉ tệp PII công khai, lỗi RLS cho `anon` đọc bảng `residents`, `/api/health` trả 5xx liên tiếp | **≤ 15 phút** | **≤ 30 phút** |
| **Sev-2 (Cao)** | Một phân hệ cốt lõi ngừng hoạt động hoặc lỗi bảo mật nghiêm trọng chưa bị khai thác | Lỗi đăng nhập Cán bộ, `/api/chat` hoặc `/api/ocr-document` trả 5xx hàng loạt, Zalo OA Webhook mất kết nối | **≤ 1 giờ** | **≤ 4 giờ** |
| **Sev-3 (Trung bình)** | Suy giảm tính năng phụ, lỗi hiển thị cục bộ, chậm tải | Lịch nhắc Zalo 60 phút không chạy, lỗi xuất báo cáo Word/Excel | **≤ 4 giờ** | **≤ 24 giờ** |
| **Sev-4 (Thấp)** | Lỗi giao diện nhỏ, cải tiến tài liệu/cấu hình | Sai chính tả, cảnh báo lint/bundle | **Trong phiên kế tiếp** | **Trong sprint** |

---

## 2. Quy trình Ứng phó Vi phạm Dữ liệu Cá nhân 72 Giờ (Nghị định 13/2023/NĐ-CP — Điều 23)

Hệ thống quản lý dữ liệu nhạy cảm của hơn 11.229 nhân khẩu (CCCD, ngày sinh, thường trú/tạm trú, dữ liệu Đảng viên và quản lý ANTT). Khi phát hiện hoặc nghi ngờ lộ lọt dữ liệu cá nhân:

### Giai đoạn 1 — Cô lập khẩn cấp (`T + 0` đến `T + 30 phút`)
1. **Kích hoạt Incident Commander:** Bí thư Chi bộ / Quản trị viên Kỹ thuật điều phối chính.
2. **Ngắt nguồn lộ lọt ngay lập tức:**
   - Nếu lộ tệp tĩnh/URL công khai: gỡ tệp khỏi `public/` hoặc tạm chuyển Storage Bucket sang `private` (`public = false`) và thu hồi public policy.
   - Nếu lộ khóa bí mật (`SUPABASE_SERVICE_ROLE_KEY`, `ZALO_APP_SECRET`, `GEMINI_API_KEY`, PAT): **xoay khóa (Rotate)** ngay theo Mục 3.
   - Nếu nghi ngờ tài khoản Cán bộ bị chiếm dụng: gọi `PATCH /api/staff-admin` (`action: "revoke"`) — hệ thống sẽ vừa khóa `ban_duration: "876000h"` vừa gọi GoTrue global logout để vô hiệu hóa phiên ngay lập tức.
3. **Bảo toàn bằng chứng:** Lưu snapshot Vercel Logs, Supabase Auth/PostgREST Audit Logs và Git commit hashes trước khi thao tác khôi phục.

### Giai đoạn 2 — Đánh giá phạm vi & Khắc phục (`T + 30 phút` đến `T + 24 giờ`)
1. Xác định chính xác: loại dữ liệu cá nhân bị ảnh hưởng (cơ bản vs nhạy cảm như CCCD/ANTT), số lượng chủ thể dữ liệu ước tính, khoảng thời gian phơi bày và nguyên nhân gốc.
2. Triển khai bản vá trên nhánh riêng, kiểm chứng bằng `npx tsc --noEmit`, `npx vitest run`, `npm run build` và xác minh lại endpoint/RLS.

### Giai đoạn 3 — Thông báo Cơ quan Chức năng trong vòng 72 Giờ (`≤ T + 72 giờ`)
1. Lập **Biên bản thông báo vi phạm quy định về bảo vệ dữ liệu cá nhân** theo **Mẫu số 03 (Phụ lục Nghị định 13/2023/NĐ-CP)** gồm:
   - Mô tả tính chất vi phạm (thời gian, địa điểm, hành vi, tổ chức/cá nhân liên quan, loại dữ liệu và số lượng).
   - Thông tin đầu mối liên hệ của nhân sự/bộ phận bảo vệ dữ liệu (DPO) Khu phố 3.
   - Mô tả hậu quả, thiệt hại có thể xảy ra và các biện pháp kỹ thuật/tổ chức đã áp dụng để giảm thiểu.
2. Gửi báo cáo tới **Bộ Công an (Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ cao — A05)** / Công an TP. Hồ Chí Minh và báo cáo Thường trực Đảng ủy – UBND Phường An Phú **chậm nhất trong vòng 72 giờ** kể từ thời điểm xảy ra/phát hiện vi phạm.
3. Nếu sự cố ảnh hưởng trực tiếp tới quyền lợi cư dân, đăng thông báo hướng dẫn phòng ngừa (cảnh báo lừa đảo mạo danh, đổi mật khẩu) qua Zalo OA chính thức và Cổng Cư dân.

---

## 3. Quy trình Xoay Khóa Bí mật (Secret Rotation)

Thứ tự xoay khóa bắt buộc khi nghi ngờ rò rỉ hoặc định kỳ mỗi 90 ngày:

1. **Supabase (`SUPABASE_SERVICE_ROLE_KEY`):**
   - Tạo/rotate khóa trên Supabase Dashboard → Project Settings → API.
   - Cập nhật trên Vercel Project `bdhkp3` ở chế độ **`Sensitive` (write-only)** và chỉ gắn target **`Production`** (KHÔNG gắn `Preview`/`Development`).
   - Redeploy Production để nạp biến mới.
2. **Zalo OA (`ZALO_APP_SECRET`, `ZALO_OA_ACCESS_TOKEN`, `ZALO_OA_REFRESH_TOKEN`):**
   - Reset App Secret trên `developers.zalo.me` → cập nhật biến `ZALO_APP_SECRET` trên Vercel Production (chú ý: webhook hoạt động theo cơ chế **fail-closed**, nếu thiếu `ZALO_APP_SECRET` sẽ trả HTTP `503`).
   - Làm mới cặp Access/Refresh Token và cập nhật qua màn hình Quản trị Admin (hoặc biến môi trường Vercel).
3. **Cron Secret (`CRON_SECRET`):**
   - Sinh chuỗi ngẫu nhiên 32 byte: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   - Cập nhật đồng bộ tại 3 nơi: Vercel Env (`CRON_SECRET`), GitHub Actions Secrets (`CRON_SECRET`), và Supabase Vault (`pg_cron`).
4. **Gemini AI & Resend (`GEMINI_API_KEY`, `RESEND_API_KEY`):**
   - Tạo key mới trên Google AI Studio / Resend, cập nhật trên Vercel Production, sau đó thu hồi (revoke) key cũ.
5. **Dọn lịch sử Git (nếu khóa từng bị commit):**
   - Sau khi đã xoay toàn bộ khóa, chạy `git filter-repo` trên bản clone sạch, force-push toàn bộ refs/tags có phê duyệt và yêu cầu các thành viên re-clone repo.

---

## 4. Quy trình Rollback (Khôi phục Phiên bản Trước)

### 4.1. Rollback Web & Serverless API (Vercel — RTO < 2 phút)
1. Xác định Deployment ID ổn định gần nhất trên Vercel Dashboard (`bdhkp3`) hoặc qua CLI:
   ```bash
   npx vercel ls bdhkp3
   ```
2. Thực hiện Instant Rollback trên Vercel Dashboard (**Deployments → Chọn bản ổn định → Promote to Production**) hoặc:
   ```bash
   npx vercel rollback <deployment-url-or-id>
   ```
3. Kiểm chứng ngay sau rollback:
   - `GET https://bdhkp3.vercel.app/api/health` → `200 OK` + có đủ security headers (`Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`).
   - Mở `/` và `/login` kiểm tra không có lỗi Console/ChunkLoadError.

### 4.2. Rollback Mã nguồn Git
1. Không dùng `git push --force` trên `main`. Tạo commit hoàn tác an toàn:
   ```bash
   git revert <bad-commit-sha>
   ```
2. Chạy đầy đủ cổng CI cục bộ (`npx tsc --noEmit`, `npx vitest run`, `npm run build`) trước khi tạo PR vào `main`.

### 4.3. Rollback Cơ sở dữ liệu (Supabase)
1. Trước mọi migration mới, xuất bản sao lưu logic (`pg_dump --schema=public --no-owner`) lưu trữ mã hóa ngoại tuyến (khuyến nghị nâng cấp Supabase Pro để có Daily Backup & PITR).
2. Mọi thay đổi DDL/RLS phải kèm kịch bản `DOWN` và chạy thử trên Staging DB trước khi áp dụng lên Production.

---

## 5. Giám sát Vận hành & Khắc phục Sự cố Thường gặp

| Kiểm tra | Lệnh / Endpoint | Kết quả bình thường | Khi bất thường |
|---|---|---|---|
| **API Health** | `GET https://bdhkp3.vercel.app/api/health` | HTTP `200`, `{"ok":true,"status":"ok"}` | Kiểm tra Vercel status & deployment logs |
| **DB Keepalive & Cron** | `GET /api/keepalive?check_meetings=1` (kèm `Authorization: Bearer <CRON_SECRET>`) | HTTP `200`, `trigger: "scheduled-probe"` hoặc `"vercel-cron"`, `mode` có `+heartbeat-upsert` | Kiểm tra `CRON_SECRET`, `VITE_SUPABASE_ANON_KEY`, trạng thái Supabase project |
| **Zalo OA Webhook** | `GET /api/notifications` (public metadata) & webhook `POST` có `X-ZEvent-Signature` + `timestamp` | `200 OK`; request thiếu secret trả `503`; chữ ký sai/quá hạn >5 phút trả `401` | Kiểm tra `ZALO_APP_SECRET` và đồng bộ giờ hệ thống |
| **AI Chat / OCR** | `POST /api/chat`, `POST /api/ocr-document` | Malformed JSON trả `400`; OCR thiếu JWT trả `401`; thiếu `GEMINI_API_KEY` trả `503` | Kiểm tra quota `GEMINI_API_KEY` trên Google AI Studio |
| **Docker Self-Host** | `docker build -t kp3-app .` & `docker run -p 3000:3000 --env-file .env.local kp3-app` | Healthcheck `/api/health` xanh, container chạy bằng `USER node` | Xem `docker logs <container>` (lỗi `uncaughtException` sẽ thoát sạch với code `1` để orchestrator restart) |

---

## 6. Kiểm tra Định kỳ Quyền Truy cập (Quarterly IAM Access Review)

Mỗi quý (Tháng 1, 4, 7, 10), Thường trực Ban Điều hành KP3 thực hiện:
1. Mở **Cài đặt & Phân quyền** (`GET /api/staff-admin` với quyền Admin) đối chiếu danh sách tài khoản `approved` với quyết định nhân sự thực tế của Chi bộ / Ban Điều hành / CSKV.
2. Thu hồi ngay (`action: "revoke"`) các tài khoản cán bộ đã chuyển công tác hoặc thôi nhiệm vụ.
3. Kiểm tra nhật ký kiểm toán (`audit_logs`) tìm các hoạt động bất thường (xuất Excel hàng loạt, thay đổi cấu hình Zalo OA).
4. Chạy quét bí mật `gitleaks detect --config .gitleaks.toml` và `npm audit --audit-level=high` trước mỗi đợt phát hành.
