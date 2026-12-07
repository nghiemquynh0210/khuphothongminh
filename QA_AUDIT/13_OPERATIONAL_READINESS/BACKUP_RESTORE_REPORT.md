# BÁO CÁO KIỂM TOÁN SAO LƯU & KHÔI PHỤC DỮ LIỆU (BACKUP & DISASTER RECOVERY REPORT)

- **Dự án:** Hệ thống Quản lý Thông minh & Cổng Cư dân số Khu phố 3, Phường An Phú (`khuphothongminh-v4`)
- **Cơ sở dữ liệu Production thực tế của dự án:** Supabase PostgreSQL — Project ID `wjdgaobhipkgzveidtra` (`https://wjdgaobhipkgzveidtra.supabase.co`)
- **Quy mô dữ liệu cần bảo vệ:** ~11.229–11.632 nhân khẩu (CCCD, cư trú, tạm trú), 488 hộ gia đình, 118 cơ sở kinh doanh/nhà trọ, hồ sơ Chi bộ & 23 Chi hội đoàn thể, Quỹ Khu phố, Phản ánh 1022, Lịch họp/Nhiệm vụ, Phân hệ mật ANTT (NĐ 13/2023), cấu hình/token Zalo OA, và các tệp đính kèm trong Supabase Storage.
- **Ngày kiểm toán:** 07/12/2026 (UTC+7)
- **Kết luận Sao lưu & Khôi phục:** 🔴 **KHÔNG ĐẠT — RỦI RO MẤT DỮ LIỆU NGHIÊM TRỌNG (P0 — `DEVOPS-P0-05`)**

---

## 1. Minh bạch Phạm vi Kiểm toán & Khoảng trống Quyền Truy cập (Honest Verification Gap)

> [!IMPORTANT]
> **TRUNG THỰC VỀ QUYỀN TRUY CẬP SUPABASE DASHBOARD / MCP:**
> - Trong môi trường kiểm toán hiện tại, token Supabase MCP chỉ được cấp quyền cho một dự án **KHÁC HOÀN TOÀN** là `icorkgeistricxhgszak` (*"Trợ lý Bí thư"* — `Trolybithu2026`, Postgres 17, vùng `ap-southeast-2`), **KHÔNG PHẢI** cơ sở dữ liệu Production `wjdgaobhipkgzveidtra` của `khuphothongminh-v4`.
> - Do đó, kiểm toán viên **KHÔNG thể truy vấn trực tiếp** Supabase Management API / Dashboard của `wjdgaobhipkgzveidtra` để xác minh trực tiếp gói cước thanh toán hiện hành (Free hay đã nâng cấp Pro), danh sách bản snapshot đang lưu trên server Supabase, hay trạng thái bật/tắt WAL archiving/PITR.
> - Tuyệt đối **KHÔNG** sử dụng dữ liệu của dự án `Trolybithu2026` để thay thế, và tuyệt đối **KHÔNG** thực hiện thao tác khôi phục (restore) đè lên Production.
> - Toàn bộ nhận định dưới đây dựa trên bằng chứng xác thực từ kho mã nguồn, tài liệu nội bộ (`AGENTS.md`, `PlanArchitecture.tsx`), `.github/workflows/`, `supabase/`, và phản hồi read-only của `/api/keepalive`.

---

## 2. Đánh giá 5 Tiêu chí Cốt lõi về Sao lưu & Khôi phục

| STT | Tiêu chí kiểm toán | Kết quả | Bằng chứng thực tế |
|---|---|:-:|---|
| 1 | **Bản sao lưu có thực sự được tạo tự động không?** | 🔴 **KHÔNG XÁC MINH ĐƯỢC / NGUY CƠ = KHÔNG** | `AGENTS.md:209` ghi rõ hệ thống vận hành trên **Supabase Free Tier** (phải xây cơ chế Keep-Alive 3 lớp để chống tự động tạm dừng sau 7 ngày không hoạt động). Theo chính sách chính thức của Supabase, gói **Free Plan KHÔNG có Daily Automated Backups và KHÔNG có PITR**. Đồng thời, trong toàn bộ kho mã nguồn (`.github/workflows/`, `scripts/`, `supabase/`) **không có bất kỳ job `pg_dump` hay script backup tự động nào**. |
| 2 | **Bản sao lưu có thể truy xuất (Retrievable) không?** | 🔴 **KHÔNG CÓ BẰNG CHỨNG** | Không tìm thấy cấu hình kho lưu trữ dự phòng ngoài (AWS S3, Cloudflare R2, Google Cloud Storage, Google Drive được mã hóa) hay tài liệu vị trí lưu bản backup. |
| 3 | **Tính toàn vẹn bản sao lưu đã được kiểm tra (Integrity-tested) chưa?** | 🔴 **CHƯA** | Không có checksum (`SHA-256`), không có log xác minh `pg_restore --list`, không có kiểm tra bảng/số dòng sau khi dump. |
| 4 | **Mục tiêu RPO / RTO có được định nghĩa không?** | 🔴 **KHÔNG** | Không có tài liệu nào trong kho mã nguồn định nghĩa RPO (Recovery Point Objective — lượng dữ liệu tối đa chấp nhận mất) và RTO (Recovery Time Objective — thời gian tối đa được phép gián đoạn). |
| 5 | **Có bằng chứng diễn tập khôi phục (Restore Drill) không?** | 🔴 **KHÔNG (0 LẦN)** | Không có biên bản, log hay báo cáo nào ghi nhận đã từng thử khôi phục CSDL hoặc Storage sang môi trường Staging độc lập. |

---

## 3. Phát hiện Sai lệch Nghiêm trọng: Giao diện Hệ thống Khẳng định Sai về Sao lưu

> [!CAUTION]
> **MÂU THUẪN TRỰC TIẾP GIỮA UI VÀ THỰC TẾ VẬN HÀNH (`DEVOPS-P0-05`):**
> Tệp `src/components/PlanArchitecture.tsx:2088-2108` hiển thị công khai trong tab **"Chiến lược Sao lưu & Khôi phục thiên tai"** các cam kết sau cho lãnh đạo và cán bộ Khu phố 3:
> 1. *"Sao lưu hằng ngày (Daily): Hệ thống tự động Snapshot toàn bộ Database Postgres + PostGIS vào lúc 02:00 sáng mỗi ngày, lưu giữ 30 phiên bản gần nhất."*
> 2. *"Sao lưu hằng tuần (Weekly): Nén toàn bộ file đính kèm, hình ảnh hiện trường cư dân gửi và kết xuất lưu trữ lạnh (Cold Storage) ngoại tuyến an toàn."*
> 3. *"Lưu trữ tối thiểu 5 năm đối với hồ sơ hành chính, lịch sinh hoạt Đảng bộ và báo cáo tổng hợp khu phố."*
>
> **Thực tế kiểm toán:**
> - **Không có** job snapshot 02:00 sáng lưu 30 phiên bản (ngay cả Supabase Pro tiêu chuẩn cũng chỉ giữ 7 ngày Daily Backup; muốn giữ 30 ngày cần nâng cấp gói Team/Enterprise hoặc PITR add-on!).
> - **Không có** pipeline nén tệp Supabase Storage hay kết xuất Cold Storage ngoại tuyến hàng tuần.
> - **Không có** cơ chế lưu trữ bất biến (WORM/Archive) 5 năm.
> - Hệ quả: Lãnh đạo Khu phố 3 có thể **tin tưởng nhầm rằng dữ liệu 11.229+ nhân khẩu đã được bảo vệ an toàn 30 ngày & 5 năm**, trong khi thực tế một thao tác xóa nhầm, lỗi migration, hoặc sự cố bị tấn công bằng `SUPABASE_SERVICE_ROLE_KEY` từng rò rỉ (`8562f55`) có thể gây **mất trắng vĩnh viễn toàn bộ cơ sở dữ liệu**!

---

## 4. Đối chiếu Khả năng Sao lưu Theo Gói Supabase & Dữ liệu Cần Bảo vệ

### 4.1. So sánh Năng lực Sao lưu Supabase

| Năng lực | Supabase **Free** (Hiện ghi trong `AGENTS.md:209`) | Supabase **Pro** ($25/tháng) | Supabase **Pro + PITR Add-on** |
|---|---|---|---|
| Tự dừng sau 7 ngày (Auto-pause) | ⚠️ Có (rủi ro gián đoạn) | ✅ Không tự dừng | ✅ Không tự dừng |
| Daily Automated Backup | ❌ **Không có (0 ngày)** | ✅ Có (lưu 7 ngày) | ✅ Có |
| Point-in-Time Recovery (PITR) | ❌ Không có | ❌ Cần mua thêm add-on | ✅ Khôi phục đến từng giây (7–28 ngày) |
| Sao lưu Supabase Storage Objects (ảnh/file đính kèm) | ❌ Không tự động | ❌ **Supabase Backup KHÔNG sao lưu Storage buckets!** | ❌ **Vẫn cần backup Storage riêng!** |
| RPO khả thi (khi chưa có script ngoài) | **∞ (Mất toàn bộ!)** | ~24 giờ | ~2 phút |

*Lưu ý đặc biệt quan trọng:* Ngay cả khi nâng cấp lên Supabase Pro/PITR, cơ chế backup tích hợp của Supabase **CHỈ sao lưu PostgreSQL Database** (và metadata `storage.objects`), **KHÔNG sao lưu nội dung file vật lý** trong các Storage Buckets (ảnh phản ánh 1022, chân dung 4x6, công văn scan, tệp đính kèm lịch họp/nhiệm vụ)!

### 4.2. Các Tài sản Dữ liệu Phải Đưa vào Phạm vi Backup (Scope)

1. **PostgreSQL Schema + Data + Roles + RLS + Functions (`wjdgaobhipkgzveidtra`):** Toàn bộ schema `public` (`residents`, `households`, `businesses`, `field_reports`, `neighborhood_funds`, `work_schedules`, `tasks`, `associations_records`, `recurring_reminders`, `user_profiles`, `portal_settings`, phân hệ ANTT) và schema `auth` (`auth.users`, `auth.identities`).
2. **Supabase Storage Buckets:** Ảnh hiện trường, giấy phép kinh doanh OCR, công văn đính kèm, ảnh đại diện cán bộ/đảng viên.
3. **Cấu hình Hạ tầng & Khóa Ký Ứng dụng:**
   - **Android Release Upload Keystore (`.jks`)** — hiện đang bị tạo mới ngẫu nhiên trong CI (`DEVOPS-P0-03`); bắt buộc phải lưu bản gốc trong Password Manager / Vault ngoại tuyến an toàn (mất keystore = mất vĩnh viễn khả năng cập nhật app trên Google Play).
   - Danh mục biến môi trường Production (`Vercel env`) được sao lưu mã hóa (password manager nội bộ).

---

## 5. Kiến nghị Kế hoạch Khắc phục & Mục tiêu RPO/RTO Đề xuất (REQUIRES APPROVAL)

### 5.1. Đề xuất Ngưỡng RPO / RTO Chuẩn cho Quy mô Khu phố 3

- **RPO mục tiêu:** `≤ 24 giờ` (bắt buộc tối thiểu qua Daily Backup mã hóa ngoài Supabase + Supabase Pro) hoặc `≤ 15 phút` (nếu bật PITR).
- **RTO mục tiêu:** `≤ 2 giờ` cho sự cố sập Database/Web; `≤ 15 phút` cho rollback ứng dụng Web trên Vercel.

### 5.2. Kiến trúc Sao lưu 3-2-1 Khuyến nghị

1. **Lớp 1 — Nâng cấp Supabase Pro cho `wjdgaobhipkgzveidtra` [REQUIRES APPROVAL]:**
   - Loại bỏ rủi ro 7-day auto-pause, kích hoạt Daily Automated Backups 7 ngày (và cân nhắc bật PITR nếu có ngân sách vận hành).
   - Xác minh trực tiếp trên Supabase Dashboard: *Project Settings → Database → Backups* và chụp ảnh lưu hồ sơ kiểm toán.
2. **Lớp 2 — Backup Ngoại tuyến Mã hóa Tự động (Off-site Encrypted Logical Backup) [REQUIRES APPROVAL]:**
   - Thiết lập GitHub Actions cron chạy lúc `02:00 ICT` hàng ngày (hoặc máy chủ backup nội bộ của Phường/Khu phố):
     - Chạy `pg_dump --format=custom --no-owner` qua kết nối read-only/backup tới DB Production.
     - Mã hóa bản dump bằng **`age` hoặc `gpg` (AES-256)** trước khi tải lên kho lưu trữ riêng biệt (Cloudflare R2 / Google Cloud Storage / S3 bucket có bật Object Versioning & retention 30 ngày + lưu trữ năm cho hồ sơ hành chính).
     - Xuất mã băm `SHA-256` và chạy `pg_restore --list` để kiểm tra tính toàn vẹn ngay sau khi tạo bản backup.
   - Thiết lập job đồng bộ hàng tuần (`rclone` / Supabase Storage API) sao lưu toàn bộ Storage Buckets sang kho lưu trữ lạnh có mã hóa.
3. **Lớp 3 — Diễn tập Khôi phục Định kỳ (Quarterly Non-Prod Restore Drill) [REQUIRES APPROVAL]:**
   - **Mỗi quý 1 lần:** Tải bản backup gần nhất, giải mã, khôi phục vào **một CSDL Supabase Staging/Docker PostgreSQL CÔ LẬP** (TUYỆT ĐỐI KHÔNG khôi phục đè lên Production!).
   - Đối soát tự động số lượng bản ghi các bảng cốt lõi (`residents`, `households`, `businesses`, `user_profiles`, `field_reports`, `work_schedules`), xác minh RLS & hàm RPC hoạt động đúng, ghi nhận thời gian khôi phục thực tế (Actual RTO) vào biên bản kiểm toán.
4. **Cập nhật Trung thực Giao diện (`src/components/PlanArchitecture.tsx:2088-2108`) [AUTO-FIX SAFE]:**
   - Điều chỉnh nội dung tab *Bảo mật & Sao lưu* phản ánh đúng thực tế hiện hành (hoặc gắn nhãn rõ ràng *"Kiến trúc mục tiêu / Lộ trình nâng cấp"* cho các tính năng chưa triển khai như PITR/Cold Storage 5 năm/MFA).
