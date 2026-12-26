# BẢN THIẾT KẾ HỆ THỐNG TRANG TỔNG QUAN CÁN BỘ (EXECUTIVE GOV DASHBOARD)

> **Đối tượng áp dụng:** Trang **Tổng quan Điều hành Khu phố 3** dành cho Cán bộ (`D:\khuphothongminh-v4\src\components\Dashboard.tsx` & `src\components\dashboard\GovDashboardCharts.tsx`)  
> **Đồng bộ nhận diện:** Phương án A Hành chính Cơ quan Nhà nước Việt Nam (đã triển khai đồng bộ trên Cổng Cư dân Landing Page `78da48f`).  
> **Cơ sở phương pháp luận & Công cụ đã chạy thực tế:**
> 1. **`ui-ux-pro-max` CLI** (`scripts/search.py --design-system --variance 3 --motion 2 --density 8`, `--domain chart`, `--domain ux`, `--domain color`)
> 2. **`frontend-design`** (Thiết kế 2 bước, dồn điểm nhấn thị giác vào 1 vị trí duy nhất, loại bỏ "SaaS card kit" & màu cầu vồng tùy tiện)
> 3. **`design-system`** (Kiến trúc CSS 3 tầng `Primitive → Semantic → Component`)
> 4. **Chuẩn Hành chính mở trên GitHub:** `alphagov/govuk-frontend`, `uswds/uswds` (U.S. Web Design System), `nextlevelbuilder/ui-ux-pro-max-skill`, `VoltAgent/awesome-design-md`
> 5. **Văn bản pháp lý Việt Nam:** **Nghị định 42/2022/NĐ-CP** (Cung cấp thông tin & dịch vụ công trực tuyến), **Thông tư 22/2023/TT-BTTTT** (Tiêu chuẩn cấu trúc & tiếp cận Cổng TTĐT), **Nghị định 30/2020/NĐ-CP** (Thể thức văn bản báo cáo Word), và **Nghị định 13/2023/NĐ-CP** (Bảo vệ dữ liệu cá nhân — mặc định che CCCD, không rò rỉ PII trên biểu đồ).

---

## 1. Kết quả Chạy thực tế Bộ công cụ `ui-ux-pro-max`

| Trục kiểm tra | Lệnh CLI đã thực thi | Khuyến nghị trọng tâm áp dụng vào Dashboard KP3 |
| :--- | :--- | :--- |
| **Design System** | `--design-system --variance 3 --motion 2 --density 8` | Pattern **Real-Time Operations / Executive Command**, mật độ cao (`density 8/10`), không lạm dụng motion (`2/10`), cấm gradient tím/hồng kiểu AI SaaS. |
| **Chart Domain** | `--domain chart` (`comparison`, `part-to-whole`) | **Bar Chart = WCAG AAA** (hiển thị nhãn giá trị trực tiếp `LabelList`, sắp xếp giảm dần); **Donut Chart = WCAG C** khi đứng một mình ⇒ **BẮT BUỘC đi kèm bảng đối chiếu số liệu + tỷ lệ `%`** để đảm bảo tiếp cận cho người mù màu & trình đọc màn hình. Thư viện đề xuất: **Recharts** (đã cài sẵn `recharts@3.9.2`). |
| **UX Domain** | `--domain ux` | Tương phản tối thiểu **4.5:1**, thứ bậc `h1 → h2 → h3` liền mạch, bảng dữ liệu bọc `overflow-x-auto`, thang chữ chuẩn `12/14/16/18/24/28px`. |
| **Color Domain** | `--domain color "government civic"` | Tông màu công vụ tương phản cao (Navy / Đỏ hành chính / Nền giấy sáng), phân biệt rõ màu trạng thái (Đỏ khẩn cấp, Vàng cảnh báo, Xanh đạt chuẩn). |

---

## 2. Đánh giá Hiện trạng `Dashboard.tsx` & Nâng cấp theo Chuẩn Hành chính

| Hạng mục | Hiện trạng trước nâng cấp | Hạn chế | Giải pháp Thiết kế mới (Phương án A Đồng bộ) |
| :--- | :--- | :--- | :--- |
| **Đầu trang điều hành** | `PageHeader` phẳng trắng đơn giản, 2 nút xanh lá/xám. | Chưa toát lên tính trang nghiêm của Trung tâm Điều hành cơ sở; lệch tông với Cổng Cư dân Phương án A. | **Official Command Banner**: Nền giấy `#FAF8F3`, viền trên Đỏ hành chính `3px` (`#9E1B1E`), chỉ dưới Vàng đồng `2px` (`#C8921F`), tiêu đề `Merriweather` (`.font-gov-serif`), ngày hành chính thực, cán bộ trực và 2 nút xuất báo cáo chuẩn NĐ 30 (`.docx` Đỏ thẫm / `.xlsx` Xanh Công vụ). |
| **Hệ thống Biểu đồ** | **0 biểu đồ tương tác** (chỉ có 1 thanh `<div>` CSS ngang cho Thường trú/Tạm trú). | Cán bộ giao ban không nhìn thấy trực quan cơ cấu độ tuổi, phân bổ phản ánh 1022 theo lĩnh vực, bức tranh PCCC cơ sở hay cán cân Thu–Chi Quỹ. | **4 Biểu đồ Recharts tương tác 100% dữ liệu thật**: (1) Donut Cơ cấu Cư trú + Bảng đối chiếu A11y + Bar ngang Cơ cấu Độ tuổi; (2) Stacked Bar Phản ánh 1022 theo Lĩnh vực & Trạng thái; (3) Bar Cơ sở Kinh tế – Lưu trú – PCCC; (4) Dual Chart Tiến độ Nhiệm vụ KP3 & Cán cân Thu–Chi–Tồn Quỹ Khu phố. |
| **KPI & Thẻ chức năng** | 4 thẻ `StatCard` trộn 4 màu (`emerald`, `indigo`, `blue`, `rose`), bo góc lớn `rounded-2xl`. | Cảm giác giống mẫu quản trị SaaS đại trà. | **4 KPI Hành chính kỷ luật**: Bo góc `6px`, viền mảnh `#D8DCE3`, chỉ báo viền trái `3px` theo đúng ngữ nghĩa (`#0B3B70` Dân cư/Hộ tịch, `#C8921F` Kinh tế/Lưu trú, `#9E1B1E` Tác nghiệp/Cảnh báo), bật `tabular-nums` thẳng hàng. |
| **Bảo mật & Pháp lý** | Đã có che CCCD & audit log Excel. | Cần hiển thị minh bạch tuân thủ NĐ 13/2023 & NĐ 42/2022. | Giữ nguyên che CCCD mặc định, audit log xuất báo cáo, thêm nhãn chuẩn dữ liệu & bảng fallback tiếp cận cho mọi biểu đồ. |

---

## 3. Hệ thống Design Tokens 3 Tầng (`.gov-dashboard-root`)

```css
:root {
  /* Layer 1: Primitive (tái sử dụng chung với Cổng Hành chính Phương án A) */
  --gov-red-700: #9E1B1E;
  --gov-navy-800: #0B3B70;
  --gov-gold-500: #C8921F;
  --gov-green-700: #15803D;
  --gov-paper-50: #F6F5F0;
  --gov-paper-100: #FAF8F3;
  --gov-border-200: #D8DCE3;

  /* Layer 2: Semantic Dashboard Tokens */
  --dash-canvas-bg: var(--gov-paper-50);
  --dash-surface-card: #FFFFFF;
  --dash-surface-subtle: var(--gov-paper-100);
  --dash-primary: var(--gov-navy-800);
  --dash-accent-official: var(--gov-red-700);
  --dash-accent-gold: var(--gov-gold-500);
  --dash-status-ok: var(--gov-green-700);
  --dash-status-warn: #B45309;
  --dash-status-danger: #B91C1C;
  --dash-border: var(--gov-border-200);

  /* Layer 3: Component & Data Visualization Tokens */
  --dash-radius: 6px;
  --dash-card-padding: 16px;
  --dash-chart-1: #0B3B70; /* Thường trú / Doanh nghiệp / Tổng Thu */
  --dash-chart-2: #C8921F; /* Tạm trú / Nhà trọ / Đang xử lý */
  --dash-chart-3: #15803D; /* Đã giải quyết / Hoàn thành / Tồn Quỹ */
  --dash-chart-4: #9E1B1E; /* Quá hạn / Khẩn / Cần rà soát PCCC / Tổng Chi */
  --dash-chart-5: #475569; /* Tạm vắng / Chưa bắt đầu / Khác */
}
```

---

## 4. Kiến trúc Bố cục 5 Tầng (Desktop 12 Cột — Responsive từ 768px đến 1440px+)

```text
+======================================================================================+
| [TẦNG 0 — OFFICIAL COMMAND HEADER] (bg #FAF8F3, top 3px #9E1B1E, bottom 2px #C8921F) |
| PHƯỜNG AN PHÚ • BAN ĐIỀU HÀNH KHU PHỐ 3                        [Báo cáo Word .docx]  |
| BẢNG ĐIỀU HÀNH TỔNG QUAN KHU PHỐ 3 (Merriweather)              [Báo cáo Excel .xlsx] |
| Thứ Bảy, 26/12/2026 · Trực điều hành: [Cán bộ] · Đồng bộ CSDL  [Tra cứu nhanh ⌘K]    |
+======================================================================================+
| [TẦNG 1 — 4 KPI HÀNH CHÍNH CỐT LÕI (Grid 4 cột, viền trái 3px, tabular-nums)]        |
| [1. Tổng Nhân khẩu]  [2. Tổng Hộ Quản lý]  [3. Kinh tế & Lưu trú]  [4. Tác nghiệp]   |
+======================================================================================+
| [TẦNG 2 — BỨC TRANH DÂN CƯ & CẢNH BÁO SLA (7/5 cột)]                                 |
| [7 CỘT: BIỂU ĐỒ 1 — CƠ CẤU CƯ TRÚ (Donut + Bảng A11y) & ĐỘ TUỔI (Bar ngang AAA)]     |
|   + 2 Thẻ đối xứng Sổ Hộ Thường trú (CT01) & Hộ Tạm trú (CT08) bấm lọc trực tiếp     |
| [5 CỘT: TRUNG TÂM CẢNH BÁO NGHIỆP VỤ & SLA (5 đầu mục cảnh báo thời gian thực)]      |
+======================================================================================+
| [TẦNG 3 — PHÂN TÍCH NGHIỆP VỤ CHUYÊN SÂU (2 Biểu đồ 6/6 + 2 Biểu đồ 6/6)]             |
| [6 CỘT: BIỂU ĐỒ 2 — PHẢN ÁNH 1022 THEO LĨNH VỰC & TRẠNG THÁI (Stacked Bar ngang)]    |
| [6 CỘT: BIỂU ĐỒ 3 — KINH TẾ, LƯU TRÚ & TUÂN THỦ PCCC (Vertical Bar + LabelList)]     |
| [6 CỘT: BIỂU ĐỒ 4A — TIẾN ĐỘ NHIỆM VỤ KHU PHỐ 3 (Bar trạng thái + Tỷ lệ %)]          |
| [6 CỘT: BIỂU ĐỒ 4B — CÔNG KHAI THU – CHI – TỒN QUỸ KHU PHỐ (Bar tài chính VNĐ)]      |
+======================================================================================+
| [TẦNG 4 — TÁC NGHIỆP TRONG NGÀY (6/6 cột)]                                           |
| [6 CỘT: NHIỆM VỤ TRỌNG TÂM KP3 (Top 4 ưu tiên)] | [6 CỘT: PHẢN ÁNH 1022 CẦN XỬ LÝ]   |
+======================================================================================+
| [TẦNG 5 — TRA CỨU HỘ THƯỜNG TRÚ & HỘ TẠM TRÚ (Che CCCD mặc định theo NĐ 13/2023)]    |
+======================================================================================+
```
