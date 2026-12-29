(() => {
  const {
    $, M, COPY_SVG, CHECK_SVG,
    initLocale, send, filenameFromUrl, decodeStatus,
    bindStopConfirm, renderProgress, renderResumeBar, stageHeadline,
  } = window.NBD;

  initLocale();
  $("#resumeBtn").textContent = M("resume");
  $("#resumeX").textContent = M("resumeDismiss");
  $("#stopBtn").textContent = M("stop");
  $("#dashFolderBtn").textContent = M("openFolder");
  $("#dashSearch").placeholder = M("searchPlaceholder");
  $("#dashSearch").setAttribute("aria-label", M("searchPlaceholder"));
  $("#belt").setAttribute("aria-label", M("progressAria"));

  const stageTitle = $("#stageTitle");
  const failureCount = $("#failureCount");
  const progressEl = $(".dash-progress");
  const percentEl = $("#percent");
  const pausedNote = $("#pausedNote");
  const reasonDetail = $("#reasonDetail");
  $("#closeDetail").textContent = M("close");
  pausedNote.textContent = M("paused");
  failureCount.title = M("viewDetails");
  const beltEl = $("#belt");
  const barEl = $("#bar");
  const stopBtn = $("#stopBtn");
  const pauseBtn = $("#pauseBtn");
  const retryBtn = $("#dashRetry");
  const folderBtn = $("#dashFolderBtn");
  const rowsEl = $("#rows");
  const emptyEl = $("#empty");
  const chipsEl = $("#chips");
  const searchEl = $("#dashSearch");
  const copyVisibleBtn = $("#copyVisibleBtn");
  const savedEl = $("#savedPath");
  const resumeBar = $("#resumeBar");
  const resumeText = $("#resumeText");

  const FILTERS = ["all", "active", "wait", "ok", "fail"];
  const FILTER_CODE = { all: -1, wait: 0, active: 1, ok: 2, fail: 3 };
  const FILTER_KEY = { all: "all", active: "downloading", wait: "waiting", ok: "success", fail: "failed" };
  const COUNT_ID = { all: "total", active: "activeCount", wait: "wait", ok: "ok", fail: "fail" };
  const STATUS = [
    ["wait", '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
    ["active", '<path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/>'],
    ["ok", '<path d="m5 12 4 4L19 6"/>'],
    ["fail", '<path d="m6 6 12 12M6 18 18 6"/>'],
  ].map(([key, path]) => ({
    cls: `g ${key}`,
    label: M(FILTER_KEY[key]),
    svg: `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`,
  }));
  const ROW_H = 37;
  const OVERSCAN = 4;

  let filter = location.hash === "#failed" ? "fail" : "all";
  let searchQuery = "";
  let copyVisibleTimer = null;
  let copiedIdx = -1;
  let copiedTimer = null;
  let model = null; // { batchId, seq, state, urls, labels, reasons, web, status, counts }
  let visibleIdx = new Int32Array(0);
  let visibleLen = 0;
  let dirtyWhileHidden = false;
  let snapshotSeq = 0;
  let snapshotTimer = null;

  const stopCtrl = bindStopConfirm(stopBtn, {
    idleClass: "dash-btn btn-danger-ghost",
    armedClass: "dash-btn btn-danger-solid",
    onConfirm: () => send("stop").then(fetchSnapshot),
  });

  // Virtual scroll spacer + recycled DOM row pool
  const spacerEl = document.createElement("div");
  spacerEl.className = "v-spacer";
  rowsEl.appendChild(spacerEl);

  const pool = [];
  let mountedCount = 0;

  function makePoolNode() {
    const row = document.createElement("div");
    row.className = "row";
    const g = document.createElement("span");
    g.setAttribute("role", "img");
    const lb = document.createElement("span");
    lb.className = "lb";
    const rs = document.createElement("button");
    rs.type = "button";
    rs.setAttribute("aria-haspopup", "dialog");
    rs.setAttribute("aria-controls", "reasonDetail");
    rs.className = "rs";
    const cp = document.createElement("button");
    cp.type = "button";
    cp.className = "cp";
    cp.innerHTML = COPY_SVG;
    cp.title = M("copyTip");
    cp.setAttribute("aria-label", M("copyTip"));
    row.append(g, lb, rs, cp);
    return { row, g, lb, rs, cp, copied: false };
  }

  // Single delegated click listener for all virtualized rows.
  rowsEl.addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button || !model) return;
    const idx = Number(button.closest(".row").dataset.idx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= model.urls.length) return;
    if (button.classList.contains("rs")) {
      $("#detailFile").textContent = itemLabel(idx);
      $("#detailReason").textContent = model.reasons.get(idx);
      reasonDetail.showModal();
      return;
    }
    const url = model.urls[idx];
    if (!url) return;
    navigator.clipboard.writeText(url).then(() => {
      clearTimeout(copiedTimer);
      copiedIdx = idx;
      paintWindow();
      copiedTimer = setTimeout(() => {
        copiedTimer = null;
        copiedIdx = -1;
        if (model) paintWindow();
      }, 900);
    }).catch(() => {});
  });

  reasonDetail.addEventListener("click", (e) => {
    if (e.target !== reasonDetail) return;
    const { left, top, right, bottom } = reasonDetail.getBoundingClientRect();
    if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) {
      reasonDetail.close();
    }
  });

  rowsEl.addEventListener("scroll", () => {
    if (model) paintWindow();
  }, { passive: true });

  window.addEventListener("resize", () => {
    if (model) paintWindow();
  }, { passive: true });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      if (model) paintWindow();
    }).observe(rowsEl);
  }

  function selectFilter(f) {
    filter = f;
    rowsEl.scrollTop = 0;
    rebuildFilter();
    renderMetaAndRows();
  }

  failureCount.addEventListener("click", () => selectFilter("fail"));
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
    b.addEventListener("click", () => selectFilter(f));
    chipsEl.appendChild(b);
  }

  function itemLabel(idx) {
    return model.labels.get(idx) || filenameFromUrl(model.urls[idx]) || model.urls[idx];
  }

  function copyButtonLabel(count) {
    return filter === "fail" ? M("copyFailed", count) : M("copyVisible", count);
  }

  function rebuildFilter() {
    if (!model) {
      visibleLen = 0;
      return;
    }
    const n = model.urls.length;
    if (visibleIdx.length < n) visibleIdx = new Int32Array(n);
    const wantCode = FILTER_CODE[filter];
    const q = searchQuery.trim().toLowerCase();
    let len = 0;
    for (let i = 0; i < n; i++) {
      if (wantCode !== -1 && model.status[i] !== wantCode) continue;
      if (q) {
        const label = itemLabel(i).toLowerCase();
        const reason = (model.reasons.get(i) || "").toLowerCase();
        if (!label.includes(q) && !model.urls[i].toLowerCase().includes(q) && !reason.includes(q)) {
          continue;
        }
      }
      visibleIdx[len++] = i;
    }
    visibleLen = len;
  }

  function paintWindow() {
    spacerEl.style.height = `${visibleLen * ROW_H}px`;
    if (visibleLen === 0) {
      while (mountedCount > 0) pool[--mountedCount].row.remove();
      return;
    }
    const viewH = rowsEl.clientHeight || 520;
    const start = Math.max(0, Math.floor(rowsEl.scrollTop / ROW_H) - OVERSCAN);
    const count = Math.min(visibleLen - start, Math.ceil(viewH / ROW_H) + OVERSCAN * 2);

    while (pool.length < count) pool.push(makePoolNode());
    while (mountedCount < count) spacerEl.appendChild(pool[mountedCount++].row);
    while (mountedCount > count) pool[--mountedCount].row.remove();

    for (let k = 0; k < count; k++) {
      const pos = start + k;
      const idx = visibleIdx[pos];
      const node = pool[k];
      const st = model.status[idx];
      const url = model.urls[idx];
      const label = itemLabel(idx);
      const reason = model.reasons.get(idx);

      node.row.style.transform = `translateY(${pos * ROW_H}px)`;
      const isCopied = idx === copiedIdx;
      if (node.copied !== isCopied) {
        node.copied = isCopied;
        node.row.classList.toggle("copied", isCopied);
        node.cp.innerHTML = isCopied ? CHECK_SVG : COPY_SVG;
      }
      const status = STATUS[st];
      if (node.g.className !== status.cls) {
        node.g.className = status.cls;
        node.g.innerHTML = status.svg;
        node.g.title = status.label;
        node.g.setAttribute("aria-label", status.label);
      }
      node.lb.textContent = label;
      node.lb.title = url;
      if (reason) {
        node.rs.hidden = false;
        node.rs.className = model.web.has(idx) ? "rs note" : "rs";
        node.rs.textContent = reason;
        node.rs.title = reason;
      } else {
        node.rs.hidden = true;
      }
      node.row.dataset.idx = String(idx);
    }
  }

  function renderMetaAndRows() {
    if (!model) return;
    const S = model.state;
    const progress = renderProgress(barEl, beltEl, S);
    const { failed, finished } = progress;
    progressEl.hidden = !S.running;
    beltEl.hidden = !S.running;
    percentEl.textContent = `${progress.pct}%`;
    pausedNote.hidden = !S.paused;

    const head = stageHeadline(S, progress, "title");
    stageTitle.className = head.cls;
    stageTitle.textContent = head.text || M("savedCount", 0);
    failureCount.hidden = !head.failure;
    failureCount.textContent = head.failure || "";
    failureCount.setAttribute("aria-pressed", filter === "fail" ? "true" : "false");

    if (!S.running && stopCtrl.isArmed()) stopCtrl.reset();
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

    const resumable = renderResumeBar(resumeBar, resumeText, S);
    const showSaved = !!S.folder && !S.running && S.stats.ok > 0;
    savedEl.hidden = !showSaved;
    if (showSaved) savedEl.textContent = M("savedFolder", `\u200E${S.folder}\u200E`);

    const countByFilter = {
      all: model.urls.length,
      wait: model.counts[0],
      active: model.counts[1],
      ok: model.counts[2],
      fail: model.counts[3],
    };
    if (finished && (filter === "active" || filter === "wait") && countByFilter[filter] === 0) {
      filter = "all";
      rebuildFilter();
    }
    for (const b of chipsEl.children) {
      const f = b.dataset.f;
      b.classList.toggle("is-zero", countByFilter[f] === 0);
      b.hidden = finished && (f === "active" || f === "wait") && countByFilter[f] === 0;
      b.setAttribute("aria-pressed", f === filter ? "true" : "false");
      b.querySelector(".filter-num").textContent = String(countByFilter[f]);
    }

    copyVisibleBtn.hidden = visibleLen === 0;
    if (!copyVisibleTimer && visibleLen > 0) {
      copyVisibleBtn.textContent = copyButtonLabel(visibleLen);
    }

    const noBatch = S.stats.total === 0 && !resumable;
    if (noBatch) {
      emptyEl.hidden = false;
      emptyEl.textContent = M("dashEmpty");
    } else if (visibleLen === 0) {
      emptyEl.hidden = false;
      emptyEl.textContent = M("noMatches");
    } else {
      emptyEl.hidden = true;
    }

    paintWindow();
  }

  function applySnapshot(snap) {
    const urls = snap.urls || [];
    const status = decodeStatus(snap.statusB64, urls.length);
    const labels = new Map();
    for (const [k, v] of Object.entries(snap.labels || {})) labels.set(Number(k), v);
    const reasons = new Map();
    for (const [k, v] of Object.entries(snap.reasons || {})) reasons.set(Number(k), v);
    const counts = Array.isArray(snap.counts) ? snap.counts.slice() : [0, 0, 0, 0];
    if (!Array.isArray(snap.counts)) {
      for (let i = 0; i < status.length; i++) counts[status[i]]++;
    }
    const nextBatchId = snap.batchId || 0;
    if (!model || model.batchId !== nextBatchId) {
      if (reasonDetail.open) reasonDetail.close();
      clearTimeout(copiedTimer);
      copiedTimer = null;
      copiedIdx = -1;
    }
    model = {
      batchId: nextBatchId,
      seq: snap.seq || 0,
      state: snap.state,
      urls,
      status,
      labels,
      reasons,
      web: new Set((snap.web || []).map(Number)),
      counts,
    };
    rebuildFilter();
    renderMetaAndRows();
  }

  function applyDelta(msg) {
    model.seq = msg.seq;
    model.state = msg.state;
    const changes = msg.changes || [];
    let filterDirty = filter !== "all" || searchQuery.trim().length > 0;
    for (const [idx, nextStatus, label, reason, isWeb] of changes) {
      if (idx < 0 || idx >= model.urls.length) continue;
      const prevStatus = model.status[idx];
      if (prevStatus !== nextStatus) {
        model.counts[prevStatus]--;
        model.counts[nextStatus]++;
        model.status[idx] = nextStatus;
      }
      if (label) model.labels.set(idx, label);
      if (reason) model.reasons.set(idx, reason);
      if (isWeb) model.web.add(idx);
    }
    if (filterDirty && changes.length > 0) rebuildFilter();
    renderMetaAndRows();
  }

  async function fetchSnapshot() {
    const req = ++snapshotSeq;
    const resp = await send("getSnapshot");
    if (req !== snapshotSeq || !resp || !resp.snapshot) return;
    applySnapshot(resp.snapshot);
  }

  function scheduleSnapshot() {
    if (document.hidden || snapshotTimer) return;
    snapshotTimer = setTimeout(() => {
      snapshotTimer = null;
      if (document.hidden) return;
      dirtyWhileHidden = false;
      fetchSnapshot();
    }, 300);
  }

  chrome.runtime.onMessage.addListener((m) => {
    if (!m || m.evt !== "sync") return;
    if (document.hidden) {
      dirtyWhileHidden = true;
      return;
    }
    if (model && m.batchId === model.batchId && m.seq === model.seq + 1 && Array.isArray(m.changes)) {
      applyDelta(m);
      return;
    }
    if (m.state && !m.state.running) {
      clearTimeout(snapshotTimer);
      snapshotTimer = null;
      dirtyWhileHidden = false;
      fetchSnapshot();
      return;
    }
    scheduleSnapshot();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && dirtyWhileHidden) {
      dirtyWhileHidden = false;
      fetchSnapshot();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && stopCtrl.isArmed()) stopCtrl.reset();
  });

  pauseBtn.addEventListener("click", () => {
    stopCtrl.reset();
    send(model && model.state.paused ? "resume" : "pause").then(fetchSnapshot);
  });
  retryBtn.addEventListener("click", () => send("retry").then(fetchSnapshot));
  folderBtn.addEventListener("click", () => send("openFolder"));
  searchEl.addEventListener("input", () => {
    searchQuery = searchEl.value;
    rowsEl.scrollTop = 0;
    rebuildFilter();
    renderMetaAndRows();
  });
  copyVisibleBtn.addEventListener("click", () => {
    if (!model || !visibleLen) return;
    const urls = new Array(visibleLen);
    for (let i = 0; i < visibleLen; i++) urls[i] = model.urls[visibleIdx[i]];
    navigator.clipboard.writeText(urls.join("\n")).then(() => {
      clearTimeout(copyVisibleTimer);
      copyVisibleBtn.textContent = M("copiedCount", urls.length);
      copyVisibleTimer = setTimeout(() => {
        copyVisibleTimer = null;
        copyVisibleBtn.textContent = copyButtonLabel(visibleLen);
      }, 1200);
    }).catch(() => {});
  });
  $("#resumeBtn").addEventListener("click", () => send("resumeBatch").then(fetchSnapshot));
  $("#resumeX").addEventListener("click", () => send("dismissResume").then(fetchSnapshot));

  fetchSnapshot();
})();
