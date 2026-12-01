(() => {
  const $ = (s) => document.querySelector(s);
  const M = (key, ...subs) =>
    chrome.i18n.getMessage(key, subs.map(String)) || key;

  document.documentElement.dir = M("@@bidi_dir");
  document.documentElement.lang = M("@@ui_locale").replace(/_/g, "-");
  document.title = M("extName");
  $("#titleText").textContent = M("title");
  $("#resumeBtn").textContent = M("resume");
  $("#resumeX").textContent = M("resumeDismiss");
  $("#stopBtn").textContent = M("stop");
  $("#dashFolderBtn").textContent = M("openFolder");
  $("#dashSearch").placeholder = M("searchPlaceholder");
  $("#dashSearch").setAttribute("aria-label", M("searchPlaceholder"));
  $("#belt").setAttribute("aria-label", M("progressAria"));

  const stopBtn = $("#stopBtn");
  const pauseBtn = $("#pauseBtn");
  const retryBtn = $("#dashRetry");
  const folderBtn = $("#dashFolderBtn");
  const statusPill = $("#dashStatusPill");
  const pctText = $("#pctText");
  const fracText = $("#fracText");
  const rowsEl = $("#rows");
  const moreEl = $("#more");
  const emptyEl = $("#empty");
  const chipsEl = $("#chips");
  const searchEl = $("#dashSearch");
  const copyFailedBtn = $("#copyFailedBtn");
  const copyVisibleBtn = $("#copyVisibleBtn");
  const bytesEl = $("#bytes");
  const savedEl = $("#savedPath");

  const FILTERS = ["all", "active", "wait", "ok", "fail"];
  const FILTER_KEY = { all: "all", active: "downloading", wait: "waiting", ok: "success", fail: "failed" };
  const COUNT_ID = { all: "total", active: "activeCount", wait: "wait", ok: "ok", fail: "fail" };
  const GLYPH = { ok: "✓", fail: "✗", active: "▸", wait: "○" };
  const COPY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';
  const ROW_STEP = 400;
  let rowCap = ROW_STEP;
  let filter = location.hash === "#failed" ? "fail" : "all";
  let searchQuery = "";
  let S = null;
  let lastFailedUrls = [];
  let lastVisibleUrls = [];
  let copyFailedTimer = null;
  let copyVisibleTimer = null;

  for (const f of FILTERS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.dataset.f = f;
    const num = document.createElement("span");
    num.className = "filter-num";
    num.id = COUNT_ID[f];
    num.textContent = "0";
    const name = document.createElement("span");
    name.className = "filter-name";
    name.textContent = M(FILTER_KEY[f]);
    b.append(num, name);
    b.addEventListener("click", () => {
      filter = f;
      rowCap = ROW_STEP;
      render();
    });
    chipsEl.appendChild(b);
  }

  const send = (cmd) => new Promise((r) => chrome.runtime.sendMessage({ cmd }, r));
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

  function render() {
    if (!S) return;
    const done = S.stats.ok + S.stats.fail;
    const pct = S.stats.total ? Math.round((done / S.stats.total) * 100) : 0;
    pctText.textContent = `${pct}%`;
    fracText.textContent = `${done} / ${S.stats.total}`;
    $("#bar").style.width = `${pct}%`;
    $("#belt").setAttribute("aria-valuenow", pct);

    const finished = !S.running && !S.paused && S.stats.total > 0;
    $("#bar").className = finished ? (S.failed ? "fill done-warn" : "fill done-ok") : "fill";

    if (S.running && S.paused) {
      statusPill.hidden = false;
      statusPill.className = "status-pill paused";
      statusPill.textContent = M("statusPaused");
    } else if (S.running) {
      statusPill.hidden = false;
      statusPill.className = "status-pill running";
      statusPill.textContent = M("downloading");
    } else if (S.stats.total > 0) {
      statusPill.hidden = false;
      statusPill.className = S.failed ? "status-pill err" : "status-pill ok";
      statusPill.textContent = S.failed ? M("statusDoneWarn") : M("statusDone");
    } else {
      statusPill.hidden = true;
    }

    document.body.classList.toggle("paused", !!S.paused);
    stopBtn.disabled = !S.running;
    stopBtn.hidden = !S.running;
    pauseBtn.disabled = !S.running;
    pauseBtn.hidden = !S.running;
    pauseBtn.className = S.paused ? "dash-btn btn-primary" : "dash-btn btn-warn";
    pauseBtn.textContent = S.paused ? M("resume") : M("pause");
    pauseBtn.title = S.paused ? M("paused") : "";
    retryBtn.hidden = S.running || !S.failed;
    retryBtn.textContent = `${M("retryFailed")} · ${S.failed}`;

    const resumable = !S.running && (S.pendingResume || 0) > 0;
    $("#resumeBar").hidden = !resumable;
    if (resumable) $("#resumeText").textContent = M("resumeAsk", S.pendingResume);

    const showSaved = !!S.folder && !S.running && S.stats.ok > 0;
    savedEl.hidden = !showSaved;
    if (showSaved) savedEl.textContent = M("savedFolder", `\u200E${S.folder}\u200E`);

    const entries = Object.entries(S.entries || {});
    const counts = { all: entries.length, wait: 0, active: 0, ok: 0, fail: 0 };
    const failedUrls = [];
    for (const [url, e] of entries) {
      counts[e.status]++;
      if (e.status === "fail") failedUrls.push(url);
    }
    lastFailedUrls = failedUrls;

    for (const b of chipsEl.children) {
      const f = b.dataset.f;
      b.setAttribute("aria-pressed", f === filter ? "true" : "false");
      b.querySelector(".filter-num").textContent = String(counts[f]);
    }

    const q = searchQuery.trim().toLowerCase();
    const list = entries.filter(([url, e]) => {
      if (filter !== "all" && e.status !== filter) return false;
      if (!q) return true;
      const label = (e.label || "").toLowerCase();
      const reason = (e.reason || "").toLowerCase();
      return label.includes(q) || url.toLowerCase().includes(q) || reason.includes(q);
    });
    lastVisibleUrls = list.map(([url]) => url);

    copyFailedBtn.hidden = failedUrls.length === 0;
    if (!copyFailedTimer && failedUrls.length > 0) {
      copyFailedBtn.textContent = M("copyFailed", failedUrls.length);
    }
    copyVisibleBtn.hidden = list.length === 0;
    if (!copyVisibleTimer && list.length > 0) {
      copyVisibleBtn.textContent = M("copyVisible", list.length);
    }

    const noBatch = S.stats.total === 0 && !resumable;
    if (noBatch) {
      emptyEl.hidden = false;
      emptyEl.textContent = M("dashEmpty");
    } else if (list.length === 0) {
      emptyEl.hidden = false;
      emptyEl.textContent = M("noMatches");
    } else {
      emptyEl.hidden = true;
    }

    rowsEl.innerHTML = "";
    for (const [url, e] of list.slice(0, rowCap)) {
      const row = document.createElement("div");
      row.className = "row";
      const g = document.createElement("span");
      g.className = `g ${e.status}`;
      g.textContent = GLYPH[e.status];
      const lb = document.createElement("span");
      lb.className = "lb";
      lb.textContent = e.label || url;
      lb.title = url;
      row.append(g, lb);
      if (e.reason) {
        const rs = document.createElement("span");
        rs.className = e.web ? "rs note" : "rs";
        rs.textContent = e.reason;
        rs.title = e.reason;
        row.append(rs);
      }
      const cp = document.createElement("button");
      cp.type = "button";
      cp.className = "cp";
      cp.innerHTML = COPY_SVG;
      cp.title = M("copyTip");
      cp.setAttribute("aria-label", M("copyTip"));
      cp.addEventListener("click", () => {
        navigator.clipboard.writeText(url).then(() => {
          row.classList.add("copied");
          cp.innerHTML = CHECK_SVG;
          setTimeout(() => {
            row.classList.remove("copied");
            cp.innerHTML = COPY_SVG;
          }, 900);
        }).catch(() => {});
      });
      row.append(cp);
      rowsEl.appendChild(row);
    }
    moreEl.hidden = list.length <= rowCap;
    if (!moreEl.hidden) moreEl.textContent = M("showMore", list.length - rowCap);
  }

  let refreshTimer = null;
  let refreshPending = false;
  let refreshSeq = 0;
  async function refresh() {
    const seq = ++refreshSeq;
    const resp = await send("getFull");
    if (seq !== refreshSeq) return;
    S = resp && resp.state;
    render();
  }
  function scheduleRefresh() {
    refreshPending = true;
    if (document.hidden || refreshTimer) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      if (document.hidden || !refreshPending) return;
      refreshPending = false;
      refresh();
    }, 500);
  }
  function syncRefresh(m) {
    if (document.hidden) {
      refreshPending = true;
      return;
    }
    if (m && m.state && !m.state.running) {
      if (refreshTimer) {
        clearTimeout(refreshTimer);
        refreshTimer = null;
      }
      refreshPending = false;
      refresh();
      return;
    }
    scheduleRefresh();
  }
  chrome.runtime.onMessage.addListener((m) => {
    if (m && m.evt === "sync") syncRefresh(m);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && refreshPending) scheduleRefresh();
  });

  pauseBtn.addEventListener("click", () => send(S && S.paused ? "resume" : "pause").then(refresh));
  stopBtn.addEventListener("click", () => send("stop").then(refresh));
  retryBtn.addEventListener("click", () => send("retry").then(refresh));
  folderBtn.addEventListener("click", () => send("openFolder"));
  searchEl.addEventListener("input", () => {
    searchQuery = searchEl.value;
    rowCap = ROW_STEP;
    render();
  });
  copyFailedBtn.addEventListener("click", () => {
    const urls = lastFailedUrls;
    if (!urls.length) return;
    navigator.clipboard.writeText(urls.join("\n")).then(() => {
      clearTimeout(copyFailedTimer);
      copyFailedBtn.textContent = M("copiedCount", urls.length);
      copyFailedTimer = setTimeout(() => {
        copyFailedTimer = null;
        copyFailedBtn.textContent = M("copyFailed", lastFailedUrls.length);
      }, 1200);
    }).catch(() => {});
  });
  copyVisibleBtn.addEventListener("click", () => {
    const urls = lastVisibleUrls;
    if (!urls.length) return;
    navigator.clipboard.writeText(urls.join("\n")).then(() => {
      clearTimeout(copyVisibleTimer);
      copyVisibleBtn.textContent = M("copiedCount", urls.length);
      copyVisibleTimer = setTimeout(() => {
        copyVisibleTimer = null;
        copyVisibleBtn.textContent = M("copyVisible", lastVisibleUrls.length);
      }, 1200);
    }).catch(() => {});
  });
  moreEl.addEventListener("click", () => {
    const top = rowsEl.scrollTop;
    rowCap += ROW_STEP;
    render();
    rowsEl.scrollTop = top;
  });
  $("#resumeBtn").addEventListener("click", () => send("resumeBatch").then(refresh));
  $("#resumeX").addEventListener("click", () => send("dismissResume").then(refresh));

  setInterval(async () => {
    if (document.hidden) return;
    if (!S || !S.running) {
      bytesEl.hidden = true;
      return;
    }
    const b = await send("bytes");
    if (S?.running && b && b.received > 0) {
      bytesEl.hidden = false;
      bytesEl.textContent = b.total ? `${mb(b.received)} / ${mb(b.total)}` : mb(b.received);
    } else {
      bytesEl.hidden = true;
    }
  }, 1000);

  refresh();
})();
