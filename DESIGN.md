---
version: 3
name: Focused Tactile Utility (Native Batch Downloader)
description: Warm parchment-stone canvas, single-stage white cards, 1px hairline borders, deep cobalt primary accent, zero-chrome focal popup, exception-first completion, and automatic Light/Dark mode.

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
    fontSize: 15.5px
    fontWeight: 650
    lineHeight: 1.35
    letterSpacing: -0.015em
  body-md:
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  mono-input:
    fontFamily: '"SF Mono", "JetBrains Mono", "Cascadia Code", ui-monospace, Consolas, monospace'
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.6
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

A focused tactile utility: warm parchment-stone canvas (`#F5F4EF` light / `#141518` dark), crisp single-stage white/graphite cards, 1px hairline borders, and a restrained deep cobalt primary action (`#2451D8` / `#4C7BF4`). The `420px` popup removes persistent header chrome, status lamps, stat tile grids, and raw console logs in favor of a single focal stage per lifecycle phase: an auto-focused link canvas with on-demand settings disclosure during preparation, a single progress headline with asymmetric Pause and inline two-click Stop confirmation while running, and an exception-first completion state that elevates Open Folder on full success and surfaces up to three inline failure rows when errors occur. All 24 locales—including RTL (`ar`/`fa`/`ur`)—declare `color-scheme: light dark`, use native system UI typography for readability, and reserve monospace strictly for URLs, filenames, numeric progress, and error codes.

## Colors

All colors come from `:root` tokens (and `@media (prefers-color-scheme: dark)` overrides); no raw hex or `rgba()` values appear at feature CSS call sites.
- `--bg`: warm paper-stone canvas (light) / deep slate (dark), with zero background pattern noise.
- `--surface`, `--surface-subtle`, `--surface-hover`: primary stage card, recessed segmented track, and hover elevation.
- `--border` / `--border-strong`: crisp 1px structural framing.
- `--accent` / `--accent-hover` / `--accent-soft`: primary cobalt CTA, custom-settings indicator dot, and progress fill. `--on-primary` sets a readable text color for solid primary buttons in each theme.
- Semantic pairs (`--ok`/`--ok-soft`, `--warn`/`--warn-soft`, `--err`/`--err-soft`) carry status meaning alongside explicit glyphs (`✓`, `▸`, `○`, `✗`) and text labels so color is never the sole indicator.

## Typography

Two roles:
- `--font-ui` (`system-ui`, `-apple-system`, `"Segoe UI"`, CJK system fallbacks) for stage titles, buttons, segmented controls, and concise hints.
- `--font-mono` (`"SF Mono"`, `"JetBrains Mono"`, `"Cascadia Code"`, `ui-monospace`, `Consolas`, `monospace`) with `font-variant-numeric: tabular-nums` exclusively for URLs, filenames, counts, folder paths, and error codes.
Sentence case throughout; no tracked ALL-CAPS labels; no bundled display-font `.woff2` files.

## Layout

Two surfaces share `popup.css`:
- **Popup (`body.popup`, `420px`)**: Optional single-line Restart-Resume banner → **Prepare stage** (auto-focused single `.canvas` with centered empty-state prompt and inline `Import file` button that yield to quiet bottom-corner `Import` / `Clear` controls once text exists → conditional invalid/duplicate warning note → on-demand `.settings-sheet` disclosed from the dock gear icon with 3-way segmented speed presets, subfolder switch with optional relative subfolder input, and native `<details>` custom concurrency/delay inputs → `.launch-dock` combining full-flex Start CTA and `42×42` gear button) OR **Monitor/Result stage** (single `.stage-card` holding the primary status/count headline, quiet `All ↗` inspector link, slim `6px` progress bar while running, single contextual subline, and up to 3 inline `.fail-row` failure previews on completion → asymmetric `Pause` / inline two-click `Stop` row while running, or primary `Open folder` / `Retry Failed` stack when finished).
- **Dashboard (`body.dash`, max `880px`)**: Single-row sticky top bar (stage title, inline progress bar while running or saved folder chip when done, right-aligned contextual actions) → optional Restart-Resume banner → unified single-row `.inspector-bar` (compact segmented status tabs that hide zero-count transient tabs once finished, inline search box, single context-aware Copy button) → `.table-card` (virtual-scrolled `.row` list with quiet borderless copy icons and empty states).

## Elevation & Depth

Soft realistic surface elevation (`--shadow-sm`, `--shadow-md`) combined with 1px `--border` hairlines—no nested double card borders and no hard offset shadows. Interactive focus uses a uniform 3px `--focus-ring` (`:focus-visible` and `:focus-within` on `.canvas` and `.search-box`).

## Shapes

Clean squircle and pill hierarchy: `16px` dashboard shell, `13px` (`--r-lg`) primary stage cards, `11px` primary action buttons, `10px` (`--r-md`) segmented tracks, `7px` (`--r-sm`) compact controls, and `99px` (`--r-pill`) empty-state pill and progress tracks.

## Components

- `.canvas`: single-border `212px` LTR mono `<textarea id="urls">` with centered `.canvas-empty` prompt (`pointer-events: none` except its `Import file` pill) and bottom-corner `.canvas-corner` utilities when non-empty. Dragging a `.txt`/`.csv` over the popup renders a dashed `--accent` drop overlay.
- `.launch-dock` & `.settings-sheet`: pairs `#startBtn` with the `42×42` `.gear-btn` (showing a `6px` `.gear-badge` dot only when settings deviate from defaults). The sheet exposes 3 segmented presets (`Gentle`, `Standard`, `Fast`), `Save to subfolder` with an optional LTR mono relative-folder input (inline validation error when invalid), and a collapsed native `<details>` block for raw `Concurrency` and `Delay` fields.
- `.belt`: `6px` pill progress bar (`role="progressbar"`); animates subtle diagonal sheen (`convey`) while running, freezes (`animation: none`) in amber on pause, and hides on completion.
- `.fail-list` / `.fail-row` (Popup): exception-first inline preview showing up to 3 failed files with error reason and low-noise copy icon, plus a `View all failed` jump button when more exist.
- `#stopBtn`: compact danger-ghost control that transitions in place to solid danger `Confirm stop` for 2.5 seconds before cancelling the batch—zero extra confirmation dialogs.
- `.chips` / `.chip` (Dashboard): compact segmented filter strip with inline tabular counts; hides `Downloading` and `Waiting` tabs when finished with zero count.
- `.row` (Dashboard): status glyph badge (`.g`), LTR mono filename (`.lb`), optional error/advisory pill (`.rs` / `.rs.note`), and borderless `28×28` `.cp` copy icon brightening on hover/focus and flashing green check on `.copied`.

## Do's and Don'ts

- Do keep all colors inside `:root` and `@media (prefers-color-scheme: dark)` token blocks and declare `color-scheme: light dark`; never inline hex or `rgba()` in component rules.
- Do keep URLs, filenames, folder paths, and counts `direction: ltr` where required so RTL locales (`ar`/`fa`/`ur`) stay legible.
- Do disable or suppress all animations inside `@media (prefers-reduced-motion: reduce)`.
- Do preserve `popup.css` as the single stylesheet shared by `popup.html`, `dashboard.html` (+`dashboard.css`), `scripts/dev-harness*.html`, and `store-assets/popup-shot.html`.
- Don't add a build step or external font/CDN dependency; everything runs directly unpacked.
