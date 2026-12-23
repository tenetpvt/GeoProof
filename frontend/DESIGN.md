---
system: "GeoProof Field Instrument"
inspiration: "Dieter Rams / Braun ET66 & Teenage Engineering Field × Sentinel-2 Survey Console"
default_theme: "light"
radius_chassis: 6px
radius_panel: 4px
radius_control: 4px
font_sans: "IBM Plex Sans"
font_mono: "JetBrains Mono"
---

# GeoProof Field Instrument — Design System Specification

## Aesthetic Polarity & Anti-Slop Principles
- **Theme Tone:** Tactile industrial survey console ("Less, but better"). No purple/indigo AI gradients, no bloated floating SaaS cards, no heavy drop shadows, no overlapping fixed drawers.
- **Geometry:** Crisp `4px` panels & controls, `6px` chassis housings, `2px` recessed screen beds, `1px` hairline structural rules.
- **Typography:**
  - `IBM Plex Sans` for titles, prose, navigation, and form inputs (`-0.02em` heading tracking).
  - `JetBrains Mono` (`font-variant-numeric: tabular-nums`) for every KPI readout, plot UID, area (`sqm`), coordinates (`LAT`/`LNG`), spectral index (`NDVI`/`NDBI`), and micro uppercase label (`0.08–0.12em` tracking).
- **The Accent Rule:** One primary hardware accent (`Survey Orange`) reserved for active states, active scan lines, primary actions, and focal LEDs. Semantic LEDs (`Green` compliant/live, `Amber` review/underutilized, `Crimson` violation/encroachment) communicate status strictly via miniature dot LEDs, borders, and crisp badges.

## Dual Theme Token Parity

### DAY Mode (`[data-theme="light"]` — Braun Bone & Anodized Aluminum)
- Chassis (`--bg-chassis`): `#E8E5DE`
- Panel (`--bg-panel`): `#F5F3EE`
- Surface (`--bg-surface`): `#FDFCFA`
- Recessed Screen Bed (`--bg-screen`): `#E1DED5`
- Hairline Border (`--border`): `#CBC6BA`
- Ink Primary (`--text-primary`): `#1A1916`
- Ink Secondary (`--text-secondary`): `#524F48`
- Ink Muted (`--text-muted`): `#7A766C`
- Primary Accent (`--accent`): `#E0430A` (Braun Survey Orange)

### OPS Mode (`[data-theme="dark"]` — Graphite Field Unit)
- Chassis (`--bg-chassis`): `#0E0E0C`
- Panel (`--bg-panel`): `#161613`
- Surface (`--bg-surface`): `#1E1E1A`
- Recessed Screen Bed (`--bg-screen`): `#10100E`
- Hairline Border (`--border`): `#2D2C26`
- Ink Primary (`--text-primary`): `#ECEAE2`
- Ink Secondary (`--text-secondary`): `#A8A59B`
- Ink Muted (`--text-muted`): `#737067`
- Primary Accent (`--accent`): `#FF5A1F` (Signal Field Orange)

## Map & Layout Invariants
1. **Pure 2D Map Canvas:** Carto Positron (DAY) / Carto Dark Matter (OPS) / Esri World Imagery (SAT) / Esri Wayback (2020) — zero 3D Earth/tilt gimmicks.
2. **Zero Panel Overlap:** Opening the right Plot Telemetry Unit smoothly reflows the workspace grid (`flex` / `ResizeObserver` → `map.updateSize()`). Header search, Add Plot, Export, and all 4 KPI readouts remain accessible.
3. **Motion Rules:** Animate strictly `transform` and `opacity` (GPU composite layer). Respect `@media (prefers-reduced-motion: reduce)` globally.
4. **WCAG Contrast:** All hardcoded `#1e293b` / `#f8fafc` component hexes are banned; every surface, popup, chart, and modal reads CSS custom properties.
