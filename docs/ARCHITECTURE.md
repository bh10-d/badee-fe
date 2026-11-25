# ARCHITECTURE.md — PrintFarm Frontend

## 1. Cấu trúc mã nguồn (`src/`)
- `styles/app.css`: Tailwind CSS v4 + shadcn/ui semantic tokens (`@theme inline`) map theo bảng màu OKLCH Carbon-Graphite (Dark/Light) trong [DESIGN.md](../DESIGN.md).
- `lib/utils.ts`: Helper `cn()` (`clsx` + `tailwind-merge`).
- `components/ui/`: Bộ primitive chuẩn **shadcn/ui** (`button.tsx`, `badge.tsx`, `card.tsx`, `input.tsx`, `table.tsx`) với `cva`, đầy đủ `:focus-visible`, `:disabled`, `tabular-nums`.
- `types.ts` & `api.ts`: Contract dữ liệu & HTTP client tự gắn `Authorization: Bearer <token>`.
- `App.tsx`: Top Bar, 4-KPI Strip (`useMemo`), Fleet Grid, Queue, Orders, Rentals và WebSocket `/ws?token=` auto-reconnect.
- `components/LoginView.tsx`, `AddPrinterModal.tsx`, `PrinterDetailDrawer.tsx`, `RentalsTab.tsx`.

## 2. Port & Proxy (`vite.config.ts`)
- `VITE_WEB_PORT=6100` (`strictPort: true` — tránh port `6000` bị Chromium/Firefox chặn `ERR_UNSAFE_PORT`), proxy `/api` & `/ws` sang `VITE_API_TARGET` (`http://127.0.0.1:6001`).
