# CAD Precision Motion Module (`src/motion/`)

Standalone, zero-dependency animation module built for crisp mechanical CAD / 3D-printer interfaces and OKLCH shimmer skeletons.

## Portable Copy-Paste Usage

Copy this entire `motion/` folder into any React, Vite, Next.js, or web project — it has **zero internal app dependencies** (only React types as peer dependency, and `cad-motion.css` works standalone in plain HTML/Vue/Svelte too).

```tsx
import {
  CAD_DURATION_MS,
  CadReveal,
  CadShimmer,
  cadBracketOffset,
  cadDelay,
  cadDuration,
  cadMotion,
  cadStagger,
} from './motion';
```

Importing from `./motion` automatically loads `./motion/cad-motion.css` (including `@media (prefers-reduced-motion: reduce)` handling).

## Contents

- `cad-motion.css` — Self-contained `@keyframes`, `.cad-*` utility classes, CSS custom property tokens (`--cad-ease-out`, `--cad-shimmer-tone`), and reduced-motion fallbacks.
- `cad-motion.tokens.ts` — Typed class dictionary (`cadMotion`), duration/easing constants (`CAD_DURATION_MS`, `CAD_EASING`), and style builders (`cadDelay`, `cadStagger`, `cadDuration`, `cadBracketOffset`, `cadSvgOrigin`, `cadCx`).
- `cad-motion.primitives.tsx` — Lightweight declarative React components (`<CadReveal>`, `<CadShimmer>`).
- `cad-motion.spec.ts` — Vitest unit tests verifying style builders and 1-to-1 parity between `cadMotion` tokens and `cad-motion.css`.
- `index.ts` — Single barrel entry point.

## Examples

### 1. Declarative Reveal & Shimmer

```tsx
<CadReveal variant="rise" delayMs={120}>
  <h2>Queued Jobs</h2>
</CadReveal>

<CadShimmer style={{ width: 160, height: 14, borderRadius: 4 }} />
```

### 2. SVG Mechanical Blueprint Choreography

```tsx
<svg viewBox="0 0 180 108" aria-hidden="true">
  {[0, 1, 2, 3].map((i) => (
    <g key={i} className={cadMotion.layerRise} style={cadStagger(i, 85)}>
      <polygon points="..." />
    </g>
  ))}
  <line
    x1="90"
    y1="8"
    x2="90"
    y2="21"
    strokeDasharray="2 2"
    className={cadMotion.dashFlow}
    style={cadDuration(CAD_DURATION_MS.dashFlowIdle)}
  />
</svg>;
```

### 3. Theme Customization

Override CSS custom properties in your app stylesheet if desired:

```css
:root {
  --cad-ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --cad-shimmer-tone: #64748b;
}
```
