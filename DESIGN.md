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

A focused tactile utility: warm parchment-stone canvas (`#F5F4EF` light / `#17181B` dark), crisp single-stage white/graphite cards, 1px hairline borders, and a cobalt or bright blue primary action (`#2451D8` / `#629FFF`). The `420px` popup removes persistent header chrome, status lamps, stat tile grids, and raw console logs in favor of a single focal stage per lifecycle phase: an auto-focused link canvas with on-demand settings disclosure during preparation, a single progress headline with asymmetric Pause and inline two-click Stop confirmation while running, and an exception-first completion state that elevates Open download location on full success and surfaces up to three inline failure rows when errors occur. All 24 locales—including RTL (`ar`/`fa`/`ur`)—declare `color-scheme: light dark`, use native system UI typography for readability, and reserve monospace strictly for URLs, filenames, numeric progress, and error codes.

## Colors

All colors come from `:root` tokens (and `@media (prefers-color-scheme: dark)` overrides); no raw hex or `rgba()` values appear at feature CSS call sites.
- `--bg`: warm paper-stone canvas (light) / deep graphite (dark), with zero background pattern noise.
- `--surface`, `--surface-subtle`, `--surface-hover`: primary stage card, recessed segmented track, and hover elevation.
- `--border` / `--border-strong`: crisp 1px structural framing.
- `--accent` / `--accent-hover` / `--accent-soft`: cobalt buttons and progress bars in light mode, bright blue in dark mode. `--on-primary` sets a readable text color for solid primary buttons in each theme.
- Semantic pairs (`--ok`/`--ok-soft`, `--warn`/`--warn-soft`, `--err`/`--err-soft`) carry status meaning alongside explicit glyphs (`✓`, `▸`, `○`, `✗`) and text labels so color is never the sole indicator.

## Typography

Two roles:
- `--font-ui` (`system-ui`, `-apple-system`, `"Segoe UI"`, CJK system fallbacks) for stage titles, buttons, segmented controls, and concise hints.
- `--font-mono` (`"SF Mono"`, `"JetBrains Mono"`, `"Cascadia Code"`, `ui-monospace`, `Consolas`, `monospace`) with `font-variant-numeric: tabular-nums` exclusively for URLs, filenames, counts, folder paths, and error codes.
Sentence case throughout; no tracked ALL-CAPS labels; no bundled display-font `.woff2` files.

## Layout

Two surfaces share `popup.css`:
- **Popup (420px)**. The link editor accepts pasted URLs and file imports. A labeled settings row shows the current speed and destination above the full-width Start button. During a batch, the monitor shows progress, Pause, Stop and a link to the dashboard. On completion, the popup shows up to three failures and offers Retry Failed or Open download location.
- **Dashboard (960px maximum)**. The header groups the batch headline and progress or saved path alongside batch actions. Status filters sit above a separate search and copy row. The virtual list shares the white or graphite panel. On narrow screens, the panel fills the window and the header scrolls with the page.

## Elevation & Depth

Use soft shadows (`--shadow-sm`, `--shadow-md`) and 1px borders. On focus, the link editor and dashboard search box use a 1px blue border (`--focus-border`) without an outer ring. Buttons and switches retain the 3px keyboard focus ring.

## Shapes

Clean squircle and pill hierarchy: `16px` dashboard shell, `13px` (`--r-lg`) primary stage cards, `11px` primary action buttons, `10px` (`--r-md`) segmented tracks, `7px` (`--r-sm`) compact controls, and `99px` (`--r-pill`) progress tracks.

## Components

- `.canvas` uses a left-to-right link editor with a centered file illustration, paste instructions and an import button. Once the editor contains text, Import and Clear occupy a separate row below it. Dragging a text or CSV file shows the drop target.
- `.settings-toggle` shows the preset or custom concurrency and delay, plus the destination. The summary wraps to two lines. Opening `.settings-sheet` reveals the speed presets, subfolder switch, relative path field and advanced numeric inputs. Escape closes the sheet and returns focus to the toggle.
- Both views use an 8px progress bar. The dashboard also shows the percentage of files processed. Its stripes move during downloads and stop on pause. The bar turns amber on pause and a message explains that active files can finish.
- Both views show a green check for a successful batch. Red marks failures, gray marks cancellations and amber marks HTML responses. Each count opens its dashboard filter. Retrying resets the filters and search.
- `.fail-list` / `.fail-row` (Popup): exception-first inline preview showing up to 3 failed files with error reason and a visible copy button, plus a `View all failed` jump button when more exist.
- `#stopBtn`: compact danger-ghost control that transitions in place to solid danger `Confirm stop` for 2.5 seconds before cancelling the batch—zero extra confirmation dialogs.
- `.chips` groups the status filters with tabular counts. A blue background marks the selected filter. Zero counts use neutral gray. Downloading and Waiting disappear when the batch finishes with zero items in those states.
- `.row` (Dashboard): Each 37px row has a status icon, a filename and a 30px copy button. Selecting an error opens a dialog with the full filename and reason. A folder button reveals the saved file. A retry button appears for failed and cancelled items once the batch ends.

## Do's and Don'ts

- Do keep all colors inside `:root` and `@media (prefers-color-scheme: dark)` token blocks and declare `color-scheme: light dark`; never inline hex or `rgba()` in component rules.
- Do keep URLs, filenames, folder paths, and counts `direction: ltr` where required so RTL locales (`ar`/`fa`/`ur`) stay legible.
- Do disable or suppress all animations inside `@media (prefers-reduced-motion: reduce)`.
- Do preserve `popup.css` as the single stylesheet shared by `popup.html`, `dashboard.html` (+`dashboard.css`), `scripts/dev-harness*.html`, and `store-assets/popup-shot.html`.
- Don't add a build step or external font/CDN dependency; everything runs directly unpacked.
