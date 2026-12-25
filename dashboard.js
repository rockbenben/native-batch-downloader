(() => {
  const $ = (s) => document.querySelector(s);
  const M = (key, ...subs) =>
    chrome.i18n.getMessage(key, subs.map(String)) || key;

  document.documentElement.dir = M("@@bidi_dir");
  document.documentElement.lang = M("@@ui_locale").replace(/_/g, "-");
  document.title = M("extName");
  $("#resumeBtn").textContent = M("resume");
  $("#resumeX").textContent = M("resumeDismiss");
  $("#stopBtn").textContent = M("stop");
  $("#dashFolderBtn").textContent = M("openFolder");
  $("#dashSearch").placeholder = M("searchPlaceholder");
  $("#dashSearch").setAttribute("aria-label", M("searchPlaceholder"));
  $("#belt").setAttribute("aria-label", M("progressAria"));

  const stageTitle = $("#stageTitle");
  const beltEl = $("#belt");
  const barEl = $("#bar");
  const stopBtn = $("#stopBtn");
  const pauseBtn = $("#pauseBtn");
  const retryBtn = $("#dashRetry");
  const folderBtn = $("#dashFolderBtn");
  const rowsEl = $("#rows");
  const moreEl = $("#more");
  const emptyEl = $("#empty");
  const chipsEl = $("#chips");
  const searchEl = $("#dashSearch");
  const copyVisibleBtn = $("#copyVisibleBtn");
  const savedEl = $("#savedPath");

  const FILTERS = ["all", "active", "wait", "ok", "fail"];
  const FILTER_KEY = { all: "all", active: "downloading", wait: "waiting", ok: "success", fail: "failed" };
  const COUNT_ID = { all: "total", active: "activeCount", wait: "wait", ok: "ok", fail: "fail" };
  const GLYPH = { ok: "✓", fail: "✗", active: "▸", wait: "○" };
  const COPY_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  const CHECK_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';
  const ROW_STEP = 400;
  let rowCap = ROW_STEP;
  let filter = location.hash === "#failed" ? "fail" : "all";
  let searchQuery = "";
  let S = null;
  let lastVisibleUrls = [];
  let copyVisibleTimer = null;
  let stopConfirmTimer = null;
  let stopConfirming = false;

  function resetStopConfirm() {
    clearTimeout(stopConfirmTimer);
    stopConfirmTimer = null;
    stopConfirming = false;
    stopBtn.textContent = M("stop");
    stopBtn.className = "dash-btn btn-danger-ghost";
  }

  for (const f of FILTERS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.dataset.f = f;
    const name = document.createElement("span");
    name.className = "filter-name";
    name.textContent = M(FILTER_KEY[f]);
    const num = document.createElement("span");
    num.className = "filter-num";
    num.id = COUNT_ID[f];
    num.textContent = "0";
    b.append(name, num);
    b.addEventListener("click", () => {
      filter = f;
      rowCap = ROW_STEP;
      render();
    });
    chipsEl.appendChild(b);
  }

  const send = (cmd) => new Promise((r) => chrome.runtime.sendMessage({ cmd }, r));

  function copyButtonLabel(count) {
    return filter === "fail" ? M("copyFailed", count) : M("copyVisible", count);
  }

  function render() {
    if (!S) return;
    const done = S.stats.ok + S.stats.fail;
    const pct = S.stats.total ? Math.round((done / S.stats.total) * 100) : 0;
    const failed = S.failed || 0;
    const finished = !S.running && !S.paused && S.stats.total > 0;

    barEl.style.width = `${pct}%`;
    beltEl.setAttribute("aria-valuenow", pct);
    barEl.className = finished ? (failed ? "fill done-warn" : "fill done-ok") : "fill";
    beltEl.hidden = !S.running;

    if (S.running && S.paused) {
      stageTitle.className = "stage-title is-paused";
      stageTitle.textContent = `${M("statusPaused")} · ${done} / ${S.stats.total}`;
    } else if (S.running) {
      stageTitle.className = "stage-title";
      stageTitle.textContent = `${M("downloading")} ${done} / ${S.stats.total}`;
    } else if (finished) {
      stageTitle.className = failed ? "stage-title" : "stage-title is-ok";
      stageTitle.textContent = failed
        ? (S.stats.ok > 0
            ? `${M("savedCount", S.stats.ok)} · ${M("failed")}: ${failed}`
            : `${M("failed")}: ${failed}`)
        : M("savedCount", S.stats.ok);
    } else {
      stageTitle.className = "stage-title";
      stageTitle.textContent = M("title");
    }

    document.body.classList.toggle("paused", !!S.paused);
    if (!S.running && stopConfirming) resetStopConfirm();

    stopBtn.disabled = !S.running;
    stopBtn.hidden = !S.running;
    pauseBtn.disabled = !S.running;
    pauseBtn.hidden = !S.running;
    pauseBtn.className = S.paused ? "dash-btn btn-primary" : "dash-btn btn-secondary";
    pauseBtn.textContent = S.paused ? M("resume") : M("pause");
    pauseBtn.title = S.paused ? M("paused") : "";
    retryBtn.hidden = S.running || !failed;
    retryBtn.textContent = `${M("retryFailed")} · ${failed}`;
    folderBtn.className = finished && !failed && S.stats.ok > 0
      ? "dash-btn btn-primary"
      : "dash-btn btn-secondary";

    const resumable = !S.running && (S.pendingResume || 0) > 0;
    $("#resumeBar").hidden = !resumable;
    if (resumable) $("#resumeText").textContent = M("resumeAsk", S.pendingResume);

    const showSaved = !!S.folder && !S.running && S.stats.ok > 0;
    savedEl.hidden = !showSaved;
    if (showSaved) savedEl.textContent = M("savedFolder", `\u200E${S.folder}\u200E`);

    const entries = Object.entries(S.entries || {});
    const counts = { all: entries.length, wait: 0, active: 0, ok: 0, fail: 0 };
    for (const [, e] of entries) counts[e.status]++;

    // Hide transient zero-count tabs (active / wait) once finished to cut visual noise.
    if (finished && (filter === "active" || filter === "wait") && counts[filter] === 0) {
      filter = "all";
    }
    for (const b of chipsEl.children) {
      const f = b.dataset.f;
      const hideTransient = finished && (f === "active" || f === "wait") && counts[f] === 0;
      b.hidden = hideTransient;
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

    copyVisibleBtn.hidden = list.length === 0;
    if (!copyVisibleTimer && list.length > 0) {
      copyVisibleBtn.textContent = copyButtonLabel(list.length);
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
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && stopConfirming) resetStopConfirm();
  });

  pauseBtn.addEventListener("click", () => {
    resetStopConfirm();
    send(S && S.paused ? "resume" : "pause").then(refresh);
  });
  stopBtn.addEventListener("click", () => {
    if (stopBtn.disabled) return;
    if (!stopConfirming) {
      stopConfirming = true;
      stopBtn.textContent = M("confirmStop");
      stopBtn.className = "dash-btn btn-danger-solid";
      stopConfirmTimer = setTimeout(resetStopConfirm, 2500);
      return;
    }
    resetStopConfirm();
    send("stop").then(refresh);
  });
  retryBtn.addEventListener("click", () => send("retry").then(refresh));
  folderBtn.addEventListener("click", () => send("openFolder"));
  searchEl.addEventListener("input", () => {
    searchQuery = searchEl.value;
    rowCap = ROW_STEP;
    render();
  });
  copyVisibleBtn.addEventListener("click", () => {
    const urls = lastVisibleUrls;
    if (!urls.length) return;
    navigator.clipboard.writeText(urls.join("\n")).then(() => {
      clearTimeout(copyVisibleTimer);
      copyVisibleBtn.textContent = M("copiedCount", urls.length);
      copyVisibleTimer = setTimeout(() => {
        copyVisibleTimer = null;
        copyVisibleBtn.textContent = copyButtonLabel(lastVisibleUrls.length);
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

  refresh();
})();
