# BÁO CÁO KIỂM TOÁN TOÀN VẸN DỮ LIỆU (DATA INTEGRITY REPORT)

- **Dự án**: Hệ thống Quản lý Thông minh Khu phố 3, Phường An Phú, TP. Hồ Chí Minh (`D:\khuphothongminh-v4`)
- **Nhánh Git**: `fix/v4-security-hardening` (HEAD `4eab887` + working tree hiện hành ngày 07/12/2026)
- **Kiểm toán viên**: `db-sec-auditor`
- **Ghi chú xác minh 4 lớp**: Dựa trên phân tích tĩnh toàn bộ tầng đồng bộ dữ liệu (`src/utils/supabaseSync.ts`, `src/App.tsx`, `src/utils/auditLogger.ts`, `api/*.ts`, `supabase/*.sql`) + chạy bộ test tự động (`vitest` 143/143 PASS, `run-tests.ts` 16/16 PASS). **Khoảng trống Lớp 4**: Không thể truy vấn kiểm tra bản ghi mồ côi/trùng lặp thực tế trên Production DB `wjdgaobhipkgzveidtra` vì Supabase MCP chỉ gắn với project khác (`icorkgeistricxhgszak`).

---

## 1. Tóm tắt Đánh giá Toàn vẹn Dữ liệu

Kiến trúc dữ liệu hiện tại của ứng dụng có dấu hiệu **"Hybrid Schema + Mega-JSONB KV Store"** phát triển nhanh mà chưa được chuẩn hóa quan hệ. Điều này dẫn tới **6 nhóm nguy cơ mất/lệch dữ liệu nghiêm trọng**:

1. **Bỏ qua hoàn toàn Khóa ngoại (Foreign Key Bypass)**: FK được khai báo trong SQL nhưng tầng ứng dụng không bao giờ ghi giá trị FK.
2. **Nuốt lỗi âm thầm (Silent Error Swallowing) & Cắt bỏ lô >500 bản ghi**: Gây lệch dữ liệu giữa UI/`localStorage` và PostgreSQL (Split-Brain).
3. **Thiếu giao dịch nguyên tử (Non-Transactional Diff Sync & Non-Atomic User Provisioning)**: Thao tác xóa/ghi chạy vòng lặp N+1 không có `BEGIN...COMMIT`.
4. **Điều kiện tranh chấp mất cập nhật (Lost-Update Race Condition) trên các Mega-JSONB trong `portal_settings`**: Nhiều cán bộ hoặc serverless instance đồng thời đọc-sửa-ghi đè toàn bộ mảng/object JSONB.
5. **Sai lệch Schema giữa Code, TypeScript Types, Bruno và SQL Migrations**.
6. **Sai lệch tính toán tổng hợp & Nguy cơ gán nhầm hồ sơ do đối khớp chỉ theo họ tên**.

---

## 2. Phân tích Chi tiết Các Lỗi Toàn vẹn Dữ liệu

### 2.1. `[DBSEC-19A]` [P1 — HIGH | AUTO-FIX SAFE] Nuốt lỗi ghi CSDL âm thầm & Bỏ qua đồng bộ khi thay đổi >500 bản ghi
- **Vị trí**: `src/utils/supabaseSync.ts:93-115, 257-280, 328-364, 445-484, 536-598, 614-633, 652-696, 865-967, 1063-1113, 1217-1317`.
- **Bằng chứng mã nguồn**:
  - Mọi hàm `syncTasksDiffToDb`, `syncSchedulesToDb`, `syncRemindersToDb`, `syncResidentsDiffToDb`, `syncHouseholdsDiffToDb`, `syncBusinessesDiffToDb`, `saveWelfareRecord`, `saveAssociationRecord` đều bọc khối `try { ... } catch {}` rỗng và **không kiểm tra `{ error }`** trả về từ PostgREST!
  - Tại `src/utils/supabaseSync.ts:932` (`syncResidentsDiffToDb`) và `src/utils/supabaseSync.ts:1082` (`syncHouseholdsDiffToDb`):
    ```ts
    if (changed.length === 0 || changed.length > 500) return;
    ```
    Nếu cán bộ nhập danh sách Excel hoặc đồng bộ hàng loạt >500 cư dân/hộ khẩu, hàm **âm thầm `return` mà không ghi bất kỳ dòng nào vào PostgreSQL** và cũng không báo lỗi cho người dùng!
- **Tác động**: Người dùng tưởng đã lưu thành công (do state React và `localStorage` đã cập nhật), nhưng khi tải lại trang hoặc đăng nhập máy khác thì toàn bộ dữ liệu biến mất.

### 2.2. `[DBSEC-19B]` [P1 — HIGH | AUTO-FIX SAFE] Bỏ qua hoàn toàn Khóa ngoại (Orphan Records Risk) & Xóa cơ sở kinh doanh theo `name`
- **Vị trí**:
  - `supabase/schema.sql:28` (`residents.household_id UUID REFERENCES households(id)`) vs `src/utils/supabaseSync.ts:831-857` (`buildResidentDbRow`).
  - `supabase/migrations/2026111502:16` (`businesses.linked_household_id UUID REFERENCES households(id)`) vs `src/utils/supabaseSync.ts:1260-1285`.
  - `src/utils/supabaseSync.ts:1239`: `await supabase.from("businesses").delete().eq("name", old.name);`
- **Phân tích**:
  1. `buildResidentDbRow` chỉ ghi `household_code` (chuỗi văn bản không có FK constraint) mà **không bao giờ gán `household_id`**. Tương tự, `syncBusinessesDiffToDb` không bao giờ gán `linked_household_id`. Do đó, ràng buộc toàn vẹn tham chiếu của PostgreSQL bị vô hiệu hóa hoàn toàn; đổi mã hộ `households.code` sẽ lập tức tạo ra hàng loạt bản ghi cư dân mồ côi liên kết!
  2. Khi xóa một `Business` không có UUID và không có `internalCode`, dòng `1239` thực hiện `DELETE FROM businesses WHERE name = old.name` — có thể **xóa nhầm toàn bộ các cơ sở khác có cùng tên** (ví dụ: `"Tạp hóa Cô Tư"`, `"Quán Cà phê"`).
  3. Tại `supabaseSync.ts:1093`, nếu không tìm thấy chủ hộ trong mảng `members`, code điền chuỗi giả `owner_cccd: "Chưa cập nhật"` vào cột `owner_cccd VARCHAR(20) NOT NULL`, gây nhiễu dữ liệu định danh gốc.

### 2.3. `[DBSEC-19C]` [P1 — HIGH | AUTO-FIX SAFE] Ghi đè cột `households.notes` thay vì dùng cột JSONB `cadastral_meta` / `timemark_meta`
- **Vị trí**: `src/utils/supabaseSync.ts:1098-1100` đối chiếu `supabase/migrations/2026111502:8-10`.
- **Bằng chứng**: Migration `2026111502` đã thêm hai cột chuyên dụng `cadastral_meta jsonb` và `timemark_meta jsonb` vào bảng `households`. Tuy nhiên, `syncHouseholdsDiffToDb` (`supabaseSync.ts:1098-1100`) **không ghi vào 2 cột này**, mà nhồi toàn bộ JSON vào cột `notes` với tiền tố `"__kp3_meta__:{...}"`!
- **Tác động**: Mọi ghi chú tự do của cán bộ lưu trong `households.notes` bị ghi đè mất trắng; đồng thời 2 cột `cadastral_meta`/`timemark_meta` luôn rỗng `{}` trên CSDL khiến truy vấn JSONB/index địa chính mất tác dụng.

### 2.4. `[DBSEC-19D]` [P1 — HIGH | AUTO-FIX SAFE] Điều kiện tranh chấp mất cập nhật (Lost-Update Race Condition) & Phình to Mega-JSONB trong `portal_settings`
- **Vị trí**:
  - `src/utils/supabaseSync.ts:876-883, 958-964` (`resident_extended_meta` — gộp metadata mở rộng của **11.632+ cư dân** vào 1 hàng JSONB duy nhất!)
  - `src/utils/supabaseSync.ts:1299-1314` (`business_extended_meta` + `__deleted_ids__`)
  - `src/utils/auditLogger.ts:136-146` (`audit_logs_v1` fallback)
  - `api/keepalive.ts:604-619, 794-808` (`notification_dispatch_logs_v1`)
  - `api/notifications.ts:1049-1137, 1365-1412, 1646-1669` (`zalo_oa_followers_v1`, `zalo_oa_chat_inbox_index_v1`, `kp3_hostel_qr_checkins_v1`)
  - `api/staff-admin.ts:623-625, 949-951, 1142-1193` (`staff_resident_links_v1`, `cadre_zalo_mapping_v1`)
- **Cơ chế lỗi**: Toàn bộ các luồng trên thực hiện mô hình **Read-Modify-Write** (Đọc toàn bộ JSON -> sửa trong RAM -> `UPSERT` ghi đè toàn bộ cột `value`) mà không có khóa lạc quan (`version`/`updated_at` check) hay atomic PostgreSQL `jsonb_set` / bảng chuẩn hóa riêng.
- **Tác động**:
  1. Hai cán bộ (hoặc 2 webhook/cron chạy song song) cùng cập nhật sẽ ghi đè mất dữ liệu của nhau (bao gồm mất trạng thái `dedupeKey`, dẫn tới **gửi trùng tin nhắn Zalo OA/ZBS tốn phí**!).
  2. Key `resident_extended_meta` khi chứa thông tin mở rộng của hàng nghìn cư dân (hộ chiếu, visa, BHYT, liên hệ khẩn cấp) sẽ phình lên hàng MB; mỗi lần sửa 1 cư dân phải tải và ghi lại toàn bộ blob, dễ vượt giới hạn payload/timeout.
  3. Tại `api/notifications.ts:1668`, `kp3_hostel_qr_checkins_v1` bị cắt cứng `.slice(0, 300)` — nếu có >300 lượt khai báo (hoặc bị spam từ công khai — `DBSEC-27`), các hồ sơ khai báo lưu trú thật của cư dân sẽ bị **đẩy ra khỏi mảng và mất vĩnh viễn**!

### 2.5. `[DBSEC-19E]` [P1 — HIGH | REQUIRES APPROVAL] Sai lệch Schema Cột (Schema Drift) giữa Code, TypeScript Types và SQL
| Bảng | Cột mã nguồn đang đọc/ghi (`supabaseSync.ts`, `notifications.ts`, `StaffTab.tsx`) | Có trong `schema.sql` / `migrations`? | Có trong `src/types/database.ts`? |
| :--- | :--- | :---: | :---: |
| `residents` | `permanent_address`, `current_address`, `father_name`, `mother_name`, `temporary_reg_date`, `temporary_exp_date`, `management_status` (`supabaseSync.ts:845-851`, `notifications.ts:1755`) | **KHÔNG** (trừ `temporary_exp_date` được tạo index ở `2026111502:21` dù chưa có `ADD COLUMN`) | **KHÔNG** |
| `businesses` | `is_accommodation`, `room_count`, `guest_count`, `pccc_passed`, `scale`, `has_cam_ket_an_ninh` (`supabaseSync.ts:1275-1279`) | **KHÔNG** | Có (`database.ts:194-199`) |
| `user_profiles` | `resident_id`, `resident_cccd`, `association_id`, `zalo_user_id` (`2026111801:75-78`) | Chỉ có `ALTER TABLE` (thiếu `CREATE TABLE`) | **KHÔNG** (`database.ts:12-26` bị lỗi thời) |
| `audit_logs` | `metadata` (`2026111801:149`) | Có trong `2026111801` (nhưng `2026111701` không có) | **KHÔNG** |
| `bruno/*.bru` | `residents.name`, `date_of_birth`, `residency_type`, `businesses.owner` | **KHÔNG** (sai tên cột thực tế!) | **KHÔNG** |

### 2.6. `[DBSEC-15B]` [P1 — HIGH | AUTO-FIX SAFE] Đăng ký tài khoản Cán bộ không nguyên tử & Đối khớp hồ sơ chỉ bằng Họ tên
- **Vị trí**: `api/staff-admin.ts:538-605` và `supabase/migrations/2026111801:83-90`.
- **Chi tiết**:
  1. Tại `api/staff-admin.ts:538-605`: Tạo user trong `auth.users` trước (`POST /auth/v1/admin/users`), sau đó mới upsert `public.user_profiles`. Nếu bước 2 lỗi (`line 599`), code trả 500 mà **không xóa rollback user vừa tạo ở `auth.users`** -> tạo ra tài khoản Auth mồ côi (sau này `GET /api/staff-admin` phải vá bằng `syncOrphanAuthUsers` — vốn chỉ phân trang 100 user đầu tiên `per_page=100` tại `line 653`!).
  2. Tại `2026111801:83-90` và `api/staff-admin.ts:205-226`: Đối khớp tài khoản cán bộ sang bảng `residents` chỉ bằng so khớp chuỗi `full_name` (không kiểm tra ngày sinh/CCCD). Trong tập 11.632+ nhân khẩu Việt Nam, tỷ lệ trùng họ tên rất cao -> dễ gán nhầm `resident_id` và `resident_cccd` của người dân khác cho tài khoản cán bộ!

### 2.7. `[DBSEC-13B]` [P1 — HIGH | AUTO-FIX SAFE] Logic đánh dấu giả `zalo-15d-scheduled` & Sai lệch độ chính xác thống kê
- **Vị trí**: `api/keepalive.ts:1043-1072` và `src/App.tsx:1003-1031`, `src/utils/kp3Utils.ts:159-165`.
- **Chi tiết**:
  1. Tại `api/keepalive.ts:1043-1071`: Tác vụ cron tự động kiểm tra `cfgVal.lastAutoRemindDate !== todayIso` rồi **chỉ ghi đè `lastAutoRemindDate = todayIso` mà KHÔNG gọi hàm quét/gửi tin nhắn nhắc gia hạn tạm trú 15 ngày**! Điều này làm báo cáo trạng thái hiển thị `+zalo-15d-scheduled` dù thực tế chưa gửi bất kỳ tin nhắn nào.
  2. Tại `src/App.tsx:730,776`: Phân trang tải bảng `households` và `residents` chặn trần cứng tại `25.000` bản ghi; đồng thời `App.tsx:1004-1010` trộn lẫn dữ liệu mẫu `initialBusinesses` vào danh sách thật `dbBusinesses` (trừ khi nằm trong `__deleted_ids__`), gây sai lệch số lượng `businesses_count` khi gọi `savePublicKp3StatsToDb` (`App.tsx:1025-1031`) so với hàm SQL `get_public_kp3_stats()` (`SELECT count(*) FROM public.businesses`).
  3. Tại `src/App.tsx:867-890`: Khi ghép nhân khẩu vào sổ hộ khẩu, việc gán `memberCount: membersList.length` chỉ diễn ra trong bộ nhớ trình duyệt, không đồng bộ ngược nguyên tử vào cột `households.member_count` trên CSDL (dễ lệch tổng nhân khẩu theo hộ).

---

## 3. Kế hoạch Khắc phục Ưu tiên

1. **[AUTO-FIX SAFE]** Loại bỏ các khối `catch {}` nuốt lỗi trong `supabaseSync.ts`, trả về `{ ok, error }` rõ ràng, hiển thị thông báo lỗi cho người dùng và bỏ giới hạn cắt ngầm `changed.length > 500` (chia batch chunk 200 bản ghi/lần).
2. **[AUTO-FIX SAFE]** Sửa `syncHouseholdsDiffToDb` để ghi `cadastral_meta` và `timemark_meta` đúng vào 2 cột JSONB chuyên dụng thay vì ghi đè `notes`; loại bỏ nhánh xóa theo `name` tại `supabaseSync.ts:1239`; luôn ánh xạ `household_id` & `linked_household_id`.
3. **[AUTO-FIX SAFE]** Bổ sung bù trừ rollback xóa `auth.users` khi `user_profiles` upsert thất bại ở `api/staff-admin.ts`; sửa `api/keepalive.ts:1043-1072` để thực sự gọi logic gửi nhắc hạn 15 ngày (hoặc không ghi giả `lastAutoRemindDate`).
4. **[REQUIRES APPROVAL]** Chuẩn hóa tách các kho Mega-JSONB (`resident_extended_meta`, `kp3_hostel_qr_checkins_v1`, `notification_dispatch_logs_v1`, `zalo_oa_chat_*`) thành các bảng quan hệ riêng (tận dụng `zalo_notification_logs` đã có) kèm khóa ngoại, ràng buộc `CHECK` và cập nhật `src/types/database.ts`.
