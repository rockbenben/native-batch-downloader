// ui-shared.js — shared DOM, i18n, clipboard, progress, and stop-confirm helpers
// loaded before popup.js and dashboard.js (zero build step).
(() => {
  const $ = (selector) => document.querySelector(selector);
  const M = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

  const COPY_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  const CHECK_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';
  const ICONS = {
    retry: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3.5 10A9 9 0 1 1 5 18"/></svg>',
    folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18V6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v1M3 19l3-8h16l-3 9H4Z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke-width="3"/></svg>',
    resume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v16l13-8Z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
    add: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>',
  };

  function setAction(button, icon, label) {
    if (button.dataset.icon !== icon) {
      button.innerHTML = ICONS[icon];
      button.append(document.createTextNode(label));
      button.dataset.icon = icon;
    } else if (button.lastChild.data !== label) {
      button.lastChild.data = label;
    }
  }

  function canonicalUrl(raw) {
    if (typeof raw !== "string" || !/^https?:\/\//i.test(raw)) return null;
    try {
      const url = new URL(raw);
      url.hash = "";
      return url.href;
    } catch {
      return null;
    }
  }

  const BAD_NAME = /[\/\\:*?"<>|\x00-\x1f]|[. ]$|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

  function initLocale() {
    document.documentElement.dir = M("@@bidi_dir");
    document.documentElement.lang = M("@@ui_locale").replace(/_/g, "-");
    document.title = M("extName");
  }

  function send(cmd, extra) {
    const msg = extra ? { cmd, ...extra } : { cmd };
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(msg, (resp) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(resp);
      });
    });
  }

  function filenameFromUrl(url) {
    const schemeEnd = url.indexOf("://");
    if (schemeEnd === -1) return null;
    const pathStart = url.indexOf("/", schemeEnd + 3);
    if (pathStart === -1) return null;
    let end = url.length;
    const q = url.indexOf("?", pathStart);
    if (q !== -1 && q < end) end = q;
    const h = url.indexOf("#", pathStart);
    if (h !== -1 && h < end) end = h;
    const slash = url.lastIndexOf("/", end - 1);
    if (slash < pathStart) return null;
    const last = url.slice(slash + 1, end);
    if (!last) return null;
    try {
      const decoded = last.includes("%") ? decodeURIComponent(last) : last;
      return BAD_NAME.test(decoded) ? null : decoded;
    } catch {
      return null;
    }
  }

  function sanitizeFolderPath(raw) {
    const trimmed = String(raw ?? "").trim();
    if (!trimmed) return { ok: true, value: "" };
    const norm = trimmed.replace(/\\/g, "/");
    if (/^[a-zA-Z]:/.test(norm) || norm.startsWith("/")) return { ok: false, value: "" };
    const clean = norm.replace(/\/+$/, "");
    if (!clean || clean.length > 120) return { ok: false, value: "" };
    const parts = clean.split("/");
    for (const part of parts) {
      if (!part || part === "." || part === ".." || /^\s/.test(part) || BAD_NAME.test(part)) {
        return { ok: false, value: "" };
      }
    }
    return { ok: true, value: parts.join("/") };
  }

  function decodeStatus(b64, len) {
    const u8 = new Uint8Array(len);
    if (!b64) return u8;
    try {
      const bin = atob(b64);
      const n = Math.min(len, bin.length);
      for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    } catch {}
    return u8;
  }

  const copyTimers = new WeakMap();

  function copyWithFeedback(text, btn, row) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      clearTimeout(copyTimers.get(btn));
      if (row) row.classList.add("copied");
      btn.innerHTML = CHECK_SVG;
      copyTimers.set(btn, setTimeout(() => {
        copyTimers.delete(btn);
        if (row) row.classList.remove("copied");
        btn.innerHTML = COPY_SVG;
      }, 900));
    }).catch(() => {});
  }

  function bindStopConfirm(stopBtn, { idleClass, armedClass, onConfirm }) {
    let timer = null;
    let armed = false;

    function reset() {
      clearTimeout(timer);
      timer = null;
      armed = false;
      setAction(stopBtn, "stop", M("stop"));
      stopBtn.className = idleClass;
    }

    stopBtn.addEventListener("click", () => {
      if (stopBtn.disabled) return;
      if (!armed) {
        armed = true;
        setAction(stopBtn, "stop", M("confirmStop"));
        stopBtn.className = armedClass;
        timer = setTimeout(reset, 2500);
        return;
      }
      reset();
      onConfirm();
    });

    return { reset, isArmed: () => armed };
  }

  function renderProgress(barEl, beltEl, st) {
    const done = st.stats.ok + st.stats.fail + (st.stats.cancelled || 0) + (st.stats.web || 0);
    const pct = st.stats.total ? Math.round((done / st.stats.total) * 100) : 0;
    const failed = st.failed || 0;
    const finished = !st.running && !st.paused && st.stats.total > 0;
    barEl.style.width = `${pct}%`;
    beltEl.setAttribute("aria-valuenow", pct);
    barEl.className = finished ? (failed ? "fill done-warn" : "fill done-ok") : "fill";
    document.body.classList.toggle("paused", !!st.paused);
    return { done, pct, failed, finished };
  }

  function renderResumeBar(barEl, textEl, st) {
    const resumable = !st.running && (st.pendingResume || 0) > 0;
    barEl.hidden = !resumable;
    if (resumable) textEl.textContent = M("resumeAsk", st.pendingResume);
    return resumable;
  }

  function stageHeadline(st, { done, failed, finished }, idleKey) {
    if (st.running && st.paused) {
      return { cls: "stage-title is-paused", text: `${M("statusPaused")} · ${done} / ${st.stats.total}` };
    }
    if (st.running) {
      return { cls: "stage-title", text: `${M("downloading")} ${done} / ${st.stats.total}` };
    }
    if (finished) {
      const { cancelled, web } = st.stats;
      if (failed || cancelled || web) {
        return {
          cls: "stage-title",
          text: st.stats.ok ? M("savedCount", st.stats.ok) : "",
          failure: failed ? `${M("failed")}: ${failed}` : "",
          cancelled: cancelled ? `${M("cancelled")}: ${cancelled}` : "",
          web: web ? `${M("webWarning")}: ${web}` : "",
        };
      }
      return { cls: "stage-title is-ok", text: M("savedCount", st.stats.ok) };
    }
    return { cls: "stage-title", text: idleKey ? M(idleKey) : "" };
  }

  globalThis.NBD = {
    $, M, COPY_SVG, CHECK_SVG, BAD_NAME, ICONS, setAction, canonicalUrl,
    initLocale, send, filenameFromUrl, sanitizeFolderPath, decodeStatus,
    copyWithFeedback, bindStopConfirm, renderProgress, renderResumeBar, stageHeadline,
  };
})();
