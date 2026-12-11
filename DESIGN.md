# DESIGN.md — Print Farm & Rental Control Console

Design contract governed by **Impeccable (`Operate` mode)**, **UI/UX Pro Max**, and **AntiSlop** rules. Every frontend component in `frontend/` must adhere to this file.

## 1. Design Mode & Brand Identity
- **Impeccable Mode:** `Operate` — Linear / Vercel inspired industrial hardware control & multi-printer fleet console.
- **Visual Direction:** **CAD Precision Plane** — Unified Light & Dark Semantic Architecture (100% theme-synced Login, Sidebar, Header, Views, Instrument Decks, Modals, and Slicer Studio). Crisp 1px structural hairlines, clean 2-plane surface contrast (`--background` primary stage vs `--sidebar` technical instrument column), bespoke 1px isometric CAD vector schematics (`cad-blueprint.tsx`: `BuildPlateBlueprintSvg`, `MiniBuildPlateSchematic`, `ThermalScaleBar`, `CadEmptyState`), zero `!important` Light Mode overrides, zero hardcoded dark hex colors, zero purple/indigo AI-slop gradients.

## 2. Color System (OKLCH, WCAG AA/AAA)
### Light Theme (Default, `color-scheme: light`)
- `--background`: `oklch(0.992 0.0015 260)` — ultra-clean airy near-white canvas
- `--sidebar`: `oklch(0.972 0.0025 260)` — whisper-quiet alabaster navigation rail (never dark-stuck in Light Mode)
- `--card`: `oklch(1 0 0)` — pure crisp work surface
- `--muted`: `oklch(0.958 0.003 260)` — soft subtle tint
- `--border`: `oklch(0.915 0.004 260)` — delicate 1px hairline
- `--foreground`: `oklch(0.155 0.012 260)` — primary ink (17.4:1 on white)
- `--muted-foreground`: `oklch(0.47 0.010 260)` — secondary ink (>= 6.0:1 on white)
- `--primary`: `oklch(0.51 0.21 258)` — electric cobalt action & focus accent

### Dark Theme (`[data-theme="dark"]`, `color-scheme: dark`)
- `--background`: `oklch(0.118 0.005 260)` — deep refined obsidian canvas
- `--sidebar`: `oklch(0.138 0.006 260)` — subtle graphite navigation rail
- `--card`: `oklch(0.155 0.006 260)` — machined dark surface
- `--border`: `oklch(0.228 0.008 260)` — structural hairline
- `--foreground`: `oklch(0.96 0.004 260)` — crisp primary ink
- `--muted-foreground`: `oklch(0.66 0.009 260)` — muted ink (>= 5.8:1)
- `--primary`: `oklch(0.63 0.19 256)` — luminous cobalt action & focus accent

### Native CAD / Slicer Studio Tokens (`--studio-*`)
- Dedicated `--studio-bg`, `--studio-panel`, `--studio-surface`, `--studio-elevated`, `--studio-input`, `--studio-border`, `--studio-border-strong`, `--studio-fg`, `--studio-fg-secondary`, `--studio-fg-muted`, `--studio-orange` defined natively for both Light & Dark themes in `src/styles/app.css` (0 hardcoded hex surfaces, 0 `!important` hacks).

## 3. Typography & Rhythm
- **UI & Headings:** `"Plus Jakarta Sans", system-ui, -apple-system, sans-serif`
- **Telemetry / Hardware Data:** `"JetBrains Mono", "Cascadia Mono", Consolas, monospace`
- **Mandatory `tabular-nums`:** All temperatures, percentages, ETA, layer counts, IP addresses, and queue counts MUST set `font-variant-numeric: tabular-nums`.
- **Spacing Scale:** Strictly 4px / 8px multiples (`4, 8, 12, 16, 24, 32`).
- **Radii:** `6px` panels, `4px` controls/badges.

## 4. Layout Architecture (Impeccable `Operate` + UI/UX Pro Max)
1. **Persistent Collapsible Left Navigation Rail (`236px` expanded / `60px` collapsed on `>= 1024px`, slide-over drawer on `< 1024px`):**
   - Uses dedicated `--sidebar` surface token (3-layer neutral hierarchy: `--background` canvas < `--sidebar` rail < `--card` work surface).
   - 3 clear operational groups: *Operations* (`Fleet`, `Slicer Studio`, `Print Queue`), *Production* (`Orders`, `Filaments`, `Rentals`), *Intelligence & System* (`Dataset & AI`, `Analytics`, `Devices & Agent`).
   - Bottom footer isolates user identity, theme/language controls, and Sign Out (`destructive-nav-separation`).
2. **Contextual Top Utility Bar (`52px`):** Current view `<h1>` title & subtitle (or clickable `Fleet / Printer` breadcrumb), live WebSocket status pill (`aria-live="polite"`), and at most ONE primary contextual CTA.
3. **Interactive Fleet KPI Strip (Fleet View Only):** Single flat hairline-divided bar (Online, Printing, Awaiting Bed Clear, Active Alerts). Clicking any cell filters the fleet directly; never duplicated on non-Fleet pages.
4. **Fleet Workspace (`Grid` & `Compact List`):** Search + brand filter pills + view toggle. Flat printer tiles with zero cards-in-cards and zero ghost shadows (declare elevation once via crisp 1px borders). Context-adaptive body (progress bar only when printing, inline amber bed-clear bar when dirty, quiet ready line when idle) + inline telemetry row.
5. **Sub-Views (`Queue`, `Orders`, `Spools`, `Analytics`, `Dataset`, `Rentals`, `Devices`):** Unified flat underline sub-tabs for multi-part screens, collapsible labeled forms (never crammed into card headers), and `size="xs"` dense table action controls.
6. **Printer Console:** Live camera stage + smart contextual playback controls (Pause/Resume toggle by state, Stop separated from E-Stop by hairline divider), horizontally scrollable underline bottom tabs, and calm sentence-case control deck cards.

## 5. Component Craft & Accessibility Rules
- **Zero raw emojis as UI icons:** Use uniform `1.75px` stroke monochrome SVGs (`lucide-react`).
- **Full interactive states:** Every interactive element must style `:hover`, `:active`, `:focus-visible` (2px accent outline, 2px offset), `:disabled`, and loading/skeleton states.
- **Motion:** Honor `@media (prefers-reduced-motion: reduce)`. Never use `transition: all`.
- **Responsive:** Collapse grids cleanly on `< 768px` with >= 36px touch targets.
