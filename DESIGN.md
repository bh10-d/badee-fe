# DESIGN.md — Print Farm & Rental Control Console

Design contract governed by **Impeccable (`Operate` mode)**, **UI/UX Pro Max**, and **AntiSlop** rules. Every frontend component in `frontend/` must adhere to this file.

## 1. Design Mode & Brand Identity
- **Impeccable Mode:** `Operate` — industrial hardware control & multi-printer fleet monitoring.
- **Visual Direction:** Carbon-Graphite Machined Console. High information density without clutter, crisp 1px structural hairlines, zero decorative glassmorphism, zero purple/indigo AI-slop gradients, zero cards-in-cards nesting.

## 2. Color System (OKLCH, WCAG AA >= 4.5:1)
### Dark Theme (Default)
- `--bg-canvas`: `oklch(0.145 0.006 255)` (`#0b0c0e`) — app canvas
- `--bg-rail`: `oklch(0.18 0.007 255)` (`#121417`) — sidebar & top bar
- `--bg-surface`: `oklch(0.205 0.008 255)` (`#16181c`) — primary panel / printer tile
- `--bg-elevated`: `oklch(0.24 0.01 255)` (`#1d2026`) — hover / popover / active row
- `--bg-input`: `oklch(0.165 0.006 255)` (`#0f1114`) — form fields
- `--border`: `oklch(0.285 0.012 255)` (`#272b34`) — structural hairline
- `--border-strong`: `oklch(0.36 0.015 255)` (`#383e4b`) — interactive focus/hover border
- `--text-primary`: `oklch(0.95 0.006 255)` (`#edf0f5`)
- `--text-secondary`: `oklch(0.75 0.014 255)` (`#a4acb9`)
- `--text-muted`: `oklch(0.64 0.014 255)` (`#86909f`) — >= 5.2:1 contrast on `--bg-surface`
- `--accent`: `oklch(0.62 0.18 255)` (`#2f81f7`) — primary action & active indicator
- Semantic status tokens:
  - `--status-printing`: `oklch(0.66 0.16 148)` (emerald)
  - `--status-idle`: `oklch(0.64 0.014 255)` (neutral slate)
  - `--status-dirty`: `oklch(0.76 0.15 75)` (amber — awaiting bed clear)
  - `--status-error`: `oklch(0.64 0.21 25)` (crimson — fault / E-stop)
  - `--status-offline`: `oklch(0.48 0.01 255)` (muted graphite)

### Light Theme (`[data-theme="light"]`)
- `--bg-canvas`: `oklch(0.965 0.004 255)`
- `--bg-surface`: `oklch(1 0 0)`
- `--text-primary`: `oklch(0.19 0.01 255)`
- `--text-muted`: `oklch(0.49 0.015 255)` (>= 5.5:1 on white)

## 3. Typography & Rhythm
- **UI & Headings:** `"Plus Jakarta Sans", system-ui, -apple-system, sans-serif`
- **Telemetry / Hardware Data:** `"JetBrains Mono", "Cascadia Mono", Consolas, monospace`
- **Mandatory `tabular-nums`:** All temperatures, percentages, ETA, layer counts, IP addresses, and queue counts MUST set `font-variant-numeric: tabular-nums`.
- **Spacing Scale:** Strictly 4px / 8px multiples (`4, 8, 12, 16, 24, 32`).
- **Radii:** `6px` panels, `4px` controls/badges.

## 4. Layout Architecture (UI/UX Pro Max)
1. **Top Bar (`52px`):** Brand mark, concise view tabs (`Farm`, `Queue`, `Settings`), live connection pill, Add Printer primary CTA.
2. **KPI Strip (Single Row, 4 Metrics):** Online Printers, Printing Now, Awaiting Bed Clear, Alerts/Errors. Flat hairline cells, zero heavy drop shadows.
3. **Fleet Grid:** Responsive auto-fill grid (`minmax(320px, 1fr)`), each Printer Tile has:
   - Header: Printer name, Brand/Model badge, semantic status pill, mode pill (`Pool` / `Rental` / `Maint`).
   - Telemetry row: Nozzle & Bed temps (`actual / target`), progress bar & ETA.
   - Contextual action bar (1 primary + max 2 secondary actions): e.g., `Confirm Bed Clear` when `bedStatus === 'dirty'`, `Pause`/`Stop` when printing, `Inspect` to open detail drawer.
4. **Detail Drawer / View:** Live camera viewport, safe controls, printer-specific queue, event log.

## 5. Component Craft & Accessibility Rules
- **Zero raw emojis as UI icons:** Use uniform `1.75px` stroke monochrome SVGs (`lucide-react`).
- **Full interactive states:** Every interactive element must style `:hover`, `:active`, `:focus-visible` (2px accent outline, 2px offset), `:disabled`, and loading/skeleton states.
- **Motion:** Honor `@media (prefers-reduced-motion: reduce)`. Never use `transition: all`.
- **Responsive:** Collapse grids cleanly on `< 768px` with >= 36px touch targets.
