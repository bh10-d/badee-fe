# WORKFLOW_HISTORY.md — Frontend Repo

> Đọc file này, [ARCHITECTURE.md](./ARCHITECTURE.md) và [DESIGN.md](../DESIGN.md) trước khi bắt đầu task mới trong repo `frontend`.

## Trạng thái hiện tại
- **Giai đoạn:** **HOÀN TẤT CẢ 3 GIAI ĐOẠN** (Login JWT, phân quyền UI Admin/Operator/Renter, Tab Rentals quản lý phiên thuê).
- **Task kế tiếp:** Chạy `npm install && npm run dev` cổng `6000` kết nối với Backend `:6001`.

---

## Lịch sử Task

### [3D Plate TransformControls] Bổ sung kéo thả di chuyển, xoay & phóng to/nhỏ model trên bàn in 3D
- **Ngày:** 2026-11-25
- **Đã thực hiện:** Tích hợp `TransformControls` (có sẵn trong `three`, không cài thêm package) vào [BuildPlate3D.tsx](../src/components/BuildPlate3D.tsx): chế độ `Orbit / Move XY / Rotate / Scale`, nút `Center / Lay Flat (Z=0) / Reset`, thanh nhập số chính xác (`Pos X/Y`, `Rot X/Y/Z`, `Scale %`) đồng bộ 2 chiều với gizmo, tự cập nhật kích thước thật, cảnh báo tràn bàn in (khi kéo lệch ra ngoài mép bàn) và tự tính lại thể tích / gram PLA theo `scale³`.
- **Audit 3 chiều:** Giữ nguyên **Render-on-Demand** (0% CPU/GPU khi không kéo gizmo), tự khóa `OrbitControls` khi đang kéo gizmo, `transform.detach() + transform.dispose()` sạch sẽ khi unmount.

### [3D Build Plate — Hardware Adaptive] Thêm xem 3D `.STL` & `.GCODE` trên bàn in có tự nhận diện cấu hình GPU
- **Ngày:** 2026-11-25
- **Đã thực hiện:**
  - Tạo [gpu-tier.ts](../src/lib/gpu-tier.ts) tự nhận diện cấu hình máy (`WEBGL_debug_renderer_info` + `hardwareConcurrency` + `deviceMemory` + software WebGL) chia 3 mức **Low** (`15MB / 150k tris / dpr 1 / no AA / Single Layer`), **Medium** (`40MB / 450k tris / dpr 1.5`), **High** (`100MB / 1.2M tris / dpr 2`) kèm dropdown cho người dùng tự chỉnh.
  - Tạo [plate-parser.ts](../src/lib/plate-parser.ts) parse `.STL` (Binary + ASCII, đo `X×Y×Z`, tính thể tích `cm³` & ước lượng gram PLA) và `.gcode` (nhóm từng layer vào `Float32Array` có chặn trần segment).
  - Tạo [BuildPlate3D.tsx](../src/components/BuildPlate3D.tsx) và gắn lazy-load (`React.lazy` + `Suspense`) vào tab **3D Plate** trong `PrinterConsoleView.tsx`.
- **Audit 3 chiều:**
  - **Hiệu suất:** `Three.js` tách thành chunk riêng (chỉ tải khi bấm tab **3D Plate**); dùng **Render-on-Demand** (`enableDamping = false`, chỉ vẽ khi kéo chuột/đổi layer → 0% CPU/GPU khi đứng yên); giải phóng sạch `geometry/material/renderer/ResizeObserver` khi đóng tab; probe WebGL trong `gpu-tier.ts` tự gọi `WEBGL_lose_context` ngay sau khi đọc tên GPU.
  - **Bảo mật & An toàn trình duyệt:** Chặn file vượt ngưỡng MB / triangle của GPU tier trước khi cấp phát buffer lớn; chỉ nhận `.stl / .gcode / .gco`; cảnh báo trực quan khi mẫu vượt khổ bàn in (`256×256×256` CC2 / `250×250×260` Kobra X).

### [ElegooSlicer / Anycubic Device Tab UI] Dựng lại `PrinterConsoleView` theo chuẩn Device Tab của ElegooSlicer & Anycubic Slicer Next
- **Ngày:** 2026-11-25
- **Đã thực hiện:**
  - Nâng cấp [PrinterConsoleView.tsx](../src/components/PrinterConsoleView.tsx) theo bố cục **Device Tab** chuẩn OrcaSlicer / ElegooSlicer / Anycubic Slicer Next:
    - Cột trái (`1.35fr`): Khung Camera 16:9 lớn kèm thanh công cụ (`Light`, `Fullscreen`, badge `LIVE/protocol`) + thanh `Print Status` & `Speed Mode` + sub-tabs `Events | Thermal Chart | Calibration`.
    - Cột phải (`1fr`): Bảng nhiệt `Nozzle / Hotbed / Chamber` + Presets + **Vòng điều khiển trục XY đồng tâm** + `Z Axis` + `Extruder Load/Unload` + 3 quạt `Part/Aux/Chamber` + **Khay 4 cuộn nhựa (`Canvas / AMS` hoặc `ACE Pro`)**.
  - Xóa `PrinterDetailDrawer.tsx` cũ không còn dùng (tránh dead code).
- **Audit 3 chiều:** `tsc --noEmit` & `vite build` PASS; giữ 0 emoji thô, tương phản OKLCH chuẩn AntiSlop, `renter` bị ẩn hoàn toàn khối `Axis / Extruder / Fans / Calibration`.

### [Operator Console UI] Khôi phục & Nâng cấp màn điều khiển toàn màn hình kiểu `elegoo-web` (shadcn/ui)
- **Ngày:** 2026-11-25
- **Đã thực hiện:** Tạo [PrinterConsoleView.tsx](../src/components/PrinterConsoleView.tsx) thay cho drawer hẹp khi bấm **Open Console** trên từng máy in: giao diện 2 cột kiểu `elegoo-web` (Print Status + Progress + Layer/ETA + Temperatures + Presets `PLA/PETG/ABS/TPU/Cool` + biểu đồ nhiệt SVG live + Fans & Light + Live Camera + XY/Z Jog Pad + Speed Mode + Maintenance `Self-Check / Auto Level / Vibration / PID Tune` + Event Log), dùng được chung cho cả Elegoo CC2 & Anycubic Kobra X và tự ẩn các lệnh phần cứng nguy hiểm đối với `renter`.
- **Audit 3 chiều:** `tsc --noEmit` PASS, `vite build` PASS; giới hạn mảng `history` tối đa 60 điểm (không leak RAM); mọi thao tác Maintenance & E-Stop đều có `window.confirm`.

### [UI Refactor] Nâng cấp toàn bộ Frontend sang Tailwind CSS v4 + shadcn/ui + AntiSlop
- **Ngày:** 2026-11-25
- **Đã thực hiện:**
  - Cài đặt `tailwindcss`, `@tailwindcss/vite`, `clsx`, `tailwind-merge`, `class-variance-authority` và cấu hình [components.json](../components.json) + alias `@/*`.
  - Tạo bộ primitive chuẩn shadcn/ui trong `src/components/ui/` (`button.tsx`, `badge.tsx`, `card.tsx`, `input.tsx`, `table.tsx`) map trực tiếp sang OKLCH Carbon-Graphite tokens (Dark/Light) trong `src/styles/app.css`.
  - Refactor toàn bộ `LoginView`, `AddPrinterModal`, `PrinterDetailDrawer`, `RentalsTab`, `App.tsx` dùng shadcn/ui: xóa sạch inline `style={{}}` hacks, sửa toàn bộ `<select>`/`<input>` bị vỡ style, thêm Escape-to-close cho Modal/Drawer, đổi port mặc định sang `6100` (tránh `ERR_UNSAFE_PORT` của port `6000`).
- **Audit AntiSlop & 3 chiều:**
  - **AntiSlop Gate:** Không emoji thô (100% `lucide-react` đơn sắc), không gradient tím/indigo, không cards-in-cards, tương phản OKLCH >= 5:1, đủ `:focus-visible`, `:disabled`, `prefers-reduced-motion`, `tabular-nums` cho mọi số liệu.
  - **Hiệu suất:** `tsc --noEmit` PASS, `vite build` PASS (CSS nén chỉ ~4–6 kB, không dùng runtime CSS-in-JS).
  - **Bảo mật & A11y:** Modal/Drawer có `role="dialog"`, `aria-modal="true"`, `Escape` để đóng, ẩn hoàn toàn nút quản trị (`Confirm Bed Clear`, `Home XYZ`, `Remove Printer`, `Queue`, `Orders`) với tài khoản `renter`.

### [Audit Remediation] Đồng bộ phân quyền UI trong `PrinterDetailDrawer`
- **Ngày:** 2026-11-25
- **Phát hiện & đã vá:** `PrinterDetailDrawer.tsx` trước đó vẫn hiển thị các nút chỉ dành cho nhân viên xưởng (`Confirm Bed Clear`, `Home XYZ`, `Remove Printer`) ngay cả với tài khoản `renter`. Đã truyền `userRole` vào drawer và ẩn hoàn toàn các thao tác ngoài quyền hạn của khách thuê.

### [Task P3-2] Màn hình Login, Phân quyền UI theo Role & Tab Rentals
- **Ngày:** 2026-11-25
- **Đã thực hiện:**
  - Thêm `LoginView.tsx` (đăng nhập JWT) và cập nhật `api.ts` tự động gắn `Authorization: Bearer` + tự xóa token khi nhận `401`.
  - Thêm `RentalsTab.tsx` cho Admin/Operator gán phiên thuê (chọn máy, khách thuê, thời lượng, giới hạn nhiệt độ, bật/tắt điều khiển nhiệt) và thu hồi (`Revoke`) tức thì.
  - Cập nhật `App.tsx` phân tách giao diện rõ ràng: Admin/Operator thấy `Fleet / Queue / Orders / Rentals`, còn Renter chỉ thấy `My Printers / My Rentals` và kết nối WebSocket kèm `?token=`.
- **Audit 3 chiều:**
  - **Hiệu suất:** Renter không gọi các API dành cho Admin (`queue`, `orders`, `catalog`, `users`) — tránh request thừa & tránh lỗi 403.
  - **API & N+1:** Các API quản trị chỉ fetch song song qua `Promise.all` khi `user.role` là `admin`/`operator`.
  - **Bảo mật & A11y:** Input đăng nhập có `autoComplete="username"` / `"current-password"`, nút đăng xuất xóa ngay JWT khỏi `localStorage` và ngắt kết nối WS.

### [Task P2-2] Thêm Tab Orders quản lý đơn On-Demand (Approve & Enqueue)
- **Ngày:** 2026-11-25
- **Đã thực hiện:**
  - Bổ sung `PrintOrderRecord` vào `src/types.ts` và `getOrders`, `approveOrder`, `cancelOrder` vào `src/api.ts`.
  - Thêm tab **Orders** trong `src/App.tsx` hiển thị đơn báo giá từ Next.js `/quote`, cho phép nhân viên xưởng bấm **Approve & Queue** để đẩy thẳng vào hàng đợi Farm Pool.
- **Audit 3 chiều:**
  - **Hiệu suất:** `refreshAll()` gọi song song 4 endpoints qua `Promise.all`; không re-render khi WebSocket chỉ cập nhật telemetry máy in.
  - **API & N+1:** 1 request `GET /api/orders` duy nhất trả sẵn thông tin `material`.
  - **Bảo mật & A11y:** Render an toàn qua JSX escaping, tuân thủ bảng màu OKLCH & `tabular-nums` theo `DESIGN.md`.

### [Task 1–2] Khởi tạo React + Vite Console theo `DESIGN.md` & Tách repo độc lập
- **Ngày:** 2026-11-25
- **Đã thực hiện:**
  - Khởi tạo React 19 + Vite (`VITE_WEB_PORT=6000`, `strictPort: true`).
  - Áp dụng [DESIGN.md](../DESIGN.md) (**Impeccable `Operate` mode** + **UI/UX Pro Max** + **AntiSlop**) vào `src/styles/app.css`, `src/App.tsx`, `src/components/AddPrinterModal.tsx`, `src/components/PrinterDetailDrawer.tsx`.
  - Di chuyển toàn bộ `DESIGN.md`, `AGENTS.md`, `README.md`, `.gitignore`, `docs/` vào bên trong `frontend/` để độc lập hoàn toàn.
- **Audit 3 chiều:**
  - **Hiệu suất:** WebSocket nhận `telemetry_batch` gộp từ server, merge qua `Map` trong $O(n)$, KPI dùng `useMemo`, không re-fetch toàn trang trên mỗi gói telemetry.
  - **API & N+1:** Khởi tạo gọi song song `Promise.all` (3 endpoints).
  - **Bảo mật & A11y:** Không dùng `dangerouslySetInnerHTML`, mật khẩu có `type="password"` + `autoComplete="new-password"`, E-Stop & Remove có xác nhận, đủ `:focus-visible`, `:disabled`, `prefers-reduced-motion`, WCAG AA >= 4.5:1.

---

## 2026-11-25 — Semi-Auto Batch Planner UI (Manual Override) & G-code Safety Verification

### Changes
- Created `src/components/BatchPlannerPanel.tsx` and mounted it above the manual orders table in the `Orders` tab (`src/App.tsx`):
  - Renders auto-grouped plates from `GET /api/orders/batch-plan` with a lightweight top-down 2D SVG build plate map, material badge, utilization %, and `Isolated Large Part` indicator.
  - Full **Manual Override**: operators can uncheck any order from a plate before clicking `Approve Plate`, choose a specific pool printer or `Any Pool Printer`, and switch plate presets (`Elegoo CC2 256×256` / `Anycubic Kobra X 250×250`).
- Updated `src/components/BuildPlate3D.tsx` & `src/components/PrinterConsoleView.tsx`:
  - Added `Verify G-code Safety` button calling `POST /api/printers/:id/validate-gcode` for loaded `.gcode` files (`<= 10MB`), displaying PASS/FAIL status, violation list, max nozzle/bed temperatures, estimated print time, and filament grams.
- Updated `src/types.ts` and `src/api.ts` with batch-plan and G-code validation endpoints.

### Verification & 3-Way Audit
- **Build:** `npm run typecheck` + `npx vite build` → 0 errors (`index` 97KB gzip, lazy `BuildPlate3D` 151KB gzip).
- **Performance:** 2D plate preview uses pure inline SVG (zero WebGL overhead); Three.js stays strictly lazy-loaded on the `3D Plate` tab.
- **UI/UX:** Compliant with `DESIGN.md` (shadcn/ui + Tailwind v4, `tabular-nums`, accessible checkboxes/selects, zero raw emojis).

---

## 2026-11-25 — UI Polish: Custom shadcn/ui Primitives & Slicer-Grade 2D PEI Plate

### Changes
- Added custom shadcn/ui primitives `src/components/ui/checkbox.tsx` and `src/components/ui/slider.tsx` to eliminate raw browser checkboxes and range inputs in `BatchPlannerPanel.tsx` and `BuildPlate3D.tsx`.
- Upgraded `src/components/ui/input.tsx` (`Select` with `appearance-none` + Lucide chevron + smart width wrapper), `card.tsx` (`rounded-lg`, elevation shadow), `button.tsx` (`active:scale-[0.98]`), and `src/styles/app.css` (custom dark/light thin scrollbars).
- Upgraded `src/components/BatchPlannerPanel.tsx` with a slicer-style 2D PEI build plate (20mm grid, center crosshair, 15mm safe margin inset, front purge-line indicator, interactive click/hover sync between SVG parts and manual override checklist, and bed utilization bar).

### Verification
- `npm run typecheck` + `npx vite build` → 0 errors (`index` 98 KB gzip, lazy `BuildPlate3D` 151 KB gzip).

---

## 2026-11-25 — Admin Multi-Brand LAN Scanner in AddPrinterModal

### Changes
- Updated `src/components/AddPrinterModal.tsx`, `src/api.ts`, `src/types.ts`, and `src/App.tsx`:
  - Added Admin-only **Multi-Brand LAN Scanner** panel at the top of `AddPrinterModal` with optional private `/24` subnet override and **Scan LAN** trigger (`POST /api/printers/discover`).
  - Displays discovered Elegoo & Anycubic printers with Brand, Model, IP, Serial Number, Firmware, `Registered` status badge, and 1-click **Use Printer** auto-fill into the setup form below.

### Verification
- `npm run typecheck` + `npx vite build` → 0 errors (`index` 99 KB gzip, lazy `BuildPlate3D` 151 KB gzip).

---

## 2026-11-25 — Admin Devices Governance Tab (Admit, Enable/Disable, Mode, Remove)

### Changes
- Created `src/components/AdminDevicesTab.tsx` and mounted it as the Admin-only **Devices** tab in `src/App.tsx`:
  - **Discover & Admit to Farm:** Scan LAN for Elegoo/Anycubic printers and admit any new printer into the Farm in 1 click (with selectable default mode `Pool` / `Rental` / `Maintenance`).
  - **Farm Access Governance:** Toggle `Allowed in Farm` ↔ `Excluded` (`PATCH /api/printers/:id` `{ isEnabled }`) — backend `PrinterRegistryService` immediately disconnects/reconnects the driver and excludes disabled printers from batching/pool dispatch.
  - **Inline Operating Mode & Removal:** Switch `Pool / Rental / Maintenance` inline or permanently remove printers (`DELETE /api/printers/:id`) with confirmation.
- Added `api.updatePrinter()` in `src/api.ts` and visual `Excluded` indicator on disabled printer cards in the `Fleet` tab.

### Verification
- `npm run typecheck` + `npx vite build` → 0 errors (`index` 100.8 KB gzip, lazy `BuildPlate3D` 151.2 KB gzip).

---

## 2026-11-25 — Clarify Farm Access Status/Action & Add Elegoo CC1 Build Volume

### Changes
- Updated `src/components/AdminDevicesTab.tsx`: separated `Active` / `Excluded` status badge from explicit `Exclude` / `Allow` action button so Admins do not accidentally exclude newly admitted printers.
- Updated `src/components/BuildPlate3D.tsx`: mapped `elegoo/cc1` to `256×256×256mm` build volume alongside `cc2`.

### Verification
- `npm run typecheck` + `npx vite build` → 0 errors.
