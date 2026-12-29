# Native Batch Downloader

> Chrome extension for batch downloading via native browser channel

**English** · [简体中文](README.zh.md)

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/fmmihnoplefjcfoggfgpeiomlbmjnfpm)](https://chromewebstore.google.com/detail/native-batch-downloader/fmmihnoplefjcfoggfgpeiomlbmjnfpm)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![365 Open Source Plan #001](https://img.shields.io/badge/365%20Open%20Source%20Plan-%23001-1f6feb)](https://github.com/rockbenben/365opensource)

**[⬇ Install from the Chrome Web Store](https://chromewebstore.google.com/detail/native-batch-downloader/fmmihnoplefjcfoggfgpeiomlbmjnfpm)** -- one click, auto-updates. Needs Chrome 110+.

![Paste links, download them all — files behind a login just work](assets/banner.png)

Paste a list of links and download them all at once. Because it downloads through the browser's own channel -- the same path as clicking a link yourself -- **files that require a login work too**: you stay signed in automatically, with no setup.

## How It Works

Click the toolbar icon, paste your URLs one per line, and hit **Start Download**. The queue runs in Chrome's own download pipeline -- the same one a click on a link uses -- which is why the request carries your cookies and no credentials need configuring anywhere.

That also sets the boundary: if a link doesn't download by clicking it in this browser, it won't work here either. Everything below is about making a few hundred of those clicks bearable.

## Features

- **Logged-in downloads just work** -- files go through the browser's own download channel, so you stay signed in automatically. Anything you can normally download while signed in, you can batch here.
- **Concurrency & delay control** -- set how many files download in parallel (1-200) and an optional minimum gap between download starts (in ms) -- every start is spaced, including the first batch, so rate-limited servers aren't hit with a burst.
- **Remembers your settings** -- concurrency, delay, the subfolder toggle, and any custom subfolder name save as soon as you change them (synced to your browser profile); out-of-range values snap to the allowed 1-200 / 0-10000 ms range as soon as you leave the field, and are clamped again when a batch starts.
- **Badge progress** -- the toolbar icon shows the remaining count while a batch runs, or `II` while paused, so progress stays visible with the popup closed.
- **Retry downloads**. After a batch ends, retry a failed or cancelled file from its row without losing the other results. **Retry Failed** starts a new batch with failed links only.
- **Batch dashboard** -- click **All ↗** in the popup to open a full-page view with virtual scrolling for large batches, status filter chips, search by filename/URL/error, one-click copy of visible or failed links, the saved folder path, and Pause/Resume. Clicking the failure link in the popup jumps straight to failed items.
- **Pause & resume** -- hold new launches while in-flight downloads finish, then continue -- from the popup's Pause/Resume button or the dashboard.
- **Right-click to collect** -- right-click any link on any page to add it to the popup's draft; start the batch when you have enough.
- **Survives browser restarts** -- if Chrome restarts mid-batch, every unfinished link is kept -- including one that was already downloading -- and the popup offers to resume them.
- **Drop a list file** -- drag a `.txt` or `.csv` of URLs onto the popup to load it; CSV rows are read for their URL cells, so exported tables work.
- **Tidy or custom subfolder** -- files save into `BatchDL/<date>/` inside your Downloads folder by default, or any custom relative subfolder you enter (toggleable), so a 200-file batch doesn't bury everything else. Clicking **Open download location** reveals the batch's saved folder directly when completed files exist.
- **Real-time progress** -- live progress headline and bar in the popup, with up to three inline failure rows (showing Chrome's error code) when errors occur.
- **Any file type** -- PDF, images, videos, archives, executables -- anything a direct URL points to.
- **Keeps running in the background** -- closing the popup doesn't stop the queue; reopen anytime to resume the live view.
- **Smart de-duplication** -- URLs that differ only by a fragment such as `#page=2` download once. Different query strings stay separate, and skipped invalid or duplicate lines are shown in a preflight note before you start.
- **Sensible filenames** -- files keep their proper names automatically, whether the name comes from the link or from the server.
- **24 languages** -- AR, BN, DE, EN, ES, FA, FIL, FR, HI, ID, IT, JA, KO, NL, PL, PT-BR, RU, TH, TR, UK, UR, VI, ZH-CN, ZH-TW.

## Installation

Requires Chrome 110 or newer (declared in the manifest; the Web Store won't offer it to older versions).

**From Chrome Web Store (recommended):**

Install directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/native-batch-downloader/fmmihnoplefjcfoggfgpeiomlbmjnfpm).

**Manual installation (development):**

1. Download or clone this repository.
2. Open `chrome://extensions/` in Chrome.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the project folder.
5. The extension icon appears in the toolbar -- click it to open the popup.

## Usage

![Paste or drop links, watch the batch run, retry any failures](assets/popup-states.png)

1. Click the extension icon in the toolbar.
2. Paste direct download URLs into the text area, **one per line** -- or drag a `.txt`/`.csv` file of URLs onto the popup, or right-click links on any page and choose **Add link to batch**. The Start button shows how many valid links it found. An unstarted list is kept if the popup closes or the browser restarts -- reopen and it's still there.
3. Adjust **Concurrency** (default 6) and **Delay** (default 0 ms) if needed, and choose whether files go into a subfolder inside Downloads (on by default: `BatchDL/<date>/` when blank, or enter a custom relative subfolder name). All settings are remembered for next time.
4. Click **Start Download** (or press **Ctrl/Cmd+Enter** in the text area).
5. Watch progress update in real time. You can close the popup -- downloads keep going, and the toolbar badge shows how many are left. Click **Stop** twice to cancel the batch, including downloads in progress. If Chrome itself restarts mid-batch, every unfinished link survives (in-progress downloads included) and the popup offers to resume them.
6. Need the full list? Click **All ↗** in the popup to open the batch dashboard: virtual-scrolled rows for thousands of links, status filter chips (**All**, **Downloading**, **Waiting**, **Done**, **Failed**, **Cancelled**, **Web pages**), instant search, one-click copy of the visible or failed links, the saved folder path, and **Pause/Resume**. When failures happen in the popup, click the failure count link to jump straight to the **Failed** tab.
7. Click the folder icon beside a saved file to show it in its folder. **Open download location** reveals the last saved file or opens the default download folder if it is unavailable.

![The batch dashboard: per-link status and reasons, filters, search, copy, pause](assets/dashboard.png)

## Important Notes

### Permissions & privacy

The extension declares exactly three permissions and **no host permissions**:

- **downloads** -- the core of the tool: files are queued through Chrome's own download pipeline (the same one a click uses), which is what carries your login state. Nothing is read from or written to disk outside those downloads.
- **storage** -- remembers your settings (`sync`), keeps an unstarted URL list across popup and browser restarts (`local`), and mirrors the unfinished queue, including in-progress URLs, so it can be offered back after a browser restart (`local`). All of it stays inside your browser profile; there is no account and no server.
- **contextMenus** -- adds the single "Add link to batch" item, shown only on links. Chrome hands the extension the clicked link's URL directly; the permission grants no access to page content, and the extension never reads or modifies any webpage.

### URLs must be direct links

If a website generates a temporary download URL via JavaScript after you click a button (e.g. cloud storage "Download" buttons), pasting the page URL won't work. You need the actual file URL. Chrome can save an HTML response to disk. The extension counts it separately under **Web pages** and skips it on bulk retry. Check the link before starting a new batch.

### Login state matters

The extension can carry cookies because it uses the browser's own request pipeline. If the target site requires login and you haven't logged in within the browser, you'll still get a 403.

### Chrome's per-domain connection limit

Chrome only transfers about **6 files from the same site at once**. Even if you set concurrency to 100, downloads from a single site go roughly 6 at a time -- the rest wait their turn. Downloading from several different sites doesn't have this limit.

### Dangerous file type warnings

Executable files (`.exe`, `.bat`, etc.) may trigger Chrome's built-in security prompt, which interrupts the automated flow. No extension can suppress this -- it's a Chrome safety rule, and it applies to every download path including this one.

**What to do**: keep executables out of the big batches. Queue them separately in a small batch and confirm each prompt -- that check is exactly the one worth keeping when you're pulling binaries from the internet in bulk.

Turning Safe Browsing off in `chrome://settings/security` does remove the prompt, but it removes phishing and malware protection from *all* of your browsing, not just this download. Not worth it to save a few clicks.

PDFs and other common document types are not affected.

### Large delay + closed popup

Chrome may put the extension's background process to sleep after a period of inactivity. If you set a large **Delay** (e.g. several seconds) and close the popup, that nap can land in a wait gap with no download in flight to wake it up -- the batch silently pauses. Reopening the popup resumes it automatically. With the popup open, or with delay at 0, this doesn't happen.

## Development

No build step -- plain HTML/CSS/JS, loads unpacked as-is.

- Run the behavior tests (headless Chrome over CDP): `node scripts/run-tests.mjs`
- Run the i18n parity check across all 24 locales: `python scripts/i18n-check.py`
- Build the Web Store upload zip: `python scripts/package.py`

## About the 365 Open Source Plan

Project **#001** of the [365 Open Source Plan](https://github.com/rockbenben/365opensource) — one person + AI, 300+ open-source projects in a year.

[Submit your idea →](https://365.aishort.top/) · [Discord](https://discord.gg/PZTQfJ4GjX) · [Telegram](https://t.me/aishort_top)
