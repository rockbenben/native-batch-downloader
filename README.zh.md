# Native Batch Downloader

> 粘贴多个文件直链，一键批量下载。自动沿用浏览器登录状态，支持需要登录才能下载的文件。

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/fmmihnoplefjcfoggfgpeiomlbmjnfpm)](https://chromewebstore.google.com/detail/native-batch-downloader/fmmihnoplefjcfoggfgpeiomlbmjnfpm) [![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE) [![365 开源计划 #001](https://img.shields.io/badge/365%20%E5%BC%80%E6%BA%90%E8%AE%A1%E5%88%92-%23001-1f6feb)](https://github.com/rockbenben/365opensource)

**[从 Chrome 应用商店安装](https://chromewebstore.google.com/detail/native-batch-downloader/fmmihnoplefjcfoggfgpeiomlbmjnfpm)** · Chrome 110+ · [English](README.md)

![原生批量下载器的链接导入界面和下载设置](assets/banner.zh.png)

## 使用方法

1. 打开扩展，粘贴文件直链，每行一条。也可以拖入 `.txt` 或 `.csv` 文件，或右键点击网页上的链接，选择「将链接加入下载批次」。
2. 点击「开始下载」，或按 **Ctrl+Enter**（Mac 上按 **Cmd+Enter**）。关闭弹窗后，下载仍会继续。
3. 在「下载管理」中查看进度、暂停或继续下载。批次结束后，可以重试失败项，或点击「打开下载位置」查看文件。

扩展会自动去重，默认按日期保存到下载目录下的 `BatchDL/YYYY-MM-DD/`。在「下载设置」中可以更改子文件夹、并发数和启动间隔。

请使用 HTTP 或 HTTPS 文件直链。下载需要登录的文件时，请先在同一 Chrome 用户配置中登录目标网站。粘贴下载页面的网址可能只会保存网页。

## 权限与隐私

扩展无需注册，也不申请网站访问权限。`downloads` 用于管理下载，`storage` 用于保存设置、草稿和队列，`contextMenus` 用于添加右键菜单。

## 开发说明

克隆仓库，在 Chrome 中打开 `chrome://extensions/`，启用「开发者模式」，点击「加载已解压的扩展程序」并选择仓库根目录。无需构建。

运行 `node scripts/run-tests.mjs` 执行行为测试，运行 `python scripts/i18n-check.py` 检查全部 24 种界面语言，运行 `python scripts/package.py` 生成扩展 ZIP 包。

## 关于 365 开源计划

[365 开源计划](https://github.com/rockbenben/365opensource) 的第 **#001** 个项目——一个人 + AI，一年 300+ 个开源项目。

[提交你的需求 →](https://365.aishort.top/) · [Discord](https://discord.gg/PZTQfJ4GjX) · [Telegram](https://t.me/aishort_top)
