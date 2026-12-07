# BÁO CÁO KIỂM TOÁN MIGRATION CƠ SỞ DỮ LIỆU (DATABASE MIGRATION AUDIT)

- **Dự án**: `D:\khuphothongminh-v4` (`nghiemquynh0210/khuphothongminh.git`)
- **Thư mục kiểm toán**: `supabase/schema.sql` và `supabase/migrations/` (7 tệp)
- **Kiểm toán viên**: `db-sec-auditor`
- **Xác minh 4 lớp**: Lớp 1 Static SQL Audit (100% 8 tệp SQL); Lớp 4 Live `supabase_migrations.schema_migrations` trên `wjdgaobhipkgzveidtra` **BỊ CHẶN (Verification Gap)** do Supabase MCP chỉ kết nối tới dự án khác (`icorkgeistricxhgszak`).

---

## 1. Kiểm kê Toàn bộ Tệp SQL & Đánh giá Thứ tự / Tính Idempotent / An toàn Rollback

| Thứ tự | Tệp SQL | Định dạng Version | Bọc `BEGIN/COMMIT`? | Idempotent? | Có Rollback (`DOWN`)? | Lỗi nghiêm trọng phát hiện |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| 0 | `supabase/schema.sql` (122 dòng) | Baseline | Không | Bán phần (`IF NOT EXISTS`, nhưng `CREATE POLICY` **không idempotent**) | Không | Tạo 3 policy tiếng Việt `FOR ALL USING (true)` (`L116-118`) không bao giờ bị migration sau xóa; `GRANT SELECT ON ALL TABLES TO anon` (`L122`). Chỉ có 5/17 bảng! |
| 1 | `2026111501_harden_rls_and_public_stats.sql` (79 dòng) | 10 chữ số (`YYYYMMDDNN`) | Có | Có | Không | Tham chiếu `public.user_profiles` & `public.tasks` chưa từng được `CREATE TABLE` trong Git -> **sẽ FAIL ngay khi chạy trên DB sạch**. `REVOKE SELECT (reporter_phone)` (`L77`) vô hiệu trong PostgreSQL. |
| 2 | `2026111502_cadastral_timemark_and_indexes.sql` (23 dòng) | 10 chữ số | Có | Có | Không | `L21` tạo index trên `residents(status, temporary_exp_date)` nhưng cột `temporary_exp_date` **chưa từng được tạo** trong `schema.sql` hay migration nào -> **FAIL `42703 column does not exist`** trên DB sạch! |
| 3 | `2026111601_fix_user_profiles_rls_recursion.sql` (48 dòng) | 10 chữ số | Có | Có | Không | Khắc phục tốt lỗi đệ quy RLS `42P17` bằng `is_admin(uid) SECURITY DEFINER`; nhưng lại `DROP` mọi policy `u/d/*` trên `user_profiles` rồi chỉ tạo lại `UPDATE` (không tạo `INSERT`/`DELETE`). |
| 4 | `2026111701_storage_audit_and_pccc_hardening.sql` (47 dòng) | 10 chữ số | **KHÔNG** | Có | Không | **Thiếu transaction `BEGIN/COMMIT`**. Ép cả 4 Storage Buckets sang `public = true` (`L7-15`), không có `storage.objects` policy. Lặp lại y nguyên lệnh `ALTER TABLE businesses` từ `2026111502:13-16`. Bảng `audit_logs` thiếu cột `metadata` (được bổ sung ở `2026111801`). |
| 5 | `2026111801_drop_legacy_permissive_rls_and_add_owner_name.sql` (247 dòng) | 10 chữ số | Có | Có | Không | **P0/P1**: Cấp `GRANT EXECUTE` cho `anon` trên `is_approved_staff(uuid)` và `is_admin(uuid)` (`L30,48`); `DROP POLICY` trên 7 bảng nhưng **không tạo lại policy mới**; bỏ sót 3 policy tiếng Việt `FOR ALL USING (true)` ở `schema.sql`; `UPDATE user_profiles FROM residents` khớp theo `full_name` gây rủi ro gán nhầm người trùng tên (`L83-90`). |
| 6 | `2026111802_final_kp3_rls_audit_and_zalo.sql` (201 dòng) | 10 chữ số | Có | Có | Không | **TRÙNG LẶP ~98%** với `2026111801` (lặp lại nguyên văn 6 mục: 3 hàm RPC, `residents`, `user_profiles`, `DROP/CREATE POLICY`, `audit_logs`, `zalo_notification_logs`, `NOTIFY pgrst`). Cho thấy quy trình chạy tay trên Supabase SQL Editor bị lặp file thay vì quản trị bằng Supabase CLI. |
| 7 | `20261120_enable_auto_zalo_cron.sql` (27 dòng) | **8 chữ số** (`YYYYMMDD` — lệch chuẩn!) | **KHÔNG** | Có (`unschedule` trước) | Không | **Lệch định dạng tên version** (8 chữ số vs 10 chữ số vs chuẩn 14 chữ số `YYYYMMDDHHMMSS` của Supabase CLI -> sai thứ tự sắp xếp số học!). Hardcode URL `https://bdhkp3.vercel.app/api/keepalive?check_meetings=1` **không gửi `Authorization`/`x-kp3-cron-secret`** (`L19-20`). |

---

## 2. Phân tích Rủi ro Vận hành & Khả năng Tái tạo (Reproducibility & DR Test)

### 2.1. `[DBSEC-20]` [P1 — HIGH | REQUIRES APPROVAL] Chuỗi Migration KHÔNG THỂ chạy trên môi trường sạch (Broken Bootstrap / DR Failure)
Nếu thực hiện dựng môi trường Staging mới hoặc Khôi phục Thảm họa (Disaster Recovery) bằng `supabase db reset` hoặc chạy tuần tự `schema.sql` -> `migrations/*`:
1. **Lỗi 1 (`2026111501:62,69`)**: `ERROR: relation "public.user_profiles" does not exist` và `relation "public.tasks" does not exist`.
2. **Lỗi 2 (`2026111502:21`)**: `ERROR: column "temporary_exp_date" does not exist` trên `public.residents`.
3. **Lỗi 3 (`2026111801:103-110`)**: `ERROR: relation "public.community_news" / "community_events" / "administrative_forms" does not exist`.
4. **Lỗi 4 (`20261120:5-6`)**: Bật `pg_cron` và `pg_net` có thể thất bại trên môi trường local/staging không cấp siêu quyền, và lệnh `SELECT cron.schedule(...)` gọi trực tiếp về Production URL `https://bdhkp3.vercel.app` (nếu chạy trên Staging sẽ gây bắn request nhầm sang Production!).
5. **Lỗi 5 (Mất 10 bảng lõi)**: Toàn bộ các bảng `user_profiles`, `portal_settings`, `tasks`, `work_schedules`, `recurring_reminders`, `community_news`, `community_events`, `administrative_forms`, `welfare_records`, `associations_records` sẽ hoàn toàn biến mất sau khi dựng lại từ Git!

### 2.2. Nguy cơ Rollback & Mất dữ liệu
- **Không có kịch bản Rollback (0/7 tệp)**: Không có migration đảo ngược hay ghi chú hướng dẫn hoàn tác.
- **Thao tác dữ liệu không thể hoàn tác (`2026111801:83-90` & `2026111802:77-84`)**: Câu lệnh `UPDATE public.user_profiles` gán cứng `association_id = COALESCE(up.association_id, 'ASC_DANG')` cho **mọi cán bộ** có tên trùng với bảng `residents` — ngay cả cán bộ thuộc Ban CTMT, Hội Phụ nữ hay Đoàn Thanh niên cũng bị gán nhầm vào Chi bộ Đảng (`ASC_DANG`)!
- **Bảng `zalo_notification_logs` bị bỏ hoang (`2026111801:198`)**: Tạo bảng có index `idx_zalo_notification_logs_dedupe` nhưng không có bất kỳ file `.ts` nào đọc/ghi vào bảng này.

---

## 3. Khuyến nghị Chuẩn hóa Quy trình Migration (Requires User Approval)

1. **Chụp Schema chuẩn từ Production `wjdgaobhipkgzveidtra`**: Chạy `supabase db dump --schema public --file supabase/migrations/00000000000000_baseline_snapshot.sql` (chỉ cấu trúc DDL, không dump dữ liệu PII) để hợp nhất toàn bộ 17 bảng, cột thiếu (`temporary_exp_date`, `is_accommodation`...) và các ràng buộc thực tế vào Git.
2. **Dọn dẹp migration trùng lặp & chuẩn hóa đặt tên 14 chữ số (`YYYYMMDDHHMMSS_*.sql`)**: Hợp nhất `2026111801` + `2026111802` trên nhánh quản trị migration sạch; bổ sung `BEGIN; ... COMMIT;` cho mọi file (trừ phần extension/concurrently nếu cần).
3. **Loại bỏ URL Production & bí mật khỏi `20261120_enable_auto_zalo_cron.sql`**: Đọc URL đích và `CRON_SECRET` từ `vault.decrypted_secrets` (Supabase Vault) thay vì hardcode `https://bdhkp3.vercel.app` không xác thực.
4. **Thêm CI Migration Smoke Test**: Chạy kiểm thử áp dụng toàn bộ `supabase/migrations/` trên một container PostgreSQL sạch trong GitHub Actions trước khi merge PR.
