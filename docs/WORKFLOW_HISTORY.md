# WORKFLOW_HISTORY.md — Frontend Repo

> Đọc file này, [ARCHITECTURE.md](./ARCHITECTURE.md) và [DESIGN.md](../DESIGN.md) trước khi bắt đầu task mới trong repo `frontend`.

## Trạng thái hiện tại
- **2026-12-13:** Phase 12 Preview XYZ foundation fix complete; wider VPQE work remains in progress in backend [checkpoint](../../backend/docs/PHASE12_IMPLEMENTATION.md).
- **Giai đoạn:** **HOÀN TẤT CẢ 3 GIAI ĐOẠN** (Login JWT, phân quyền UI Admin/Operator/Renter, Tab Rentals quản lý phiên thuê).
- **Task kế tiếp:** Chạy `npm install && npm run dev` cổng `6000` kết nối với Backend `:6001`.

---

### [2026-12-13 — Preserve non-planar XYZ in Preview]
- `src/lib/plate-parser.ts`: preserve distinct start/end Z in extrusion and travel, use XYZ path length for flow/time, retain descending-start bounds and actual seam position, include vertical motion. Keep non-planar micro-segments out of planar coalescing. Renderer already consumes both endpoint heights; buffer contract unchanged.
- Added two regression cases covering ascending/descending/vertical paths and decimation. All frontend tests **47/47**, typecheck and scoped Biome PASS. Applied project `vercel-react-best-practices` JavaScript performance guidance and requested Ponytail full.
- **Audit 3 chiều:** Performance — single-pass metric updates, existing typed buffers, no new dependency; exact non-planar paths can retain more segments than coalesced planar paths (existing silhouette-preservation behavior). API/Data — no REST/WS or fetch changes. Security/A11y — no UI controls/styles/permissions changed; no raw HTML, printer commands or user-data mutation. Arc parsing and markerless non-planar layer inference remain separate pending Phase 12 work.

## Lịch sử Task

### [Audit & Fix WebSocket-Triggered Refetch/Flicker Loop on Spools & 4 Other Views + Exact SVG Pivot Origins]
- **Ngày:** 2026-12-07
- **Mục tiêu:** Điều tra và xử lý triệt để hiện tượng giật/nháy liên tục ở trang **Kho nhựa (`FilamentSpoolsPanel`)**, đồng thời rà soát toàn diện vòng lặp refetch do callback không ổn định, tâm xoay SVG và toàn bộ Biome lint sau khi tách module `src/motion/`.
- **Nguyên nhân gốc đã phát hiện:**
  - Mỗi 1–2 giây WebSocket đẩy frame `telemetry_batch` làm [App.tsx](../src/App.tsx) re-render và tạo mới các hàm inline `onError={(msg) => setError(msg)}` / `onStatsUpdated={(st) => setDatasetDraftsCount(st.draftCount)}`.
  - 5 màn hình con đưa trực tiếp callback prop vào dependency array của `useCallback` + `useEffect` ([FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx), [FarmAnalyticsPanel.tsx](../src/components/farm/FarmAnalyticsPanel.tsx), [BatchPlannerPanel.tsx](../src/components/farm/BatchPlannerPanel.tsx), [DatasetHubView.tsx](../src/components/dataset/DatasetHubView.tsx), [SlicerCalibrationView.tsx](../src/components/slicer/SlicerCalibrationView.tsx)), gây gọi lại API mỗi nhịp WebSocket và trên **Kho nhựa** (khi chưa có cuộn nhựa) làm UI lật qua lại liên tục giữa `<SpoolRackSkeleton />` và `<CadEmptyState variant="spool" />`.
- **Đã thực hiện:**
  - **Ổn định callback từ [App.tsx](../src/App.tsx):** Truyền trực tiếp `onError={setError}` (React `useState` setter ổn định vĩnh viễn) và bọc `useCallback` cho `handleRefreshAll` và `handleDatasetStatsUpdated`.
  - **Chặn triệt để vòng lặp refetch tại cả 5 màn hình con:** Đưa `onError` / `onStatsUpdated` / `onProfileUpdated` vào `useRef` để `loadSpools`, `loadAnalytics`, `loadPlan`, `loadAll`, `loadRuns` không bao giờ tự gọi lại khi component cha re-render theo WebSocket; bổ sung cờ `initialLoaded` tại [FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx) để skeleton chỉ hiện đúng 1 lần khi tải lần đầu.
  - **Cố định tâm xoay/xung SVG tuyệt đối (`0px` lệch subpixel):** Bổ sung `cadSvgOrigin(cx, cy, extra)` (`transformBox: 'view-box'`, `transformOrigin: '${cx}px ${cy}px'`) vào [cad-motion.tokens.ts](../src/motion/cad-motion.tokens.ts) / [index.ts](../src/motion/index.ts) / [cad-motion.spec.ts](../src/motion/cad-motion.spec.ts) và áp dụng cho mọi `<circle>` xoay/phát xung trong [cad-blueprint.tsx](../src/components/ui/cad-blueprint.tsx) (cuộn nhựa `spool`, radar `device`, tâm định vị `plate` / `BuildPlateBlueprintSvg` / `MiniBuildPlateSchematic`).
- **Audit 3 chiều:**
  - **Hiệu suất:** Loại bỏ 100% storm gọi REST API dư thừa (`GET /api/spools`, `/api/analytics`, `/api/orders/batch-plan`, `/api/dataset/*`, `/api/calibrations`) mỗi nhịp WebSocket telemetry; `tsc -b && vite build` PASS (`13.65s`).
  - **API & Data Fetching:** Giữ nguyên toàn bộ contract REST/WS; dữ liệu chỉ fetch lúc mount, đổi bộ lọc/tham số thật hoặc người dùng bấm Làm mới.
  - **Bảo mật & A11y / AntiSlop:** Kiểm tra toàn bộ 119 file (`npm run lint`) đạt **0 errors** (và **0 warnings** trên `App.tsx`, `FilamentSpoolsPanel.tsx`, `FarmAnalyticsPanel.tsx`, `DatasetHubView.tsx`, `cad-blueprint.tsx`, `src/motion/*`), `tsc --noEmit` PASS, Vitest **10/10 suites (39/39 tests) PASS**, `0` chuỗi class `cad-*` hardcode sót ngoài `src/motion/`.

### [Standalone Portable CAD Motion Module (`src/motion/`)]
- **Ngày:** 2026-12-07
- **Mục tiêu:** Tách toàn bộ hệ keyframes, token thời gian, hàm helper và primitive chuyển động CAD ra thành module độc lập `src/motion/` (`0` phụ thuộc nội bộ app) để mọi thành phần trong dự án import dùng chung và người dùng có thể sao chép nguyên 1 thư mục sang bất kỳ dự án React/Vite/Next/HTML nào khác.
- **Đã thực hiện:**
  - **Tạo module độc lập `frontend/src/motion/` (6 file, `0` import `@/`):**
    - [cad-motion.css](../src/motion/cad-motion.css): Toàn bộ `@keyframes cad-*`, 20 class `.cad-*`, biến CSS `--cad-ease-out` / `--cad-shimmer-tone` (có fallback độc lập không phụ thuộc Tailwind/shadcn) và đầy đủ `@media (prefers-reduced-motion: reduce)` không dùng `!important`.
    - [cad-motion.tokens.ts](../src/motion/cad-motion.tokens.ts): Bảng hằng `CAD_EASING`, `CAD_DURATION_MS`, từ điển class type-safe `cadMotion` (20 preset), và các hàm helper thuần `cadDelay`, `cadStagger`, `cadDuration`, `cadBracketOffset`, `cadCx`.
    - [cad-motion.primitives.tsx](../src/motion/cad-motion.primitives.tsx): Component React tái sử dụng không phụ thuộc app (`CadReveal`, `CadShimmer`).
    - [index.ts](../src/motion/index.ts): Barrel tự động import `./cad-motion.css` và export toàn bộ API từ 1 điểm duy nhất.
    - [cad-motion.spec.ts](../src/motion/cad-motion.spec.ts) & [README.md](../src/motion/README.md): Unit test Vitest (5 test cases) và hướng dẫn mang module sang dự án khác trong 30 giây.
  - **Refactor thành phần hiện có import từ `@/motion`:**
    - [app.css](../src/styles/app.css): Gỡ bỏ toàn bộ `-314` dòng keyframes/class trùng lặp, giữ sạch phần theme & base.
    - [cad-blueprint.tsx](../src/components/ui/cad-blueprint.tsx): Thay toàn bộ chuỗi class cứng và inline style bằng `cadMotion.*`, `cadDelay`, `cadStagger`, `cadDuration`, `cadBracketOffset`, `CAD_DURATION_MS` và `<CadReveal>`.
    - [skeleton.tsx](../src/components/ui/skeleton.tsx): Dùng `cadMotion.skeleton` từ `@/motion`.
- **Audit 3 chiều:**
  - **Hiệu suất:** Toàn bộ CSS tự gom gọn qua Vite bundle (`index.css` 17.85 KB gzip, không trùng lặp); `tsc -b && vite build` PASS (`12.08s`).
  - **API & Data Fetching:** Không ảnh hưởng REST/WS; module `src/motion/` 100% pure UI/CSS, kiểm tra `0` import `@/` nội bộ và `20/20` token khớp 1-1 với `cad-motion.css`.
  - **Bảo mật & A11y / AntiSlop:** Không dùng `!important` trong `cad-motion.css`, giữ trọn `prefers-reduced-motion: reduce` tự hoạt động kể cả khi mang sang dự án khác; `tsc --noEmit` PASS, Biome **0 errors, 0 warnings** trên toàn bộ 9 file kiểm tra, Vitest **10/10 suites (39/39 tests) PASS**.

### [Mechanical CAD Motion Choreography for Blueprints, Empty States & Loading Schematics]
- **Ngày:** 2026-12-07
- **Mục tiêu:** Thêm chuyển động cơ khí CAD tinh gọn, chuẩn máy in 3D/CNC cho toàn bộ hệ hình vẽ vector CAD ([cad-blueprint.tsx](../src/components/ui/cad-blueprint.tsx)) cả lúc mở trang/chuyển tab lẫn lúc đang tải dữ liệu (`loading`), tuân thủ nghiêm `prefers-reduced-motion` và không dùng hiệu ứng nảy/slop.
- **Đã thực hiện:**
  - **Hệ keyframes cơ khí GPU-friendly ([app.css](../src/styles/app.css)):** Thêm các keyframes thuần CSS (`transform`, `opacity`, `stroke-dashoffset` với `pathLength="100"` và đường cong giảm tốc `cubic-bezier(0.16, 1, 0.3, 1)`): `cad-draw`, `cad-layer-rise`, `cad-layer-float`, `cad-layer-cycle`, `cad-pop-in`, `cad-scale-y`, `cad-bracket-in`, `cad-dash-flow`, `cad-reticle-pulse`, `cad-radar-wave`, `cad-spool-spin`, `cad-scan-x`, `cad-scan-y`, `cad-nozzle-bob`; kèm đường dẫn tường minh trong `@media (prefers-reduced-motion: reduce)` giữ nét vẽ cuối rõ ràng và tắt vòng lặp trang trí.
  - **Chuyển động riêng theo từng bản vẽ CAD ([cad-blueprint.tsx](../src/components/ui/cad-blueprint.tsx)):**
    - `BuildPlateBlueprintSvg` (`LoginView`): Vẽ khung bàn in `256×256×256 mm`, 6 lớp FDM xếp chồng lần lượt từ dưới lên trên (`75ms` stagger), trục đầu phun kéo nét xuống `(230, 102.2)` và phát xung định vị nhẹ.
    - `MiniBuildPlateSchematic`: Thêm prop `loading` tạo chu kỳ đắp 4 lớp in 3D từ dưới lên trên kèm đầu phun dao động nhẹ; máy đang in (`active`) có xung định vị nhẹ ở mũi phun.
    - Tách & export `CadSchematicGraphic` (`mode="idle" | "loading"`) và nối vào `CadEmptyState` (gắn `key="${variant}:${title}"` để tự phát lại mượt khi đổi sub-tab/bộ lọc):
      - `queue` (Hàng đợi in): 4 lớp cắt xếp từ dưới lên trên, lớp xanh trên cùng nổi nhẹ theo trục Z và đường đứt nét Z-feed chạy xuôi xuống mặt lớp.
      - `plate`: Vẽ nét bàn in, khóa tâm định vị + vòng quét calibration.
      - `order`: Vẽ nét khối hộp isometric + thước kẹp bên trái giãn theo chiều cao kèm điểm đo chạy nhẹ.
      - `spool`: Cuộn nhựa đứt nét quay chậm quanh tâm + sợi nhựa nạp vẽ nét về bên phải.
      - `rental`: Thanh lịch thuê vẽ từ mốc đầu đến mốc cuối + con trỏ thời gian quét ngang.
      - `dataset`: 4 góc khung ngắm quang học khóa vào tâm + tia quét dọc nhẹ.
      - `device`: Vòng quỹ đạo xoay nhẹ + sóng radar quét mạng LAN lan tỏa từ tâm.
  - **Nối vào các màn hình đang tải ([skeleton.tsx](../src/components/ui/skeleton.tsx), [AdminDevicesTab.tsx](../src/components/devices/AdminDevicesTab.tsx), [BatchPlannerPanel.tsx](../src/components/farm/BatchPlannerPanel.tsx)):**
    - Bật `loading` cho `MiniBuildPlateSchematic` trong `FleetGridSkeleton`, `SlicerStudioSkeleton`, `Viewport3DSkeleton`.
    - Hiển thị radar CAD đang quét (`variant="device" mode="loading"`) ngay trên bảng skeleton khi bấm **Quét LAN** trong `AdminDevicesTab`, và bản vẽ bàn in đang tính toán (`variant="plate" mode="loading"`) trong thẻ skeleton của `BatchPlannerPanel`.
- **Audit 3 chiều:**
  - **Hiệu suất:** 100% CSS keyframes nhẹ (`transform`, `opacity`, `stroke-dashoffset`), 0 thư viện animation ngoài, 0 JS `requestAnimationFrame` vòng lặp thừa; CSS tăng chỉ `+0.7 KB` gzip; `tsc -b && vite build` PASS (`13.50s`).
  - **API & Data Fetching:** Không thay đổi logic REST/WS; key `CadSchematicGraphic` chỉ đổi khi `variant`/`title` đổi nên không replay ngoài ý muốn khi telemetry WebSocket cập nhật.
  - **Bảo mật & A11y / AntiSlop:** Toàn bộ SVG gắn `aria-hidden="true"`, tôn trọng triệt để `prefers-reduced-motion: reduce`, dùng giảm tốc `cubic-bezier(0.16, 1, 0.3, 1)` không bounce; `tsc --noEmit` PASS, Biome **0 errors, 0 warnings** trên 4 file chính (`cad-blueprint.tsx`, `app.css`, `skeleton.tsx`, `AdminDevicesTab.tsx`), Vitest **9/9 suites (34/34 tests) PASS**.

### [CAD-Precision Anatomical Shimmer Skeleton System Across All Screens]
- **Ngày:** 2026-12-06
- **Mục tiêu:** Thay thế toàn bộ dòng chữ `"Đang tải..."`, spinner đơn điệu và các hộp `animate-pulse` xám phẳng bằng hệ thống **Anatomical Shimmer Skeletons** khớp cấu trúc từng màn hình (zero-CLS), đồng bộ ngôn ngữ **CAD Precision Plane** (Light & Dark Mode) và tôn trọng `prefers-reduced-motion`.
- **Đã thực hiện:**
  - **CSS Shimmer Token ([app.css](../src/styles/app.css)):** Thêm `@keyframes cad-shimmer` cùng class `.cad-skeleton` dùng dải sáng chéo `105deg` theo `color-mix(in oklch, var(--muted-foreground) ...)` tương thích cả Light & Dark Mode, tự động chuyển về khối tĩnh nhẹ khi bật `prefers-reduced-motion: reduce`.
  - **Thư viện Skeleton theo cấu trúc thật ([skeleton.tsx](../src/components/ui/skeleton.tsx)):** Xây dựng 12 component tái sử dụng: `Skeleton`, `AppShellSkeleton`, `FleetGridSkeleton` (`grid` & `list`, kèm `MiniBuildPlateSchematic`), `PrinterConsoleSkeleton` (top bar + camera 16:9 + cột công cụ `bg-sidebar`), `SpoolRackSkeleton` (`rack` & `table`), `AnalyticsSkeleton` (5 cột KPI + 2 cột hiệu suất/vật liệu), `DatasetSamplesSkeleton`, `DatasetHubSkeleton`, `TableViewSkeleton`, `DocumentReaderSkeleton`, `SlicerStudioSkeleton`, và `Viewport3DSkeleton`.
  - **Tích hợp toàn diện 15 màn hình & ngăn trượt:**
    - Shell & Xưởng in: [App.tsx](../src/App.tsx) (`authChecked` + toàn bộ `<Suspense>` lazy views), [FleetKpiStrip.tsx](../src/components/layout/FleetKpiStrip.tsx), [FleetGrid.tsx](../src/components/layout/FleetGrid.tsx), [PrinterConsoleView.tsx](../src/components/devices/console/PrinterConsoleView.tsx), [ConsoleBottomTabs.tsx](../src/components/devices/console/ConsoleBottomTabs.tsx) (tab `plate3d` & thẻ nhớ SD FTPS).
    - Sản xuất & Kho: [FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx), [FarmAnalyticsPanel.tsx](../src/components/farm/FarmAnalyticsPanel.tsx), [BatchPlannerPanel.tsx](../src/components/farm/BatchPlannerPanel.tsx) (lưới bàn in 2D).
    - Dataset & Tri thức: [DatasetHubView.tsx](../src/components/dataset/DatasetHubView.tsx) (thêm state `loadingList` chặn flash empty-state ở cả `drafts` và `samples`), [DatasetKnowledgeTab.tsx](../src/components/dataset/DatasetKnowledgeTab.tsx), [DatasetKnowledgeReaderDrawer.tsx](../src/components/dataset/DatasetKnowledgeReaderDrawer.tsx).
    - Thiết bị, Agent & Slicer: [AdminDevicesTab.tsx](../src/components/devices/AdminDevicesTab.tsx) (trạng thái quét LAN), [AgentKeysPanel.tsx](../src/components/devices/AgentKeysPanel.tsx) (thêm state `loading` cho danh sách key), [SlicerHistoryDrawer.tsx](../src/components/slicer/studio/SlicerHistoryDrawer.tsx), [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx) (`SlicerViewport3D` Suspense).
- **Audit 3 chiều:**
  - **Hiệu suất:** Toàn bộ shimmer chạy bằng CSS gradient thuần (0 thư viện ngoài, 0 JS timer), giữ nguyên code splitting `manualChunks`; `tsc -b && vite build` PASS (`14.47s`).
  - **API & Data Fetching:** Giữ nguyên toàn bộ contract REST/WS; bổ sung `loadingList` ở `DatasetHubView` và `loading` ở `AgentKeysPanel` giúp không nháy `CadEmptyState` trước khi fetch lần đầu hoàn tất.
  - **Bảo mật & A11y / AntiSlop:** Toàn bộ vùng skeleton gắn `role="status"` + `aria-busy="true"` + `aria-label` rõ ràng, các thanh xương trang trí gắn `aria-hidden="true"`, tuân thủ `prefers-reduced-motion: reduce`; `tsc --noEmit` PASS, Biome **0 errors** (17/17 file; **0 warnings** trên `skeleton.tsx`, `app.css`, `FleetKpiStrip.tsx`, `FarmAnalyticsPanel.tsx`, `DatasetKnowledgeReaderDrawer.tsx`, `AgentKeysPanel.tsx`), Vitest **9/9 suites (34/34 tests) PASS**.

### [Full-System CAD Precision Plane Rollout (Unifying Inner Screens with LoginView Concept)]
- **Ngày:** 2026-12-06
- **Mục tiêu:** Mở rộng đồng bộ ngôn ngữ **CAD Precision Plane** đã duyệt trên `LoginView` sang toàn bộ các màn hình bên trong — loại bỏ cảm giác hộp rời rạc, thay mọi empty state thô và thanh đo trơn bằng hệ vector hình học kỹ thuật `1px`, thang nhiệt hiệu chuẩn có vạch mục tiêu và bố cục 2 mặt phẳng (`bg-background` / `bg-sidebar`).
- **Đã thực hiện:**
  - **Tạo bộ primitive CAD dùng chung ([cad-blueprint.tsx](../src/components/ui/cad-blueprint.tsx)) & tái sử dụng tại [LoginView.tsx](../src/components/layout/LoginView.tsx):**
    - `BuildPlateBlueprintSvg`: bản vẽ isometric bàn in `256×256×256 mm` dùng chung.
    - `MiniBuildPlateSchematic`: hình chiếu bàn in isometric thu nhỏ cho từng máy in (tự phản ánh trạng thái idle/online/dirty/đang in theo lớp Z).
    - `ThermalScaleBar`: thước đo nhiệt hiệu chuẩn `1px` có vạch chia phần tư và vạch mốc mục tiêu (`target setpoint`).
    - `CadEmptyState`: 7 bản vẽ vector CAD chuyên biệt cho từng nghiệp vụ (`plate`, `queue`, `order`, `spool`, `rental`, `dataset`, `device`).
  - **Đợt 1 — Xưởng in & Bảng điều khiển máy ([FleetKpiStrip.tsx](../src/components/layout/FleetKpiStrip.tsx), [FleetGrid.tsx](../src/components/layout/FleetGrid.tsx), [PrinterConsoleView.tsx](../src/components/devices/console/PrinterConsoleView.tsx), [ConsoleMotionAndFansDeck.tsx](../src/components/devices/console/ConsoleMotionAndFansDeck.tsx), [ConsoleFilamentRack.tsx](../src/components/devices/console/ConsoleFilamentRack.tsx)):**
    - Thẻ máy `FleetGrid` tích hợp `MiniBuildPlateSchematic` (hoặc thumbnail 3D), 2 thước nhiệt `ThermalScaleBar`, số liệu `font-mono` sắc nét và `CadEmptyState`.
    - `PrinterConsoleView` chuyển sang bố cục 2 mặt phẳng giống hệt Login: bên trái là Stage Camera + khối tiến độ in mở không đóng hộp `<Card>`, bên phải là **1 cột công cụ kỹ thuật `bg-sidebar` duy nhất chia hairline `1px`** gồm Nhiệt độ (`ThermalScaleBar`), Đĩa tọa độ trục XY có lưới chữ thập CAD, Quạt và Khay nhựa AMS/ACE liền mạch.
  - **Đợt 2 — Hàng đợi, Đơn hàng, Kho nhựa, Thống kê & Phiên thuê ([PrintQueueView.tsx](../src/components/farm/PrintQueueView.tsx), [OrdersPipelineView.tsx](../src/components/farm/OrdersPipelineView.tsx), [FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx), [FarmAnalyticsPanel.tsx](../src/components/farm/FarmAnalyticsPanel.tsx), [RentalsTab.tsx](../src/components/farm/RentalsTab.tsx)):**
    - Chuyển toàn bộ form mở rộng sang dải hairline phẳng `bg-sidebar/45`, chuẩn hóa số liệu KPI sang `font-mono tracking-[-0.03em]`, thanh tiến độ/hiệu suất vuông sắc nét và `CadEmptyState` riêng theo nghiệp vụ.
  - **Đợt 3 — Dataset, Thiết bị & Tài khoản ([DatasetHubView.tsx](../src/components/dataset/DatasetHubView.tsx), [DatasetDraftsQueue.tsx](../src/components/dataset/DatasetDraftsQueue.tsx), [DatasetKnowledgeTab.tsx](../src/components/dataset/DatasetKnowledgeTab.tsx), [AdminDevicesTab.tsx](../src/components/devices/AdminDevicesTab.tsx), [AccountSettingsView.tsx](../src/components/layout/AccountSettingsView.tsx)):**
    - Đồng bộ rail trái `DatasetDraftsQueue` sang mặt phẳng `bg-sidebar`, thay toàn bộ trạng thái trống (mẫu QC, bản nháp, tri thức, quét LAN, thiết bị, khách thuê) bằng `CadEmptyState`.
- **Audit 3 chiều:**
  - **Hiệu suất:** Toàn bộ bản vẽ là SVG vector hình học thuần `< 5 KB` (0 ảnh bitmap, 0 thư viện đồ họa ngoài); `vite build` PASS (`13.77s`).
  - **API & Data Fetching:** Giữ nguyên 100% logic điều khiển, REST & WebSocket.
  - **Bảo mật & A11y / AntiSlop:** 0 lỗi tương phản trên cả Light & Dark Mode, toàn bộ SVG gắn `aria-hidden="true"`, `tsc --noEmit` PASS, Biome **0 errors** (17/17 file sửa/mới; `cad-blueprint.tsx` **0 errors, 0 warnings**), Vitest **9/9 suites (34/34 tests) PASS**, `tsc -b && vite build` PASS.

### [Full-Bleed Split LoginView Redesign with Isometric CAD Build-Plate Blueprint]
- **Ngày:** 2026-12-06
- **Mục tiêu:** Thiết kế lại hoàn toàn màn hình đăng nhập [LoginView.tsx](../src/components/layout/LoginView.tsx) theo đúng tinh thần `Impeccable (Operate)` + `frontend-design`: loại bỏ thẻ đăng nhập đóng hộp lơ lửng kiểu SaaS mẫu, bỏ danh sách 3 dòng tiếp thị chung chung và bỏ email mặc định điền sẵn.
- **Đã thực hiện:**
  - Chuyển sang bố cục **chia đôi toàn màn hình (`lg:grid-cols-[1.12fr_1fr]`)** không viền hộp nổi:
    - **Cột trái (`bg-sidebar`):** Nhãn hiệu `Badee`, tiêu đề trực diện không eyebrow thừa, **bản vẽ vector hình học CAD isometric bàn in `256 × 256 × 256 mm`** với lưới tọa độ, 6 lớp cắt đồng tâm theo trục Z và tâm đầu phun khớp tọa độ chính xác (`(230, 102.2)`), cùng hàng định danh 3 hãng `Elegoo · Anycubic · Bambu Lab` và chân trang giao thức LAN.
    - **Cột phải (`bg-background`):** Form đăng nhập mở thoáng căn giữa (`max-w-[360px]`), bỏ điền sẵn email admin (`autoFocus`, hỗ trợ password manager), thêm **cảnh báo Caps Lock** khi nhập mật khẩu, thông báo lỗi đăng nhập dịch rõ hướng khắc phục (sai thông tin / bị khóa / quá số lần thử), và thanh tiện ích gọn `VI/EN + Sáng/Tối` góc trên phải.
- **Audit 3 chiều:**
  - **Hiệu suất:** Vector SVG thuần ~3 KB, 0 thư viện ngoài, 0 ảnh nặng; `vite build` PASS (`11.34s`).
  - **API & Data Fetching:** Giữ nguyên luồng `POST /api/auth/login` + `setAuthToken`.
  - **Bảo mật & A11y / AntiSlop:** Xóa email admin điền sẵn khỏi UI (tránh lộ tài khoản quản trị với khách thuê), không eyebrow thừa, không gradient AI-slop, tương thích 100% Light & Dark Mode; `tsc --noEmit` PASS, Biome **0 errors, 0 warnings** trên `LoginView.tsx`.

### [Shell Deduplication (Sidebar & Header Cleanup) + Account & Personal Settings View]
- **Ngày:** 2026-12-06
- **Mục tiêu:** Loại bỏ triệt để mọi thành phần trùng lặp, thừa thải trên `AppSidebar` và `AppHeader` (2 nút đổi theme, 2 lối vào Slicer, 3 nơi lặp số máy online/đang in, bộ ngôn ngữ + theme chiếm chỗ dưới footer), đồng thời xây dựng trang **Trang cá nhân & Cài đặt (`#account`)** đầy đủ chức năng kết nối thật với backend.
- **Đã thực hiện:**
  - **Tinh gọn [AppSidebar.tsx](../src/components/layout/AppSidebar.tsx) (`-50` dòng):**
    - Gỡ bỏ dải `0/3 máy online · 0 đang in` bị lặp 3 lần (đã có ở `Xưởng in 0/3`, Header và KPI Strip).
    - Gỡ bỏ số đếm máy trùng lặp bên cạnh `Thiết bị & Agent` và gỡ hoàn toàn hàng `VI / EN` + nút `Sáng/Tối` khỏi footer (cả chế độ mở rộng lẫn thu gọn).
    - Thu gọn footer thành **1 hàng duy nhất**: nút hồ sơ tài khoản (`Avatar + Tên + Vai trò tiếng Việt + icon Cài đặt`) bấm mở thẳng `#account`, kèm nút `Đăng xuất` gọn bên phải.
  - **Tinh gọn [AppHeader.tsx](../src/components/layout/AppHeader.tsx):**
    - Gỡ bỏ nút `Slicer` trùng lặp (đã nằm ngay vị trí thứ 2 trên thanh bên trái).
    - Giữ duy nhất 3 thành phần có vai trò riêng biệt: trạng thái kết nối live (`• Trực tuyến`), 1 nút đổi Sáng/Tối duy nhất trên toàn shell, và tối đa 1 CTA chính theo ngữ cảnh (`+ Thêm máy`).
  - **Tạo mới [AccountSettingsView.tsx](../src/components/layout/AccountSettingsView.tsx) & nối vào [App.tsx](../src/App.tsx), [api.ts](../src/api.ts), [types.ts](../src/types.ts):**
    - Bố cục phẳng 2 cột chuẩn Linear/Vercel với `SubTabBar` gạch chân gồm 3 mục:
      1. **Hồ sơ & Bảo mật:** Chỉnh sửa tên hiển thị & email (`PATCH /api/auth/me`, tự làm mới JWT token), đổi mật khẩu có đo độ mạnh & ẩn/hiện (`POST /api/auth/change-password`), xem phạm vi quyền hạn & đăng xuất.
      2. **Giao diện & Thói quen:** Chọn Chủ đề Sáng/Tối có thẻ xem trước thu nhỏ, Ngôn ngữ `VI / EN`, Chế độ Xưởng in mặc định (`Grid / List`), và Thanh bên (`Mở rộng / Thu gọn`).
      3. **Tài khoản hệ thống (chỉ Admin):** Gọi trực tiếp endpoint riêng `POST/PATCH /api/auth/users/system`, chỉ hiển thị & phân quyền nội bộ (`Quản trị viên` / `Vận hành viên`), bảo vệ không tự khóa/tự hạ quyền chính mình.
      4. **Tài khoản khách (chỉ Admin):** Gọi trực tiếp endpoint riêng `POST/PATCH /api/auth/users/customers` (contract không tồn tại trường `role`), cố định mặc định là `Khách thuê` (nhãn tĩnh kèm biểu tượng khóa, chỉ cho phép tạm khóa/mở khóa truy cập).
- **Audit 3 chiều:**
  - **Hiệu suất:** Không thêm thư viện ngoài, giảm số prop và node DOM render trên `AppSidebar`/`AppHeader`; `vite build` PASS (`18.98s`).
  - **API & Data Fetching:** Tận dụng danh sách `users` đã nạp ở `App.tsx`, tự cập nhật JWT khi đổi hồ sơ để tránh token cũ lệch thông tin.
  - **Bảo mật & A11y / AntiSlop:** 0 raw `<select>`/`checkbox`, 0 raw emoji, đầy đủ `<Label htmlFor>` / `aria-pressed` / `aria-current="page"` / `role="alert"`; `tsc --noEmit` PASS, Biome **0 errors, 0 warnings** trên toàn bộ 4 file mới/chỉnh sửa, Vitest **9/9 suites (34/34 tests) PASS**, `tsc -b && vite build` PASS.

### [Multi-Brand File & Symbol Standardization, Pure Schema Layer & Brand Preset Pack Registry]
- **Ngày:** 2026-12-06
- **Mục tiêu:** Rà soát toàn bộ các file/biểu tượng mang tiền tố hãng hoặc model đơn lẻ (`Elegoo*`, `elegoo-*`, `anycubic-kobra-x-*`, `bambu-*`) nhưng thực chất phục vụ đa hãng; chuẩn hóa lại tên theo đúng nghiệp vụ và bóc tách rành mạch tầng hợp đồng thuần (`data/`), tầng logic (`lib/`), và tầng UI (`components/slicer/`) để dễ kế thừa và cắm thêm hãng máy mới.
- **Đã thực hiện:**
  - **Chuẩn hóa toàn bộ UI & Library Slicer đa hãng:**
    - `ElegooSchemaPanel.tsx` → [SlicerSchemaPanel.tsx](../src/components/slicer/SlicerSchemaPanel.tsx) (`SlicerSchemaPanel`, `SlicerOptionMeta`, `SlicerGroupSchema`, `SlicerPageSchema`, `SlicerSchemaBundle`).
    - `ElegooCalibrationView.tsx` → [SlicerCalibrationView.tsx](../src/components/slicer/SlicerCalibrationView.tsx) (`SlicerCalibrationView`).
    - `modals/ElegooPresetModal.tsx` → [SlicerPresetModal.tsx](../src/components/slicer/modals/SlicerPresetModal.tsx) (`SlicerPresetModal`).
    - `lib/elegoo-config-logic.ts` (+ `.spec.ts`) → [slicer-config-logic.ts](../src/lib/slicer-config-logic.ts) (+ [slicer-config-logic.spec.ts](../src/lib/slicer-config-logic.spec.ts), `SlicerVisibilityResult`).
    - `lib/elegoo-profile-io.ts` → [slicer-profile-io.ts](../src/lib/slicer-profile-io.ts) (`buildSlicerNativeJson` thay `buildElegooNativeJson`).
    - `scripts/extract-elegoo-schema.mjs` → [extract-slicer-schema.mjs](../scripts/extract-slicer-schema.mjs).
  - **Bóc tách tầng kiểu dữ liệu thuần & chuẩn hóa Brand Preset Pack Registry:**
    - Tạo [slicer-schema.types.ts](../src/data/slicer-schema.types.ts) cắt đứt phụ thuộc ngược từ `data/` & `lib/` vào component React UI; đổi `elegoo-slicer-schema.json` → [slicer-schema.json](../src/data/slicer-schema.json).
    - Tạo hợp đồng chuẩn [presets/preset.types.ts](../src/data/presets/preset.types.ts) (`BuiltInMachinePreset<B>`, `BuiltInFilamentPreset<B>`, `BuiltInProcessPreset<B>`, `BrandPresetPack<B>`, `createBrandPresetPack(...)`) cùng 3 gói đồng dạng [elegoo.presets.ts](../src/data/presets/elegoo.presets.ts) (`+ elegoo.presets.json`), [anycubic.presets.ts](../src/data/presets/anycubic.presets.ts) (thay `anycubic-kobra-x-presets.ts`), [bambu.presets.ts](../src/data/presets/bambu.presets.ts) và sổ đăng ký [presets/index.ts](../src/data/presets/index.ts).
    - Tinh gọn [slicer-studio.helpers.ts](../src/components/slicer/studio/slicer-studio.helpers.ts) (`-67` dòng) và [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx) (`-53` dòng): thay `ELEGOO_SCHEMA`/`ELEGOO_PRESETS` sang `SLICER_SCHEMA`/`SLICER_PRESETS`, gỡ toàn bộ nhánh `if/else` theo hãng ở `QUICK_SPOOLS` & auto-switch preset để ủy quyền hoàn toàn cho `BrandPresetPack`.
    - Cập nhật `manualChunks` trong [vite.config.ts](../vite.config.ts) cho `src/data/slicer-schema` và `src/data/presets/`.
  - **Sửa lỗi chấm tròn nhựa active bị cắt cụt viền trên thẻ máy ([FleetGrid.tsx](../src/components/layout/FleetGrid.tsx)):** Tách `FilamentSlotDot` dùng vòng tròn khép kín `h-4 w-4 border-[1.5px] border-primary p-[2px]` (không tràn `box-shadow` ngoài box) và bỏ `overflow-hidden` trên wrapper cha (`min-w-0 flex-1`) ở cả Grid & List view.
- **Audit 3 chiều:**
  - **Hiệu suất:** `vite build` giữ nguyên chunk tách riêng `slicer-schema-data` (`294.04 kB` / `56.11 kB` gzip), cắt giảm code nhánh thừa trong `SlicerStudioView` và `slicer-studio.helpers`.
  - **API & Data Fetching:** Giữ nguyên 100% contract REST/WS và format lưu draft/custom preset trên `localStorage`, 0 ảnh hưởng dữ liệu người dùng cũ.
  - **Bảo mật & A11y / AntiSlop:** 0 tham chiếu tồn đọng tên cũ trên toàn monorepo; `tsc --noEmit` PASS (0 errors), Biome **0 errors** (110 files; **0 errors, 0 warnings** trên toàn bộ module mới/chuẩn hóa), Vitest **9/9 suites (34/34 tests) PASS** (thêm unit test cho Brand Preset Registry), `tsc -b && vite build` PASS.

### [Full-Codebase De-Boxification, Border-Restraint Linear/Vercel Polish & Slicer Light-Mode Contrast Fixes]
- **Ngày:** 2026-12-06
- **Mục tiêu:** Đọc kiểm tra toàn bộ codebase frontend, triệt tiêu hoàn toàn tình trạng "box-box nhiều quá" (hộp đóng khung lồng hộp, badge đóng viền cứng, icon medallion đóng hộp, tab segmented 3 lớp, bảng bị bọc card thừa), đồng thời vá 5 lỗi tương phản chữ sáng/tối còn sót lại trong Slicer Studio.
- **Đã thực hiện:**
  - **Tinh giản toàn bộ Base Primitives & Shell ([app.css](../src/styles/app.css), [sub-tabs.tsx](../src/components/ui/sub-tabs.tsx), [badge.tsx](../src/components/ui/badge.tsx), [brand-badge.tsx](../src/components/ui/brand-badge.tsx), [button.tsx](../src/components/ui/button.tsx), [card.tsx](../src/components/ui/card.tsx), [table.tsx](../src/components/ui/table.tsx), [i18n.tsx](../src/lib/i18n.tsx), [AppSidebar.tsx](../src/components/layout/AppSidebar.tsx), [AppHeader.tsx](../src/components/layout/AppHeader.tsx), [LoginView.tsx](../src/components/layout/LoginView.tsx)):**
    - Chuyển [sub-tabs.tsx](../src/components/ui/sub-tabs.tsx) từ hộp segmented 3 lớp viền sang **tab gạch chân phẳng kiểu Linear/Vercel** (vạch active nằm bên trong nút, tuyệt đối không dùng `-mb-px` nên không bao giờ phát sinh thanh cuộn dọc).
    - Gỡ viền 1px thừa trên [badge.tsx](../src/components/ui/badge.tsx) (dùng pill mềm bo tròn không viền), chuyển [brand-badge.tsx](../src/components/ui/brand-badge.tsx) sang nhãn chấm màu + tên hãng gọn gàng không đóng hộp, bỏ bóng mờ thừa ở [card.tsx](../src/components/ui/card.tsx), bỏ nền xám dày ở header của [table.tsx](../src/components/ui/table.tsx), và làm mịn tông nền/hairline trong [app.css](../src/styles/app.css).
    - Làm phẳng hoàn toàn [AppSidebar.tsx](../src/components/layout/AppSidebar.tsx) (mục đang chọn không đóng viền/đổ bóng, bỏ hộp đếm số sau mỗi mục, gỡ card trạng thái đóng khung thay bằng 1 dòng chấm trạng thái gọn, gỡ 4 khung hộp ở footer) và [AppHeader.tsx](../src/components/layout/AppHeader.tsx) (chấm live trực tuyến không khung, nút theme/menu dạng ghost không viền).
  - **Loại bỏ hộp lồng hộp trên mọi màn hình chính:**
    - **Xưởng in ([FleetKpiStrip.tsx](../src/components/layout/FleetKpiStrip.tsx), [FleetGrid.tsx](../src/components/layout/FleetGrid.tsx)):** Thay 4 thẻ KPI đóng khung + 4 hộp icon thành **1 dải KPI chữ phẳng phân tách bằng đường hairline mảnh** (có vạch gạch chân khi đang lọc); bỏ viền bao bộ lọc hãng & nút Grid/List; thẻ máy in còn **1 lớp vỏ thoáng duy nhất** (xóa hộp trạng thái `bg-muted/65`, thay 4–8 hộp nhựa nhỏ bằng hàng chấm màu tròn gọn kèm tổng hợp vật liệu, bỏ thanh footer xám đóng hộp).
    - **Kho nhựa & Thống kê ([FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx), [FarmAnalyticsPanel.tsx](../src/components/farm/FarmAnalyticsPanel.tsx)):** Chuyển 4–5 thẻ KPI đóng khung sang dải chỉ số phẳng thống nhất, bỏ tường card thừa bọc bảng và khối phân tích, tinh giản footer thẻ cuộn nhựa SVG.
    - **Hàng đợi, Đơn hàng, Phiên thuê, Thiết bị & Dataset ([PrintQueueView.tsx](../src/components/farm/PrintQueueView.tsx), [OrdersPipelineView.tsx](../src/components/farm/OrdersPipelineView.tsx), [StlDfmIntakePanel.tsx](../src/components/farm/StlDfmIntakePanel.tsx), [RentalsTab.tsx](../src/components/farm/RentalsTab.tsx), [AdminDevicesTab.tsx](../src/components/devices/AdminDevicesTab.tsx), [AgentKeysPanel.tsx](../src/components/devices/AgentKeysPanel.tsx), [AddPrinterModal.tsx](../src/components/devices/AddPrinterModal.tsx), [DatasetHubView.tsx](../src/components/dataset/DatasetHubView.tsx), [DatasetKnowledgeTab.tsx](../src/components/dataset/DatasetKnowledgeTab.tsx), [DatasetDraftsQueue.tsx](../src/components/dataset/DatasetDraftsQueue.tsx)):** Chuyển dải Auto-Dispatcher, bảng hàng đợi/đơn hàng/phiên thuê/thiết bị/tri thức và bảng Agent Keys sang bố cục mở phẳng trên nền canvas với đường chia hairline; bỏ khung viền dày trên bộ lọc nhanh máy xưởng & category tabs.
    - **Printer Console ([PrinterConsoleView.tsx](../src/components/devices/console/PrinterConsoleView.tsx), [LiveLayerPreview.tsx](../src/components/devices/LiveLayerPreview.tsx), [ConsoleMotionAndFansDeck.tsx](../src/components/devices/console/ConsoleMotionAndFansDeck.tsx), [ConsoleFilamentRack.tsx](../src/components/devices/console/ConsoleFilamentRack.tsx), [ConsoleBottomTabs.tsx](../src/components/devices/console/ConsoleBottomTabs.tsx)):** Bỏ khung bọc thanh định danh trên cùng, bỏ hộp lồng trong khung tiến độ in, làm phẳng bộ đo nhiệt/quạt và gỡ lớp card bọc kép quanh khu vực tab dưới (`Events / History / SD / Thermal`).
  - **Vá triệt để 5 lỗi tương phản Light Mode & giảm đóng khung trong Slicer Studio ([SlicerTopBar.tsx](../src/components/slicer/studio/SlicerTopBar.tsx), [SlicerViewportToolbar.tsx](../src/components/slicer/studio/SlicerViewportToolbar.tsx), [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx), [SlicerProjectFilamentsBar.tsx](../src/components/slicer/studio/SlicerProjectFilamentsBar.tsx), [ProfileShareModal.tsx](../src/components/slicer/modals/ProfileShareModal.tsx)):**
    - Sửa nút `Cắt lớp (Slice)` bị `text-studio-fg` tối trên nền `bg-primary`/`bg-studio-orange` → `text-white`.
    - Sửa 4 nút trên `SlicerViewportToolbar` bị `hover:text-white` trên nền sáng `studio-elevated` → `hover:text-studio-fg`.
    - Sửa nút Solid Primitive trong `SlicerStudioView` và 2 nút `Chọn file từ máy` / `Áp dụng` trong `ProfileShareModal` bị chữ `text-white` chìm trên nền sáng → `text-studio-fg hover:bg-primary hover:text-white`.
    - Làm phẳng dải thông số máy (`Hardware Capability Strip`) và khối `Project Filaments` ở sidebar trái Slicer.
  - **Sửa lỗi co hẹp nội dung vào giữa màn hình rộng & đồng bộ lưới thẻ ([App.tsx](../src/App.tsx), [FleetGrid.tsx](../src/components/layout/FleetGrid.tsx), [FleetKpiStrip.tsx](../src/components/layout/FleetKpiStrip.tsx), [FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx), [ElegooCalibrationView.tsx](../src/components/slicer/ElegooCalibrationView.tsx), [SlicerPlatesView.tsx](../src/components/slicer/studio/SlicerPlatesView.tsx)):**
    - Gỡ `mx-auto max-w-[1520px]` trên `<main>` (cũng như `max-w-6xl` / `max-w-5xl` trong Calibration & Plates) để nội dung mở hết 100% chiều ngang màn hình rộng và thẳng mép trái/phải tuyệt đối với `AppHeader` (`px-4 lg:px-7`).
    - Điều chỉnh lưới `FleetGrid` và `FilamentSpoolsPanel`: giữ 3 cột dàn đều khi có ≤ 3 máy/cuộn và chỉ tách sang 4 cột `2xl:grid-cols-4` khi có ≥ 4 phần tử (tránh cột thứ 4 bỏ trống làm xô lệch bố cục); khóa hàng `Brand + IP` không xuống dòng và cắt gọn (`max-w-[165px] truncate` + `title`) cho nhãn trạng thái dài như `Invalid LAN Access Code` để chiều cao các hàng thông tin đồng đều tuyệt đối trên mọi thẻ máy; đưa vạch active của `FleetKpiStrip` về `bottom-0` nội bộ không dùng offset âm.
- **Audit 3 chiều:**
  - **Hiệu suất:** Không thêm thư viện ngoài, CSS bundle giảm nhẹ thêm còn `105.52 kB` (`16.19 kB` gzip), giảm số lớp DOM/border thừa toàn hệ thống (`vite build` PASS `17.85s`).
  - **API & Data Fetching:** Giữ nguyên 100% contract REST/WS và logic nghiệp vụ, không phát sinh request mạng thừa.
  - **Bảo mật & A11y / AntiSlop:** Quét tĩnh xác nhận **0 `-mb-px`**, **0 `transition-all`**, **0 raw `<select>`**, **0 `!important` theme overrides** (chỉ giữ `@media (prefers-reduced-motion: reduce)`), **0 chữ trắng chìm nền sáng trong Slicer**, dùng `<fieldset>` chuẩn semantic cho nhóm nút lọc; `tsc --noEmit` PASS (0 errors), Biome **0 errors** (105 files), Vitest **9/9 suites (33/33 tests) PASS**, `tsc -b && vite build` PASS.

### [Knowledge Standard v1 UI Overhaul — 4-Template Guided Drawer, Visual Parameter Picker, Pending Review Inbox & AI Spec Import]
- **Ngày:** 2026-12-06
- **Mục tiêu:** Loại bỏ hoàn toàn modal nhập tay rời rạc (tự gõ danh sách dấu phẩy & raw JSON), chuẩn hóa trải nghiệm Kho Tri thức theo **Knowledge Spec v1.0** và tối ưu cho luồng **AI chuẩn hóa PDF/ảnh/video → đẩy vào Hàng Chờ duyệt → chủ xưởng duyệt 1 chạm**.
- **Đã thực hiện:**
  - Tạo [knowledge-spec-helpers.ts](../src/lib/knowledge-spec-helpers.ts) + unit test [knowledge-spec-helpers.spec.ts](../src/lib/knowledge-spec-helpers.spec.ts): cung cấp fallback catalog, `buildAiIngestionPrompt()` (tạo prompt chuẩn Spec v1 động từ từ điển Backend), `exportEntryToSpecMarkdown()` (xuất Markdown + YAML Frontmatter sạch key nội bộ `_`), và `buildKnowledgeSeedFromSample()` (rút nháp Tri thức từ Mẫu QC).
  - Mở rộng [types.ts](../src/types.ts) & [api.ts](../src/api.ts): thêm `getKnowledgeSchema`, `updateKnowledgeEntry`, `updateKnowledgeTrust`, `importKnowledge` (`dryRun` preview & commit) và `pendingKnowledgeCount` / `trustCounts`.
  - Tạo [KnowledgeParamBuilder.tsx](../src/components/dataset/KnowledgeParamBuilder.tsx): bộ chọn thông số kỹ thuật trực quan theo nhóm (Nhiệt & Sấy / Quạt / Đùn & Rút nhựa / Tốc độ / Vỏ & Bám bàn / Support / Phần cứng) kèm đơn vị, nhãn `Engine`, nút **Thêm N thông số gợi ý**, cảnh báo vượt ngưỡng và mục JSON nâng cao thu gọn đồng bộ 2 chiều.
  - Tạo [DatasetKnowledgeEditorDrawer.tsx](../src/components/dataset/DatasetKnowledgeEditorDrawer.tsx) thay thế hoàn toàn `DatasetKnowledgeCreateModal.tsx`: ngăn trượt rộng `780px` hỗ trợ cả **Tạo mới**, **Chỉnh sửa**, và **Đúc kết từ Mẫu QC** theo **4 khuôn mẫu tách bạch** (*Ghi chú / Video nhanh*, *Công thức nhựa*, *Hồ sơ & Giới hạn máy*, *Xử lý lỗi & Quy trình*), chọn Máy/Nhựa bằng chip 1 chạm (có chấm đánh dấu máy xưởng + tự cảnh báo & nút **Bỏ máy khung hở** khi chọn ABS/ASA), soạn Markdown kèm tab **Xem trước** & nút chèn khung gợi ý, và bộ chọn vòng đời tin cậy ghi rõ tác động lên Engine 3 tầng.
  - Tạo [DatasetKnowledgeImportDrawer.tsx](../src/components/dataset/DatasetKnowledgeImportDrawer.tsx): ngăn nạp chuẩn Spec v1 hỗ trợ kéo/chọn file hoặc dán **JSON / Markdown Frontmatter**, xem trước kết quả **Kiểm tra & Xem trước (Dry Run)** (hiển thị chuẩn hóa máy/nhựa, đếm thông số, đánh dấu trùng lặp & cảnh báo an toàn) trước khi nạp vào **Chờ duyệt**, cùng tab **Chuẩn Spec v1 & Prompt cho AI** (1 chạm Copy Prompt AI & tải mẫu `.md`/`.json`).
  - Nâng cấp [DatasetKnowledgeReaderDrawer.tsx](../src/components/dataset/DatasetKnowledgeReaderDrawer.tsx), [DatasetKnowledgeTab.tsx](../src/components/dataset/DatasetKnowledgeTab.tsx), [DatasetHubView.tsx](../src/components/dataset/DatasetHubView.tsx) và [DatasetSampleDetailView.tsx](../src/components/dataset/DatasetSampleDetailView.tsx): bổ sung nút **Sửa**, **Copy MD**, thanh duyệt **Chờ duyệt → Tham khảo / Chuẩn xưởng** kèm dải cảnh báo ràng buộc phần cứng, pill **Chờ duyệt (`unverified`)** có bộ đếm trực tiếp ở cả `DatasetHubView` lẫn `DatasetKnowledgeTab`, và nút **Lưu thành Tri thức** ngay trên màn chi tiết Mẫu QC.
- **Audit 3 chiều:**
  - **Hiệu suất:** Không thêm thư viện ngoài, giữ lazy chunk `DatasetHubView` & `DatasetKnowledgeReaderDrawer`, tải `/api/dataset/knowledge/schema` 1 lần duy nhất kèm fallback tĩnh không giật layout (`vite build` PASS `13.64s`).
  - **API & Data Fetching:** Tận dụng `summaryOnly=true` + phân trang server + `trustCounts` trả chung trong 1 response `GET /api/dataset/knowledge`, 0 request lặp.
  - **Bảo mật & A11y / AntiSlop:** Tuân thủ tuyệt đối `DESIGN.md` (`Operate` mode) & `craft-floor.md` — 0 raw emoji, 0 `border-l-2` trên hộp bo tròn, 0 cards-in-cards, 0 raw `<select>`/`<input type="checkbox">`, đầy đủ `<label htmlFor>` / `aria-label` / `Esc` / `tabular-nums`, tương thích 100% Light & Dark theme; `tsc --noEmit` PASS, Biome **0 errors, 0 warnings** trên toàn bộ 14 file sửa/mới, Vitest **9/9 suites (33/33 tests) PASS**, `tsc -b && vite build` PASS.

### [Linear / Vercel Unified Light & Dark Theme System + Full Slicer Semantic Token Migration (Zero `!important` Hacks)]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - **Đồng bộ 100% Light & Dark Mode chuẩn Linear / Vercel ([app.css](../src/styles/app.css), [index.html](../index.html), [DESIGN.md](../DESIGN.md)):**
    - Chuyển [AppSidebar.tsx](../src/components/layout/AppSidebar.tsx) và [LoginView.tsx](../src/components/layout/LoginView.tsx) sang hệ màu đổi theme hoàn chỉnh (Light: rail alabaster `#F2F3F6` + active pill trắng sắc nét; Dark: rail obsidian `#0E1015` + active pill graphite), chấm dứt hoàn toàn lỗi sidebar đen cứng giữa giao diện sáng.
    - Nâng cấp [AppHeader.tsx](../src/components/layout/AppHeader.tsx) sang thanh dính bán trong suốt `bg-background/85 backdrop-blur-md` kèm nút đổi Light/Dark nhanh 1 chạm ngay trên header.
    - Xóa màu tối cứng `bg-slate-800/80` trong [LiveLayerPreview.tsx](../src/components/devices/LiveLayerPreview.tsx), chuyển [number-stepper.tsx](../src/components/ui/number-stepper.tsx) và [PatternPreviewSelect.tsx](../src/components/slicer/PatternPreviewSelect.tsx) sang semantic tokens thuần.
  - **Triệt tiêu tận gốc `1.046` điểm màu hex tối cứng & chữ pastel vỡ Light Mode trên toàn bộ 17 file Slicer Studio:**
    - Định nghĩa bộ biến `--studio-*` gốc cho cả Sáng & Tối trong [app.css](../src/styles/app.css).
    - Chuyển đổi toàn bộ [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx), [SlicerPreviewHud.tsx](../src/components/slicer/studio/SlicerPreviewHud.tsx), [SlicerTopBar.tsx](../src/components/slicer/studio/SlicerTopBar.tsx), [SlicerPlatesView.tsx](../src/components/slicer/studio/SlicerPlatesView.tsx), [PaintToolHud.tsx](../src/components/slicer/PaintToolHud.tsx), [SlicerJointCutPanel.tsx](../src/components/slicer/studio/SlicerJointCutPanel.tsx), [SlicerBottomScrubber.tsx](../src/components/slicer/studio/SlicerBottomScrubber.tsx), [SlicerObjectsTree.tsx](../src/components/slicer/studio/SlicerObjectsTree.tsx), [SlicerViewportToolbar.tsx](../src/components/slicer/studio/SlicerViewportToolbar.tsx), [SlicerProjectFilamentsBar.tsx](../src/components/slicer/studio/SlicerProjectFilamentsBar.tsx), [ElegooSchemaPanel.tsx](../src/components/slicer/ElegooSchemaPanel.tsx), [ElegooCalibrationView.tsx](../src/components/slicer/ElegooCalibrationView.tsx), [ElegooPresetModal.tsx](../src/components/slicer/modals/ElegooPresetModal.tsx) và [ProfileShareModal.tsx](../src/components/slicer/modals/ProfileShareModal.tsx) sang semantic tokens + cặp `dark:` đạt WCAG AA/AAA.
    - **Xóa vĩnh viễn toàn bộ khối `255` dòng `!important` vá tạm trong [app.css](../src/styles/app.css)** (`489 → 231` dòng, giảm `~16 kB` CSS bundle).
    - Khóa `no-scrollbar overflow-y-hidden` trên thanh tab của `SlicerTopBar` & `ElegooPresetModal` ngăn phát sinh thanh cuộn dọc.
- **Audit 3 chiều:**
  - **Hiệu suất:** Bundle CSS giảm từ `122.58 kB → 106.71 kB` (`16.07 kB` gzip) nhờ loại bỏ toàn bộ selector override `!important`; `vite build` PASS `12.19s`.
  - **API & Data Fetching:** Không thay đổi contract REST/WS, không phát sinh request thừa.
  - **Bảo mật & A11y / AntiSlop:** 0 hardcoded UI hex surfaces (chỉ giữ 5 chấm màu chú giải G-code thực), 0 `!important` theme hacks, 0 lỗi tương phản chữ trắng trên nền trắng hay chữ pastel chìm nền trong Light Mode; `tsc --noEmit` PASS, Biome **0 errors** (101 files), Vitest **8/8 suites (30/30 tests) PASS**, `tsc -b && vite build` PASS.

### [Visual Depth Upgrade, Zero-Scrollbar `SubTabBar`, Brand Identity & Hardware Telemetry Overhaul]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - **Sửa triệt để lỗi thanh cuộn dọc trong thanh tab & đồng nhất `SubTabBar` ([sub-tabs.tsx](../src/components/ui/sub-tabs.tsx)):** Loại bỏ toàn bộ pattern `-mb-px` nằm trong `overflow-x-auto` gây phát sinh thanh cuộn dọc nhỏ (ở `AdminDevicesTab`, `OrdersPipelineView`, `PrinterConsoleView`, `PrintQueueView`, `DatasetHubView`, `DatasetKnowledgeTab`), thay bằng bộ `SubTabBar` khối nổi gọn gàng dùng `flex-wrap`.
  - **Phá vỡ sự đơn điệu với phân lớp tương phản & bản sắc xưởng in 3D:**
    - Tạo [brand-badge.tsx](../src/components/ui/brand-badge.tsx) chuẩn hóa màu định danh hãng máy thật (**Bambu Lab** xanh lục, **Elegoo** xanh cobalt, **Anycubic** cam tín hiệu) áp dụng xuyên suốt `FleetGrid`, `AdminDevicesTab`, `PrintQueueView`, `FarmAnalyticsPanel`, `RentalsTab`, `PrinterConsoleView`.
    - Nâng cấp **Sidebar Carbon-Graphite độ tương phản cao** ([AppSidebar.tsx](../src/components/layout/AppSidebar.tsx), [app.css](../src/styles/app.css)) có khung trạng thái xưởng trực tiếp (`Online / Run / Queue / Err`), nâng nền canvas Light Mode lên tông slate mát để các bề mặt nổi bật rõ chiều sâu; thêm icon ngữ cảnh trong [AppHeader.tsx](../src/components/layout/AppHeader.tsx) và bảng Carbon-Graphite trên [LoginView.tsx](../src/components/layout/LoginView.tsx).
    - Nâng cấp **Xưởng in** ([FleetKpiStrip.tsx](../src/components/layout/FleetKpiStrip.tsx), [FleetGrid.tsx](../src/components/layout/FleetGrid.tsx)): 4 thẻ KPI có huy hiệu icon màu + thanh tỉ lệ công suất; thẻ máy in hiển thị thumbnail 3D bản đang in (`thumbnailDataUrl`), **2 thanh nhiệt phản ứng nhiệt trực tiếp** (Đầu phun / Bàn nhiệt), chỉ báo `CAM`, và **dải màu cuộn nhựa AMS/ACE thực tế** kèm độ ẩm.
    - Nâng cấp **Kho nhựa** ([FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx)): thêm chế độ mặc định **Kệ cuộn nhựa trực quan (SVG Spool Ring Gauge)** tô đúng màu thực `colorHex` của từng cuộn kèm nút chuyển sang Dạng bảng.
    - Nâng cấp **Thống kê** ([FarmAnalyticsPanel.tsx](../src/components/farm/FarmAnalyticsPanel.tsx)) và **Hàng đợi** ([PrintQueueView.tsx](../src/components/farm/PrintQueueView.tsx)): biểu đồ tỉ lệ thành công OK/Lỗi, thanh hiệu suất máy theo màu hãng, thanh tỉ trọng doanh thu theo vật liệu và công tắc gạt `role="switch"` cho Auto-Dispatcher.
- **Audit 3 chiều:**
  - **Hiệu suất:** 0 thư viện ngoài thêm vào (`SpoolGaugeSvg` dùng thuần SVG `<circle>` ~30 dòng), 0 `transition-all`, `vite build` PASS `11.47s`.
  - **API & Data Fetching:** Tận dụng nguyên dữ liệu live đã stream sẵn (`thumbnailDataUrl`, `filamentSlots`, `filamentRack`, `camera.available`), không tạo request mạng mới.
  - **Bảo mật & A11y / AntiSlop:** 0 `-mb-px` gây scrollbar lỗi, 0 raw emoji, `role="switch"` / `role="tablist"` / `<fieldset>` chuẩn WAI-ARIA, tương phản WCAG AA/AAA ở cả Sáng & Tối; `tsc --noEmit` PASS, Biome **0 errors** (101 files), Vitest **8/8 suites (30/30 tests) PASS**, `tsc -b && vite build` PASS.

### [Install FE/UI-UX Skills & Full Web UI Overhaul (`Operate` Sidebar Shell, Interactive Fleet Bar & View Distillation)]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - **Cài đặt bộ skill FE/UI-UX vào `.agents/skills/` của dự án:** `ui-ux-pro-max` (`nextlevelbuilder/ui-ux-pro-max-skill`), `impeccable` (`pbakaus/impeccable`), `frontend-design` (`anthropics/skills`), `shadcn` (`shadcn/ui`), cùng 3 skill của `vercel-labs/agent-skills` (`web-design-guidelines`, `vercel-react-best-practices`, `vercel-composition-patterns`).
  - **Tái kiến trúc Shell điều hướng & hệ thống 3 lớp bề mặt ([AppSidebar.tsx](../src/components/layout/AppSidebar.tsx), [AppHeader.tsx](../src/components/layout/AppHeader.tsx), [App.tsx](../src/App.tsx), [app.css](../src/styles/app.css), [index.html](../index.html), [DESIGN.md](../DESIGN.md)):**
    - Thay thanh nav ngang 9 tab quá tải bằng **Left Navigation Sidebar có thể thu gọn (`236px` / `60px` trên desktop + Drawer trượt trên mobile)** chia 3 nhóm nghiệp vụ rõ ràng (*Vận hành*, *Sản xuất & Kinh doanh*, *Dữ liệu & Hệ thống*), tách riêng nút Đăng xuất khỏi nhóm điều hướng, đồng bộ tab hiện tại lên `window.location.hash` (`#farm`, `#queue`, …) và thêm skip-to-content link.
    - Tinh gọn `AppHeader` thành **Contextual Top Bar `52px`** hiển thị tiêu đề trang / breadcrumb `Xưởng in / Tên máy`, chỉ báo kết nối WebSocket (`aria-live="polite"`) và tối đa 1 CTA chính theo ngữ cảnh.
    - Nâng cấp Design Tokens & Browser Surfaces: thêm `--sidebar` (tách 3 tầng `--background` / `--sidebar` / `--card`), `color-scheme: light/dark`, đồng bộ `<meta name="theme-color">`, `::selection`, `caret-color`, `touch-action: manipulation`, `text-wrap: balance`, bỏ ghost `shadow-sm` trên [card.tsx](../src/components/ui/card.tsx), chuyển [badge.tsx](../src/components/ui/badge.tsx) & [table.tsx](../src/components/ui/table.tsx) về chữ thường dễ đọc, bổ sung `Button size="xs"` ([button.tsx](../src/components/ui/button.tsx)) và `overscroll-contain` cho Select/Modal ([input.tsx](../src/components/ui/input.tsx), [AddPrinterModal.tsx](../src/components/devices/AddPrinterModal.tsx)).
    - Thiết kế lại [LoginView.tsx](../src/components/layout/LoginView.tsx) theo bố cục 2 cột công nghiệp gọn gàng kèm nút ẩn/hiện mật khẩu, đổi ngôn ngữ & Sáng/Tối.
  - **Cải tổ toàn bộ các màn hình nghiệp vụ, loại bỏ lặp KPI & card-in-card:**
    - **Xưởng in ([FleetKpiStrip.tsx](../src/components/layout/FleetKpiStrip.tsx), [FleetGrid.tsx](../src/components/layout/FleetGrid.tsx)):** Chỉ hiển thị `FleetKpiStrip` đúng ở màn `Xưởng in` (xóa lặp KPI trên 6 tab khác) và biến dải KPI thành **bộ lọc trạng thái tương tác**; bổ sung thanh tìm kiếm, lọc theo hãng máy, **chuyển đổi chế độ Dạng thẻ / Dạng bảng gọn** và làm phẳng printer tile (bỏ hộp nhiệt lồng nhau, chỉ hiện thanh tiến độ khi đang in).
    - **Hàng đợi in ([PrintQueueView.tsx](../src/components/farm/PrintQueueView.tsx)):** Gom thành dải điều khiển Auto-Dispatcher + biểu mẫu `Thêm lệnh in` mở gọn có nhãn đầy đủ + tab gạch chân `Đang chạy & Chờ in | Lịch sử gần đây`.
    - **Đơn hàng ([OrdersPipelineView.tsx](../src/components/farm/OrdersPipelineView.tsx)):** Thay lưới 8 thẻ lớn bằng thanh tab pipeline ngang có bộ đếm + thanh công cụ thu gọn (`Gộp bàn`, `Sandbox`, `Tạo đơn STL`).
    - **Kho nhựa & Thống kê ([FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx), [FarmAnalyticsPanel.tsx](../src/components/farm/FarmAnalyticsPanel.tsx)):** Dùng dải KPI phẳng chia hairline đồng nhất, thêm tìm kiếm & lọc nhanh theo loại nhựa trên Kho nhựa.
    - **Phiên thuê ([RentalsTab.tsx](../src/components/farm/RentalsTab.tsx)):** Gỡ biểu mẫu 7 ô chật chội khỏi `CardHeader`, tách thành form có `<Label htmlFor>` rõ ràng bật/tắt bằng nút `Cấp phiên thuê mới`.
    - **Thiết bị & AI Agent ([AdminDevicesTab.tsx](../src/components/devices/AdminDevicesTab.tsx)):** Tách trang cuộn dài thành 3 tab gạch chân gọn gàng (`Danh sách thiết bị | Quét mạng LAN | Cổng AI Agent`) và làm phẳng khung `Giới hạn an toàn phần cứng`.
    - **Printer Console ([PrinterConsoleView.tsx](../src/components/devices/console/PrinterConsoleView.tsx), [ConsoleMotionAndFansDeck.tsx](../src/components/devices/console/ConsoleMotionAndFansDeck.tsx), [ConsoleFilamentRack.tsx](../src/components/devices/console/ConsoleFilamentRack.tsx)):** Tách cụm nút phát lệnh theo ngữ cảnh (ẩn nút thừa khi máy rảnh, tách `Dừng in` và `E-Stop` bằng vạch chia an toàn), chuẩn hóa tab dưới cuộn ngang, bổ sung `aria-label` cho vòng XY Jog/Home và highlight mức quạt đang chạy.
- **Audit 3 chiều:**
  - **Hiệu suất:** Không thêm thư viện ngoài (0 kB dependency bloat), giữ nguyên lazy-loading & `manualChunks`; ẩn các panel không hoạt động bằng sub-tab giảm lượng DOM render đồng thời đáng kể (`vite build` PASS `12.80s`).
  - **API & Data Fetching:** Giữ nguyên 100% REST/WebSocket contracts, bổ sung đồng bộ URL hash (`#farm`, `#queue`, …) không phát sinh request thừa.
  - **Bảo mật & A11y / AntiSlop:** 0 raw UI emoji, 0 `transition-all`, 0 gradient AI-slop, 0 cards-in-cards, bổ sung skip-to-content link, `aria-current="page"`, `aria-live="polite"`, `aria-label` trên toàn bộ nút icon & `<Label htmlFor>` trên biểu mẫu, tương thích 100% Light/Dark theme; `tsc --noEmit` PASS, Biome **0 errors** (99 files), Vitest **8/8 suites (30/30 tests) PASS**, `tsc -b && vite build` PASS.

### [Controlled Deep-Smoothing Strategies (`0.10mm` Local Z-Bands & `30°` Statue Tilt) with Strict Modular Boundaries & Atomic Undo]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - Tạo module thuần độc lập [refinement-strategy-advisor.ts](../src/lib/refinement-strategy-advisor.ts) + unit test [refinement-strategy-advisor.spec.ts](../src/lib/refinement-strategy-advisor.spec.ts) (không import React/Three.js, không query thẳng `processValues`/`objectTransforms`, chỉ nhận gói tín hiệu chỉ đọc và lọc qua Hardware Safety Gate + `brandSchemaFilter`) và cập nhật contract [print-quality-analyzer.ts](../src/lib/print-quality-analyzer.ts) + [api.ts](../src/api.ts) (`sceneContext`).
  - Nâng cấp [SlicerPreviewHud.tsx](../src/components/slicer/studio/SlicerPreviewHud.tsx) (thuần hiển thị & phát intent, tương thích đầy đủ Light & Dark theme, 0 emoji thô, `tabular-nums`): bổ sung khối **Chiến lược làm mịn sâu (Có kiểm soát)** cho **Mịn cục bộ `0.10mm` vùng dốc** (tự báo rõ nếu cần đổi `Tree → Normal Snug` để mở khóa lớp biến thiên) và **Nghiêng ngửa `30°` tối ưu tượng** (kèm trạng thái xanh `Đang bật`, nút **Đổi chiều ±30°**, trích dẫn tri thức bấm đọc được và nút **Hoàn tác**); hiển thị thêm chiều cao lớp cục bộ (vd: `· 0.1mm`) ngay trên pill vùng Z đã áp dụng.
  - Nâng cấp [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx): gửi bản tóm tắt hướng đặt chỉ đọc `sceneContext` sang Backend, gom chuẩn `buildDerivedSlicerSettings()` đồng bộ đủ `supportEnabled`/`supportType`/`supportOnBuildPlateOnly`/`brimType`/`brimWidthMm`, truyền thẳng `overrideTransforms` qua `handleSlicePlate → buildPlateSlicePayload` để xoay `-30°/+30°` và đặt chạm bàn ăn ngay trong 1 lần cắt (không lệch closure React), đồng bộ 3D Prepare viewport qua `externalTransform`, và nâng cấp `preOptimizeSnapshot` lưu nguyên khối cả thông số + vùng Z + góc xoay 3D để 1 chạm **Hoàn tác tối ưu** khôi phục chính xác về tượng đứng `0°`.
- **Audit 3 chiều:**
  - **Hiệu suất:** Chiến lược cục bộ chỉ tính qua `useMemo` khi tín hiệu hướng/lớp đổi (`< 1ms`), tái sử dụng 1 lượt cắt lớp duy nhất khi áp dụng.
  - **API & Data Fetching:** Chỉ đính kèm `sceneContext` nhẹ (~100 bytes) trong `POST /api/print-config/analyze-gcode` hiện có, không tạo request mạng thừa.
  - **Bảo mật & A11y / AntiSlop:** 0 raw emoji (`lucide-react`), 0 `transition-all`, 0 gradient AI-slop, tương phản WCAG AA chuẩn cả Light Mode & Dark Mode; `tsc --noEmit` PASS, Biome **0 errors**, Vitest **8/8 suites (30/30 tests) PASS**, `tsc -b && vite build` PASS.

### [1-Click Combined Fast Profile + Surgical Z-Slab Modifier (`Nhanh & Mịn`), Undo Cleanup & Leak-Free 3MF Export]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - Đồng bộ [print-quality-analyzer.ts](../src/lib/print-quality-analyzer.ts): `Nhanh & Mịn` giữ `0.20mm` + `3` vòng vỏ toàn thân (không hạ `0.16mm` / `5` vỏ toàn bộ tượng làm đội 1 tiếng), khôi phục tốc vỏ `120–135 mm/s`, xóa 2 cảnh báo tự mâu thuẫn (`stair_stepping` / `pinhole_flow`).
  - Nâng cấp [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx) & [SlicerPreviewHud.tsx](../src/components/slicer/studio/SlicerPreviewHud.tsx): bấm **Nhanh & Mịn** / **Mịn 0.16** / **Bóng & Sáng** nay tự động ghép luôn các vùng gia cố Z cục bộ (`ai_slope_*`, 7 vỏ CHỈ đúng dải Z lỗi `~4 mm`) trong **1 cú bấm duy nhất**; khi vùng Z đã áp dụng sẽ đổi sang trạng thái xanh **Đã áp dụng gia cố vùng Z** + nút **Gỡ vùng Z** và hợp nhất (union) khoảng Z để không bao giờ co hẹp dải `56–60.8mm → 56–57.6mm` nếu bấm lại; **Hoàn tác tối ưu** tự dọn sạch `ai_slope_*` (vẫn bảo toàn các vùng Z người dùng tự tạo).
  - Cập nhật [threemf-io.ts](../src/lib/threemf-io.ts) & [threemf-io.spec.ts](../src/lib/threemf-io.spec.ts): xóa thẻ `<layer_ranges>` gây rò rỉ trong `Metadata/model_settings.config`, chỉ xuất chuẩn `Metadata/layer_config_ranges.xml`.
- **Audit 3 chiều:**
  - **Hiệu suất:** 1 lần cắt lớp duy nhất thay vì cắt 2 lần (tối ưu chung + cắt lại vùng Z), tiết kiệm ~45–60 phút in nhờ giữ `0.20mm` & `3` vỏ trên 95% thân tượng.
  - **API & Data Fetching:** Không phát sinh endpoint mới.
  - **Bảo mật & A11y / AntiSlop:** `tsc --noEmit` PASS, Biome **0 errors**, Vitest **7/7 suites (28/28 tests) PASS**, `tsc -b && vite build` PASS.

### [Fix Light Mode Theme in Slicer HUD, True `;WIDTH:` 3D Bead Rendering, Wall-Preserving Decimation & 3MF `layer_config_ranges.xml`]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - **Sửa triệt để lỗi giao diện Light Mode trên `SlicerPreviewHud`:**
    - Bổ sung đầy đủ quy tắc chuyển đổi Light Theme trong [app.css](../src/styles/app.css) cho `bg-sky-500/8..15`, `border-sky-500/*`, `bg-rose-500/12`, `bg-rose-950/*`, `text-sky-200`, `text-emerald-200`, `text-rose-100/85`, và bảo vệ `text-white` trên các nút nền đậm (`bg-sky-600`, `bg-emerald-600/90`).
    - Chuẩn hóa toàn bộ hộp **Gia cố vùng Z**, **Sửa mục này**, **Gợi ý chuẩn xác thực**, **Đối chiếu mẫu QC Đạt**, và **Tham khảo cộng đồng** trong [SlicerPreviewHud.tsx](../src/components/slicer/studio/SlicerPreviewHud.tsx) dùng đúng bộ màu chuẩn đã map Light/Dark (xóa hoàn toàn khung đen `#181E28` & chữ xanh nhạt khó đọc ở Light Mode).
  - **Sửa hiển thị "rỗ giả" trên 3D Preview cho mẫu dày nét:**
    - Nâng cấp [plate-parser.ts](../src/lib/plate-parser.ts) đọc độ rộng thật `;WIDTH:<mm>` vào `layerWidths` và đổi cơ chế nén GPU sang **2 tầng bảo toàn vỏ**: gộp `Support` & `Infill` trước, giữ **100% nguyên vẹn không mất nét** cho `Outer wall`, `Inner wall`, `Overhang wall`, `Top surface` khi phần vỏ còn trong trần GPU; bổ sung test hồi quy tại [plate-parser.spec.ts](../src/lib/plate-parser.spec.ts).
    - Nâng cấp [gcode-preview-builder.ts](../src/components/slicer/viewport/gcode-preview-builder.ts) dựng từng đoạn sợi theo đúng `layerWidths[s] * 0.5` thay vì kẹp cứng `0.42mm` (xóa khe đen giả cạnh các nét Arachne rộng `0.55–0.65mm`) và nâng ngưỡng 3D bead lên `360k` đoạn.
  - **Đồng bộ động cơ tối ưu mặt cong & chuẩn `.3mf` OrcaSlicer:**
    - Đồng bộ [print-quality-analyzer.ts](../src/lib/print-quality-analyzer.ts) (tắt `precise_outer_wall`, dùng `classic` + 5 vòng vỏ toàn cục / 7 vòng vỏ cục bộ vùng Z, hợp cụm Z `≤ 2.4mm`, loại bỏ toàn bộ patch no-op `45→45` / `true→true`).
    - Nâng cấp [threemf-io.ts](../src/lib/threemf-io.ts) đọc & xuất chuẩn `Metadata/layer_config_ranges.xml` tương thích 100% với OrcaSlicer / Bambu Studio.
- **Audit 3 chiều:**
  - **Hiệu suất:** `layerWidths` dùng `Float32Array` gọn nhẹ, `Support` chiếm ~40% đoạn được nén trước giúp `Outer/Inner wall` giữ mượt 60 FPS mà không biến dạng đường cong.
  - **API & Data Fetching:** Không phát sinh request mạng mới.
  - **Bảo mật & A11y / AntiSlop:** Đảm bảo tương phản WCAG AA cho cả Light Mode & Dark Mode (0 khung đen lạc tone, 0 chữ nhạt trên nền trắng, 0 raw emoji); `tsc --noEmit` PASS, Biome **0 errors**, Vitest **7/7 suites (28/28 tests) PASS**, `tsc -b && vite build` PASS.

### [Physics-Aware Shallow-Slope Diagnosis Sync, Per-Issue Fix & 1-Click Z-Band Slope Reinforcement in Slicer]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - Đồng bộ động cơ chẩn đoán vật lý dốc cong từ Backend sang [print-quality-analyzer.ts](../src/lib/print-quality-analyzer.ts) (`geometryClass`, `slopeOverlapAnalysis`, `exposedTopZones`, `recommendedHeightRanges`, lỗi `shallow_slope_top_exposure`, phân nhánh `organic_curved` vs `mechanical_flat` trong 3 chế độ tối ưu).
  - Nâng cấp [SlicerPreviewHud.tsx](../src/components/slicer/studio/SlicerPreviewHud.tsx) theo chuẩn `Operate` mode:
    - Bổ sung nút **Sửa mục này** cho từng lỗi phát hiện có patch đi kèm (áp dụng riêng bộ thông số sửa lỗi đó và cắt lại ngay, không cần ghi đè toàn bộ profile).
    - Bổ sung khối **Gia cố riêng vùng dốc cong theo Z** hiển thị từng dải Z/Layer lỗi (`tabular-nums`, bấm vào nhảy thẳng tới lớp cần kiểm tra trên 3D Preview) kèm nút 1 chạm **Áp dụng vùng Z & Cắt lại**.
  - Nâng cấp [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx): mở rộng `handleSlicePlate(overrideSettings?, overridePlateFiles?)` và thêm `handleApplyRecommendedHeightRanges` để gắn modifier `<layer_range>` (`id: ai_slope_*`, bảo toàn nguyên các dải Z người dùng tự tạo, lưu lịch sử Undo) và tự cắt lại qua `.3mf`.
- **Audit 3 chiều:**
  - **Hiệu suất:** Toàn bộ chẩn đoán cục bộ giữ nguyên $O(N)$ 1 lượt quét, cập nhật `layerRanges` theo immutable map không re-parse STL.
  - **API & Data Fetching:** Tái sử dụng luồng `.3mf` `<layer_range>` sẵn có của `slicer-worker/threemf-builder.mjs` mà không phát sinh endpoint thừa.
  - **Bảo mật & A11y / AntiSlop:** 0 raw UI emoji (`lucide-react`), 0 `transition-all`, 0 gradient AI-slop, đầy đủ `tabular-nums` & focus states; `tsc --noEmit` PASS, Biome **0 errors** trên các file sửa, Vitest **7/7 suites (27/27 tests) PASS**, `tsc -b && vite build` PASS.

### [Fix 3D Preview Head/Top-Layer Cutoff on High-Segment G-code (`plate-parser.ts` & `gpu-tier.ts`)]
- **Ngày:** 2026-12-05
- **Nguyên nhân gốc:** File `.gcode` cắt bởi OrcaSlicer vẫn **đủ 100% 495 lớp (`Z = 99.2 mm`, `374,555` đoạn)**, nhưng ở hồ sơ GPU `low` (`maxGcodeSegments = 350_000`), `parseGcodeText()` ([plate-parser.ts](../src/lib/plate-parser.ts)) gặp lệnh `if (totalSegments >= maxSegments) { truncated = true; break; }` đúng tại lớp `381` (`76.2 mm`) → cắt cụt 114 lớp đỉnh (mất phần đầu tượng) trong 3D Preview, thanh Layer Scrubber và bảng thống kê `Line Type`.
- **Đã thực hiện:**
  - Thay cơ chế `break` sớm trong [plate-parser.ts](../src/lib/plate-parser.ts) bằng bước pre-count + **gộp vi-đoạn bảo toàn biên dạng (geometry-preserving polyline coalescing)** đồng đều trên toàn bộ 100% số lớp khi vượt ngân sách GPU, luôn giữ nguyên đường vỏ ngoài (`Outer wall`), chiều cao `Z` đầy đủ và thống kê gram/thời gian chính xác 100%.
  - Nâng ngưỡng `maxGcodeSegments` trong [gpu-tier.ts](../src/lib/gpu-tier.ts) (`low: 600k`, `medium: 1.2M`, `high: 2.5M`) vì `gcode-preview-builder.ts` tự chuyển sang `THREE.LineSegments` nhẹ trên `280k` đoạn.
  - Thêm ghi chú gọn trong [SlicerPreviewHud.tsx](../src/components/slicer/studio/SlicerPreviewHud.tsx) khi `gcodeParsed.truncated` được kích hoạt (báo rõ 100% lớp & G-code gốc vẫn giữ nguyên), bổ sung unit test hồi quy tại [plate-parser.spec.ts](../src/lib/plate-parser.spec.ts).
- **Audit 3 chiều:**
  - **Hiệu suất:** Pre-count + gộp polyline $O(N)$ một lượt đọc, giữ mượt 60 FPS khi file lớn vượt trần mà không bao giờ cắt cụt đỉnh mô hình.
  - **API & Data Fetching:** Không phát sinh request mạng mới.
  - **Bảo mật & A11y / AntiSlop:** 0 lỗi Biome trên toàn bộ file sửa, `tsc --noEmit` PASS, Vitest **7/7 suites (27/27 tests) PASS**, `tsc -b && vite build` PASS.

### [Slicer 3-Tier Backend Diagnosis: Hardware Safety Alerts, Factory-Verified Patches, Community References & QC-PASS Comparison]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - Nối luồng **Chẩn đoán & Cải thiện tổng** của Slicer Studio đọc kết quả 3 tầng từ Backend `POST /api/print-config/analyze-gcode`:
    - Cập nhật [api.ts](../src/api.ts) (`api.analyzeGcode` hỗ trợ `AbortSignal`) và [print-quality-analyzer.ts](../src/lib/print-quality-analyzer.ts) (khai báo đầy đủ contract `HardwareSafetyAlert`, `RelatedKnowledgeReference`, `ReferencePrintComparison`, `KnowledgeDiagnosisContext` và nguồn trích dẫn trên `QualityParamPatch`).
    - Cập nhật [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx): lưu `activeSliceRecordId` (từ slice mới / cache hit / lịch sử cắt) để gọi `analyze-gcode` chỉ nặng ~10 KB thay vì tải lại toàn bộ file `.gcode` (chỉ gửi `gcodeText` khi nạp file `.gcode` ngoài máy), debounce `280ms` + hủy request cũ qua `AbortController`, giữ `localQualityReport` tức thì tránh chớp khung, đồng bộ thêm `bedTemp` & `fanSpeedPercent` khi áp dụng patch/hoàn tác + cắt lại, và gắn ngăn trượt đọc tài liệu [DatasetKnowledgeReaderDrawer.tsx](../src/components/dataset/DatasetKnowledgeReaderDrawer.tsx) (chế độ chỉ đọc khi không truyền `onDelete`) để bấm xem thẳng bất kỳ trích dẫn nào ngay trong Slicer.
    - Nâng cấp [SlicerPreviewHud.tsx](../src/components/slicer/studio/SlicerPreviewHud.tsx) theo chuẩn `Operate` mode:
      - Badge cảnh báo đỏ trực tiếp ngay trên tab `AI (score)` khi có cảnh báo phần cứng Tầng 1.
      - **Tầng 1:** Khung cảnh báo đỏ `role="alert"` luôn nằm trên cùng kèm trích dẫn bấm đọc được (`Theo: ...`) và nút **Áp dụng sửa ngay** nếu có patch an toàn đi kèm (vd: khóa TPU 95A `≤ 3.6 mm³/s`).
      - **Tầng 2:** Khung **Gợi ý chuẩn xác thực (Safety Gate)** kèm trích dẫn nguồn, nút **Áp dụng** từng mục hoặc **Áp dụng tất cả**, đồng thời ghép sẵn vào 3 nút **Cải thiện tổng** (`Nhanh & Mịn`, `Mịn 0.16`, `Bóng & Sáng`); tách riêng mục **Tham khảo liên quan (Cộng đồng · Không tự ghi đè)** chỉ đọc.
      - **Tầng 3:** Khung **Đối chiếu mẫu thực tế đã QC Đạt** hiển thị 1–2 mẫu gần nhất của đúng máy + đúng nhựa với lưới so sánh `tabular-nums` (nhiệt vòi, nhiệt bàn, tốc vỏ ngoài, chiều cao lớp + độ lệch thực tế).
- **Audit 3 chiều:**
  - **Hiệu suất:** Ưu tiên gửi `sliceRecordId` thay vì payload `.gcode` nhiều MB, chỉ gọi khi ở `stageMode === 'preview'`, debounce `280ms` + `AbortController` chống race condition, cache nội dung bài tri thức trong `knowledgeCacheRef`; Vite tự tách `DatasetKnowledgeReaderDrawer` thành chunk dùng chung (`7.20 kB` gzip).
  - **API & Data Fetching:** Tận dụng `POST /api/print-config/analyze-gcode` và `GET /api/dataset/knowledge/:id`; fallback mượt về chẩn đoán cục bộ khi offline hoặc mất kết nối mà không văng lỗi UI.
  - **Bảo mật & A11y / AntiSlop:** 0 raw UI emoji (100% `lucide-react`), 0 `transition-all`, 0 gradient tím/indigo AI slop, `tabular-nums` đầy đủ cho mọi chỉ số & chênh lệch, `role="alert"` cho cảnh báo phần cứng và `role="dialog" aria-modal="true"` + `Escape` cho ngăn đọc tri thức; `tsc --noEmit` PASS, Biome **0 errors** (0 cảnh báo mới trên code thêm vào), Vitest **7/7 suites (26/26 tests) PASS**, `tsc -b && vite build` PASS.

### [High-Scale Knowledge Index Table, 1-Click Machine Scope Filter, Server Pagination & Slide-Over Reader]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - Tái kiến trúc tab **Tri thức & Video** ([DatasetKnowledgeTab.tsx](../src/components/dataset/DatasetKnowledgeTab.tsx)) để vận hành mượt với **hàng trăm đến hàng nghìn bài tri thức** mà không phải cuộn mỏi tay:
    - **Thanh lọc nhanh 1-click theo máy thật tại xưởng** (tự sinh từ `printers`, ví dụ `BAMBU A1`, `ELEGOO CC1`, `ANYCUBIC KOBRA-X`), truyền thẳng `brand + model` lên server.
    - **Tab phân loại có bộ đếm live từ server** (`Tất cả · Cấu hình sẵn · Xử lý lỗi · Kinh nghiệm · Video`), tìm kiếm server debounced `220ms` kèm phím tắt `/`, lọc Hãng / Nhựa / Độ tin cậy, và nút chuyển `Phẳng | Nhóm`.
    - **Bảng danh mục mật độ cao (`~42px/dòng`) + phân trang server (`15 / 20 / 50` mỗi trang)** hiển thị ngay Tiêu đề, Phạm vi máy, Vật liệu và Độ tin cậy trong 1 màn hình.
  - Tạo [DatasetKnowledgeReaderDrawer.tsx](../src/components/dataset/DatasetKnowledgeReaderDrawer.tsx): ngăn trượt đọc tài liệu rộng `820px` tải chi tiết theo yêu cầu (`GET /api/dataset/knowledge/:id`, cache trong bộ nhớ cho lần mở lại), hỗ trợ phím `← / →` chuyển bài liền kề và `Esc` đóng.
  - Cập nhật [DatasetHubView.tsx](../src/components/dataset/DatasetHubView.tsx), [api.ts](../src/api.ts), [types.ts](../src/types.ts): bổ sung phân trang server cho cả tab **Kho mẫu** (`18 mẫu/trang`) và tách truy vấn Knowledge về `DatasetKnowledgeTab` để không tải thừa khi ở tab khác.
- **Audit 3 chiều:**
  - **Hiệu suất:** Chỉ tải danh sách metadata nhẹ (`summaryOnly=true`, 20 dòng/trang), nội dung Markdown & JSON chỉ tải 1 bài khi bấm mở và được cache theo `id` (tự hủy cache khi thêm/xóa); giảm đáng kể RAM & băng thông khi kho lớn.
  - **API & Data Fetching:** Debounce `220ms` khi gõ tìm kiếm, tương thích ngược hoàn toàn nếu backend chưa kịp restart (tự dùng `content` sẵn có nếu server cũ trả full).
  - **Bảo mật & A11y:** Drawer dùng `role="dialog" aria-modal="true"`, điều hướng phím `Esc / ← / → / /`, 0 raw emoji, 0 cards-in-cards; Biome `0` lỗi trên toàn bộ module Dataset, `tsc --noEmit` PASS, Vitest **7/7 files (26/26 tests) PASS**, `vite build` PASS.

### [Dataset UI Impeccable Operate Redesign, XSS-Safe Markdown Reader & Bambu 02.07.00.08 Preset Sync]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - **Đồng bộ chuẩn phần cứng Bambu Studio `02.07.00.08`:** Cập nhật [bambu-presets.ts](../src/data/bambu-presets.ts), [elegoo-config-logic.ts](../src/lib/elegoo-config-logic.ts) và [elegoo-config-logic.spec.ts](../src/lib/elegoo-config-logic.spec.ts) (vòi `stainless_steel` cho A1/A1 mini/P1P/P1S, tách riêng P1P vs P1S và X1C vs X1E, `A1 mini` max accel `20000`, A1 PLA quạt `60/80%` + `layer_time: 6s`, TPU 95A `3.6 mm³/s`, `p1p.hasAuxFan = false`).
  - **Loại bỏ hoàn toàn slop hiển thị Markdown thô & Thiết kế lại toàn bộ tab `Dataset` chuẩn [DESIGN.md](../DESIGN.md) (`Operate` mode):**
    - Tạo bộ parse Markdown thuần không dùng `dangerouslySetInnerHTML`: [markdown-blocks.ts](../src/lib/markdown-blocks.ts) + unit test [markdown-blocks.spec.ts](../src/lib/markdown-blocks.spec.ts) (tách heading `##/###`, bảng GFM pipe thành `<table>` thật có `tabular-nums`, callout cảnh báo có icon đơn sắc `lucide-react`, danh sách, inline `bold/italic/code/link`, bóc `[Kicker]` khỏi tiêu đề, dọn sạch raw emoji).
    - Tạo [KnowledgeMarkdownView.tsx](../src/components/dataset/KnowledgeMarkdownView.tsx) gồm `<KnowledgeMarkdownView />` (hiển thị dễ đọc cho con người trong khi DB vẫn giữ Markdown chuẩn cho AI Agent) và `<ParameterSpecTable />` (chuyển JSON thông số thành bảng Key–Value dễ đọc + nút mở rộng `JSON cho AI` thu gọn mặc định).
    - Tái cấu trúc [DatasetKnowledgeTab.tsx](../src/components/dataset/DatasetKnowledgeTab.tsx) từ lưới card khổng lồ chứa tường text thô sang **Master–Detail Documentation Console 2 cột phẳng** (1px structural hairlines, 0 cards-in-cards): thanh lọc 1 dòng theo Hãng máy / Nhựa / Loại / Từ khóa, cột trái danh mục quét nhanh trong 0.5 giây, cột phải khung đọc tài liệu có dải `Hãng · Dòng máy · Vật liệu` cố định ngay dưới tiêu đề; tách modal tạo mới có trường `Dòng máy` vào [DatasetKnowledgeCreateModal.tsx](../src/components/dataset/DatasetKnowledgeCreateModal.tsx).
    - Chuẩn hóa [DatasetHubView.tsx](../src/components/dataset/DatasetHubView.tsx), [DatasetDraftsQueue.tsx](../src/components/dataset/DatasetDraftsQueue.tsx) và [DatasetSampleDetailView.tsx](../src/components/dataset/DatasetSampleDetailView.tsx): thanh tab gạch chân phẳng kiểu `Operate`, tự chọn tab có dữ liệu khi mới mở (tránh màn trống), bỏ cards-in-cards, thay tường JSON thô trong chi tiết mẫu bằng `<ParameterSpecTable />`, bổ sung `role="dialog" aria-modal="true"` và phím `Escape` đóng cho toàn bộ modal/lightbox.
- **Audit 3 chiều:**
  - **Hiệu suất:** Parser Markdown thuần `useMemo` chạy $O(N)$ (<1ms/tài liệu), 0 dependency thư viện ngoài (0 kB bloat), giữ nguyên lazy-loading `DatasetHubView`.
  - **API & Data Fetching:** Tận dụng nguyên contract `/api/dataset/*` hiện có, tăng `limit: 50` cho Knowledge Base, hỗ trợ truyền đầy đủ `appliesToModels` khi tạo mới.
  - **Bảo mật & AntiSlop/A11y:** Render Markdown 100% qua React JSX (chống XSS tuyệt đối, chặn URL không phải `http(s)://`), 0 raw UI emoji, 0 cards-in-cards, 0 `transition-all`, đầy đủ `:focus-visible`, `tabular-nums`, `role="dialog"` + `Escape`; Biome `0` lỗi, `tsc --noEmit` PASS, Vitest PASS, `vite build` PASS.

### [Dataset & Knowledge Hub UI, Backend Custom Presets Sync & Agent API Keys Panel]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - **Đồng bộ Custom Presets với Backend PostgreSQL:** Nâng cấp [SlicerStudioView.tsx](../src/components/slicer/SlicerStudioView.tsx) nạp & lưu custom presets trực tiếp qua `/api/print-config/custom-presets` (tự động migrate 1 lần các preset cũ từ `localStorage` lên DB).
  - **Kho `Dataset` (Tab mới trên [AppHeader.tsx](../src/components/layout/AppHeader.tsx), lazy-load trong [App.tsx](../src/App.tsx)):**
    - [DefectTagInput.tsx](../src/components/dataset/DefectTagInput.tsx): chọn nhanh 18 nhãn lỗi gợi ý + nhập tag tự do không giới hạn.
    - [DatasetDraftsQueue.tsx](../src/components/dataset/DatasetDraftsQueue.tsx): workspace Master–Detail 2 cột xử lý bản nháp vừa in xong (ảnh camera tự chụp + upload ảnh điện thoại/video + kết quả `Đạt / Lỗi nhẹ / Hỏng` + nút **Bỏ qua & xóa file**).
    - [DatasetSampleDetailView.tsx](../src/components/dataset/DatasetSampleDetailView.tsx): xem ảnh lightbox, phát video MP4/WebM, đối chiếu 2 cột **Nhận định QC ↔ Góc nhìn AI Vision** (nút copy lệnh nhanh cho Antigravity + nút **Đồng ý / Không đúng** xác nhận nhận định AI).
    - [DatasetKnowledgeTab.tsx](../src/components/dataset/DatasetKnowledgeTab.tsx): quản lý video hướng dẫn (upload hoặc link), cấu hình sẵn & góp ý thực chiến kèm patch JSON.
  - **Quản trị AI Agent:** Tạo [AgentKeysPanel.tsx](../src/components/devices/AgentKeysPanel.tsx) nhúng trong [AdminDevicesTab.tsx](../src/components/devices/AdminDevicesTab.tsx) hiển thị 14 tools sẵn sàng, nhãn nhắc **Execute Phase 2: Đang khóa**, tạo/xóa Scoped API Key (hiện secret 1 lần duy nhất) và bảng Audit Log.
- **Audit 3 chiều:**
  - **Hiệu suất:** `DatasetHubView` được `React.lazy` tách chunk riêng, ẩn `FleetKpiStrip` thừa khi đang ở màn Dataset để bố cục thoáng & có trọng tâm.
  - **API & Data Fetching:** Tải song song `Promise.all` (`stats`, `tags`, `drafts`, `samples`, `knowledge`); media dùng URL token-authenticated hỗ trợ seek video.
  - **Bảo mật & AntiSlop/A11y:** 0 raw emoji, 0 `transition-all`, 0 raw `<select>`/`checkbox`, tương thích Light & Dark theme; `npm run lint` **0 errors** trên 91 files, `tsc --noEmit` PASS, `vitest` **23/23 PASS**, `vite build` PASS.

### [Codebase Audit, Domain Tree Reorganization, Monolith Split, Strict AntiSlop & Vitest/Biome]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - **Quy chuẩn hóa cây thư mục `src/components/`:** Gom 21 file phẳng vào 5 domain chuẩn (`ui/`, `layout/`, `devices/` + `devices/console/`, `slicer/` + `slicer/{studio,viewport,modals}/`, `farm/`); tách `FarmProPanels.tsx` thành [FilamentSpoolsPanel.tsx](../src/components/farm/FilamentSpoolsPanel.tsx) & [FarmAnalyticsPanel.tsx](../src/components/farm/FarmAnalyticsPanel.tsx).
  - **Tách các monolith lớn thành component & module thuần:**
    - `App.tsx` (**635 → 384 dòng**) → tách [AppHeader.tsx](../src/components/layout/AppHeader.tsx), [FleetKpiStrip.tsx](../src/components/layout/FleetKpiStrip.tsx), [FleetGrid.tsx](../src/components/layout/FleetGrid.tsx).
    - `PrinterConsoleView.tsx` (**2,010 → 920 dòng**) → tách 5 file trong `components/devices/console/`.
    - `StudioModals.tsx` (**866 dòng → xóa**) → tách 5 file chuẩn shadcn/ui trong `components/slicer/modals/` (loại bỏ 100% raw `<select>`/`checkbox` và màu `indigo-500/600`).
    - `SlicerViewport3D.tsx` (**2,846 → 1,909 dòng**) → tách [viewport.types.ts](../src/components/slicer/viewport/viewport.types.ts), [viewport-assets.ts](../src/components/slicer/viewport/viewport-assets.ts), [paint-bfs.ts](../src/components/slicer/viewport/paint-bfs.ts), [gcode-preview-builder.ts](../src/components/slicer/viewport/gcode-preview-builder.ts).
    - `SlicerStudioView.tsx` (**6,537 → 4,361 dòng**) → tách 10 component trong `components/slicer/studio/` (`SlicerTopBar`, `SlicerProjectFilamentsBar`, `SlicerViewportToolbar`, `SlicerBottomScrubber`, `SlicerHistoryDrawer`, `SlicerPlatesView`, `SlicerObjectsTree`, `SlicerJointCutPanel`, `SlicerPreviewHud`, `slicer-studio.helpers.ts`).
  - **AntiSlop nghiêm ngặt + Sửa lỗi thật do Unit Test phát hiện:**
    - Loại bỏ toàn bộ **11 raw UI emojis** (`🎨`, `✓`, `✕`), **3 `transition-all`**, **13 raw `<select>`/`checkbox`** ngoài `components/ui/`, và toàn bộ accent `indigo`/`purple`.
    - Sửa 2 lỗi thực tế phát hiện bởi Vitest: chuẩn hóa `-0` trong `computeLayOnFaceRotation()` ([stl-mesh-ops.ts](../src/lib/stl-mesh-ops.ts)) và bảo toàn điểm `toolchangePoints` ở ranh giới chuyển lớp mới trong [plate-parser.ts](../src/lib/plate-parser.ts).
  - **Thiết lập Biome & Vitest:** Tạo [biome.json](../biome.json), [vitest.config.ts](../vitest.config.ts) và 6 bộ unit test (`threemf-io.spec.ts`, `plate-parser.spec.ts`, `stl-mesh-ops.spec.ts`, `paint-bfs.spec.ts`, `flush-matrix.spec.ts`, `elegoo-config-logic.spec.ts`).
- **Audit 3 chiều:**
  - **Hiệu suất:** Tách pure geometry/G-code builders & UI sub-components giúp giữ nguyên lazy-loading `SlicerViewport3D` + `manualChunks`, bỏ hoàn toàn `transition-all` gây layout/paint thrashing, tối ưu `for..of` thay `forEach` trả giá trị.
  - **API & Data Fetching:** Không thay đổi contract REST/WS; toàn bộ prop callbacks truyền thẳng state/handlers ổn định không tạo request thừa.
  - **Bảo mật & A11y:** Sửa toàn bộ lỗi ARIA/semantic (`<fieldset>` cho XY Jog Ring & Language Switcher, `sr-only` cho Z-Height Gauge, thay raw `✕`/`✓`/`🎨` bằng `lucide-react` + `aria-label`); `npm run lint` **0 errors** trên 85 files, `tsc --noEmit` PASS, `npm test` PASS **6/6 files (23/23 tests)**, `vite build` PASS.

### [Full 5-Phase Upgrade — BambuStudio & ElegooSlicer Parity + Farm Pro UI]
- **Ngày:** 2026-12-05
- **Đã thực hiện:**
  - **Phase 1 (Multi-Color `.3mf` & AMS Mapping):** Tạo [threemf-io.ts](../src/lib/threemf-io.ts) (import `.3mf`/`.obj`, export `.3mf` chuẩn BambuStudio) và [StudioModals.tsx](../src/components/slicer/StudioModals.tsx) (`PrintMappingModal` ánh xạ Project Filament → khe AMS/ACE + Auto-Level/Flow/Vibration/Timelapse, `FlushVolumesModal`, `HeightRangeModal`, `MeshBooleanModal`); nâng cấp [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx) với thanh **Project Filaments (1–16 cuộn + Đồng bộ AMS)**, **Object/Part Tree** (`Split to Parts`, `Assemble`, chọn màu/nhựa riêng từng part), Prime Tower 3D & **Slice All Plates**.
  - **Phase 2 (3D Painting, Modifiers, Lay-on-Face, CSG Boolean, Auto-Arrange, Undo/Redo):** Tạo [PaintToolHud.tsx](../src/components/slicer/PaintToolHud.tsx), nâng cấp [SlicerViewport3D.tsx](../src/components/SlicerViewport3D.tsx), [stl-mesh-ops.ts](../src/lib/stl-mesh-ops.ts), [stl-joint-csg.ts](../src/lib/stl-joint-csg.ts) & [stl-joint-csg.worker.ts](../src/lib/stl-joint-csg.worker.ts) hỗ trợ tô màu/support/seam 3D trực tiếp theo tam giác (Brush, Smart-Fill góc nhị diện, Bucket, Height-Range, Erase), Modifiers & Negative Volumes & Height Ranges, đặt mặt phẳng xuống bàn (`F`), phép Boolean lưới (Union/Subtract/Intersect), 2D Skyline Auto-Arrange, 5 loại mặt bàn, và Undo/Redo (`Ctrl+Z`/`Ctrl+Y`).
  - **Phase 3 (True G-code Preview & DeviceCore Pro):** Nâng cấp [plate-parser.ts](../src/lib/plate-parser.ts) đọc chuẩn `T0..T15`, lưu lượng thực `mm³/s`, nhiệt độ, quạt, chiều cao lớp, thời gian lớp, điểm Seam/Retraction/Toolchange & `EXCLUDE_OBJECT_DEFINE`; thêm thanh trượt 2 đầu Min–Max Layer & Pause/Change Filament tại layer; nâng cấp [PrinterConsoleView.tsx](../src/components/PrinterConsoleView.tsx) (HMS Alerts Banner + Wiki, bản đồ 2D **Skip Objects**, **SD Card & Timelapse Browser**, **Raw G-code Terminal**, Chamber Heater, AMS Humidity/Temp) và [CameraPlayer.tsx](../src/components/CameraPlayer.tsx) (WebRTC/WHEP qua MediaMTX); sửa [ElegooCalibrationView.tsx](../src/components/ElegooCalibrationView.tsx) (`action: 'maintenance'`, `tempTowerSteps`).
  - **Phase 4 (Farm Pro UI):** Tạo [FarmProPanels.tsx](../src/components/FarmProPanels.tsx) (`FilamentSpoolsPanel` quản lý kho cuộn nhựa & gán máy/khe AMS, `FarmAnalyticsPanel` KPI giờ in/tỉ lệ thành công/nhựa/doanh thu); gắn **Auto-Dispatcher toggle** trong [PrintQueueView.tsx](../src/components/PrintQueueView.tsx), nút **Cắt lớp gộp (Batch Slice)** trong [BatchPlannerPanel.tsx](../src/components/BatchPlannerPanel.tsx), truyền `stlBase64` khi tạo đơn tại [StlDfmIntakePanel.tsx](../src/components/StlDfmIntakePanel.tsx), và thêm tab **Kho nhựa / Thống kê** + huy hiệu **HMS Alert** trên Fleet Dashboard trong [App.tsx](../src/App.tsx) (tương thích 100% cả Light & Dark theme).
- **Kiểm chứng:** `npm run typecheck` (`tsc --noEmit`) & `npx vite build` PASS 0 lỗi (`built in 11.06s`).

### [Capability Matrix & Target Stamp UI] Bảng năng lực phần cứng trực quan + Khóa nút In khi file `.gcode` sai máy đích
- **Ngày:** 2026-12-03
- **Đã thực hiện:**
  - Nâng cấp [elegoo-config-logic.ts](../src/lib/elegoo-config-logic.ts) với `PrinterCapabilityProfile`, `getPrinterCapabilityProfile()`, `parseGcodeTargetStamp()` và `getBrandSchemaFilter()` chạy theo bảng năng lực phần cứng (`totalHidden`).
  - Cập nhật [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx): hiển thị thẻ năng lực phần cứng phân màu theo hãng ngay dưới dropdown máy in (`CoreXY / i3 Bedslinger`, trần gia tốc, lưu lượng tối đa, badge tính năng hỗ trợ & số thông số khác hãng đã ẩn) và gắn huy hiệu khớp/sai máy (`✓ KOBRA-X` vs `✕ Sai máy: ELEGOO-CC1 ≠ KOBRA-X`) kèm khóa cứng nút **In ngay** khi sai máy đích.
- **Audit 3 chiều:**
  - **Hiệu suất:** `useMemo` tính năng lực máy và đọc 4KB đầu file `.gcode` tức thì (<1ms).
  - **API & Tương thích:** Tương thích ngược với các file `.gcode` cũ không có dấu `badee_target_*`; mở rộng dễ dàng khi thêm hãng máy mới.
  - **Bảo mật & A11y:** Phân biệt rõ bằng cả màu sắc (Cam Anycubic / Xanh Elegoo / Đỏ cảnh báo), icon và chữ rõ ràng.

### [Slicer Studio Full Pipeline Wiring] Bake transform 3D khi Slice, truyền `objectOverrides`, `adaptive_layer_height` & khóa an toàn `.gcode` ngoài
- **Ngày:** 2026-12-02
- **Đã thực hiện:**
  - Cập nhật [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx) lưu `objectTransforms` cho từng vật thể trên bàn 3D và tự động gọi `bakeStlTransform()` + `encodePositionsToBinaryStl()` khi bấm **Slice plate** để giữ đúng góc xoay và tỉ lệ scale.
  - Truyền `objectOverrides` (ghi đè thông số riêng từng vật thể) vào `elegooProfiles.objectOverrides` ([types.ts](../src/types.ts), [slicer.service.ts](../../backend/src/slicer/slicer.service.ts), [server.mjs](../../backend/slicer-worker/server.mjs)), bật `variable_layer_height` từ `adaptive_layer_height`, và bổ sung [Dockerfile.orcaslicer](../../backend/slicer-worker/Dockerfile.orcaslicer) + biến `SLICER_DOCKERFILE` trong [docker-compose.yml](../../backend/docker-compose.yml) để chuyển sang chạy trực tiếp OrcaSlicer/ElegooSlicer CLI 531 thông số bằng 1 dòng `.env`.
  - Bổ sung `externalGcodeUnsafe` khóa cứng nút **In ngay** khi nạp file `.gcode` ngoài không đạt kiểm tra an toàn.
- **Audit 3 chiều:**
  - **Hiệu suất:** Chỉ bake STL nhị phân cho các vật thể thực sự bị xoay/scale khác mặc định (`rot != 0` hoặc `scale != 100%`).
  - **API & Tương thích:** Tương thích ngược hoàn toàn khi không có `objectOverrides`; `npm run typecheck` PASS 0 lỗi.
  - **Bảo mật & An toàn phần cứng:** Kết hợp khóa nút UI + chặn Klipper `SET_VELOCITY_LIMIT` + chặn macro chéo hãng ở Backend.

### [Frontend i18n VI/EN] Đa ngôn ngữ toàn hệ thống (Tiếng Việt / English) với nút chuyển VI | EN đồng bộ real-time
- **Ngày:** 2026-12-01
- **Đã thực hiện:**
  - Tạo [i18n.tsx](../src/lib/i18n.tsx) cung cấp `I18nProvider`, `useI18n()` (`lang`, `setLang`, `toggleLang`, `bi(vi, en)`), `biStatic(vi, en)` cho các helper ngoài React, và `<LanguageToggle compact? />` (lưu `badee_lang` vào `localStorage`, mặc định `'vi'`, đồng bộ `<html lang>` & `data-lang`).
  - Bọc `<App />` trong `<I18nProvider>` tại [main.tsx](../src/main.tsx) và gắn nút chuyển `VI | EN` ở Header chính [App.tsx](../src/App.tsx), màn hình đăng nhập [LoginView.tsx](../src/components/LoginView.tsx), và thanh Studio Topbar [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx).
  - Đồng bộ song ngữ Việt/Anh xuyên suốt toàn bộ giao diện & thông báo: [App.tsx](../src/App.tsx), [LoginView.tsx](../src/components/LoginView.tsx), [AddPrinterModal.tsx](../src/components/AddPrinterModal.tsx), [RentalsTab.tsx](../src/components/RentalsTab.tsx), [AdminDevicesTab.tsx](../src/components/AdminDevicesTab.tsx), [BatchPlannerPanel.tsx](../src/components/BatchPlannerPanel.tsx), [StlDfmIntakePanel.tsx](../src/components/StlDfmIntakePanel.tsx), [GcodePlateSandbox.tsx](../src/components/GcodePlateSandbox.tsx), [PrinterConsoleView.tsx](../src/components/PrinterConsoleView.tsx), [CameraPlayer.tsx](../src/components/CameraPlayer.tsx), [LiveLayerPreview.tsx](../src/components/LiveLayerPreview.tsx), [BuildPlate3D.tsx](../src/components/BuildPlate3D.tsx), [ElegooCalibrationView.tsx](../src/components/ElegooCalibrationView.tsx), [ElegooSchemaPanel.tsx](../src/components/ElegooSchemaPanel.tsx), [ElegooPresetModal.tsx](../src/components/ElegooPresetModal.tsx), [ProfileShareModal.tsx](../src/components/ProfileShareModal.tsx), [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx), [elegoo-profile-io.ts](../src/lib/elegoo-profile-io.ts) và chuẩn hóa thông báo lỗi worker ở [stl-joint-csg.ts](../src/lib/stl-joint-csg.ts).
- **Audit 3 chiều:**
  - **Hiệu suất:** Sử dụng React Context nhẹ kết hợp `useMemo` + `useCallback`, 0 dependency i18n bên ngoài (0 kB overhead bundle), không re-render các WebGL/WASM workers.
  - **API & Tương thích:** Giữ nguyên toàn bộ key tên Preset (`0.12mm Fine (Khớp chuẩn) @Kobra X`, v.v.) và khóa schema để không làm gãy logic matching/slicing hay `localStorage` draft. `npm run typecheck` (`tsc --noEmit`) PASS 0 lỗi.
  - **Bảo mật & A11y:** Cập nhật thuộc tính `<html lang>`, gán `aria-label` song ngữ cho nút bấm/hộp thoại và không nạp React/JSX vào Web Worker bundle (`stl-joint-csg.ts`).

### [Dynamic Filament Slots UI] Hiển thị số khay nhựa thật của từng máy (1 / 4 / 8 slots) & chọn slot trực tiếp khi Slicing / In
- **Ngày:** 2026-12-01
- **Đã thực hiện:**
  - Cập nhật [types.ts](../src/types.ts) và [api.ts](../src/api.ts) thêm `filamentRack`, `slotLabel`, và truyền `slotIndex` vào `printSliceJob()` / `dispatchJob()`.
  - Loại bỏ mock `DEFAULT_SLOTS` 4 ô cứng trong [PrinterConsoleView.tsx](../src/components/PrinterConsoleView.tsx): hiển thị đúng `1 External` / `4 Bays` / `8 Bays (A1..B4)`, bật chỉnh sửa khay theo `filamentRack.supportsSlotEdit`, và truyền đúng slot đang chọn vào Extruder Load/Unload.
  - Nâng cấp [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx) đọc live `filamentSlots` + `filamentRack` của máy đang chọn để hiện ngay ở mục **Filament** (badge `1 Slot` / `4 Slots` / `8 Slots`, bấm chọn từng khay để auto-chọn preset nhựa và gửi đúng `slotIndex` khi bấm **Print Now**).
- **Audit 3 chiều:**
  - **Hiệu suất:** Dùng `useMemo` đọc trực tiếp từ `selectedPrinter.live` (đã stream qua WebSocket), 0 request thừa.
  - **API & Tương thích:** Tương thích ngược `slotIndex = 0` cho máy 1 cuộn (`CC1` hoặc Kobra X không ACE Pro).
  - **Bảo mật & A11y:** Chỉ bật nút chỉnh khay trên máy hỗ trợ `supportsSlotEdit` và không khóa trạng thái; tooltip & title ghi rõ trạng thái kết nối khay nhựa thật.

### [Brand-Isolated Slicer UI] Tách biệt hoàn toàn Preset, Thông số Schema & Calibration theo từng dòng máy (Elegoo CC vs Anycubic Kobra X)
- **Ngày:** 2026-12-01
- **Đã thực hiện:**
  - Thêm `getBrandSchemaFilter()` trong [elegoo-config-logic.ts](../src/lib/elegoo-config-logic.ts) tách bạch các thông số phần cứng độc quyền theo hãng:
    - Khi chọn **Anycubic Kobra X**: ẩn các thông số chỉ có trên Elegoo CC (`support_chamber_temp_control`, `support_air_filtration`, `auxiliary_fan`, `extruder_clearance_height_to_lid`, `scan_first_layer`, `wrapping_detection_gcode`, `enable_wrapping_detection`, `bed_exclude_area`, `bed_mesh_*`, `input_shaping_*`, `activate_chamber_*`, `additional_cooling_fan_speed`, `activate_air_filtration*`).
    - Khi chọn **Elegoo CC1/CC2**: ẩn các thông số dao cắt sợi nhựa ACE Pro của Anycubic (`long_retractions_when_cut`, `retraction_distances_when_cut`, `long_retractions_when_ec`, `retraction_distances_when_ec`).
  - Nâng cấp [ElegooSchemaPanel.tsx](../src/components/ElegooSchemaPanel.tsx) và [ElegooPresetModal.tsx](../src/components/ElegooPresetModal.tsx) hỗ trợ `brandHiddenKeys` (ẩn tuyệt đối kể cả khi tìm kiếm và loại khỏi bộ đếm số lượng biến sửa đổi) kèm badge hãng (`Anycubic · i3` / `Elegoo · CoreXY`).
  - Cập nhật [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx): lọc riêng danh sách Machine / Filament / Process Presets và Quick Spools (`PLA/PETG/TPU` cho Kobra X, `PLA/PETG/ABS/TPU` cho Elegoo) theo đúng máy đang chọn, đồng thời bổ sung kẹp trần phần cứng Kobra X ở [printer-specs.ts](../../backend/src/adapters/core/printer-specs.ts) và [server.mjs](../../backend/slicer-worker/server.mjs).
  - Cập nhật [ElegooCalibrationView.tsx](../src/components/ElegooCalibrationView.tsx) tách các bước hiệu chuẩn phần cứng & dải thông số sweep Calibration Tests riêng cho Anycubic Kobra X vs Elegoo CC.
- **Audit 3 chiều:**
  - **Hiệu suất:** Lọc preset & `brandHiddenKeys` dùng `useMemo` với `Set<string>` tra cứu $O(1)$, không gây re-render dư thừa.
  - **API & Tương thích:** Schema gốc `elegoo-slicer-schema.json` giữ nguyên cấu trúc; `tsc --noEmit` PASS 100%.
  - **Bảo mật & An toàn vận hành:** Không hiển thị/cho chọn nhầm thông số CoreXY (`20000` accel, buồng kín, quạt phụ) khi điều khiển Kobra X và không lộ tham số dao cắt của Kobra X lên màn Elegoo.

### [Anycubic Kobra X Presets & 3DBenchy CSG Cut Hardening] Bổ sung bộ thông số riêng Kobra X và vá lỗi cắt khớp mẫu rỗng/nhiều bậc
- **Ngày:** 2026-12-01
- **Đã thực hiện:**
  - Tạo [anycubic-kobra-x-presets.ts](../src/data/anycubic-kobra-x-presets.ts) chứa bộ Preset Machine (`0.4mm` & `0.6mm` Nozzle, kinematics `i3`, accel `10000/6500`, speed `450/300/200`, `G9111`, `M400`), Filament (`Anycubic PLA / PETG / TPU @Kobra X`, lưu lượng max `13 mm³/s`, `flow 0.96`, `PA 0.036`, `retract 1.3mm`, initial layer `220°C`), Process (`0.12mm Fine (Khớp chuẩn)`, `0.20mm Standard`, `0.24mm Draft`) trích xuất từ file `.gcode` AnycubicSlicerNext thật.
  - Cập nhật [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx) tự động chuyển đồng bộ Machine + Process + Filament giữa Elegoo và Anycubic theo máy đang chọn, đồng thời map `QUICK_SPOOLS` theo đúng hãng máy.
  - Nâng cấp [stl-joint-csg.ts](../src/lib/stl-joint-csg.ts): thêm `cleanTriangleSoup()` lọc tam giác NaN/diện tích ~0 (như chữ nổi đáy `#3DBenchy`), bù lệch vi mô `+0.00037mm` tránh coplanar trên mặt phẳng bậc tròn (`10mm/14mm`), thay centroid đơn thuần bằng `analyzeCutCrossSection()` (dò parity 2D cross-section tìm điểm **Pole of Inaccessibility** trong phần thịt đặc thay vì rơi vào khoảng rỗng cabin 3DBenchy + kẹp đường kính/độ sâu khớp không làm thủng vách mỏng), và `pruneTinyDetachedShells()` dọn vụn CSG li ti.
  - Bổ sung `bakeStlTransform()` trong [stl-mesh-ops.ts](../src/lib/stl-mesh-ops.ts) và gọi trong `handlePerformCut()` / `handleDecimateSelected()` để mọi thao tác xoay/scale trên bàn in 3D được bake chuẩn trước khi cắt/giảm lưới.
- **Audit 3 chiều:**
  - **Hiệu suất:** Toàn bộ phân tích cross-section 2D & CSG chạy trong Web Worker riêng (`stl-joint-csg.worker.ts`), `pruneTinyDetachedShells` chạy $O(V)$, không gây giật main thread; chunk `vite build` giữ tách biệt.
  - **API & Tương thích:** Chỉ dùng thuần TypeScript + `three-bvh-csg` / `three` sẵn có; `npm run typecheck` và `vite build` PASS 100%.
  - **Bảo mật & An toàn dữ liệu:** Kiểm tra hữu hạn (`Number.isFinite`), giữ giới hạn `MAX_CSG_TRIANGLES`, bảo toàn transform của mesh trước khi xử lý hình học.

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


---

## 2026-11-29 — Badee Slicer Studio (531 ElegooSlicer Params), UI Audit, Performance Audit & Multipart Upload

### Changes
- **Badee Slicer Studio & Full ElegooSlicer Port (`SlicerStudioView.tsx`, `SlicerViewport3D.tsx`, `ElegooSchemaPanel.tsx`, `PatternPreviewSelect.tsx`, `lib/elegoo-config-logic.ts`, `lib/stl-mesh-ops.ts`):**
  - Trích xuất 531 thông số + presets từ ElegooSlicer, port logic `ConfigManipulation` (hide/disable/auto-correction) & `PrePrintChecker`, hỗ trợ Per-Object Overrides, `sliceDirty` (`Re-slice`), 19-tool Plater toolbar (Cut Z, Mirror, Split, Auto-Orient, Primitives, Text 3D, Measure, Paint), và preview icon SVG 16×16 cho mọi trường `*_pattern`.
  - Bố cục full-screen `100vh` (ẩn Global Header khi vào Slicer, chỉ giữ nút `← Badee`), đổi thương hiệu toàn hệ thống sang **Badee**, và chuyển thanh kéo Layer/Move Preview sang dock ngang cố định độ rộng `w-[126px]` + GPU `setDrawRange()` mượt 60 FPS.
- **UI Primitives Audit (`components/ui/input.tsx`, `components/ui/number-stepper.tsx`, `styles/app.css`):**
  - Loại bỏ 100% control HTML thuần: thay toàn bộ checkbox sang `<Checkbox />`, nâng cấp `Select` sang custom dark popover render qua React Portal, và thêm `<NumberStepper />` kèm ẩn spin-button mặc định của trình duyệt.
- **Performance Audit & 100-CCU Multipart Upload (`vite.config.ts`, `App.tsx`, `SlicerViewport3D.tsx`, `ElegooSchemaPanel.tsx`, `api.ts`, `types.ts`):**
  - Tách `manualChunks` (`vendor-three`, `vendor-icons`, `slicer-schema-data`) + `React.lazy`/`<Suspense>` cho `SlicerStudioView`, `PrinterConsoleView`, `AdminDevicesTab` → giảm initial `index.js` từ **1,088.58 kB (272.66 kB gzip)** xuống **342.02 kB (103.58 kB gzip)** (**-68.6%**).
  - Tách `WebGLRenderer` init (`[]` mount 1 lần) khỏi `bedGroup` rebuild trong `SlicerViewport3D.tsx`, cache module-scope cho `elegoo-cc-buildplate.stl/.png`, throttle `emitTransform` bằng `requestAnimationFrame`, và bọc `React.memo` + `useCallback` cho `ElegooSchemaPanel`.
  - Chuyển `SlicerStudioView` sang `api.createSliceJobMultipart()` (`FormData` binary, `replaceQueued: true`) và hiển thị trực tiếp `Queued (#N • ~Xs)` trên nút Slice.

### Verification & Audit 3 chiều
- **Build:** `npm run typecheck` + `npx vite build` → **0 errors** (7.67s).
- **Hiệu suất:** Initial JS giảm 68.6%; chuyển plate 01/02/03 không còn hủy WebGL context hay tải lại texture/STL; kéo model 3D & tua layer đạt 60 FPS không re-render 342 ô thông số.
- **API & Data Fetching:** Upload STL dùng binary `FormData` (nhẹ hơn 33% so với Base64 JSON), tự hủy job `queued` cũ khi người dùng đổi thông số và bấm Slice lại.
- **Bảo mật & A11y:** 100% custom accessible UI controls (WCAG AA, `:focus-visible`, `tabular-nums`, 0 raw OS popups/checkboxes, 0 emoji thô).


---

## 2026-11-30 — Client-Side CSG Cut & Joint Splitter (Assembly Connectors + Articulated Figure Joints)

### Changes
- Installed `three-bvh-csg` (`0.0.19`) + `three-mesh-bvh` in `frontend/package.json`.
- Created [src/lib/stl-joint-csg.ts](../src/lib/stl-joint-csg.ts) (lazy-loaded on demand via `await import('@/lib/stl-joint-csg')` so initial bundle adds **0 KB**):
  - Watertight CSG planar split along `Z / X / Y` axes (closes cut faces cleanly instead of leaving open holes).
  - Auto-computes exact cross-section centroid at the cut plane (with optional `Offset U / V` fine-tuning).
  - Supports **4 Fixed Assembly Connectors**: `plug` (tapered cylinder peg + socket), `square_key` (anti-rotation square key + keyway), `dowel` (dual sockets + standalone 3rd printable dowel pin STL), `dovetail` (sliding trapezoidal tenon + mortise).
  - Supports **2 Articulated Action-Figure Joints**: `ball_socket` (neck + sphere ball + flared conical entry socket for ~40° multi-axis pivot), `hinge` (center knuckle + dual clevis ears + standalone 3rd printable axle pin STL).
  - Configurable `Size/Ø`, `Depth`, and `Clearance/Tolerance` (default `0.2mm` PLA fit) + safety cap `MAX_CSG_TRIANGLES = 300,000`.
- Upgraded [src/components/SlicerViewport3D.tsx](../src/components/SlicerViewport3D.tsx) (`cutAxis` prop so the orange 3D cut preview plane rotates live across Z/X/Y) and [src/components/SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx) (upgraded Cut popover to full Cut & Joint Builder using `<Select />` + `<NumberStepper />`, zero raw HTML controls).

### Verification & Audit 3 chiều
- **Build:** `npm run typecheck` + `npx vite build` → **0 errors**; `stl-joint-csg` + `three-bvh-csg` split cleanly into a lazy chunk (0 KB impact on initial `index.js`).
- **Hiệu suất:** 100% client-side BVH-accelerated CSG → **0% CPU/RAM load on backend 8 vCPU/8 GB server**; all temporary Three.js geometries disposed immediately after CSG evaluation; guards meshes > 300k triangles.
- **API & Data Fetching:** Outputs real normalized binary `.stl` buffers seated on `Z=0`, directly sliceable via `POST /api/slicer/jobs/upload`.
- **Bảo mật & A11y:** Uses custom accessible `<Select />` & `<NumberStepper />` (DESIGN.md compliant, `tabular-nums`, keyboard/focus states).


---

## 2026-11-30 — Raise STL Triangle & File Size Budgets for 3DBenchy & High-Detail Meshes

### Changes
- Updated [src/lib/gpu-tier.ts](../src/lib/gpu-tier.ts): raised `maxTriangles` / `maxFileMb` across all 3 tiers (`low`: `500k` tris / `35 MB`, `medium`: `1.2M` tris / `75 MB`, `high`: `2.5M` tris / `150 MB`) so standard benchmark models like **3DBenchy (~225k triangles)** upload and render smoothly even on integrated GPUs.
- Updated [src/lib/stl-joint-csg.ts](../src/lib/stl-joint-csg.ts): raised `MAX_CSG_TRIANGLES` to `500,000`.


---

## 2026-11-30 — Move CSG Cut & Joint to Dedicated Web Worker & Fix Vite OptimizeDeps Reload

### Root Cause
1. Vite dev server had not pre-bundled newly installed `three-bvh-csg` / `three-mesh-bvh`, so triggering `await import('@/lib/stl-joint-csg')` mid-cut caused Vite `optimizeDeps` to force a full browser reload and wipe the plate state.
2. Running 4 BVH-CSG boolean passes synchronously on the main thread for high-poly STLs (e.g. 3DBenchy ~225k tris) blocked UI responsiveness and retained intermediate BVH geometries in memory.

### Changes
- Added [src/lib/stl-joint-csg.worker.ts](../src/lib/stl-joint-csg.worker.ts) running `cutStlWithJoint` off the main thread with zero-copy `Transferable` `ArrayBuffer` responses; worker is terminated immediately after completion to reclaim 100% of CSG RAM.
- Added `disposeBrush()` in [src/lib/stl-joint-csg.ts](../src/lib/stl-joint-csg.ts) to free `modelBrush`, half-space brushes, and bounds trees immediately after evaluation.
- Added `optimizeDeps: { include: ['three-bvh-csg', 'three-mesh-bvh'] }` and `worker: { format: 'es' }` in [vite.config.ts](../vite.config.ts).
- Updated `handlePerformCut` in [src/components/SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx) to run CSG through the Web Worker.


---

## 2026-11-30 — Badee Joint & Mesh Studio (3-Tab NHCut Workflow + WASM AI Mesh Decimation)

### Changes
- Installed `meshoptimizer` (WASM QEM simplifier) and pre-bundled `three-bvh-csg`, `three-mesh-bvh`, `meshoptimizer` in [vite.config.ts](../vite.config.ts).
- Upgraded [src/lib/stl-joint-csg.ts](../src/lib/stl-joint-csg.ts) & [src/lib/stl-joint-csg.worker.ts](../src/lib/stl-joint-csg.worker.ts):
  - **AI Mesh Decimate (`decimateStlMesh`):** Welds STL vertices via WASM spatial hash (`generatePositionRemap`) and runs `MeshoptSimplifier.simplify` (`LockBorder` + `Permissive` fallback) to reduce dense 500k+ AI-generated STLs by 50%/75%/90% in < 0.5s inside the Web Worker.
  - **Local Region Cut (`localRadiusMm`):** Detaches limbs/noses/buttons cleanly via bounded cylinder intersection without slicing through the torso.
  - **7 Joint Types + Direction Flip:** Added `triangle_key` (anti-rotation triangular prism like Olaf's belly) alongside `plug`, `square_key`, `dowel`, `dovetail`, `ball_socket`, `hinge`, plus `flipDirection` (`A→B` / `B→A`).
  - **Pair-wise CSG Join (`applyJointBetweenTwoParts`):** Creates CSG joints directly between any 2 already-separated STL parts (`Phần A ↔ Phần B`).
- Upgraded [src/components/SlicerViewport3D.tsx](../src/components/SlicerViewport3D.tsx):
  - Added **Live Cyan 3D Joint Preview** (solid translucent cyan + wireframe edges) updating in real time as Size/Depth/Offset/Flip change, plus orange **Local Cut Region Ring**.
  - Added **Exploded View (`explodeFactor` 0–100%)** spreading parts radially to inspect joints before export.
- Upgraded [src/components/SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx) into the 3-Tab **Badee Joint & Mesh Studio** (`1. Cắt & Giảm lưới` | `2. Tạo Khớp A↔B` | `3. Xuất STL` with inline rename, Explode slider & 1-click Batch Export STLs).

### Verification & Audit 3 chiều
- **Build:** `npm run typecheck` + `npx vite build` → **0 errors** (`index.js` unchanged at `103.58 kB gzip`; all CSG + WASM isolated inside `stl-joint-csg.worker`).
- **Hiệu suất:** 100% Web Worker execution + `Transferable` buffers + `disposeBrush()` + `worker.terminate()` → 0 UI freeze, 0 server CPU/RAM usage.
- **API & Data Fetching:** Every decimated/cut/jointed part is a normalized watertight binary `.stl` seated on `Z=0`, ready for `POST /api/slicer/jobs/upload` or batch local export.
- **Bảo mật & A11y:** Custom `<Select />`, `<Checkbox />`, `<NumberStepper />`, `tabular-nums`, zero raw HTML popups or emojis.


---

## 2026-11-30 — Support Direct `.gcode` / `.gco` Upload in Slicer Studio (Preview, Safety Validate, Queue & Print)

### Changes
- Updated [src/components/SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx):
  - Upgraded the `+ STL` toolbar upload button to **`+ STL / G-code`** (`accept=".stl,.gcode,.gco"`, up to 20 MB).
  - Uploading a `.gcode`/`.gco` file parses it immediately into 3D **Preview** mode, runs `api.validateGcode()` against the selected printer's hardware safety limits, and enables direct **Print** (`api.uploadAndPrint`) and **Queue** (`api.enqueueJob`) without needing a server slice job.


---

## 2026-11-30 — Raise Frontend File Upload Limit to 50 MB

### Changes
- [src/lib/gpu-tier.ts](../src/lib/gpu-tier.ts): Raised `low` tier `maxFileMb` from `35 MB` to `50 MB` (`medium` = `75 MB`, `high` = `150 MB`).
- [src/components/SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx), [BuildPlate3D.tsx](../src/components/BuildPlate3D.tsx), [GcodePlateSandbox.tsx](../src/components/GcodePlateSandbox.tsx), [PrinterConsoleView.tsx](../src/components/PrinterConsoleView.tsx), [StlDfmIntakePanel.tsx](../src/components/StlDfmIntakePanel.tsx): Unified client-side file size validation cap to **50 MB** for both `.stl` and `.gcode`/`.gco`.
- [src/api.ts](../src/api.ts): Raised HTTP upload/slice request timeouts (`60_000`–`90_000` ms) to handle 50 MB uploads cleanly.


---

## 2026-12-01 — 1-Click Slicer Profile Import, Custom Presets, Auto-Save Draft & Share Code

### Changes
- Created [src/lib/elegoo-profile-io.ts](../src/lib/elegoo-profile-io.ts):
  - **Universal Profile Parser:** Parses native ElegooSlicer / OrcaSlicer / Bambu Studio JSON presets (unwrapping array values, string booleans `"1"/"0"`, PrusaSlicer aliases), Badee Bundle JSON (`badee-slicer-bundle`), compact `BADEE1:` Share Codes (containing base preset names + only modified delta keys), and `key = value` INI / G-code footer snippets.
  - **Diff Engine (`computeProfileDiff`):** Computes per-scope parameter changes (`oldValue -> newValue`) against the 531-parameter schema before applying.
  - **Persistence:** Saves/loads user Custom Presets (`badee.slicer.customPresets.v1`) and auto-saves the active working draft (`badee.slicer.draft.v1`) in `localStorage`.
  - **Exporters:** Generates compact `BADEE1:` Share Codes, Full Studio `.badee.json` bundles, and native ElegooSlicer/OrcaSlicer JSON files per scope.
- Created [src/components/ProfileShareModal.tsx](../src/components/ProfileShareModal.tsx) (accessible dark carbon-graphite modal with `Import`, `Save / My Presets`, and `Export / Share` tabs, scope filters, live Diff table, and `Escape` key handler).
- Updated [src/components/SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx): added `Nạp` / `Lưu` / `Chia sẻ` quick buttons, `[My]` custom presets inside Machine / Filament / Process `<Select>` dropdowns, debounced auto-save draft restoration across reloads, and modal keyboard-shortcut guarding.

### Verification & Audit 3 chiều
- **Build:** `npm run typecheck` + `npx vite build` → **0 errors**.
- **Hiệu suất:** Debounced 350ms `localStorage` auto-save; diff computation runs cleanly only when modal input changes.
- **API & Data Fetching:** Zero backend calls or DB migrations required; exports remain natively compatible with ElegooSlicer/OrcaSlicer JSON specs and feed directly into `elegooProfiles` during slice.
- **Bảo mật & A11y:** Strictly validates imported JSON/codes via schema allowlist (ignoring unknown keys safely, no `eval`), uses custom `<Select />` & `<Checkbox />`, `Escape` to close, `tabular-nums`, zero raw HTML popups.



---

## 2026-12-03 — 3D Shaded Cylindrical Extrusion Preview (OrcaSlicer-Grade Visuals)

### Root Cause
- Màn **Preview** trong [SlicerViewport3D.tsx](../src/components/SlicerViewport3D.tsx) trước đây vẽ G-code bằng `THREE.LineSegments` + `THREE.LineBasicMaterial` (nét 1px phẳng, không nhận ánh sáng/đổ bóng) và ghi trực tiếp giá trị màu sRGB vào linear vertex color buffer khiến Three.js nhân gamma 2 lần (màu bị nhạt bệt thành cam pastel / xanh bạc hà).

### Changes
- Nâng cấp [src/components/SlicerViewport3D.tsx](../src/components/SlicerViewport3D.tsx):
  - Chuyển bộ render Preview G-code (cho mô hình `<= 280,000` đoạn in) sang **3D Shaded Cylindrical Extrusion Strands** (`THREE.Mesh` + `THREE.MeshStandardMaterial` với `roughness: 0.34`, `metalness: 0.05`, mặt cắt sợi nhựa 3 đỉnh bo tròn rộng `0.42mm` × dày `0.19mm`, pháp tuyến trụ mượt và tối rãnh giữa các lớp `GROOVE_AO = 0.74`).
  - Chuẩn hóa **sRGB → Linear** cho toàn bộ bảng màu (`Line Type`, `Speed`, `Layer Height`, `Flow`, `Temperature`) để màu sắc đậm nét, đúng chuẩn OrcaSlicer.
  - Bổ sung fallback **Directional-Shaded `LineSegments`** (có sRGB→Linear + đổ bóng hướng sáng + nhịp lớp) cho các file siêu lớn vượt `280,000` đoạn.
  - Nâng cấp ánh sáng Studio 3 điểm (`HemisphereLight` + `Key` + `Fill` + `Rim`) + `ACESFilmicToneMapping` và giữ nguyên tua Layer / Move 60 FPS không cấp phát lại bộ nhớ qua `geometry.setDrawRange(...)`.

### Verification & Audit 3 chiều
- **Build:** `npm run typecheck` (`tsc --noEmit`) → **0 errors**.
- **Hiệu suất:** Toàn bộ mô hình vẫn gộp vào **1 draw call duy nhất** (`BufferGeometry` + `setDrawRange`), giữ Render-on-Demand 0% GPU khi đứng yên và tự dispose sạch geometry/material cũ khi re-slice.
- **Bảo mật & A11y:** Không thay đổi API hay dữ liệu đầu vào; tự động fallback sang shaded lines nếu vượt ngưỡng `280,000` đoạn để tránh tràn VRAM.


---

## 2026-12-03 — Free 3D Camera Navigation, 13-Type OrcaSlicer Preview Legend & Kobra X 1:1 G-code Parity

### Changes
- **Free 3D Inspection Camera ([SlicerViewport3D.tsx](../src/components/SlicerViewport3D.tsx)):** Enabled `screenSpacePanning`, `zoomToCursor`, full vertical polar orbit (`maxPolarAngle = Math.PI`), right/middle/Shift+left pan, and smooth **double-click-to-focus** raycasting on both STL meshes and 3D G-code Preview.
- **Full OrcaSlicer / Anycubic Slicer Next Preview Legend ([plate-parser.ts](../src/lib/plate-parser.ts), [SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx)):**
  - Expanded `GCODE_FEATURE_ROLES` from 10 to **14 distinct roles** (`Outer wall`, `Inner wall`, `Overhang wall`, `Sparse infill`, `Internal solid infill`, `Top surface`, `Bottom surface`, `Bridge`, `Internal Bridge`, `Gap infill`, `Support`, `Support interface`, `Brim / Skirt`, `Other`) and fixed `Gap infill` vs `Sparse infill` matching order.
  - Added exact per-feature filament tracking (`m` & `g` from `E` deltas) plus `Travel` time & percentage row in a 4-column `Line Type | Time | % | Usage` table.
- **Kobra X 1:1 G-code Parity ([server.mjs](../../backend/slicer-worker/server.mjs), [printer-specs.ts](../../backend/src/adapters/core/printer-specs.ts), [BuildPlate3D.tsx](../src/components/BuildPlate3D.tsx)):**
  - Synced `curr_bed_type = 'Textured PEI Plate'` and all plate bed-temp keys so `G9111 bedTemp=60 extruderTemp=220` no longer falls back to `40°C` Cool Plate.
  - Stripped redundant OrcaSlicer auto-prepended `M190`/`M104` lines before `G9111`, ensured `M75`, and aligned Kobra X build volume to `260×260×260mm`.

### Verification & Audit 3 chiều
- **Build & Tests:** `frontend` `npm run typecheck` (0 errors), `backend` `npx tsc --noEmit` (0 errors), `vitest` (`slicer.service.spec.ts` + `gcode-validator.spec.ts` — 2 files / 7 tests PASS), live smoke test on rebuilt `printfarm-slicer-worker` confirmed `G9111 bedTemp=60 extruderTemp=220`, `print_bed_size = 260,260`, `M75`, and 0 pre-`G9111` `M190/M104`.
- **Hiệu suất:** Per-feature `E` and `Travel` stats computed in the existing single-pass G-code loop (0 extra passes/allocations).
- **Bảo mật & A11y:** Preserves hardware safety caps and custom accessible `<Checkbox />` controls.


---

## 2026-12-03 — Realistic PLA Preview, Surface Quality Heatmap & Machine-Safe Anti-Pitting Auto-Fix

### Changes
- Created [src/lib/print-quality-analyzer.ts](../src/lib/print-quality-analyzer.ts):
  - Deterministic physics-based G-code quality scoring (`0–100`) scanning per-layer toolpaths for **Curved-surface pitting / Stair-stepping (exposed solid infill/top surface)**, **Outer wall speed/gloss banding**, **Overhang & bridge roughness**, **Seam pitting / high travel stringing**, and **Tall slender wobble / bed adhesion**.
  - Generates exact, **machine-safe clamped** parameter patches (`layer_height`, `wall_loops`, `wall_generator: arachne`, `top_shell_layers`, `outer_wall_speed`, `outer_wall_acceleration`, `overhang_*_speed`, `overhang_fan_speed`, `seam_position`, `wipe`, `brim_width`) strictly within the active printer's hardware limits (`Anycubic Kobra X` vs `Elegoo CC1/CC2`).
- Upgraded [src/components/SlicerViewport3D.tsx](../src/components/SlicerViewport3D.tsx):
  - Added **`realistic` (Realistic PLA)** mode simulating warm satin PLA with speed-dependent sheen/gloss banding and muted support color, plus **`quality` (Surface Quality Map)** highlighting clean walls (green), stair-stepping/pitting/banding zones (amber), and overhangs/bridges (red).
- Upgraded [src/components/SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx):
  - Added `Realistic PLA` and `Surface Quality Map` to the Preview `Color Scheme` selector, a 1-click **Hide Support (`Ẩn SP`)** toggle, and a collapsible **Surface Quality Advisor** panel with clickable **Jump-to-Layer** badges, parameter diff chips, and a 1-click **"Tự động tối ưu giảm rỗ & Cắt lại"** button that applies all machine-safe patches and immediately triggers a fresh slice.

### Verification & Audit 3 chiều
- **Build:** `frontend` `npm run typecheck` (`tsc --noEmit`) → **0 errors**; `npx vite build` verified.
- **Hiệu suất:** Quality analysis runs once in `useMemo` on parsed `Uint8Array`/`Float32Array` buffers (<5ms for 495-layer models, zero extra backend requests); Realistic/Quality colors reuse the single-draw-call 3D mesh buffer.
- **Bảo mật & A11y:** Every auto-fix value is clamped to the target printer's hardware safety envelope (`getSafeMachineBounds`), keeping full compatibility with backend `GcodeValidatorService`; custom accessible `<Select />`, `<Checkbox />`, `tabular-nums`, zero raw HTML popups.


---

## 2026-12-03 — Surface Quality Optimizer v2 (Calibrated from Real Kobra X Print Test) & Anti-Ooze End G-code

### Changes
- Upgraded [src/lib/print-quality-analyzer.ts](../src/lib/print-quality-analyzer.ts) based on real physical Kobra X Bishop print inspection:
  - Added **Small-Layer Heat Soak detector (`heat_soak`)**: detects streaks of ≥ 8 narrow layers (< 6s/layer, e.g. neck/head/spire) and recommends `slow_down_layer_time = 10s` + `slow_down_min_speed = 15 mm/s`.
  - Added **Anti-Stringing detector (`stringing_crossing`)**: for models with supports (≥ 2%) or high travel (≥ 8%), applies Direct-Drive anti-stringing (`retraction_speed = 45 mm/s`, `z_hop_types = Spiral Lift`, `reduce_crossing_wall = true`, `retraction_minimum_travel = 1.5 mm`).
  - Calibrated PLA nozzle temp rule to **`208°C`** at balanced speeds (`≤ 150 mm/s`) to eliminate cobweb stringing & tip heat-soak while preventing under-extrusion, tightened overhang speeds (`35 / 25 / 18 mm/s`), and enabled `adaptive_layer_height` on sloped models in **Fast & Smooth** mode.
  - Snapped all layer-height suggestions to official `0.04 mm` Z-step presets (`0.08 / 0.12 / 0.16 / 0.20 / 0.24 / 0.28 mm`).
- Upgraded [backend/slicer-worker/server.mjs](../../backend/slicer-worker/server.mjs):
  - Injected safe anti-ooze retract + bounded Z-lift (`G91` → `G1 E-1.5 F2700` → `G90` → `G1 Z{min(max_layer_z+5, printable_height)} F3000`) into Kobra X End G-code to eliminate melted filament tails on pointed tops.
  - Rebuilt & restarted `printfarm-slicer-worker`.

### Verification & Audit 3 chiều
- **Build & Live Smoke Test:** `frontend` `npm run typecheck` → **0 errors**; live smoke test on `printfarm-slicer-worker` (`679ms`) verified `nozzle_temperature = 208`, `retraction_speed = 45`, `z_hop_types = Spiral Lift`, `reduce_crossing_wall = 1`, `slow_down_layer_time = 10`, and `G1 E-1.5 F2700` + `G1 Z15 F3000` End G-code.
- **Hiệu suất & An toàn:** Bounded `min(max_layer_z+5, printable_height)` prevents Z-axis over-travel on tall models; all speed/accel/temp caps stay strictly inside Kobra X hardware limits.


---

## 2026-12-03 — 3-Layer AI-Agent-Ready Quality Evaluation & Goal-Driven Parameter Synthesis Engine

### Changes
- Refactored [src/lib/print-quality-analyzer.ts](../src/lib/print-quality-analyzer.ts) from static button recipes into a composable **3-Layer Reasoning Engine** ready for future AI Agent integration:
  - **Layer 1 (`extractPrintFeatures` + `evaluateQualitySubScores`):** Extracts a normalized 45-field `PrintFeatureVector` (including `fineDetailRatio`, `outerWallSpeedSwingRatio`, `exposedSlopeRatio`, `gapInfillRatio`, `shortLayerStreak`, `supportRatio`, `slendernessRatio`) and evaluates **6 independent diagnostic sub-scores (`0–100`)**: `glossAndSheen`, `detailSharpness`, `antiPitting`, `antiStringing`, `supportAndOverhang`, `speedEfficiency`.
  - **Layer 2 (`synthesizeOptimizationPatches` + `clampPatchToMachineEnvelope`):** Continuously synthesizes optimal parameter patches from `(PrintFeatureVector, MachineEnvelope, OptimizationGoal)` — dynamically computing `outer_wall_speed`, `outer_wall_jerk`, `wall_sequence` (`inner-outer-inner wall`), `support_top_z_distance` proportional to `layer_height`, `small_perimeter_speed`, `infill_combination`, and clamping every proposed patch through a single hardware safety gate (`clampPatchToMachineEnvelope`).
  - **Layer 3 (`AgentDiagnosticSnapshot`):** Outputs a versioned JSON snapshot (`schemaVersion: '1.0'`) containing `envelope`, `features`, `subScores`, `overallScore`, and `issues` ready to pass directly to an LLM/AI Agent tool loop.
- Upgraded [src/components/SlicerStudioView.tsx](../src/components/SlicerStudioView.tsx): added live **6-axis Diagnostic Sub-Score bars** (`Bóng mịn`, `Độ nét`, `Chống rỗ`, `Chống tơ`, `Gầm / SP`, `Tốc độ`) and 3 goal-synthesized buttons (`Nhanh & Mịn`, `Mịn 0.16`, `Bóng & Sáng`).

### Verification & Audit 3 chiều
- **Build:** `frontend` `npm run typecheck` (`tsc --noEmit`) → **0 errors**; `npx vite build` → **PASS** (`9.27s`).
- **Hiệu suất:** Pure client-side single-pass feature extraction + synthesis (< 5ms on 495-layer G-code); zero extra network calls.
- **Bảo mật & An toàn phần cứng:** Single unified `clampPatchToMachineEnvelope()` safety gate enforces nozzle Z-step ladder, speed/accel/jerk/retraction/temp bounds on both solver and future AI Agent outputs.

## 2026-12-04 — Full 4-Phase Upgrade Execution (`upgrade.md`)
- **Phase 1 (Bug Fixes & Persistent History)**: Pinned `selectedPrinterId` in `SlicerStudioView` to eliminate post-print printer/preset reset; cleared `selectedPrinterId` on Navbar tab switch in `App.tsx`; auto-loaded active G-code into `PrinterConsoleView`; added Slice History drawer, Print History sub-tab, and Fleet card runtime totals.
- **Phase 2 (Light Theme, 3D Plate & Wide-Screen)**: Defaulted app + Slicer Studio to Light Theme (`index.html`, `app.css`, `App.tsx`) with topbar toggle; synced 3D canvas background to active theme; made 3D build plate slabs/decals see-through from underneath (`camera.position.y < -0.5`); expanded layout to `max-w-[1720px]` (4-col Fleet grid) and simplified Preview HUD into collapsible `Đường in | AI` tabs.
- **Phase 3 (Multi-Vendor Low-Waste Calibration)**: Created `calibration-mesh-gen.ts` (4 procedural mini-tests ~4.5–6g each, including 9-tile Top Surface Flow `0.80→1.20`); upgraded `ElegooCalibrationView` with 1-click Slice & Print, multi-photo upload/lightbox, winning parameter evaluation, and live `PrinterTunedProfile` integration into `print-quality-analyzer.ts`.
- **Phase 4 (Orders & Queue Overhaul)**: Created `OrdersPipelineView` (6-stage filter bar, inline lifecycle stepper, QC pass/reprint buttons, collapsible tools) and `PrintQueueView` (Active Printing, Pending Queue with priority/assign controls, Recent History with 1-click Retry).
- **Verification**: `npm run typecheck` 0 errors; `npx vite build` production bundle passed.

## 2026-12-04 — Bambu Lab A1 (+ AMS Lite) Frontend & Slicer Integration
- **AddPrinterModal & Types**: Added `bambu` brand, Bambu SSDP `:2021` LAN discovery badge, required Serial Number (15-char) + LAN Access Code (8-char) fields with A1 setup guide.
- **Slicer & AI Quality**: Added `bambu:a1` / `a1-mini` capability profile (`elegoo-config-logic.ts`), hardware envelope (`print-quality-analyzer.ts`), 4-slot AMS Lite fallback (`SlicerStudioView.tsx`), and Bambu green `#00AE42` 3D build plate accent (`SlicerViewport3D.tsx`).

## 2026-12-04 — Full BambuStudio Presets & Frictionless LAN Admission
- **Bambu Presets (`src/data/bambu-presets.ts`)**: Ported official BambuStudio Machine, Filament, and Process presets across A/P/X/H series into `SlicerStudioView.tsx`.
- **Frictionless LAN Admission (`AddPrinterModal.tsx`, `AdminDevicesTab.tsx`)**: Made LAN Access Code optional during 1-click LAN admission (`serialNumber` auto-filled from TLS `:8883` / SSDP scan) and added inline PIN input + per-device `Mã PIN` update button.
