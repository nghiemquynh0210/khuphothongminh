# BÁO CÁO KIỂM TOÁN SẢN PHẨM CHUYÊN SÂU & KẾ HOẠCH NÂNG CẤP PRO (v4.2)

- **Dự án:** Hệ thống Quản lý Thông minh & Cổng Dịch vụ Cư dân số Khu phố 3, Phường An Phú, TP. Hồ Chí Minh
- **Kho mã nguồn & Nhánh kiểm toán:** `D:\khuphothongminh-v4` | Nhánh `feat/pro-qa-upgrade-v4.2` (tách từ `main @ 24ba972`)
- **Phiên bản hiện tại:** `v4.1.0` (Android `versionCode 12`, Capacitor 8 Android/iOS + Self-hosted Capgo OTA + Vercel Serverless + Supabase Cloud + Zalo Mini App)
- **Phạm vi kiểm toán:** Toàn bộ `src/`, `api/`, `android/`, `ios/`, `zalo-mini-app/`, `supabase/`, `public/`, `.github/workflows/`, cấu hình lint/build và đối chiếu Sổ lỗi QA v2 (`qa/audit-v2:QA_AUDIT/15_BUG_TRACKING/BUG_REGISTER.md`).
- **Vai trò thực hiện:** `pro-auditor` (Principal QA Lead, Chuyên gia Nghiệp vụ Quản lý Khu phố TP.HCM, Product Strategist & Scalability Architect)
- **Nguyên tắc kiểm toán Wave 1:** Tuyệt đối **READ-ONLY** trên mã nguồn; trung thực tuyệt đối (không tô hồng tính năng chưa tồn tại); không đưa bí mật hệ thống hoặc dữ liệu định danh cá nhân (PII) cư dân thật vào tài liệu.

---

## TÓM TẮT ĐIỀU HÀNH (EXECUTIVE SUMMARY)

Sau các đợt gia cố bảo mật và hiệu năng v4.0.2–v4.1.0 (`329d700`, `0c02e39`, `1b5c6ba`, `5abf26b`, `24ba972`), hệ thống đã đạt nền tảng khá vững về TypeScript (`npx tsc --noEmit` đạt **0 lỗi**), tách chunk ban đầu tốt, có 2-tier Auto-Updater (Capgo OTA + Play/AppStore/DirectAPK) và khung chức năng phủ rộng hầu hết phân hệ khu phố.

Tuy nhiên, kiểm toán thực chiến ở góc độ **vận hành thật tại Khu phố TP.HCM** và **khả năng mở rộng đa khu phố / cấp Phường – Quận** phát hiện **12 nhóm lỗi tồn đọng / hồi quy mới phát sinh**, **6 khoảng trống nghiệp vụ thực địa trọng yếu** và **5 nút thắt kiến trúc quy mô lớn**:

| Hạng mục kiểm toán | Con số thực đo trên mã nguồn (`24ba972`) | Mức độ ưu tiên |
|---|---|---|
| TypeScript (`npx tsc --noEmit`) | **0 lỗi** (PASS) | Đạt chuẩn |
| ESLint toàn repo (`npm run lint:eslint`) | Chạy **2 phút 24 giây**, FAIL thêm **2 lỗi giả** trong `android/app/build/intermediates/.../native-bridge.js` do thiếu `ignores` | **P1** |
| ESLint mã nguồn (`src/`, `api/`, `zalo-mini-app/src/` — 265 tệp) | **84 lỗi** (`76` `set-state-in-effect`, `4` `prefer-const`, `2` `preserve-manual-memoization`, `1` `no-useless-assignment`, `1` `no-useless-escape`) + **1.254 cảnh báo** | **P1/P2** |
| Lỗi hiển thị Production trực tiếp | **Mojibake UTF-8** trong `public/ota/manifest.json` (`releaseNotes` OTA/Android/iOS bị mã hóa sai 2 lần) | **P1 (Live)** |
| Sai lệch cam kết kiến trúc & bảo mật | `PlanArchitecture.tsx` tuyên bố sai sự thật về **MFA, Google Cloud Run, Snapshot 02:00 30 ngày, PostGIS, Cold Storage 5 năm, Uptime 99.9%** | **P0/P1** |
| Lỗ hổng vệ sinh xuất Excel (`BUG-038` sót) | **9 phân hệ** vẫn gọi `XLSX.utils.json_to_sheet` / `aoa_to_sheet` **không bọc `sanitizeSpreadsheetRow/Cell`** | **P1/P2** |
| Sai lệch dữ liệu nghiệp vụ nghiêm trọng | Mâu thuẫn logic PCCC (`!== false` vs `Boolean()`), `b.roomCount` (không tồn tại) thay vì `b.soPhong`, đợt quà An sinh gom cả người **"Đã tạm ngưng"**, Báo cáo Word **không lọc theo kỳ Tháng/Quý** | **P1** |
| Đứt gãy UX & Thực địa | **0 nút** gọi `checkForAppUpdates({ manual: true })` trên toàn UI; **0 listener `navigator.onLine`** (mất sóng hẻm sâu không có banner & mất nháp biểu mẫu); còn nút **"Gắn mẫu test PDF/Ảnh"** hỏng trong Production | **P1/P2** |
| Tài nguyên PWA lỗi chuẩn | `public/icons/icon-192.png` và `icon-512.png` cùng là ảnh **486×486 px (184,6 KB)** giống hệt nhau | **P2** |
| Rào cản mở rộng Đa Khu phố (Multi-Tenant) | **1.134 chuỗi hardcode** `"Khu phố 3"` / `"Phường An Phú"` / `"KP3 An Phú"` / `"bdhkp3.vercel.app"` trải dài **157 tệp**; `0` cột `tenant_id`; tải full-table tới 25.000 dân cư vào RAM trình duyệt | **P0 (Scale)** |
| Hạng mục Production Gate từ QA v2 (`OPEN`) | **21 lỗi** (`9 P0, 9 P1, 2 P2, 1 P3`) cần phê duyệt vận hành trên Production DB/Vercel/Keystore/Secrets | **Gate** |

---

## PHẦN 1: KIỂM TOÁN LỖI TỒN ĐỌNG, SỬA CHƯA TRIỆT ĐỂ & NỢ KỸ THUẬT

### 1.1. Bảng tổng hợp lỗi mới phát hiện & lỗi tồn đọng thực tế trong mã nguồn (`AUTO-FIX SAFE` cho Wave 2)

| Mã lỗi | Mức độ | Phân hệ / Tệp & Dòng | Mô tả lỗi & Bằng chứng kỹ thuật | Tác động thực tế |
|---|---|---|---|---|
| **PRO-01** | **P1 (Live)** | `public/ota/manifest.json:10,20,28` | Chuỗi `releaseNotes` tiếng Việt của cả 3 kênh (`ota`, `android`, `ios`) bị **lỗi mã hóa UTF-8 kép (Mojibake)** (`"Báº£n cáº­p nháº­t OTA..."`). `/api/app-version` đọc trực tiếp tệp này và `AppUpdateBanner.tsx:112` hiển thị thẳng lên màn hình người dùng. | Cán bộ và cư dân cài Android/iOS thấy chữ bị vỡ font ngay trong hộp thoại cập nhật chính thức v4.1.0. |
| **PRO-02** | **P0/P1** | `src/components/PlanArchitecture.tsx:504,513,516,1712,1928,2077–2108` | **Tuyên bố sai sự thật về hạ tầng & bảo mật (`BUG-013` phần UI):** khẳng định hệ thống có *"hỗ trợ Multi-Factor Authentication (MFA)"* (L2077), *"triển khai lên Google Cloud Run"* (L504), *"tự động Snapshot Database Postgres + PostGIS lúc 02:00 sáng mỗi ngày lưu 30 phiên bản"* (L2098), *"nén lưu trữ lạnh Cold Storage ngoại tuyến"* (L2102), *"lưu trữ tối thiểu 5 năm"* (L2106), *"uptime 99.9%"* (L516). Thực tế: chạy Vercel Serverless + Supabase Free Tier (0 daily backup/PITR), Leaflet lat/lng (không PostGIS), chưa bật MFA, chưa có APM/SLA. | Rủi ro pháp lý & trách nhiệm giải trình nghiêm trọng khi báo cáo UBND Phường/Đảng ủy hoặc kiểm tra tuân thủ NĐ 13/2023/NĐ-CP. |
| **PRO-03** | **P1** | `src/components/businesses/FireSafetyAndHostelQrHub.tsx:205,208,216,269–270`, `src/components/dashboard/PeriodicWordReportModal.tsx:114` | **Mâu thuẫn logic PCCC & sai tên trường dữ liệu:** (a) `FireSafetyAndHostelQrHub` và `PeriodicWordReportModal` dùng `b.safetyCertified !== false`, biến mọi cơ sở `undefined` (chưa kiểm tra) thành **"Đạt chuẩn PCCC"**; ngược lại `BusinessManagement.tsx:608,617,671,705` dùng `Boolean(b.safetyCertified)` (chỉ `true` mới đạt). (b) Dòng 269 xuất Excel đọc `b.roomCount` (trường không tồn tại trên `Business` trong `src/types.ts:250`, đúng phải là `b.soPhong`), khiến cột *"Quy mô phòng"* luôn trống. (c) Dòng 190 nuốt lỗi âm thầm (`catch {}`) khi gọi `list_hostel_checkins`. | Số liệu PCCC trên 2 tab liền kề và trong Báo cáo Word gửi Phường **mâu thuẫn nhau hoàn toàn**; cơ sở nhà trọ chưa từng kiểm tra bị báo cáo sai là "đạt PCCC". |
| **PRO-04** | **P1** | `src/components/dashboard/PeriodicWordReportModal.tsx:92–164,193` | **Báo cáo định kỳ Tháng/Quý không lọc theo kỳ & gọi AI sai quyền:** (a) Người dùng chọn Tháng/Quý/Năm nhưng `stats` cộng dồn **toàn bộ dữ liệu mọi thời điểm** (tất cả phản ánh, nhiệm vụ, thu chi quỹ). (b) Bỏ sót hoàn toàn **nhân khẩu quá hạn tạm trú thực tế (`status === "expired"`)**, không tách mốc khẩn `≤15 ngày`, không thống kê phản ánh quá hạn SLA hay nhiệm vụ trễ hạn. (c) Dòng 193 gọi `POST /api/chat` **không kèm `getStaffAuthHeaders()`**, bị rơi vào hạn mức ẩn danh công khai. (d) Thiếu nút **Xem trước & In A4 trực tiếp**; import tĩnh `docx` nặng vào chunk Dashboard. | Trưởng KP/Bí thư xuất báo cáo Tháng 11 nhưng ra số liệu cộng dồn cả năm; không phản ánh số trường hợp quá hạn thực tế. |
| **PRO-05** | **P1** | `src/components/SocialWelfare.tsx:692,717,730,805–847` | **Lỗi nghiệp vụ chi trả An sinh Xã hội:** (a) `handleCreateCampaign` (L717) chỉ lọc theo `category` mà **không loại trừ `status === "Đã tạm ngưng"` hoặc `"Chờ duyệt hồ sơ"`** -> tính dư ngân sách và cấp nhầm. (b) **Không có chốt chặn cảnh báo cấp trùng quà/trợ cấp** khi cùng CCCD đã nhận quà ở đợt khác gần đây hoặc vừa nhận cứu trợ khẩn cấp. (c) `camDate` hardcode `"2026-11-20"` (L692); sinh mã `CAM-${campaigns.length + 1}` / `EMG-${emergencyRecords.length + 1}` dễ trùng ID sau khi xóa; `handleConfirmEmergencySupport` không chặn số tiền âm/NaN. | Nguy cơ sai sót tài chính thật khi chi quà Lễ/Tết hoặc cứu trợ đột xuất; khó giải trình khi kiểm tra công khai. |
| **PRO-06** | **P1/P2** | **9 tệp xuất Excel:** `CitizenManagement.tsx:636,683`, `HouseholdManagement.tsx:398`, `BusinessManagement.tsx:832,837,846`, `EnterpriseManagement.tsx:388,389`, `FieldReflections.tsx:285`, `Dashboard.tsx:504,520`, `SecurityPatrolLogTab.tsx:286`, `SpecialSupervisionTab.tsx:459,460`, `AgeCohortScannerModal.tsx:627,655,667` | **Sót bảo vệ chống CSV/Excel Formula Injection (`BUG-038` chưa phủ kín):** 9 phân hệ trên không import/gọi `sanitizeSpreadsheetRow` hoặc `sanitizeSpreadsheetCell` trước `XLSX.utils.json_to_sheet` / `aoa_to_sheet`. Đồng thời `NeighborhoodFunds.tsx:836,876` xuất báo cáo tài chính 4 sheet nhưng **chưa gọi `recordAuditLog`**. | Nếu cư dân/chủ trọ nhập tên hoặc nội dung bắt đầu bằng `=`, `+`, `-`, `@` (ví dụ `=HYPERLINK(...)`), máy tính UBND Phường mở file Excel xuất ra sẽ bị thực thi công thức độc hại. |
| **PRO-07** | **P1** | `src/utils/appUpdater.ts:199–208`, `SettingsAndPermissions.tsx`, `Sidebar.tsx`, `MobileUtilitiesHub.tsx` | **Thiếu hoàn toàn giao diện Kiểm tra cập nhật thủ công & quản lý phiên bản:** `checkForAppUpdates({ manual: true })` và `getNativeRuntimeVersionInfo()` đã viết sẵn nhưng **0 nút bấm nào trên toàn ứng dụng gọi tới**. Ngoài ra trên Web, `checkForAppUpdates({ manual: true })` trả giả `"up_to_date"` mà không kiểm tra `/api/app-version`. | Khi phát hành bản vá OTA/APK mới, cán bộ không biết mình đang chạy phiên bản/kênh nào (`Web` / `Play Store` / `Direct APK` / `iOS OTA`) và không có nút bấm tự kiểm tra cập nhật. |
| **PRO-08** | **P1** | Toàn bộ `src/` (0 kết quả `navigator.onLine`), `src/page/ReportFormPage.tsx` | **Mù trạng thái mạng Offline/Online & mất dữ liệu đang nhập khi đi địa bàn:** Toàn mã nguồn chưa có hook theo dõi `navigator.onLine` / `online` / `offline`, chưa có banner cảnh báo mất mạng, và form tạo Phản ánh hiện trường chưa tự lưu nháp (auto-save draft). | Cán bộ tuần tra/kiểm tra nhà trọ trong hẻm sâu mất sóng 4G bấm gửi báo cáo hoặc lỡ tải lại trang sẽ mất sạch mô tả vừa nhập mà không hiểu vì sao không đồng bộ được. |
| **PRO-09** | **P1** | `eslint.config.js:7`, `api/keepalive.ts:388`, `api/notifications.ts:548,1544–1545`, `zalo-mini-app/src/components/StaffTab.tsx:731`, `CitizenManagement.tsx:1473`, `SpecialSupervisionTab.tsx:502` | **Cấu hình ESLint quét nhầm build mobile & 8 lỗi non-compiler còn sót:** `eslint.config.js` thiếu ignore `android/`, `ios/`, `ota-dist/`, `QA_AUDIT/`, làm `npm run lint:eslint` chậm >2 phút và báo lỗi giả trên `native-bridge.js`. Trong mã nguồn còn `4 prefer-const`, `1 no-useless-assignment`, `1 no-useless-escape`, `2 preserve-manual-memoization` (cộng `76` lỗi React Compiler `set-state-in-effect`). | Làm gãy quy trình CI/lint cục bộ và che khuất các lỗi code thực sự. |
| **PRO-10** | **P2** | `src/components/PartyBranch.tsx:1175–1192,5489–5525,5887`, `src/page/PartyMemberFormPage.tsx:1014`, `src/components/tasks/AttachmentGallery.tsx:48`, `src/components/CitizenManagement.tsx:1340` | **Nút test rác trong Production, ảnh Unsplash 404 & rủi ro tràn RAM/localStorage 20MB Base64:** (a) Nút `"Gắn mẫu test: [Mẫu PDF] [Mẫu Ảnh]"` còn nguyên trong giao diện thêm đảng viên/hội viên — đính kèm chuỗi PDF cụt 10 byte (`JVBERi0xLjQKJ`, mở ra báo lỗi hỏng tệp) và ảnh chân dung Unsplash ngẫu nhiên. (b) Import Excel dân cư tự sinh URL ảnh Unsplash không tồn tại (`photo-${1535713875002 + (i % 10)}`) gây lỗi 404 hàng loạt. (c) `PartyBranch.tsx:1175` cho tải tệp 20MB rồi nhét thẳng Base64 (~27MB) vào state/`localStorage` -> văng `QuotaExceededError` & HTTP 413; `AttachmentGallery.tsx:48` quảng cáo 20MB trong khi `/api/upload-storage` giới hạn 4,1MB Base64. | Gây trải nghiệm thiếu chuyên nghiệp, hỏng tệp đính kèm, văng lỗi lưu trữ trên điện thoại cấu hình thấp. |
| **PRO-11** | **P2** | `src/components/Dashboard.tsx:540–556`, `src/components/CommunityEvents.tsx:200`, `src/components/common/QuickCommandModal.tsx:473`, `src/components/mobile/MobileStaffHome.tsx:223–250`, `src/components/mobile/MobileUtilitiesHub.tsx:191–284` | **UX Dead-ends & không nhất quán giữa Desktop/Mobile:** (a) Tải nhanh biểu mẫu ở Dashboard cư dân xuất `.doc` giả bằng plain-text (Word cảnh báo hỏng tệp) thay vì `downloadOfficialDocx` (`.docx` NĐ 30). (b) RSVP Sự kiện của cư dân luôn báo "(đã đồng bộ Cloud)" dù khách chưa đăng nhập bị chặn ghi `portal_settings` và ghi đè nhau nếu 2 người bấm cùng lúc. (c) `Ctrl+K` bấm vào Nhiệm vụ nhảy về `/dashboard/tasks` thay vì `getTaskDetailPath(t.id)`, và thiếu tìm kiếm Biểu mẫu / Tin tức / Sự kiện / Cán bộ Đoàn thể. (d) Chip cảnh báo nóng trên `MobileStaffHome` bỏ mất query filter (`?expiry=expired`, `?expiry=expiring`) khi chuyển sang Dân cư. | Người dùng Mobile thao tác nhiều bước thừa; cư dân tải biểu mẫu từ trang chủ bị Word báo lỗi định dạng. |
| **PRO-12** | **P2** | `public/icons/icon-192.png`, `public/icons/icon-512.png`, `Dashboard.tsx:38`, `PeriodicWordReportModal.tsx:13` | **Icon PWA sai kích thước & import nặng đồng bộ trong Dashboard:** (a) Cả `icon-192.png` và `icon-512.png` đều là cùng một tệp **486×486 px (184.667 bytes)**, sai với khai báo `192x192` và `512x512` trong `manifest.webmanifest`. (b) 11 component (gồm `Dashboard.tsx:38`) import tĩnh `xlsx` và `PeriodicWordReportModal.tsx:13` import tĩnh `docx` -> làm phình bundle khi vào Dashboard cán bộ. | Chrome/Edge PWA cảnh báo sai kích thước icon; tải trang Dashboard cán bộ trên 4G chậm hơn cần thiết. |

### 1.2. Hiện trạng 21 lỗi `OPEN [REQUIRES APPROVAL]` từ QA v2 (Giữ nguyên Execution Gate)

Các lỗi hạ tầng/Production sau **vẫn đang mở** và **tuyệt đối không tự ý sửa trong Wave 2 code** nếu chưa có lệnh phê duyệt thao tác trên Production Supabase/Vercel/GitHub Secrets của chủ dự án:
- **9 lỗi P0:** `BUG-001` (3 policy RLS tiếng Việt `USING (true)` trên `households`, `residents`, `neighborhood_funds`), `BUG-002` (10/17 bảng thiếu schema chuẩn trong Git & `portal_settings` trộn secrets), `BUG-003` (4 Storage buckets đặt `public=true`, 0 `storage.objects` RLS), `BUG-008` (PII thật trong `associationsData.ts` cần seed DB có RLS trước khi xóa), `BUG-009` (tắt/301 domain cũ `khuphothongminh.vercel.app`), `BUG-010` (xoay các khóa rò rỉ lịch sử Git `8562f55`), `BUG-011` (chuyển `SUPABASE_SERVICE_ROLE_KEY` sang `sensitive` production-only trên Vercel), `BUG-012` (nạp Android Release Keystore thật vào GitHub Secrets để ký `.aab`), `BUG-013` (nâng cấp Supabase Pro PITR hoặc dựng backup mã hóa định kỳ — *riêng nội dung sai sự thật trên `PlanArchitecture.tsx` sẽ sửa ngay trong Wave 2 Lane A*).
- **9 lỗi P1:** `BUG-019` (`CRON_SECRET`), `BUG-020` (`REVOKE EXECUTE` hàm admin từ `anon`), `BUG-021` (column privilege `reporter_phone`), `BUG-027` (baseline migration & Staging DB), `BUG-028` (chuyển `xlsx@0.18.5` sang `exceljs`), `BUG-029` (hợp nhất 3 Vercel project), `BUG-031` (quyết định chính sách hiển thị số liệu công khai Quỹ & An sinh cho cư dân), `BUG-036` (ghim SHA & siết permissions mobile workflows), `BUG-037` (Sentry/APM, Uptime Alert, Vercel WAF).
- **3 lỗi P2/P3:** `BUG-045` (DB `CHECK` constraints & `updated_at` triggers), `BUG-052` (Vercel preview env & dọn nhánh cũ), `BUG-055` (custom domain chính thức).
- **2 lỗi `PARTIALLY FIXED` bổ sung:** `BUG-050` (còn song song `yarn.lock` + `package-lock.json`, chưa cài `@vitest/coverage-v8`), `BUG-053` (`tsconfig` `strict: false`, 26 God-files lớn như `PartyBranch.tsx` 384KB, `SocialWelfare.tsx` 208KB, `CitizenManagement.tsx` 175KB — cần kế hoạch tách dần theo sprint).

---

## PHẦN 2: KIỂM TOÁN NGHIỆP VỤ KHU PHỐ TP.HCM THỰC CHIẾN

Đánh giá đối chiếu trên 4 nhóm người dùng thật tại cơ sở TP.HCM: **Trưởng Khu phố**, **Bí thư Chi bộ**, **Tổ trưởng Tổ dân phố**, và **Cảnh sát Khu vực (CSKV)** (cùng Thủ quỹ & Ban Công tác Mặt trận).

### 2.1. Biến động cư trú (Tạm trú / Tạm vắng / Quá hạn & Tra cứu đa tiêu chí)
- **Đã làm tốt:** Phân loại thường trú/tạm trú/tạm vắng (`residencyClassifier.ts`), quản lý riêng người nước ngoài (NA17/visa), nhận diện hộ gia đình & hộ tạm trú CT08, quét độ tuổi NVQS (`AgeCohortScannerModal`), tích hợp nhắc hạn 15 ngày qua Zalo OA (`api/keepalive.ts`).
- **Khoảng trống nghiệp vụ thực tế:**
  1. **Thiếu phân tầng ngưỡng khẩn cấp `≤ 15 ngày` trên giao diện:** Theo Điều 28 Luật Cư trú 2020, công dân tạm trú phải làm thủ tục gia hạn **trong thời hạn 15 ngày trước ngày kết thúc tạm trú**. Hiện `CitizenManagement.tsx:1502` và `Dashboard.tsx:1174` chỉ gom chung `< 30 ngày`, chưa tách nhóm **Khẩn ≤ 15 ngày** (cần gọi chủ trọ/nhắn Zalo ngay trong tuần) với nhóm `16–30 ngày` (theo dõi sớm) và **Quá hạn thực tế (`< 0 ngày`)** (cần phối hợp CSKV xác minh rời địa bàn hay cư trú quá hạn).
  2. **Lọc liên kết từ Mobile bị đứt:** Trên `MobileStaffHome.tsx:223–242`, bấm vào chip *"Quá hạn tạm trú"* hay *"Sắp hết hạn"* chỉ mở tab Dân cư chung mà không gắn sẵn bộ lọc, khiến CSKV/Tổ trưởng phải lọc lại bằng tay ngoài hiện trường.
  3. **Thiếu lọc đa tiêu chí nhanh theo Tổ dân phố + Hạn tạm trú + Nhà trọ trên 1 màn hình Dashboard/Tìm nhanh:** Khi CSKV cần danh sách *"Tạm trú quá hạn tại Tổ 5"* hoặc tìm một số CCCD nhanh ở bất kỳ màn hình nào, `Ctrl+K` tìm được người dân nhưng chưa hiển thị cảnh báo quá hạn ngay trên kết quả.

### 2.2. Quản lý Nhà trọ / PCCC / QR Lưu trú
- **Đã làm tốt:** Có `FireSafetyAndHostelQrHub.tsx` gồm 2 tab PCCC cơ sở/Tổ liên gia và QR Khai báo lưu trú nhà trọ (in tờ rơi QR dán cửa phòng trọ, cư dân/chủ trọ quét QR nộp khai báo qua `/api/notifications`, cán bộ duyệt nhập thẳng vào CSDL dân cư).
- **Khoảng trống nghiệp vụ thực tế:**
  1. **Lỗ hổng đo lường an toàn PCCC (`PRO-03`):** Coi cơ sở chưa kiểm tra (`safetyCertified === undefined`) là "Đạt chuẩn PCCC" đi ngược hoàn toàn nguyên tắc quản lý PCCC nhà trọ tại TP.HCM. Phải chuẩn hóa **3 trạng thái tường minh**: `Đạt chuẩn (true)`, `Chưa đạt / Cần khắc phục (false)`, `Chưa kiểm tra / Quá hạn tái kiểm`.
  2. **Thiếu nhắc lịch tái kiểm tra PCCC định kỳ (6 tháng / 12 tháng):** `Business.inspections` đã có mảng lịch sử kiểm tra (`InspectionLog`), nhưng `FireSafetyAndHostelQrHub` chưa quét `inspections[0].date` để cảnh báo các nhà trọ/cơ sở đã quá **180 ngày chưa tái kiểm PCCC** hoặc lần kiểm tra gần nhất không đạt chuẩn.
  3. **Báo cáo Excel PCCC mất cột số phòng** (`b.roomCount` thay vì `b.soPhong`) và **không báo lỗi khi tải danh sách QR chờ duyệt bị mất mạng/hết phiên**.

### 2.3. Phản ánh hiện trường 1022 & Hộp thư Zalo OA 2 chiều
- **Đã làm tốt:** Có cấu hình SLA theo mức độ ưu tiên (`Khẩn cấp: 4h`, `Cao: 24h`, `Bình thường: 72h` trong `reportConfig.ts`), phân công đơn vị xử lý (`KP3_TEAMS`), ảnh Trước–Sau (`beforeImages` / `afterImages`), nhật ký xử lý `timeline`, chuyển đổi phản ánh thành Nhiệm vụ giao ban, và Hộp thư Zalo OA 2 chiều.
- **Khoảng trống nghiệp vụ thực tế:**
  1. **Mù cảnh báo SLA trên Trung tâm Điều hành (Dashboard):** `Dashboard.tsx` hiện chỉ đếm số phản ánh "đang mở" và "khẩn/cao", **hoàn toàn không tính `getSlaStatus(r)`** để báo động đỏ ngay đầu ngày các vụ **Đã quá hạn SLA (quá 24–48h chưa tiếp nhận xử lý hoặc quá 7 ngày chưa đóng hồ sơ)** và các **Nhiệm vụ giao ban quá hạn deadline**.
  2. **Mất nội dung nhập liệu thực địa:** Cán bộ đi hẻm chụp ảnh sự cố trên `ReportFormPage.tsx` nếu mất 4G hoặc khóa màn hình bị trình duyệt làm mới sẽ mất trắng toàn bộ nội dung vừa nhập.
  3. **Xuất Excel Phản ánh & Nhật ký Tuần tra ANTT chưa chống Formula Injection (`PRO-06`)**.

### 2.4. Quỹ Tự quản & An sinh Xã hội
- **Đã làm tốt:** Có sổ Thu/Chi đa quỹ, tạo mã VietQR NAPAS 247 hàng loạt theo hộ (`BatchHouseholdVietQrModal`), xác nhận chuyển khoản chờ Thủ quỹ duyệt, in biên lai thu/phiếu chi, đồng bộ 1 chạm Người cao tuổi ≥80t & mốc tròn tuổi (70/75/80/85/90/95/100+) từ CSDL dân cư, và tự động ghi phiếu chi quỹ khi chi hỗ trợ khẩn cấp.
- **Khoảng trống nghiệp vụ thực tế:**
  1. **Thiếu chốt chặn chống cấp trùng quà / trợ cấp Lễ Tết (`PRO-05`):** Trong thực tế quản lý Khu phố, một hộ/cá nhân thường nằm đồng thời ở nhiều danh sách (vừa "Người cao tuổi", vừa "Hộ cận nghèo", vừa "Hội viên Cựu chiến binh"). Khi lập nhiều đợt quà Tết/Trung thu/Cứu trợ bão lũ, cán bộ rất dễ cấp trùng 2–3 suất cho 1 CCCD trong khi bỏ sót hộ khác. Hiện `SocialWelfare.tsx` không hề cảnh báo trùng CCCD giữa các đợt hoặc giữa đợt quà với chi khẩn cấp gần đây!
  2. **Đợt quà gom nhầm đối tượng "Đã tạm ngưng" / "Chờ duyệt"** (`SocialWelfare.tsx:717`).
  3. **Thiếu Bản In Công khai Tài chính A4 Không Lộ PII (Niêm yết Nhà Văn hóa):** Thực tế Khu phố bắt buộc in bảng công khai thu–chi từng quỹ dán tại bảng tin Nhà văn hóa hàng tháng/quý, nhưng theo **Nghị định 13/2023/NĐ-CP** không được phơi nguyên CCCD/SĐT/thông tin nhạy cảm của từng hộ. Hiện mới có xuất Excel nội bộ (chưa ghi audit log!) và bảng Web; chưa có 1 chạm **"In Bảng Công khai Quỹ A4 (Ẩn PII)"**.
  4. **Chưa có bộ lọc & mẫu in A4 riêng cho "Danh sách Chúc thọ – Mừng thọ tròn tuổi trong năm"**: Đã có logic tính mốc tuổi 70/75/80/85/90/95/100+ lúc đồng bộ, nhưng trong giao diện quản lý danh sách An sinh chưa có bộ lọc 1 chạm riêng cho nhóm chúc thọ năm hiện tại và mẫu in A4 ký duyệt gửi UBND Phường.

### 2.5. Báo cáo tổng hợp định kỳ Tháng/Quý/Năm cho UBND Phường & Đảng ủy
- **Đã làm tốt:** Đã có nền `PeriodicWordReportModal.tsx` hỗ trợ 2 thể thức (**Ban Điều hành KP3 → UBND Phường** và **Chi bộ KP3 → Đảng ủy Phường**), tự điền tên Trưởng KP/Bí thư từ `leadershipSync`, xuất `.docx` bằng `docx`, có nút AI biên tập nhận xét & phương hướng.
- **Khoảng trống nghiệp vụ thực tế (`PRO-04`):**
  1. **Số liệu không lọc theo kỳ đã chọn:** Chọn "Tháng 10/2026" hay "Quý 3/2026" vẫn ra đúng tổng lũy kế toàn bộ cơ sở dữ liệu — Trưởng KP phải sửa tay lại toàn bộ bảng số liệu trong Word!
  2. **Thiếu các cột/chỉ tiêu bắt buộc trong báo cáo Phường:** Số tạm trú quá hạn thực tế, số tạm trú khẩn ≤15 ngày, số phản ánh 1022 trễ hạn SLA, số nhiệm vụ quá hạn, tỷ lệ PCCC đúng chuẩn (không tính cơ sở chưa kiểm tra là đạt), số người cao tuổi đến tuổi mừng thọ.
  3. **Chưa có chế độ Xem trước & In A4 trực tiếp (1 chạm)** cho cán bộ mở trên máy tính/iPad/điện thoại cần in ngay không cần cài Microsoft Word.
  4. **Gọi AI biên tập thiếu auth header cán bộ** (`getStaffAuthHeaders()`).

### 2.6. Công tác thực địa (Field Operations & Offline Resilience)
- **Đã làm tốt:** Đã có giao diện Native Super-App Mobile (`MobileStaffHome`, `MobileSubpageShell`, `MobileSuperAppBar`, `MobileUtilitiesHub`), hỗ trợ Haptics, ảnh Timemark GPS, nén ảnh phía client (`compressImageToDataUrl`).
- **Khoảng trống nghiệp vụ thực tế (`PRO-07`, `PRO-08`):**
  1. **Không có thanh trạng thái mạng Offline/Online toàn cục:** Khi mất 4G/Wi-Fi, mọi nút bấm đồng bộ đều thất bại mơ hồ hoặc âm thầm bỏ qua.
  2. **Không tự lưu nháp biểu mẫu thực địa (`ReportFormPage`)**, dễ mất công sức nhập liệu khi tín hiệu chập chờn.
  3. **Không có nơi xem phiên bản app / kênh cài đặt & nút kiểm tra cập nhật thủ công** cho cán bộ cài APK nội bộ / OTA.

---

## PHẦN 3: ĐỀ XUẤT TÍNH NĂNG PRO & LỘ TRÌNH MỞ RỘNG QUY MÔ (SCALABILITY)

### 3.1. Ma trận Ưu tiên Nâng cấp Pro (Khả thi ngay trong Wave 2 — 0 DDL Production DB)

Tất cả 6 hạng mục dưới đây là **pure Frontend + sử dụng API read-only an toàn đã có**, **không đụng schema Production DB**, **không phá vỡ tương thích ngược**, mang lại ROI vận hành cao nhất:

| Xếp hạng | Tính năng Pro đề xuất | Ưu tiên | Effort | Giá trị thực chiến cho Khu phố | Tệp đích chính | Tiêu chí nghiệm thu (Acceptance Criteria) |
|---|---|---|---|---|---|---|
| **#1** | **Trung tâm Cảnh báo SLA & Điều hành Thông minh (Smart Operational Alert Center)** trên Desktop Dashboard & Mobile Home | **P0** | M (0.5 ngày) | Gom toàn bộ điểm nóng trong ngày: Phản ánh 1022 quá hạn/gấp SLA, Nhiệm vụ quá hạn deadline, Tạm trú quá hạn `<0N` & **Khẩn ≤15N**, Nhà trọ/CSKD chưa đạt PCCC; 1 chạm mở đúng danh sách đã lọc trên cả Web & Mobile. | `src/utils/operationalAlerts.ts` (NEW), `src/components/Dashboard.tsx`, `src/components/mobile/MobileStaffHome.tsx` | 100% chỉ số SLA/quá hạn tính bằng pure function có unit test; bấm từng cảnh báo trên cả Desktop & Mobile chuyển đúng phân hệ + bộ lọc; `Dashboard.tsx` bỏ static `xlsx`, dùng `sanitizeSpreadsheetCell` và `downloadOfficialDocx`. |
| **#2** | **Nâng cấp Trình Xuất Báo cáo Định kỳ Tháng/Quý/Năm Chuẩn UBND Phường (`.docx` + In A4 1 chạm)** | **P0** | M (0.5 ngày) | Tự động lọc đúng số liệu phát sinh **trong kỳ Tháng/Quý/Năm** (kèm cột lũy kế), đủ 6 lĩnh vực (Cư trú quá hạn/≤15N, Kinh tế–PCCC chuẩn, Phản ánh 1022 & SLA, Nhiệm vụ–Lịch họp, Thu–Chi Quỹ, An sinh–Mừng thọ); hỗ trợ **Xem trước & In A4 1 chạm** + xuất `.docx` (dynamic import) + AI biên tập dùng Staff Auth. | `src/utils/periodicReportMetrics.ts` (NEW), `src/components/dashboard/PeriodicWordReportModal.tsx` | Đổi Tháng/Quý/Năm làm thay đổi đúng số liệu trong kỳ (có unit test); nút "In A4 ngay" mở cửa sổ A4 chuẩn NĐ 30 đã escape HTML 100%; nút AI gửi `Authorization: Bearer`; `docx` tải lazy. |
| **#3** | **Trình Quản lý Cập nhật Ứng dụng Thủ công + Chỉ báo Mạng Offline/Online & Auto-Save Nháp Thực địa** | **P0** | M (0.5 ngày) | Hiển thị rõ phiên bản/kênh (`v4.1.0` • Web/OTA/Play Store/Direct APK) & nút **"Kiểm tra cập nhật ngay"** tại Settings, Sidebar & Mobile Utilities; hiện banner mất sóng/có mạng lại tức thì; tự lưu & khôi phục nháp Phản ánh 1022 khi mất mạng. | `src/utils/appUpdater.ts`, `src/components/common/AppUpdateBanner.tsx`, `src/components/common/NetworkStatusBanner.tsx` (NEW), `src/hooks/useNetworkStatus.ts` (NEW), `src/hooks/useFormDraft.ts` (NEW), `src/components/SettingsAndPermissions.tsx`, `src/components/Sidebar.tsx`, `src/components/mobile/MobileUtilitiesHub.tsx`, `src/page/ReportFormPage.tsx`, `src/main.tsx` | Bấm "Kiểm tra cập nhật" gọi thật `/api/app-version` trên cả Web & Native và hiển thị trạng thái rõ; giả lập `offline`/`online` event hiện banner không che nội dung; gõ nháp trên `ReportFormPage`, reload trang vẫn khôi phục được và xóa sạch khi gửi thành công. |
| **#4** | **Chốt chặn Chống Cấp trùng Quà / Trợ cấp An sinh & Bộ lọc + In A4 Danh sách Chúc thọ** | **P1** | M (0.5 ngày) | Ngăn cấp nhầm cho đối tượng "Đã tạm ngưng"/"Chờ duyệt"; tự động quét trùng CCCD giữa đợt quà mới với các đợt quà/cứu trợ đột xuất trong 60 ngày hoặc cùng năm, cho phép **1 chạm loại người đã nhận**; lọc nhanh & in A4 danh sách Chúc thọ tròn tuổi (70/75/80/85/90/95/100+). | `src/utils/welfareDuplicateGuard.ts` (NEW), `src/components/SocialWelfare.tsx` | Unit test kiểm chứng phát hiện trùng CCCD xuyên đợt quà & chi khẩn cấp, loại bỏ đối tượng tạm ngưng; UI hiện cảnh báo trùng rõ ràng + nút loại trừ 1 chạm; bộ lọc Chúc thọ + In A4 hoạt động sạch không XSS. |
| **#5** | **Nâng cấp Tìm kiếm Liên thông Toàn hệ thống (`Ctrl+K`) 9 Phân hệ** | **P1** | S (0.25 ngày) | Mở rộng `Ctrl+K` tìm tức thì thêm **Biểu mẫu hành chính**, **Tin tức & Sự kiện**, **Cán bộ Chi bộ/Đoàn thể** (và gắn tag quá hạn tạm trú/SLA trực tiếp trên kết quả); sửa link Nhiệm vụ đi thẳng vào `getTaskDetailPath(t.id)`. | `src/components/common/QuickCommandModal.tsx`, `src/App.tsx` | Gõ "CT01" ra ngay biểu mẫu; gõ tên Bí thư/Chi hội ra nhân sự Đoàn thể; gõ tiêu đề bài tin ra Tin tức; bấm kết quả Nhiệm vụ mở đúng trang chi tiết nhiệm vụ. |
| **#6** | **Bảng Công khai Tài chính A4 Không Lộ PII & Cảnh báo Tái kiểm PCCC > 6 tháng** *(Tích hợp gọn vào Lane A khi sửa `NeighborhoodFunds` & `FireSafetyAndHostelQrHub`)* | **P1** | S (0.25 ngày) | In 1 chạm bảng công khai thu–chi từng quỹ (ẩn/viết tắt tên hộ, không lộ CCCD/SĐT) dán Nhà văn hóa đúng NĐ 13; đánh dấu rõ nhà trọ/CSKD quá 180 ngày chưa kiểm tra lại PCCC. | `src/components/NeighborhoodFunds.tsx`, `src/components/businesses/FireSafetyAndHostelQrHub.tsx` | Bản in công khai không chứa chuỗi CCCD/SĐT và đã escape HTML; bộ lọc PCCC phân biệt rõ Đạt chuẩn / Chưa đạt / Quá hạn kiểm tra định kỳ. |

---

### 3.2. Lộ trình Kiến trúc Production, Multi-Tenant & Khả năng Mở rộng (11.000 → 100.000+ Cư dân Toàn Phường / Quận)

Hiện tại hệ thống được thiết kế tối ưu cho **01 Khu phố (~11.000 nhân khẩu)**. Để nhân rộng thành nền tảng **Đô thị số cấp Phường (10–20 Khu phố, 100.000+ dân) hoặc cấp Quận/TP.HCM**, cần thực thi lộ trình 4 trụ cột (các hạng mục đụng Production DB/Infra thuộc **Phase 3 — Cần phê duyệt quản trị**):

#### Trụ cột 1: Kiến trúc Đa đơn vị hành chính (`Multi-Tenant Isolation`)
- **Vấn đề hiện tại:** `1.134` chuỗi hardcode tên `"Khu phố 3"` / `"Phường An Phú"` / `"KP3 An Phú"` ở `157` tệp; `0` cột phân vùng đơn vị hành chính trong `supabase/schema.sql`.
- **Giải pháp chuẩn hóa:**
  1. Tạo bảng `tenants` (`id UUID`, `code VARCHAR`, `name`, `ward_name`, `city_name`, `domain`, `branding_json`, `zalo_oa_id`, `baseline_stats_json`).
  2. Bổ sung cột `tenant_id UUID NOT NULL REFERENCES tenants(id)` + chỉ mục ghép `(tenant_id, ...)` vào toàn bộ bảng nghiệp vụ (`households`, `residents`, `businesses`, `field_reports`, `neighborhood_funds`, `tasks`, `work_schedules`, `welfare_records`, `associations_records`, `user_profiles`, `portal_settings`).
  3. Chèn `tenant_id` vào JWT `app_metadata` khi đăng nhập -> chính sách RLS chuẩn: `tenant_id = (auth.jwt() -> 'app_metadata' ->> 'tenant_id')::uuid` (kết hợp role `ward_admin` được xem xuyên nhiều khu phố trong cùng `ward_id`).
  4. Tách dần 1.134 chuỗi hardcode sang một `TenantBrandingContext` nạp từ bảng `tenants` / `landingConfig` (xây dần theo từng phân hệ, ưu tiên header/footer/báo cáo Word/biểu mẫu/Zalo trước).

#### Trụ cột 2: Hiệu năng Dữ liệu lớn (100.000+ Nhân khẩu — Chống OOM Mobile)
- **Nút thắt chết người hiện tại (`src/App.tsx:796–959`):** Mỗi lần cán bộ mở app, frontend kéo tuần tự nhiều đợt `.range(0, 999)` tối đa **25.000 dòng `residents` + 25.000 dòng `households`** về RAM trình duyệt rồi join/filter phía client. Ở quy mô 100.000 dân (~80–150MB JSON thô), iOS Safari / Android WebView sẽ sập OOM ngay khi mở app và tốn băng thông egress khổng lồ.
- **Giải pháp bắt buộc cho quy mô Phường/Quận:**
  1. **Server-side Pagination & Filtering:** Chuyển danh sách `residents`, `households`, `businesses`, `field_reports` sang truy vấn phân trang phía server (`limit 50`, cursor/keyset pagination theo `(created_at DESC, id ASC)`).
  2. **Postgres Indexes & Tìm kiếm Tiếng Việt không dấu:** Cài `pg_trgm` + `unaccent`, tạo cột sinh `search_vector` / `full_name_unaccent` và chỉ mục GIN (`idx_residents_search_trgm`), kết hợp composite index `(tenant_id, status, temporary_exp_date)`, `(tenant_id, household_code)`, `(tenant_id, cccd)`, `(tenant_id, created_at DESC)` cho `field_reports` & `neighborhood_funds`.
  3. **RPC & Materialized Dashboard Views:** Tạo RPC `get_dashboard_summary(p_tenant_id)` trả về toàn bộ chỉ số KPI + số cảnh báo quá hạn/≤15N/PCCC/SLA trong `< 30ms` thay vì tải 100.000 dòng về đếm trên trình duyệt.
  4. **Upload Tệp qua Signed URL (Multipart trực tiếp):** Thay toàn bộ luồng `readAsDataURL` 20MB và `/api/upload-storage` JSON Base64 bằng endpoint cấp **Supabase Storage Signed Upload URL** ngắn hạn (60 giây), đặt toàn bộ 4 bucket về `private=true` và đọc ảnh bằng Signed Read URL có TTL.

#### Trụ cột 3: Quan sát Hệ thống, Sao lưu & Đảm bảo Liên tục (Observability & DR)
- **Sentry / APM & Uptime Monitoring:** Tích hợp `@sentry/react` + `@sentry/node` (lọc sạch PII CCCD/SĐT qua `beforeSend`), dựng monitor `/api/health` mỗi 5 phút (BetterStack/UptimeRobot) báo cảnh báo Telegram/Zalo khi lỗi 5xx tăng đột biến.
- **Backup & PITR thật (Khắc phục `BUG-013`):** Nâng cấp Supabase lên gói **Pro** (bật Daily Automated Backup + Point-in-Time Recovery 7 ngày) + dựng GitHub Action/Worker chạy `pg_dump` mã hóa GPG hằng tuần lưu sang S3/Cloudflare R2 độc lập; diễn tập khôi phục (Restore Drill) định kỳ mỗi quý và ghi biên bản RPO ≤ 15 phút / RTO ≤ 2 giờ.
- **Phân tách môi trường Staging & Production:** Tạo 01 dự án Supabase Staging riêng, khóa `SUPABASE_SERVICE_ROLE_KEY` ở mức `sensitive` Production-only trên Vercel, gỡ bỏ hoàn toàn 2 domain Vercel dư thừa (`BUG-029`).

#### Trụ cột 4: Phát hành Play Store / App Store & Tuân thủ Nghị định 13/2023/NĐ-CP
- **Android Google Play & iOS App Store Rollout:**
  - Hoàn tất `BUG-012`: tạo Upload Keystore chuẩn, nạp vào GitHub Secrets (`KP3_KEYSTORE_BASE64`, `KP3_KEYSTORE_PASSWORD`, `KP3_KEY_ALIAS`, `KP3_KEY_PASSWORD`), ghim SHA các GitHub Actions (`BUG-036`), xuất bản `playStoreRelease` `.aab` đã ký lên **Play Console Internal Testing → Closed Testing (14 ngày / 12 tester theo chính sách Google) → Production**.
  - Với iOS: cấu hình Apple Developer Distribution Certificate + Provisioning Profile trong `build-ios.yml` để đẩy trực tiếp **TestFlight → App Store** (giữ luồng `.ipa` unsigned chỉ dùng cho sideload nội bộ).
  - Duy trì 2-tier update an toàn: **Capgo OTA** cho cập nhật JS/UI tức thì (kèm kiểm tra SHA-256 + tự rollback nếu crash) và **Store/DirectAPK** khi thay đổi plugin native.
- **Tuân thủ Nghị định 13/2023/NĐ-CP (Bảo vệ Dữ liệu Cá nhân):**
  - Hoàn tất `BUG-001/002/003/008`: xóa toàn bộ policy RLS mở, khóa private 4 bucket chứa Sổ đỏ/CCCD/ảnh hiện trường, chuyển danh bạ cán bộ khỏi `associationsData.ts` vào bảng DB có RLS.
  - Bật **Supabase MFA (TOTP)** bắt buộc cho tài khoản `admin` và tổ trưởng có quyền xem CCCD đầy đủ.
  - Lưu **Audit Log không thể sửa xóa (append-only)** trên DB cho mọi thao tác xem CCCD, xuất Excel/Word, duyệt cán bộ, phân quyền; bổ sung luồng cư dân gửi yêu cầu xóa/chỉnh sửa dữ liệu cá nhân theo Điều 9 & Điều 16 NĐ 13.

---

## PHẦN 4: BẢN THIẾT KẾ TRIỂN KHAI WAVE 2 — 2 LÀN SONG SONG KHÔNG TRÙNG TỆP (ZERO-OVERLAP BLUEPRINT)

Để tăng tốc tối đa và **triệt tiêu hoàn toàn xung đột Git merge** trong Wave 2, toàn bộ công việc được chia thành **2 làn độc lập hoàn toàn về quyền sở hữu tệp (100% Disjoint File Ownership)** và **không phụ thuộc nhau lúc biên dịch**.

### 4.1. Làn A (`bugfix-polish`) — Vá lỗi sống, trung thực hóa kiến trúc, bảo mật xuất Excel, dữ liệu PCCC/Hội & dọn vệ sinh lint/PWA

**Danh sách tệp độc quyền của Làn A (Làn B KHÔNG ĐƯỢC SỬA):**
1. `public/ota/manifest.json`
2. `public/icons/icon-192.png`, `public/icons/icon-512.png`
3. `eslint.config.js`
4. `api/keepalive.ts`, `api/notifications.ts`
5. `zalo-mini-app/src/components/StaffTab.tsx`
6. `src/components/PlanArchitecture.tsx`
7. `src/components/businesses/FireSafetyAndHostelQrHub.tsx`
8. `src/components/NeighborhoodFunds.tsx`
9. `src/components/HouseholdManagement.tsx`
10. `src/components/BusinessManagement.tsx`
11. `src/components/EnterpriseManagement.tsx`
12. `src/components/FieldReflections.tsx`
13. `src/components/reports/SecurityPatrolLogTab.tsx`
14. `src/components/reports/SpecialSupervisionTab.tsx`
15. `src/components/residents/AgeCohortScannerModal.tsx`
16. `src/components/CitizenManagement.tsx`
17. `src/utils/householdRecognitionUtils.ts`
18. `src/components/PartyBranch.tsx`, `src/page/PartyMemberFormPage.tsx`
19. `src/components/tasks/AttachmentGallery.tsx`
20. `src/components/CommunityEvents.tsx`
21. Tệp test mới riêng của Làn A: `src/__tests__/proAuditBugfixWave2.test.tsx`

**Nhiệm vụ chi tiết của Làn A:**
- **A1 (Live Mojibake & PWA Icons):** Sửa sạch UTF-8 tiếng Việt cho `releaseNotes` trong `public/ota/manifest.json`; xuất lại đúng kích thước chuẩn `192×192` cho `public/icons/icon-192.png` và `512×512` cho `public/icons/icon-512.png` (giảm dung lượng PNG, giữ sắc nét).
- **A2 (PlanArchitecture Honesty — `PRO-02`):** Rà soát và viết lại trung thực Tab *"Bảo mật & Sao lưu"* và các mốc triển khai trong `PlanArchitecture.tsx`: nêu đúng kiến trúc hiện hành (**Vercel Serverless + Supabase Cloud + Leaflet GIS + Capgo OTA**), ghi rõ trạng thái thực tế của MFA, Backup/PITR và tách thành 2 khối minh bạch: **"Đang vận hành (v4.1–v4.2)"** vs **"Lộ trình nâng cấp Enterprise (Phase 3)"**.
- **A3 (ESLint Config & 8 lỗi non-compiler — `PRO-09`):** Thêm `'android'`, `'ios'`, `'ota-dist'`, `'QA_AUDIT'` vào `ignores` của `eslint.config.js`; sửa trọn 8 lỗi không thuộc `set-state-in-effect` (`api/keepalive.ts:388`, `api/notifications.ts:548,1544–1545`, `zalo-mini-app/src/components/StaffTab.tsx:731`, `CitizenManagement.tsx:1473`, `SpecialSupervisionTab.tsx:502`).
- **A4 (Đóng kín Formula Injection 8 tệp + Audit Log Tài chính + Bảng Công khai A4 Không PII — `PRO-06`):**
  - Áp dụng `sanitizeSpreadsheetRow` cho toàn bộ 8 tệp xuất Excel thuộc Làn A (`CitizenManagement`, `HouseholdManagement`, `BusinessManagement`, `EnterpriseManagement`, `FieldReflections`, `SecurityPatrolLogTab`, `SpecialSupervisionTab`, `AgeCohortScannerModal`).
  - Trong `NeighborhoodFunds.tsx`: gắn `recordAuditLog` khi xuất Excel 4 sheet và bổ sung nút **"In Bảng Công khai A4 (Không lộ PII)"** (chỉ hiện tổng thu–chi từng quỹ, danh sách hộ đóng góp ẩn họ tên viết tắt / che mã nhạy cảm, không CCCD/SĐT, đã bọc `escapeHtml` chống XSS).
- **A5 (Chuẩn hóa PCCC, QR Trọ & Mốc Tạm trú Khẩn ≤ 15 ngày — `PRO-03`):**
  - Trong `FireSafetyAndHostelQrHub.tsx`: thống nhất `b.safetyCertified === true`, sửa `b.roomCount` → `b.soPhong`, hiển thị thông báo lỗi rõ khi tải danh sách QR nhà trọ thất bại/offline, thêm cảnh báo **Quá hạn tái kiểm PCCC (> 180 ngày)** từ `inspections?.[0]?.date`, chuyển `xlsx` sang `await import("xlsx")`.
  - Trong `householdRecognitionUtils.ts` & `CitizenManagement.tsx`: thêm cờ `isUrgent15` (`0 <= daysLeft <= 15`) giữ nguyên tương thích ngược `isWarning`, bổ sung bộ lọc nhanh **"Khẩn ≤ 15 ngày"** (hỗ trợ cả URL `?expiry=urgent15` cho Dashboard/Mobile nhảy thẳng vào!), xóa sinh ảnh Unsplash 404 (L1340).
- **A6 (Dọn nút test rác, chống tràn Base64 20MB & trung thực hóa RSVP — `PRO-10`, `PRO-11`):**
  - Gỡ nút `"Gắn mẫu test: [Mẫu PDF] [Mẫu Ảnh]"` (PDF hỏng `JVBERi0xLjQKJ` + stock Unsplash) khỏi `PartyBranch.tsx` & `PartyMemberFormPage.tsx`.
  - Siết tải tệp `PartyBranch.tsx` (dùng `uploadFileToStorageBucket` khi online hoặc giới hạn chặt ≤ 3MB Base64 nếu fallback, không để 20MB làm nổ `localStorage`) và đồng bộ thông báo giới hạn trong `AttachmentGallery.tsx`.
  - Sửa `CommunityEvents.tsx:200` (`handleToggleRsvp`): kiểm tra trạng thái đăng nhập / kết quả `savePortalSetting`, thông báo trung thực *"Đã lưu trên thiết bị"* nếu ở chế độ khách/offline.

---

### 4.2. Làn B (`pro-features`) — 5 Nâng cấp Pro Tác động Cao nhất (Dashboard SLA, Báo cáo Phường, Updater + Offline/Draft, Ctrl+K 9 Phân hệ, Chống Trùng An sinh)

**Danh sách tệp độc quyền của Làn B (Làn A KHÔNG ĐƯỢC SỬA):**
1. `src/utils/operationalAlerts.ts` *(NEW)*
2. `src/utils/periodicReportMetrics.ts` *(NEW)*
3. `src/utils/welfareDuplicateGuard.ts` *(NEW)*
4. `src/hooks/useNetworkStatus.ts` *(NEW)*
5. `src/hooks/useFormDraft.ts` *(NEW)*
6. `src/components/common/NetworkStatusBanner.tsx` *(NEW)*
7. `src/components/Dashboard.tsx`
8. `src/components/mobile/MobileStaffHome.tsx`
9. `src/components/dashboard/PeriodicWordReportModal.tsx`
10. `src/utils/appUpdater.ts`
11. `src/components/common/AppUpdateBanner.tsx`
12. `src/components/SettingsAndPermissions.tsx`
13. `src/components/Sidebar.tsx`
14. `src/components/mobile/MobileUtilitiesHub.tsx`
15. `src/components/common/QuickCommandModal.tsx`
16. `src/components/SocialWelfare.tsx`
17. `src/page/ReportFormPage.tsx`
18. `src/App.tsx`
19. `src/main.tsx`
20. Tệp test mới riêng của Làn B: `src/__tests__/proFeaturesWave2.test.tsx`

*(Lưu ý thiết kế độc lập biên dịch: Làn B tính mốc khẩn tạm trú ≤15 ngày trực tiếp từ `st.daysLeft !== null && st.daysLeft >= 0 && st.daysLeft <= 15` vốn đã có sẵn trong `getTemporaryResidenceExpiryStatus`, không phụ thuộc vào sửa đổi của Làn A ở `householdRecognitionUtils.ts`.)*

**Nhiệm vụ chi tiết của Làn B:**
- **B1 (Smart Operational SLA & Alert Center + Tối ưu Dashboard — `PRO-06`, `PRO-11`, `PRO-12`):**
  - Tạo `src/utils/operationalAlerts.ts`: tính tập trung **Phản ánh 1022 quá hạn SLA / sắp quá hạn** (dùng `getSlaStatus`), **Nhiệm vụ quá hạn deadline** (`deadline < todayIso && status !== "Hoàn thành"`), **Tạm trú quá hạn `<0 ngày`**, **Tạm trú khẩn `≤15 ngày`**, **Tạm trú sắp hạn `16–30 ngày`**, **Cơ sở/Nhà trọ chưa đạt PCCC (`safetyCertified !== true`)**.
  - Hiển thị dải/khối **Trung tâm Cảnh báo SLA & Điều hành Hôm nay** ngay trên `Dashboard.tsx` (Desktop) và `MobileStaffHome.tsx` (Mobile), hỗ trợ bấm 1 chạm mở đúng phân hệ kèm query filter (`?expiry=expired`, `?expiry=urgent15`, `?expiry=expiring`, `?tab=pccc`, `/dashboard/reports`, `/dashboard/tasks`).
  - Trong `Dashboard.tsx`: bọc `sanitizeSpreadsheetCell` cho toàn bộ `aoa_to_sheet` (L504, 520), chuyển `xlsx` sang `await import("xlsx")`, nâng cấp `handleQuickDownloadForm` dùng `downloadOfficialDocx` chuẩn `.docx` NĐ 30 thay vì `.doc` plain-text giả.
- **B2 (Executive Monthly/Quarterly Ward Report Generator — `PRO-04`):**
  - Tạo `src/utils/periodicReportMetrics.ts`: lọc chính xác dữ liệu **trong kỳ Tháng/Quý/Năm đã chọn** (dựa trên `reportedAt`/`createdAt`, `deadline`/`date`, `paidAt`/`spentAt`) song song với tổng lũy kế; tính đủ tạm trú quá hạn, tạm trú ≤15N, phản ánh quá hạn SLA, nhiệm vụ quá hạn, PCCC đúng chuẩn (`safetyCertified === true`), An sinh & Chúc thọ tròn tuổi.
  - Nâng cấp `PeriodicWordReportModal.tsx`: hiển thị thẻ đối chiếu **Trong kỳ vs Lũy kế**, bổ sung nút **Xem trước & In A4 (1 chạm)** chuẩn thể thức NĐ 30/2020/NĐ-CP (escaped HTML an toàn), chuyển `docx` sang dynamic `await import("docx")`, gắn `getStaffAuthHeaders()` vào `handleAiRefine()` và báo lỗi rõ nếu AI ngoại tuyến.
- **B3 (In-App Manual Updater + Global Network Offline/Online Banner + Field Form Auto-Draft — `PRO-07`, `PRO-08`):**
  - Nâng cấp `src/utils/appUpdater.ts`: cho phép `checkForAppUpdates({ manual: true })` kiểm tra thật cả trên Web (gọi `/api/app-version?platform=web&channel=web&nativeVersion=...&bundleVersion=...`) lẫn Native; bổ sung `lastCheckedAt` và thông tin runtime (`version`, `channel`, `platform`).
  - Tạo `useNetworkStatus.ts` + `NetworkStatusBanner.tsx` và gắn tại `src/main.tsx` (cạnh `AppUpdateBanner`): hiển thị thanh trạng thái nhỏ gọn khi mất kết nối mạng (offline) và thông báo xanh ngắn khi khôi phục kết nối (online).
  - Bổ sung UI kiểm tra cập nhật & phiên bản tại 3 điểm tiếp cận tự nhiên:
    1. Thẻ **"Phiên bản ứng dụng & Kênh cập nhật (OTA / Store / APK)"** kèm nút **"Kiểm tra cập nhật ngay"** trong `SettingsAndPermissions.tsx`.
    2. Dòng phiên bản gọn + nút làm mới cập nhật ở cuối `Sidebar.tsx` (cho mọi cán bộ kể cả không có quyền Admin).
    3. Thẻ phiên bản & nút **"Kiểm tra cập nhật"** ở cuối `MobileUtilitiesHub.tsx` (cho cán bộ & cư dân dùng app điện thoại).
  - Tạo `useFormDraft.ts` và tích hợp vào `src/page/ReportFormPage.tsx`: tự động lưu nháp nội dung phản ánh đang gõ (tiêu đề, mô tả, vị trí, loại sự cố, mức ưu tiên — không lưu ảnh lớn làm đầy storage) vào `localStorage`, hiển thị thanh **"Đã khôi phục bản nháp chưa gửi"** kèm nút xóa nháp và tự dọn sạch sau khi gửi thành công.
- **B4 (Enhanced `Ctrl+K` Global Cross-Module Search — `PRO-11`):**
  - Cập nhật `QuickCommandModal.tsx` và `App.tsx`: truyền thêm `forms`, `newsList`, `communityEvents` vào `<QuickCommandModal>`; tìm kiếm tiếng Việt không dấu xuyên suốt **9 nhóm**: Cư dân (kèm badge quá hạn tạm trú nếu có), Sổ hộ khẩu, Cơ sở KD/Nhà trọ/Doanh nghiệp, Phản ánh 1022 (kèm badge SLA quá hạn), Nhiệm vụ (sửa link sang `getTaskDetailPath(t.id)`), **Biểu mẫu hành chính**, **Tin tức & Sự kiện**, **Cán bộ Chi bộ & Đoàn thể** (`getStoredAssociations()`), Thao tác nhanh & Phân hệ.
- **B5 (Duplicate Welfare/Benefit Guard & Bộ lọc Chúc thọ — `PRO-05`):**
  - Tạo `src/utils/welfareDuplicateGuard.ts`: hàm thuần kiểm tra trùng lặp nhận quà/trợ cấp theo CCCD chuẩn hóa (hoặc tên + địa chỉ nếu thiếu CCCD) trong cửa sổ thời gian (mặc định 60 ngày / cùng năm dương lịch) xuyên suốt các `WelfareCampaign` & `EmergencySupportRecord`, và hàm lọc đối tượng tròn tuổi chúc thọ (70, 75, 80, 85, 90, 95, 100+).
  - Nâng cấp `SocialWelfare.tsx`:
    - `handleCreateCampaign`: mặc định chỉ chọn đối tượng `status === "Đang nhận trợ cấp"` (có chú thích số hồ sơ tạm ngưng/chờ duyệt đã tự loại), dùng ngày hiện tại làm mặc định `camDate`, sinh ID duy nhất chống trùng (`CAM-${Date.now().toString(36).toUpperCase()}`).
    - Hiển thị **Khung Cảnh báo Trùng quà / Trợ cấp** ngay trong modal Lập đợt quà và modal Cứu trợ khẩn cấp, kèm nút 1 chạm **"Loại bỏ người đã nhận khỏi đợt này"** hoặc đánh dấu xác nhận cấp bổ sung có ghi `recordAuditLog`.
    - Validate `emgAmount >= 0` hợp lệ.
    - Thêm bộ lọc nhanh **"Chúc thọ tròn tuổi năm nay"** & nút **"In Danh sách Chúc thọ A4"** trang trọng (escaped HTML an toàn).

---

### 4.3. Kế hoạch Kiểm chứng Chất lượng Wave 3 (Verification Gate sau khi gộp Làn A + Làn B)

1. **Kiểm tra tĩnh & biên dịch:** `npx tsc --noEmit` (0 lỗi), `npm run lint:eslint` (0 lỗi ở cấu hình + 0 lỗi non-compiler + thời gian chạy `< 45s`), `npm run build` (PASS, kiểm chứng `vendor-xlsx` & `vendor-docx` không tải eager trên `/` và `/dashboard`).
2. **Kiểm thử tự động:** `npm run test:vitest` (toàn bộ 209+ tests cũ PASS + bổ sung ≥ 25 unit/integration tests mới từ `proAuditBugfixWave2.test.tsx` và `proFeaturesWave2.test.tsx`), `npm test` (16/16 PASS), `zalo-mini-app` `tsc --noEmit` (0 lỗi).
3. **Kiểm chứng thực địa trên trình duyệt thật (Desktop 1440px & Mobile 390px):**
   - Kiểm tra `/api/app-version` trả JSON tiếng Việt chuẩn không Mojibake; bấm nút *"Kiểm tra cập nhật ngay"* trên Settings, Sidebar và Mobile Hub.
   - Giả lập `offline` -> thấy `NetworkStatusBanner`, nhập dở form Phản ánh 1022 -> reload -> khôi phục nháp thành công.
   - Kiểm tra Dashboard SLA Alert Center, Báo cáo Định kỳ đổi Tháng/Quý thay đổi số liệu thật & mở bản In A4 sạch, `Ctrl+K` tìm ra Biểu mẫu/Tin tức/Đoàn thể/Nhiệm vụ chi tiết, An sinh cảnh báo trùng quà & loại đối tượng tạm ngưng, PCCC nhất quán giữa các tab, PlanArchitecture trung thực, `public/icons/icon-192.png` đúng `192×192` và `icon-512.png` đúng `512×512`.
4. **Kiểm tra vệ sinh Git & Bảo mật:** `git diff` sạch 100% không lộ secrets, không lộ PII cư dân thật, không sửa Production DB/Secrets ngoài phạm vi Wave 2.
