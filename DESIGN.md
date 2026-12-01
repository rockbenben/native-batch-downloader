---
version: 2
name: Refined Tactile Utility (Native Batch Downloader)
description: Warm parchment-stone canvas, crisp white cards, 1px hairline borders, deep cobalt primary accent, state-adaptive popup lifecycle, and automatic Light/Dark mode.

colors:
  bg: &bg "#F5F4EF"
  canvas: *bg
  surface: &surface "#FFFFFF"
  surface-subtle: "#EFEDE6"
  surface-hover: "#F9F8F4"
  border: "#E4E1D8"
  border-strong: "#CFCBC0"
  ink: &ink "#181A1F"
  ink-2: "#555963"
  ink-3: "#878B94"
  accent: &accent "#2451D8"
  accent-hover: "#1C42B5"
  accent-soft: "#EBF0FD"
  on-accent: "#FFFFFF"
  ok: "#15804A"
  ok-soft: "#E8F6EE"
  warn: "#B45309"
  warn-soft: "#FEF4E2"
  err: "#C82820"
  err-soft: "#FDECEB"

typography:
  title:
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: 15px
    fontWeight: 650
    lineHeight: 1.35
    letterSpacing: -0.01em
  body-md:
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  mono-input:
    fontFamily: '"SF Mono", "JetBrains Mono", "Cascadia Code", ui-monospace, Consolas, monospace'
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.55
  stat-number:
    fontFamily: '"SF Mono", "JetBrains Mono", "Cascadia Code", ui-monospace, Consolas, monospace'
    fontSize: 17px
    fontWeight: 700
    lineHeight: 1.15
  caption:
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: 11.5px
    fontWeight: 500
    lineHeight: 1.4

rounded:
  sm: 7px
  md: 10px
  lg: 13px
  pill: 99px

spacing:
  xxs: 4px
  xs: 6px
  sm: 8px
  md: 10px
  lg: 12px
  xl: 14px
---

# DESIGN.md — Native Batch Downloader

## Overview

A refined tactile utility: warm parchment-stone canvas (`#F5F4EF` light / `#141518` dark), crisp elevated white/graphite cards, 1px hairline borders, and a focused deep cobalt primary action (`#2451D8` / `#4C7BF4`). The popup (`420px` fixed width) is state-adaptive: Prepare mode focuses exclusively on link ingestion, live pre-flight counts, and a collapsible settings drawer; Monitor/Result mode collapses the input area to prioritize live progress, unified Pause/Stop or Retry/New Batch controls, and the activity log. All 24 locales—including RTL (`ar`/`fa`/`ur`)—use native system UI typography for readability and monospace strictly for URLs, filenames, numeric telemetry, and error details.

## Colors

All colors come from `:root` tokens (and `@media (prefers-color-scheme: dark)` overrides); no raw hex or `rgba()` values appear at feature CSS call sites.
- `--bg`: warm paper-stone canvas (light) / deep slate (dark), with zero background pattern noise.
- `--surface`, `--surface-subtle`, `--surface-hover`: primary card, recessed strip/metric fill, and hover elevation.
- `--border` / `--border-strong`: crisp 1px structural framing.
- `--accent` / `--accent-hover` / `--accent-soft`: primary cobalt CTA, active filter highlight, and progress track fill. `--on-primary` sets a readable text color for solid primary buttons in each theme.
- Semantic pairs (`--ok`/`--ok-soft`, `--warn`/`--warn-soft`, `--err`/`--err-soft`) carry status meaning alongside explicit glyphs (`✓`, `▸`, `○`, `✗`) so color is never the sole indicator.

## Typography

Two roles:
- `--font-ui` (`system-ui`, `-apple-system`, `"Segoe UI"`, CJK system fallbacks) for headings, buttons, status pills, labels, and empty/hint copy.
- `--font-mono` (`"SF Mono"`, `"JetBrains Mono"`, `"Cascadia Code"`, `ui-monospace`, `Consolas`, `monospace`) with `font-variant-numeric: tabular-nums` exclusively for URLs, filenames, percentage/fraction counters, byte readouts, and error codes.
Sentence case throughout; no tracked ALL-CAPS labels; no bundled display-font `.woff2` files.

## Layout

Two surfaces share `popup.css`:
- **Popup (`body.popup`, `420px`)**: Header (cobalt squircle icon, title, Dashboard pill button when batch state exists, status dot) → optional Restart-Resume banner → **Prepare pane** (URL input card with Import/Clear toolbar & live pre-flight footer → collapsible Settings accordion with speed presets, concurrency, delay, subfolder toggle → full-width Start button + shortcut tip) OR **Monitor/Result pane** (Hero progress card with status pill, `%` + fraction, 8px progress bar, concurrency/bytes sub-row, 3-tile metric strip [Done/Failed/Remaining while active; Total/Done/Failed when finished], saved-folder strip with Open default download folder → unified 2-button action row → Activity log panel).
- **Dashboard (`body.dash`, max `880px`)**: Sticky top bar (brand, status pill, status dot, compact right-aligned Pause/Stop/Retry/Open default download folder buttons, inline progress bar with `%`, fraction, and `#bytes`) → optional Restart-Resume banner → 5-card unified filter/metric strip (`All`, `Downloading`, `Waiting`, `Done`, `Failed` — counts match table rows 1:1) → table toolbar (keyword search input, destination folder chip, Copy failed, Copy visible) → batch table card (400-row paginated `.row` list with Show more and empty states).

## Elevation & Depth

Soft realistic surface elevation (`--shadow-sm`, `--shadow-md`) combined with 1px `--border` hairlines—no thick black outlines and no hard offset shadows. Interactive focus uses a uniform 3px `--focus-ring` (`:focus-visible` and `:focus-within` on cards/search inputs).

## Shapes

Clean squircle and pill hierarchy: `16px`–`18px` outer shells, `13px` (`--r-lg`) primary cards, `10px` (`--r-md`) action buttons and metric tiles, `7px` (`--r-sm`) compact icon/toolbar controls, and `99px` (`--r-pill`) status badges, preset chips, and progress tracks.

## Components

- `.chute`: `32px` cobalt squircle app icon; the download arrow bobs gently (`arrow-bob`) while downloads are running or paused.
- `.dashdoor`: header pill button (`icon + label`) opening `dashboard.html`; hidden when idle with no prior batch or resumable queue.
- `.led`: `8px` status dot pulsing (`lampblink`) in `--accent` while running, steady `--warn` when paused, neutral when idle.
- `.input-card`: toolbar (`urlsLabel`, `Import file`, `Clear`), `168px` LTR mono `<textarea id="urls">`, and live pre-flight footer (`Valid links: N` + `Invalid / Duplicates` pill). Dragging a `.txt`/`.csv` over the popup renders a dashed `--accent` drop overlay.
- `.settings-box`: single-line summary bar toggling an inline drawer with 3 speed presets (`Gentle`, `Standard`, `Fast`), numeric `Concurrency` / `Delay` fields, and `Save to subfolder` switch.
- `.belt`: `8px` pill progress bar (`role="progressbar"`); animates diagonal sheen (`convey`) while running, freezes (`animation: none`) on pause, turns `--ok` or `--warn` on completion.
- `.stats` / `.tile`: 3-column metric strip inside the hero card (`tileFail` deep-links to `dashboard.html#failed` when failures > 0).
- `.chips` / `.chip` (Dashboard): 5 unified interactive filter cards showing exact per-status counts; active card highlights with `--accent` border and `--accent-soft` fill.
- `.row` (Dashboard): status glyph badge (`.g`), LTR mono filename (`.lb`), optional error/advisory pill (`.rs` / `.rs.note`), and `28×28` `.cp` copy button flashing green check on `.copied`.

## Do's and Don'ts

- Do keep all colors inside `:root` and `@media (prefers-color-scheme: dark)` token blocks; never inline hex or `rgba()` in component rules.
- Do keep URLs, filenames, folder paths, and byte readouts `direction: ltr` and log entries `unicode-bidi: plaintext` so RTL locales (`ar`/`fa`/`ur`) stay legible.
- Do disable or suppress all animations inside `@media (prefers-reduced-motion: reduce)`.
- Do preserve `popup.css` as the single stylesheet shared by `popup.html`, `dashboard.html` (+`dashboard.css`), `scripts/dev-harness*.html`, and `store-assets/popup-shot.html`.
- Don't add a build step or external font/CDN dependency; everything runs directly unpacked.
