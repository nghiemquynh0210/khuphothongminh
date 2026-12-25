# BẢN THIẾT KẾ HỆ THỐNG GIAO DIỆN LANDING PAGE PHONG CÁCH HÀNH CHÍNH CƠ QUAN NHÀ NƯỚC

> **Đối tượng áp dụng:** Cổng Thông tin & Dịch vụ Cư dân số **Khu phố 3, Phường An Phú, TP. Hồ Chí Minh** (`D:\khuphothongminh-v4`, live tại `https://bdhkp3.vercel.app/`)  
> **Cơ sở phương pháp luận (Design Skills + GitHub Open-Source + Chuẩn pháp lý VN):**
> 1. **`nextlevelbuilder/ui-ux-pro-max-skill`** (đã chạy CLI `--design-system --variance 3 --motion 2 --density 5` & `--domain ux`)
> 2. **`anthropics/skills` (`frontend-design`)** (thiết kế 2 bước, chống "AI SaaS slop", kỷ luật thị giác & chữ viết)
> 3. **`design-system` (3-layer tokens)** & **`VoltAgent/awesome-design-md`** (định dạng `DESIGN.md` làm chuẩn duy nhất cho code)
> 4. **Hệ chuẩn Cổng Chính phủ quốc tế & Việt Nam:** `alphagov/govuk-frontend`, `uswds/uswds` (U.S. Web Design System), **Nghị định 42/2022/NĐ-CP** và **Thông tư 22/2023/TT-BTTTT** (Tiêu chuẩn Cổng TTĐT cơ quan nhà nước Việt Nam).

---

## 1. Phân tích Kho Design Skills & Design System trên GitHub phù hợp nhất

| Kho GitHub / Skill | Vai trò cụ thể cho bài toán Landing Page Hành chính | Trạng thái trên máy |
| :--- | :--- | :--- |
| **`nextlevelbuilder/ui-ux-pro-max-skill`** | Sinh hệ thống token (màu, chữ, khoảng cách, mật độ), checklist WCAG AA/AAA (`>= 4.5:1`), chống anti-pattern SaaS (cấm gradient tím/hồng, cấm animation rườm rà). | **Đã cài sẵn** (`ui-ux-pro-max`) |
| **`anthropics/skills` → `frontend-design`** | Nguyên tắc thẩm mỹ có chủ đích theo đúng miền nghiệp vụ (hành chính công), loại bỏ bố cục "thẻ SaaS bo tròn rập khuôn" & copywriting bán hàng. | **Đã cài sẵn** (`frontend-design`) |
| **`design-system` & `design-md`** (`VoltAgent/awesome-design-md`) | Kiến trúc 3 tầng token (`Primitive → Semantic → Component`) viết trong `DESIGN.md` để tái sử dụng đồng bộ giữa Web, Mobile & Desktop Offline. | **Đã cài sẵn** (`design-system`, `design-md`) |
| **`alphagov/govuk-frontend`** & **`uswds/uswds`** | Chuẩn mực vàng toàn cầu cho cổng dịch vụ công: phân cấp tiêu đề rõ ràng, đường viền sắc nét thay cho bóng mờ dày, nút bấm hành động rõ ràng, tiếp cận người cao tuổi/khuyết tật (`A-/A+`, `Skip to main content`, phím `Tab` liền mạch). | Tham chiếu chuẩn |

---

## 2. Đánh giá Hiện trạng Landing Page KP3 (`CitizenLandingPage.tsx`) vs. Chuẩn Hành chính Nhà nước

| Tiêu chí | Hiện trạng (`v4.2.0` đang chạy) | Điểm chưa đạt chất "Hành chính Nhà nước" | Hướng tái thiết kế |
| :--- | :--- | :--- | :--- |
| **Đầu trang (Header & Masthead)** | Navbar trắng mỏng 64px (`backdrop-blur`), logo nhỏ bên trái kiểu ứng dụng SaaS. | Thiếu **Dải Tiện ích Hành chính** (ngày giờ VN, liên kết cấp trên, chỉnh cỡ chữ `A-/A+`) và thiếu **Quốc hiệu / Masthead trang nghiêm** 2 cấp đơn vị. | Xây dựng **3 tầng Đầu trang Hành chính chuẩn VN**: (1) Top Utility Bar xanh thẫm/đỏ thẫm → (2) Masthead trang nghiêm (Biểu trưng + Tên đơn vị 2 cấp + Khẩu hiệu hành chính) → (3) Thanh Menu ngang nền Đỏ thẫm/Xanh Quốc gia chữ trắng sắc nét. |
| **Bảng màu & Hình khối** | Nút dịch vụ trộn 5 màu pastel (`rose-50`, `emerald-50`, `teal-50`, `blue-50`), bo tròn `rounded-2xl` lớn, banner Zalo dùng gradient xanh–tím `from-blue-700 via-indigo-700`. | Rất giống trang startup/SaaS; banner Zalo gradient tím chói mắt nằm chắn ngay đầu trang trước tin tức chính thống. | Siết về **4 màu Hành chính Việt Nam chuẩn mực**: Đỏ Quốc kỳ thẫm (`#9E1B1E`), Xanh Hành chính (`#0B3B70`), Vàng đồng điểm nhấn (`#C8921F`), Nền giấy trắng ngà (`#F7F6F2` / `#FFFFFF`). Bo góc gọn sắc nét (`4px–8px`), kẻ khung `1px` minh bạch thay vì bóng đổ nặng. |
| **Typography** | 1 font `Inter` duy nhất (`src/index.css` ép `.font-serif` về `Inter`). | Các tiêu đề Masthead và Bản tin điều hành thiếu độ trang nghiêm của báo chí/công văn hành chính. | Kết hợp **2 họ chữ chuẩn tiếng Việt**: **`Merriweather`** (hoặc `Noto Serif`) riêng cho Masthead & Tiêu đề bản tin lớn + **`Be Vietnam Pro` / `Inter`** cho nội dung, biểu mẫu, bảng số liệu (bật `tabular-nums` thẳng cột). |
| **Bố cục (Layout)** | Xếp dọc 1 cột đơn (Thanh tìm kiếm → Banner Zalo → Tin tức → 3 thẻ Sự kiện). | Người dân phải cuộn sâu mới thấy biểu mẫu, lịch tiếp dân và số liệu địa bàn; không giống cấu trúc Cổng TTĐT (`chinhphu.vn` / `dichvucong.gov.vn`). | **Bố cục Cổng TTĐT 12 cột (8/4 trên Desktop, 1 cột sạch trên Mobile)**: Khối Tin tiêu điểm (8 cột) song song Khối Dịch vụ công 1 chạm (4 cột); Khối Văn bản–Biểu mẫu & Lịch tiếp dân song song Số liệu công khai & Kênh Zalo OA/Mini App. |
| **Chuẩn Nghị định 42/2022 & Thông tư 22/2023** | Footer đã có địa chỉ, email, link Đảng ủy Phường. | Chưa có công cụ **tăng/giảm cỡ chữ (`A- / A+`)** cho người cao tuổi, chưa hiển thị rõ **Người chịu trách nhiệm nội dung**, **Liên kết Cổng DVC Quốc gia / TP.HCM / 1022**, và **Khối Văn bản – Biểu mẫu dạng bảng hành chính**. | Bổ sung đầy đủ các thành phần chuẩn TT 22/2023 & NĐ 42/2022 vào Top Bar, Sidebar liên kết và Footer (vẫn giữ rõ tuyên bố vận hành cấp Khu phố minh bạch). |

---

## 3. Hệ thống Design Tokens 3 Tầng (Phong cách Hành chính Cơ quan Nhà nước Việt Nam)

### 3.1. Bảng màu 2 Phương án để Chủ dự án chọn

#### Phương án A (Khuyến nghị): **Đỏ Quốc kỳ Thẫm + Vàng Đồng + Nền Giấy Hành chính** *(Chuẩn Cổng Chính phủ `chinhphu.vn`, Cổng Đảng ủy `danguy.phuonganphu.gov.vn`, `dichvucong.gov.vn`)*
- **Đỏ Hành chính chủ đạo (`--gov-primary`):** `#9E1B1E` *(Hover: `#7F1518` — tỷ lệ tương phản với chữ trắng `#FFFFFF` đạt **8.1:1 — WCAG AAA**)*
- **Vàng Đồng Quốc huy (`--gov-gold`):** `#C8921F` *(dùng cho đường chỉ phân cách `2px`, viền active menu, biểu trưng)*
- **Xanh Công vụ bổ trợ (`--gov-navy`):** `#0B3B70` *(dùng cho liên kết dịch vụ công, huy hiệu xác thực, footer/header phụ)*
- **Nền trang giấy sáng (`--gov-surface-page`):** `#F6F5F0` *(nhẹ dịu mắt, giảm chói cho người lớn tuổi đọc tin)*
- **Nền khối nội dung (`--gov-surface-card`):** `#FFFFFF` với viền mảnh `#D8DCE3`
- **Chữ chính (`--gov-ink`):** `#111827` *(tương phản **16.7:1**)* | Chữ phụ (`--gov-ink-muted`): `#4B5563` *(tương phản **7.0:1**)*

#### Phương án B: **Xanh Hành chính Đô thị (`#0B3B70`) + Vàng Đồng (`#C8921F`) + Đỏ Nhấn Thông báo Khẩn (`#B91C1C`)** *(Chuẩn UBND TP.HCM `hochiminhcity.gov.vn` & Đô thị thông minh)*
- Phù hợp nếu muốn đồng nhất tuyệt đối tông **Xanh Navy `#073B72` / `#005BAC`** hiện đang dùng bên trong Dashboard Cán bộ.

### 3.2. Typography (2 họ chữ tiếng Việt sắc nét)
- **Tiêu đề Masthead & Tin tiêu điểm (`--font-gov-serif`):** `"Merriweather", "Noto Serif", Georgia, serif` — trọng lượng `700`/`900`, `line-height: 1.35`, tạo độ trang nghiêm chuẩn văn bản/báo chí nhà nước.
- **Nội dung, Menu, Bảng biểu, Biểu mẫu (`--font-gov-sans`):** `"Be Vietnam Pro", "Inter", system-ui, sans-serif` — thiết kế tối ưu dấu tiếng Việt, `font-size` tối thiểu `15px` cho thân bài, `line-height: 1.6`, bật `font-variant-numeric: tabular-nums` cho mọi ngày tháng & số liệu.
- **Hỗ trợ tiếp cận người cao tuổi:** Nút `A-` / `A` / `A+` trên Top Bar đổi `font-size` gốc (`95%` / `100%` / `112%`) mượt mà, không vỡ bố cục.

### 3.3. Kiến trúc CSS 3 Tầng (Primitive → Semantic → Component)
```css
:root {
  /* Layer 1: Primitive */
  --gov-red-700: #9E1B1E;
  --gov-red-800: #7F1518;
  --gov-navy-800: #0B3B70;
  --gov-gold-500: #C8921F;
  --gov-paper-50: #F6F5F0;
  --gov-border-200: #D8DCE3;

  /* Layer 2: Semantic */
  --portal-brand: var(--gov-red-700);
  --portal-brand-hover: var(--gov-red-800);
  --portal-accent-gold: var(--gov-gold-500);
  --portal-civic-blue: var(--gov-navy-800);
  --portal-bg: var(--gov-paper-50);
  --portal-card-bg: #FFFFFF;
  --portal-border: var(--gov-border-200);

  /* Layer 3: Component */
  --portal-radius: 6px; /* Gọn sắc nét hành chính, không bo 20px kiểu SaaS */
  --portal-nav-height: 44px;
  --portal-section-border-top: 3px solid var(--portal-brand);
}
```

### 3.4. Tự kiểm tra theo `frontend-design` (Pass 2 Critique)
- **Điểm nhấn duy nhất (Spend boldness in one place):** Dồn trọn uy tín thị giác vào **Masthead Hành chính 3 tầng + Thanh điều hướng Đỏ thẫm viền Vàng đồng**. Toàn bộ phần thân dưới giữ nền trắng sạch, đường kẻ bảng rõ ràng, khoảng trắng kỷ luật.
- **Cắt bỏ hoàn toàn "AI SaaS slop":**
  - Loại bỏ banner gradient xanh–tím `from-blue-700 via-indigo-700`.
  - Loại bỏ nút pill đa sắc rực rỡ, hiệu ứng nhấp nháy/slide-up từng thẻ.
  - Không dùng icon emoji trang trí; chỉ dùng Lucide SVG nét đồng nhất `1.75px`.
  - Chuyển động chỉ xuất hiện ở phản hồi tương tác thật (hover link/tab `150ms`, mở modal/drawer, tôn trọng `prefers-reduced-motion`).

---

## 4. Khung Bố cục Trang Chủ Landing Page (ASCII Wireframe 12 Cột — Desktop)

```text
+======================================================================================+
| [TOP UTILITY BAR — nền #7F1518 hoặc #072A54, chữ trắng 12px]                         |
| Thứ Sáu, 26/12/2026 | Liên kết: Đảng ủy P. An Phú ↗ · DVC Quốc gia ↗ · 1022 TP.HCM ↗ |
|                                                Cỡ chữ: [A-] [A] [A+] | [Cổng Cán bộ] |
+======================================================================================+
| [OFFICIAL MASTHEAD — nền trắng ngà #FAF8F3, chỉ vàng đồng #C8921F 2px bên dưới]      |
|  (Biểu trưng KP3)  ỦY BAN NHÂN DÂN PHƯỜNG AN PHÚ • THÀNH PHỐ HỒ CHÍ MINH             |
|                    CỔNG THÔNG TIN ĐIỆN TỬ BAN ĐIỀU HÀNH KHU PHỐ 3                    |
|                    Công khai · Minh bạch · Phục vụ Nhân dân        [Ô Tra cứu nhanh] |
+======================================================================================+
| [PRIMARY NAV BAR — nền Đỏ #9E1B1E (PA A) / Xanh #0B3B70 (PA B), chữ trắng, sắc nét]  |
| TRANG CHỦ | TIN TỨC - SỰ KIỆN | DỊCH VỤ & BIỂU MẪU | PHẢN ÁNH 1022 | LỊCH | GIỚI THIỆU|
+======================================================================================+
| [DẢI THÔNG BÁO KHẨN / CHỈ ĐẠO MỚI — nền vàng nhạt #FEF9E7, viền #EBD088]             |
| [THÔNG BÁO] Lịch tiếp dân & Hướng dẫn gia hạn tạm trú trực tuyến qua VNeID/CT01...    |
+======================================================================================+

+------------------------------------------------------+-------------------------------+
| [8 CỘT TRÁI — TIN TỨC ĐIỀU HÀNH & TIÊU ĐIỂM]         | [4 CỘT PHẢI — DỊCH VỤ CÔNG]   |
| ━━━ TIN TỨC - SỰ KIỆN NỔI BẬT           Xem tất cả ▸ | ━━━ DỊCH VỤ CƯ DÂN TRỰC TUYẾN |
| +----------------------------+---------------------+ | [1] Gửi / Tra cứu Phản ánh1022|
| |                            | • Tin điều hành 2   | | [2] Tải Biểu mẫu Cư trú (CT01)|
| |  [Ảnh 16:9 Tin tiêu điểm]  |   (25/12/2026)      | | [3] Khai báo Lưu trú QR Trọ |
| |                            | • Tin điều hành 3   | | [4] Lịch Tiếp dân & Họp KP3 |
| |  Tiêu đề Serif trang trọng |   (24/12/2026)      | | [5] Danh bạ Ban Điều hành   |
| |  Tóm tắt 2 dòng + Ngày     | • Tin điều hành 4   | | [6] Bản đồ số Địa bàn GIS   |
| |  (có badge Video YouTube)  | • Tin điều hành 5   | +-----------------------------+
| +----------------------------+---------------------+ | [ĐƯỜNG DÂY NÓNG HÀNH CHÍNH]   |
|                                                      | Trực Ban Điều hành & CSKV KP3 |
+------------------------------------------------------+-------------------------------+

+---------------------------------------------+----------------------------------------+
| [7 CỘT TRÁI — BIỂU MẪU & LỊCH CÔNG TÁC]     | [5 CỘT PHẢI — CÔNG KHAI & KÊNH SỐ]     |
| ━━━ VĂN BẢN & BIỂU MẪU HÀNH CHÍNH           | ━━━ THỐNG KÊ ĐỊA BÀN KHU PHỐ 3         |
| +--------+-------------------------+------+ | [Hộ dân] [Nhân khẩu] [Tổ DP] [1022 %]  |
| | Mã hiệu| Tên biểu mẫu / Thủ tục  | Tải  | +----------------------------------------+
| | CT01   | Tờ khai thay đổi cư trú | [PDF]| | ━━━ KÊNH SỐ CHÍNH THỨC (ZALO & APP)    |
| | CT08   | Xác nhận thông tin CT   | [DOC]| | [QR] Zalo Mini App KP3 · Zalo OA       |
| +--------+-------------------------+------+ | [Mở Zalo Mini App] [Tải App Android]   |
|                                             +----------------------------------------+
| ━━━ LỊCH TIẾP DÂN & SỰ KIỆN CỘNG ĐỒNG       | ━━━ LIÊN KẾT CƠ QUAN CẤP TRÊN          |
| [26/12] 08:00 · Lịch tiếp dân trực KP3      | • Không gian số Đảng ủy P. An Phú ↗    |
| [28/12] 14:00 · Họp giao ban Tổ dân phố     | • Cổng Dịch vụ công Quốc gia ↗         |
| [30/12] 07:30 · Tiêm chủng mở rộng          | • Cổng TTĐT & 1022 TP. Hồ Chí Minh ↗   |
+---------------------------------------------+----------------------------------------+

+======================================================================================+
| [OFFICIAL FOOTER — nền #0B3B70 (hoặc #7F1518), viền trên vàng đồng 3px]              |
| Cột 1 (Thông tư 22/2023): Đơn vị vận hành, Người chịu trách nhiệm nội dung, Trụ sở,  |
|       Điện thoại, Email chính thức, Giờ làm việc.                                    |
| Cột 2: Chuyên mục chính & Liên kết Cổng thông tin cấp trên.                          |
| Cột 3: Kênh Zalo OA (QR), Bảo vệ dữ liệu NĐ 13/2023/NĐ-CP, Nút Cổng Cán bộ.          |
| ------------------------------------------------------------------------------------ |
| Ghi rõ nguồn khi phát hành lại thông tin · Cổng cộng đồng Ban Điều hành Khu phố 3.   |
+======================================================================================+
```

---

## 5. Phạm vi Chỉnh sửa Dự kiến (Bảo toàn 100% Nghiệp vụ & Dữ liệu hiện hữu)

Khi triển khai lên `D:\khuphothongminh-v4`, **KHÔNG đụng tới Dashboard Cán bộ (`/dashboard/*`) hay API/Supabase**, chỉ nâng cấp sạch lớp giao diện Cổng Cư dân:
1. `index.html` & `src/index.css`: Nạp thêm font **`Merriweather`** & **`Be Vietnam Pro`** (giữ `Inter` fallback), mở lớp `.font-gov-serif`, bổ sung 3 tầng CSS token `--portal-*` và cơ chế tăng/giảm cỡ chữ `data-font-scale`.
2. `src/components/landing/CitizenHeader.tsx`: Tái thiết kế thành **Header Hành chính 3 tầng** (Top Utility Bar + Official Masthead + Thanh Menu ngang sắc nét + Drawer Mobile gọn sạch).
3. `src/components/CitizenLandingPage.tsx`: Chuyển trang chủ (`activeRoute === "all"`) sang **bố cục Cổng TTĐT 12 cột (8/4 + 7/5)** với Dải thông báo khẩn, Khối Tin tiêu điểm (kèm phát video YouTube tuyên truyền sẵn có), Khối 6 Dịch vụ công 1 chạm, Bảng Văn bản–Biểu mẫu, Lịch công tác, Số liệu địa bàn công khai, và Kênh Zalo/App gọn ở cột phải.
4. `src/components/landing/CitizenFooter.tsx`: Chuẩn hóa thông tin chân trang theo **Thông tư 22/2023/TT-BTTTT** (thêm Người chịu trách nhiệm nội dung, Liên kết Cổng DVC Quốc gia / TP.HCM / 1022, quy định trích dẫn nguồn).
5. Kiểm thử hồi quy `tsc`, `vitest`, `npm run build` và chụp ảnh kiểm chứng trên cả Desktop (`1440px`), Tablet (`768px`) và Mobile (`390px`).
