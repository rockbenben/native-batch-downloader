# Native Batch Downloader

> Paste multiple file links and download them in one batch, using your existing browser session to access login-protected files.

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/fmmihnoplefjcfoggfgpeiomlbmjnfpm)](https://chromewebstore.google.com/detail/native-batch-downloader/fmmihnoplefjcfoggfgpeiomlbmjnfpm) [![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![365 Open Source Plan #001](https://img.shields.io/badge/365%20Open%20Source%20Plan-%23001-1f6feb)](https://github.com/rockbenben/365opensource)

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/native-batch-downloader/fmmihnoplefjcfoggfgpeiomlbmjnfpm)** · Chrome 110+ · [简体中文](README.zh.md)

![Native Batch Downloader’s link import screen and download settings](assets/banner.png)

## Usage

1. Open the extension and paste one direct file link per line. You can also drop a `.txt` or `.csv` file into the popup, or right-click a link and choose **Add link to batch**.
2. Click **Start Download** or press **Ctrl+Enter** (**Cmd+Enter** on Mac). Downloads continue when you close the popup.
3. Open **Download manager** to track progress, pause or resume the queue. Once the batch finishes, retry failed downloads or click **Open download location** to find your files.

The extension skips duplicate links and saves files to `BatchDL/YYYY-MM-DD/` under Downloads by default. Use **Download settings** to change the subfolder, concurrency and delay between starts.

Use direct HTTP or HTTPS file links. For private files, sign in to the site in the same Chrome profile first. Pasting the address of a download page may save the page itself.

## Permissions and privacy

The extension requires no account or host permissions. It uses `downloads` to manage downloads, `storage` to save settings, drafts and the queue, and `contextMenus` to add the right-click option.

## Development

Clone the repository, open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked** and select the repository root. No build step is required.

Run `node scripts/run-tests.mjs` for behavior tests, `python scripts/i18n-check.py` to check all 24 interface languages, and `python scripts/package.py` to build the extension ZIP.

## About the 365 Open Source Plan

Project **#001** of the [365 Open Source Plan](https://github.com/rockbenben/365opensource) — one person + AI, 300+ open-source projects in a year.

[Submit your idea →](https://365.aishort.top/) · [Discord](https://discord.gg/PZTQfJ4GjX) · [Telegram](https://t.me/aishort_top)
