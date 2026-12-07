# BÁO CÁO KIỂM TOÁN CƠ SỞ DỮ LIỆU & ROW-LEVEL SECURITY (DATABASE AUDIT)

- **Dự án**: Hệ thống Quản lý Thông minh Khu phố 3, Phường An Phú, TP. Hồ Chí Minh (`D:\khuphothongminh-v4`)
- **Nhánh Git kiểm toán**: `fix/v4-security-hardening` (HEAD `4eab887` + các thay đổi cục bộ chưa commit tại thời điểm kiểm toán 07/12/2026)
- **Supabase Project mục tiêu (xác nhận từ mã nguồn)**: `wjdgaobhipkgzveidtra` (`https://wjdgaobhipkgzveidtra.supabase.co` — tham chiếu tại `api/keepalive.ts:3`, `api/staff-admin.ts:3`, `bruno/bruno.json:9`, `supabase/migrations/2026111501:3`, `zalo-mini-app/src/supabase.ts:4`)
- **Kiểm toán viên**: Database Architect, Backend Engineer & Security Auditor (`db-sec-auditor`)
- **Phạm vi**: Toàn bộ tệp SQL trong `supabase/`, tầng truy vấn `src/utils/supabaseSync.ts`, `src/utils/auditLogger.ts`, `src/types/database.ts`, `src/App.tsx`, `api/*.ts`, `zalo-mini-app/src/`.

---

## 1. Tóm tắt điều hành & Khoảng trống Xác minh 4 Lớp (4-Layer Verification Coverage)

| Lớp xác minh | Trạng thái | Chi tiết thực hiện |
| :--- | :--- | :--- |
| **Lớp 1 — Static SQL / Schema / Code Audit** | **HOÀN TẤT (100%)** | Đọc và đối chiếu 100% `supabase/schema.sql`, toàn bộ 7 tệp `supabase/migrations/*.sql`, `src/types/database.ts`, `src/utils/supabaseSync.ts`, `src/App.tsx`, `api/*.ts`, `zalo-mini-app/`. |
| **Lớp 2 — Automated & Mocked Execution** | **HOÀN TẤT** | Chạy `npx vitest run` (30 files / 143 tests PASS), `npm run test` (16/16 PASS), và kịch bản xác minh API/Auth cục bộ (`API-01..SEC-06`) không đụng chạm dữ liệu thật. |
| **Lớp 3 — Live Read-Only Infra / Vercel MCP** | **HOÀN TẤT (qua Coordinator)** | Đối chiếu dữ liệu đọc-chỉ Vercel MCP cho `bdhkp3` (`prj_YXcH4xvUses42aYf0evQslEXtbMO`) và `khuphothongminh` (`prj_VXOnIHNYu3aR7BKBK2Ohf5QmD0YR`). |
| **Lớp 4 — Live Production Supabase DB (`pg_tables`, `pg_policies`, Advisors)** | **BỊ CHẶN / VERIFICATION GAP** | **Không thể kết nối MCP tới dự án mục tiêu `wjdgaobhipkgzveidtra`**. Supabase MCP hiện tại chỉ gắn với dự án `icorkgeistricxhgszak` (`Trolybithu2026` — ứng dụng khác, hoàn toàn không thuộc `khuphothongminh-v4`). Do đó, trạng thái thực tế của `pg_policies`, `pg_indexes`, `extensions` và Security/Performance Advisors trên DB Production `wjdgaobhipkgzveidtra` **CHƯA ĐƯỢC XÁC MINH TRỰC TIẾP** và cần được kiểm tra bằng SQL read-only bởi quản trị viên có quyền trên project `wjdgaobhipkgzveidtra`. |

> **Cảnh báo rủi ro tổng quan (DB & RLS)**: Mức độ rủi ro **NGHIÊM TRỌNG (CRITICAL)**. Mã nguồn SQL trong Git hiện tồn tại **3 lỗ hổng RLS mức P0** (policy cũ `FOR ALL USING (true)` chưa từng bị xóa, 10/17 bảng thiếu DDL/RLS trong Git, 4 Storage Bucket bị ép `public = true` không có `storage.objects` policy) và **nhiều lỗ hổng P1/P2** (RPC `is_admin(uuid)` cấp quyền `anon`, `REVOKE SELECT (reporter_phone)` vô hiệu trong PostgreSQL, lưu secret Zalo OA plaintext trong `portal_settings`, lệch schema diện rộng).

---

## 2. Kiểm kê Toàn bộ Bảng CSDL: Git DDL vs Mã nguồn Thực tế

Phân tích toàn bộ lời gọi `.from(...)` và `/rest/v1/...` trên toàn hệ thống cho thấy ứng dụng tương tác với **17 bảng** trong schema `public`, nhưng chỉ có **7 bảng** tồn tại câu lệnh `CREATE TABLE` trong `supabase/`:

| # | Tên bảng (`public.*`) | Có `CREATE TABLE` trong Git? | Nguồn DDL | Có bật RLS trong Git? | Chính sách RLS cuối cùng trong Git | Ghi chú sai lệch / Rủi ro |
| :---: | :--- | :---: | :--- | :---: | :--- | :--- |
| 1 | `households` | Có | `schema.sql:10` | Có (`schema.sql:104`) | `Approved staff read/write` + **CÒN TỒN DƯ** `"Cho phép cán bộ quản lý đầy đủ hộ khẩu"` (`FOR ALL USING (true)`) | **P0 (DBSEC-01)**: Policy tiếng Việt cũ chưa bao giờ bị `DROP POLICY`! |
| 2 | `residents` | Có | `schema.sql:26` | Có (`schema.sql:105`) | `Approved staff read/write` + **CÒN TỒN DƯ** `"Cho phép cán bộ quản lý đầy đủ dân cư"` (`FOR ALL USING (true)`) | **P0 (DBSEC-01)**: Lộ 11.632+ CCCD/SĐT/Đảng viên nếu `schema.sql` đã chạy! Thiếu 7 cột trong DDL (`temporary_exp_date`...). |
| 3 | `businesses` | Có | `schema.sql:50` | Có (`schema.sql:106`) | `"Cho phép đọc dữ liệu công khai"` (`SELECT USING (true)`); `2026111801` DROP `"Allow public read/write"` nhưng **không tạo policy ghi mới** | **P0/P1 (DBSEC-02)**: Thiếu policy ghi cho staff; thiếu 5 cột lưu trú/PCCC trong DDL. |
| 4 | `field_reports` | Có | `schema.sql:71` | Có (`schema.sql:107`) | `"Cho phép cư dân gửi phản ánh"` (`INSERT WITH CHECK (true)`), `"Cho phép đọc phản ánh hiện trường"` (`SELECT USING (true)`) | **P1 (DBSEC-11)**: `REVOKE SELECT (reporter_phone)` vô hiệu do table-level `GRANT SELECT`; thiếu policy `UPDATE/DELETE` cho staff. |
| 5 | `neighborhood_funds` | Có | `schema.sql:88` | Có (`schema.sql:108`) | **CÒN TỒN DƯ** `"Cho phép đọc và quản lý quỹ"` (`FOR ALL USING (true)`) | **P0 (DBSEC-01)**: `anon` có toàn quyền đọc/ghi/xóa giao dịch tài chính quỹ khu phố! |
| 6 | `audit_logs` | Có | `2026111701:27`, `2026111801:142` | Có (`2026111801:176`) | `Approved staff read/insert audit_logs` (`authenticated` + `is_approved_staff`) | **P1 (DBSEC-22)**: Thiếu cột `actor_id UUID`, client tự điền `actor_name`/`actor_role` (dễ giả mạo). |
| 7 | `zalo_notification_logs` | Có | `2026111801:198`, `2026111802:165` | Có (`2026111801:234`) | `Approved staff manage zalo_notification_logs` (`FOR ALL`) | **P1 (DBSEC-20)**: Bảng mồ côi — mã nguồn `api/notifications.ts` & `keepalive.ts` KHÔNG dùng bảng này mà ghi vào `portal_settings`! |
| 8 | `user_profiles` | **KHÔNG** | *(Chỉ `ALTER TABLE` / `CREATE POLICY`)* | Không thấy trong Git | `SELECT` (`id=auth.uid() OR is_approved_staff`), `UPDATE` (`is_admin`); **thiếu `INSERT`/`DELETE`** | **P0 (DBSEC-02)**: Không thể dựng lại DB mới; nếu thiếu RLS hoặc policy `INSERT`, có thể leo thang đặc quyền. |
| 9 | `portal_settings` | **KHÔNG** | *(Không có trong `supabase/`)* | **KHÔNG RÕ** | **KHÔNG CÓ TRONG GIT** | **P0 (DBSEC-02)**: Lưu lẫn lộn dữ liệu công khai (`landing_config`, `pending_fund_confirmations`) và **SECRET PLAINTEXT** (`zalo_oa_config_v1` chứa `appSecret`, `accessToken`, `refreshToken`, `resendApiKey`)! |
| 10 | `tasks` | **KHÔNG** | *(Chỉ `DROP/CREATE POLICY`)* | **KHÔNG RÕ** | Chỉ có `SELECT` (`is_approved_staff`); `2026111801` DROP write policy nhưng **không tạo policy INSERT/UPDATE/DELETE** | **P0 (DBSEC-02)**: Thiếu DDL + có nguy cơ gãy ghi nhiệm vụ hoặc lệ thuộc policy ẩn ngoài Git. |
| 11 | `work_schedules` | **KHÔNG** | *(Không có trong `supabase/`)* | **KHÔNG RÕ** | **KHÔNG CÓ TRONG GIT** | **P0 (DBSEC-02)**: `App.tsx:660` đọc trực tiếp bảng này khi chưa đăng nhập (`anon`) rồi mới lọc `isPublicCitizenVisible` ở frontend! Nếu RLS cho `anon SELECT *`, toàn bộ lịch họp nội bộ Chi bộ/ANTT bị lộ cho khách! |
| 12 | `recurring_reminders` | **KHÔNG** | *(Không có trong `supabase/`)* | **KHÔNG RÕ** | **KHÔNG CÓ TRONG GIT** | **P0 (DBSEC-02)**: Chứa dữ liệu nhắc việc báo cáo định kỳ nội bộ, chưa có DDL/RLS trong Git. |
| 13 | `community_news` | **KHÔNG** | *(Chỉ `DROP POLICY`)* | **KHÔNG RÕ** | `2026111801` DROP read/write policy và **không tạo lại policy nào** | **P0 (DBSEC-02)**: Thiếu DDL & policy đọc công khai / ghi cán bộ. |
| 14 | `community_events` | **KHÔNG** | *(Chỉ `DROP POLICY`)* | **KHÔNG RÕ** | `2026111801` DROP read/write policy và **không tạo lại policy nào** | **P0 (DBSEC-02)**: Thiếu DDL & policy. |
| 15 | `administrative_forms` | **KHÔNG** | *(Chỉ `DROP POLICY`)* | **KHÔNG RÕ** | `2026111801` DROP read/write policy và **không tạo lại policy nào** | **P0 (DBSEC-02)**: Thiếu DDL & policy. |
| 16 | `welfare_records` | **KHÔNG** | *(Không có trong `supabase/`)* | **KHÔNG RÕ** | **KHÔNG CÓ TRONG GIT** | **P0 (DBSEC-02)**: Chứa dữ liệu nhạy cảm người thụ hưởng an sinh (CCCD, hoàn cảnh, mức trợ cấp), không có DDL/RLS trong Git. |
| 17 | `associations_records` | **KHÔNG** | *(Không có trong `supabase/`)* | **KHÔNG RÕ** | **KHÔNG CÓ TRONG GIT** | **P0 (DBSEC-02)**: Chứa danh sách Đảng viên/Chi hội + CCCD + SĐT, không có DDL/RLS trong Git. |

---

## 3. Phân tích Chi tiết Lỗ hổng PostgreSQL, RLS, RPC & Storage

### 3.1. `[DBSEC-01]` [P0 — CRITICAL | REQUIRES APPROVAL] Policy cũ `FOR ALL USING (true)` trên `households`, `residents`, `neighborhood_funds` không bao giờ bị xóa
- **Vị trí**: `supabase/schema.sql:116-118` đối chiếu `supabase/migrations/2026111501_harden_rls_and_public_stats.sql:44-60` và `2026111801/2026111802:93-116`.
- **Bằng chứng SQL**:
  - `schema.sql:116`: `CREATE POLICY "Cho phép cán bộ quản lý đầy đủ hộ khẩu" ON households FOR ALL USING (true);`
  - `schema.sql:117`: `CREATE POLICY "Cho phép cán bộ quản lý đầy đủ dân cư" ON residents FOR ALL USING (true);`
  - `schema.sql:118`: `CREATE POLICY "Cho phép đọc và quản lý quỹ" ON neighborhood_funds FOR ALL USING (true);`
  - Các migration chỉ `DROP POLICY IF EXISTS "Cho phép đọc dữ liệu cư dân"`, `"Cho phép đọc dữ liệu hộ khẩu"`, `"Allow public read/write ..."` — **bỏ sót hoàn toàn 3 policy tiếng Việt `FOR ALL USING (true)` trên!**
- **Cơ chế lỗi & Tác động**: Trong PostgreSQL, mọi permissive policy được gộp bằng toán tử **OR**. Policy không chỉ định `TO authenticated` mặc định áp dụng cho `PUBLIC` (bao gồm cả `anon`). Nếu `schema.sql` từng được chạy trên DB Production, bất kỳ khách ẩn danh nào dùng `anon` JWT (đã có sẵn trong bundle client & `zalo-mini-app/src/supabase.ts`) đều có thể vượt qua `Approved staff read/write` để đọc/sửa/xóa toàn bộ 11.632+ hồ sơ dân cư, hộ khẩu và giao dịch tài chính quỹ khu phố.
- **Khuyến nghị khắc phục (Requires User Approval)**: Chạy kiểm tra thực tế trên `pg_policies` của project `wjdgaobhipkgzveidtra`, sử dụng khối `DO $$` để rà soát và `DROP` toàn bộ policy ngoài danh sách chuẩn (allowlist) trên mọi bảng trong schema `public`, chỉ giữ lại policy rõ ràng với `TO authenticated` và `is_approved_staff(auth.uid())` / `is_admin(auth.uid())`.

### 3.2. `[DBSEC-02]` [P0 — CRITICAL | REQUIRES APPROVAL] 10/17 bảng thiếu DDL/RLS trong Git & Rủi ro bảng `portal_settings` trộn lẫn khóa công khai với Secret Plaintext
- **Vị trí**: `supabase/schema.sql`, `supabase/migrations/*`, `src/utils/supabaseSync.ts:78-115`, `api/notifications.ts:607-652`, `src/components/funds/HouseholdFundLookup.tsx:252`, `src/App.tsx:656-668`.
- **Phân tích kiến trúc**:
  1. `portal_settings` hiện được dùng như một kho KV dùng chung cho cả:
     - Dữ liệu công khai (`is_public = true`): `landing_config`, `public_kp3_stats`, `fund_categories`, `resident_permissions`, `pending_fund_confirmations`.
     - Dữ liệu PII nội bộ (`is_public = false`): `resident_extended_meta`, `business_extended_meta`, `staff_resident_links_v1`, `kp3_hostel_qr_checkins_v1`, `zalo_oa_chat_inbox_index_v1`, `zalo_oa_chat_thread_*`, `zalo_oa_followers_v1`, `pending_resident_registrations`.
     - **Bí mật hệ thống dạng bản rõ (plaintext JSONB)**: `zalo_oa_config_v1` chứa `appSecret`, `accessToken`, `refreshToken`, `resendApiKey` (`api/notifications.ts:119-123, 2044`).
  2. Vì `src/utils/supabaseSync.ts:78-115` cho phép frontend (`cadre` hoặc thậm chí `anon` ở `HouseholdFundLookup.tsx:252`) đọc/upsert trực tiếp vào `portal_settings`: nếu RLS bảng `portal_settings` cho phép `authenticated` (mọi cán bộ đã duyệt) đọc tất cả hàng `is_public = false`, **bất kỳ tài khoản `cadre` thường nào đều có thể đọc trực tiếp `zalo_oa_config_v1` qua PostgREST để đánh cắp `appSecret`, `accessToken`, `refreshToken`, `resendApiKey`!**
  3. Tại `src/App.tsx:660`, trình duyệt khách ẩn danh (`anon`) gọi `loadSchedulesFromDb()` truy vấn `SELECT * FROM work_schedules`, sau đó mới lọc `.filter(s => s.isPublicCitizenVisible === true)` ở phía client (`App.tsx:665`)! Đây là thiết kế **UI-only filtering** — nếu `work_schedules` cho phép `anon SELECT`, toàn bộ lịch họp nội bộ Chi bộ/ANTT bị trả về qua mạng cho khách!
- **Khuyến nghị khắc phục (Requires User Approval)**:
  - Tách riêng bảng `system_secrets` (hoặc dùng Supabase Vault) chỉ cho `service_role` truy cập (REVOKE hoàn toàn với `anon`, `authenticated`), di chuyển `zalo_oa_config_v1` ra khỏi `portal_settings`.
  - Bổ sung migration đồng bộ schema đầy đủ (`CREATE TABLE IF NOT EXISTS` + `ENABLE ROW LEVEL SECURITY` + policy đầy đủ) cho toàn bộ 10 bảng còn thiếu.
  - Trên `work_schedules`, thêm cột boolean `is_public boolean DEFAULT false` và lọc ngay trong RLS policy cho `anon` (`USING (is_public = true)`).

### 3.3. `[DBSEC-09]` [P0 — CRITICAL | REQUIRES APPROVAL] 4 Storage Buckets bị cấu hình `public = true`, không có `storage.objects` RLS & không giới hạn MIME
- **Vị trí**: `supabase/migrations/2026111701_storage_audit_and_pccc_hardening.sql:7-15`.
- **Bằng chứng SQL**:
  ```sql
  insert into storage.buckets (id, name, public, file_size_limit)
  values
    ('field-reports', 'field-reports', true, 15728640),
    ('cadastral-docs', 'cadastral-docs', true, 20971520),
    ('task-attachments', 'task-attachments', true, 20971520),
    ('admin-forms', 'admin-forms', true, 20971520)
  on conflict (id) do update set public = excluded.public, ...
  ```
- **Tác động**:
  - `cadastral-docs` lưu **ảnh chụp Sổ đỏ/GCNQSDĐ, CCCD, giấy phép kinh doanh**; `task-attachments` lưu **tài liệu giao việc/quyết định nội bộ** — nhưng cả hai đều có `public = true`, cho phép bất kỳ ai biết/đoán URL tải trực tiếp không cần đăng nhập và dễ bị lập chỉ mục/rò rỉ qua Referer/lịch sử trình duyệt.
  - Không có `allowed_mime_types` ở cấp bucket và không có chính sách RLS trên `storage.objects` trong Git migrations.
- **Khuyến nghị khắc phục (Requires User Approval)**: Chuyển `cadastral-docs` và `task-attachments` sang `public = false`, dùng Signed URLs có thời hạn ngắn (5–15 phút) được tạo qua backend sau khi xác thực JWT; đặt `allowed_mime_types` rõ ràng ở cấp bucket và bổ sung `storage.objects` RLS policies.

### 3.4. `[DBSEC-10]` [P1 — HIGH | REQUIRES APPROVAL] Lỗ hổng Oracle liệt kê UUID Admin/Staff qua RPC `is_admin(uuid)` & `is_approved_staff(uuid)` cấp quyền cho `anon`
- **Vị trí**: `supabase/migrations/2026111801:14-48` và `2026111802:10-44`.
- **Bằng chứng SQL**:
  - `GRANT EXECUTE ON FUNCTION public.is_approved_staff(uuid) TO anon, authenticated, service_role;`
  - `GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO anon, authenticated, service_role;`
- **Phân tích**: Hai hàm `SECURITY DEFINER` này có `SET search_path = public` (tốt, tránh search_path hijacking — tuy nhiên chuẩn an toàn cao nhất là `SET search_path = pg_catalog, public`), nhưng nhận tham số `uid uuid` tùy ý và lại cấp `EXECUTE` cho cả `anon`! Kẻ tấn công chưa đăng nhập có thể gọi `POST /rest/v1/rpc/is_admin` với bất kỳ UUID nào để dò tài khoản Admin/Cán bộ.
- **Khuyến nghị khắc phục (Requires User Approval)**: `REVOKE EXECUTE` khỏi `anon` (và `PUBLIC`), bỏ tham số `uid` hoặc tạo phiên bản không tham số `is_current_user_admin()` luôn chỉ kiểm tra `auth.uid()` nội bộ.

### 3.5. `[DBSEC-11]` [P1 — HIGH | REQUIRES APPROVAL] Lệnh `REVOKE SELECT (reporter_phone)` trên `field_reports` vô hiệu trong PostgreSQL
- **Vị trí**: `supabase/migrations/2026111501_harden_rls_and_public_stats.sql:77` vs `supabase/schema.sql:122`.
- **Phân tích kỹ thuật PostgreSQL**: Trong PostgreSQL, khi role `anon` đã được cấp quyền mức bảng (`GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon` tại `schema.sql:122`), lệnh `REVOKE SELECT (reporter_phone) ON public.field_reports FROM anon;` **KHÔNG thu hồi quyền đọc cột `reporter_phone`** vì quyền mức bảng vẫn ghi đè. Để ẩn cột PII với `anon`, bắt buộc phải:
  1. `REVOKE SELECT ON public.field_reports FROM anon;`
  2. `GRANT SELECT (id, title, category, location, description, status, priority, image_urls, response_content, created_at, resolved_at) ON public.field_reports TO anon;`
  (hoặc dùng `VIEW` công khai `public_field_reports` với `security_invoker = false`).

### 3.6. `[DBSEC-31]` [P2 — MEDIUM | AUTO-FIX SAFE / REQUIRES APPROVAL cho Prod DDL] Thiếu Ràng buộc (Constraints), Trigger & Index tối ưu
- **Kiểm tra PK/FK/Constraints trong `supabase/schema.sql`**:
  - `neighborhood_funds.amount NUMERIC(15, 2) NOT NULL` (`schema.sql:94`): **Thiếu `CHECK (amount > 0)`** (có thể ghi số tiền âm hoặc 0 gây sai lệch tổng thu/chi).
  - `residents.gender VARCHAR(10) CHECK (gender IN ('Nam', 'Nữ'))` (`schema.sql:32`): Chưa xử lý trường hợp `'Khác'` hoặc không xác định.
  - `residents.status`, `businesses.status`, `field_reports.status`, `field_reports.priority`, `neighborhood_funds.status`: **Không có `CHECK` constraint** giới hạn tập giá trị hợp lệ.
  - **Không có Trigger tự động cập nhật `updated_at`**: Tất cả bảng có cột `updated_at` đều phụ thuộc client gửi thủ công.
  - **Không có Index trên các cột truy vấn thường xuyên**:
    - Thiếu index trên `residents(household_id)`, `residents(status)`, `residents(full_name)` (trigram GIN cho tìm kiếm `ilike`), `businesses(linked_household_id)`, `businesses(is_accommodation)`, `field_reports(status, created_at DESC)`, `neighborhood_funds(household_code, transaction_type)`, `audit_logs(created_at DESC)`.
    - Index `idx_residents_status_exp ON public.residents (status, temporary_exp_date)` (`2026111502:21`) tham chiếu cột `temporary_exp_date` chưa có trong `schema.sql`!
- **Kiểm tra `SECURITY DEFINER` Functions**:
  - `is_approved_staff`, `is_admin`, `get_public_kp3_stats`: Đều có `STABLE` và `SET search_path = public` (nên siết thành `SET search_path = pg_catalog, public` và `REVOKE ALL ... FROM PUBLIC`).
  - `get_public_kp3_stats()` (`2026111801:50-64`): Thực hiện 5 subquery `SELECT count(*)` tuần tự trên bảng 11.632+ dòng mỗi khi khách mở trang chủ — nên gộp thành 1 lần quét dùng `COUNT(*) FILTER (WHERE status = 'Thường trú')` để giảm tải I/O.

---

## 4. Tổng hợp Phát hiện & Cổng Phê duyệt (Execution Gate)

| Mã phát hiện | Mức độ | Tóm tắt | File / Dòng | Execution Gate |
| :--- | :---: | :--- | :--- | :---: |
| `DBSEC-01` | **P0** | Policy tiếng Việt cũ `FOR ALL USING (true)` trên `households`, `residents`, `neighborhood_funds` không bị DROP | `supabase/schema.sql:116-118` | **REQUIRES APPROVAL** |
| `DBSEC-02` | **P0** | 10/17 bảng thiếu DDL & RLS trong Git; `portal_settings` trộn public keys với plaintext secrets; `work_schedules` lọc ở client | `supabase/schema.sql`, `supabaseSync.ts:78-115`, `App.tsx:660-665` | **REQUIRES APPROVAL** |
| `DBSEC-09` | **P0** | 4 Storage Buckets (`cadastral-docs`, `task-attachments`...) đều `public = true`, thiếu `storage.objects` RLS & MIME restriction | `supabase/migrations/2026111701:7-15` | **REQUIRES APPROVAL** |
| `DBSEC-10` | **P1** | `GRANT EXECUTE` hàm `is_admin(uuid)` & `is_approved_staff(uuid)` cho `anon` tạo lỗ hổng dò UUID | `supabase/migrations/2026111801:30,48` | **REQUIRES APPROVAL** |
| `DBSEC-11` | **P1** | `REVOKE SELECT (reporter_phone)` vô hiệu do table-level `GRANT SELECT` cho `anon` | `supabase/migrations/2026111501:77`, `schema.sql:122` | **REQUIRES APPROVAL** |
| `DBSEC-31` | **P2** | Thiếu `CHECK (amount > 0)`, enum constraints, `updated_at` triggers và các index khóa ngoại/tìm kiếm | `supabase/schema.sql:26-100` | **REQUIRES APPROVAL** (DDL Prod) |
