(() => {
  const $ = (s) => document.querySelector(s);
  const M = (key, ...subs) =>
    chrome.i18n.getMessage(key, subs.map(String)) || key;

  const COPY_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  const CHECK_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';

  // -- i18n UI --
  document.documentElement.dir = M("@@bidi_dir");
  document.documentElement.lang = M("@@ui_locale").replace(/_/g, "-");

  document.title = M("extName");
  $("#cabinet").dataset.dropHint = M("dropHint");
  $("#emptyPrompt").textContent = M("emptyPrompt");
  $("#emptySub").textContent = M("emptySub");
  $("#importEmptyLabel").textContent = M("importFile");
  $("#importBtnLabel").textContent = M("importFile");
  $("#clearBtn").textContent = M("clearList");
  $("#presetGentle").textContent = M("presetGentle");
  $("#presetGentle").title = `${M("concurrency")} 3 · ${M("delay")} 500ms`;
  $("#presetStandard").textContent = M("presetStandard");
  $("#presetStandard").title = `${M("concurrency")} 10 · ${M("delay")} 0ms`;
  $("#presetFast").textContent = M("presetFast");
  $("#presetFast").title = `${M("concurrency")} 20 · ${M("delay")} 0ms`;
  $("#concLabel").textContent = M("concurrency");
  $("#delayLabel").textContent = M("delay");
  $("#folderLabel").textContent = M("subfolder");
  $("#folderDial").title = M("subfolderTip");
  $("#advancedLabel").textContent = M("customSpeed");
  $("#dashBtnLabel").textContent = M("all");
  $("#dashBtn").title = M("openDash");
  $("#dashBtn").setAttribute("aria-label", M("openDash"));
  $("#urls").setAttribute("aria-label", M("urlsAria"));
  $("#belt").setAttribute("aria-label", M("progressAria"));
  $("#popupPause").textContent = M("pause");
  $("#popupResume").textContent = M("resume");
  $("#popupResume").title = M("paused");
  $("#stopBtn").textContent = M("stop");
  $("#openFolderBtn").textContent = M("openFolder");
  $("#openFolderSubBtn").textContent = M("openFolder");
  $("#newBatchBtn").textContent = M("newBatch");
  $("#resumeBtn").textContent = M("resume");
  $("#resumeX").textContent = M("resumeDismiss");
  $("#startBtn").title = "Ctrl+Enter";

  const urlsEl = $("#urls");
  const canvasEmpty = $("#canvasEmpty");
  const canvasCorner = $("#canvasCorner");
  const preparePane = $("#preparePane");
  const monitorPane = $("#monitorPane");
  const startBtn = $("#startBtn");
  const stopBtn = $("#stopBtn");
  const retryBtn = $("#retryBtn");
  const openFolderBtn = $("#openFolderBtn");
  const openFolderSubBtn = $("#openFolderSubBtn");
  const newBatchBtn = $("#newBatchBtn");
  const doneSecondary = $("#doneSecondary");
  const popupPause = $("#popupPause");
  const popupResume = $("#popupResume");
  const runningActions = $("#runningActions");
  const doneActions = $("#doneActions");
  const dashBtn = $("#dashBtn");
  const stageTitle = $("#stageTitle");
  const stageSub = $("#stageSub");
  const stageNote = $("#stageNote");
  const failJumpBtn = $("#failJumpBtn");
  const failList = $("#failList");
  const failRows = $("#failRows");
  const failMoreBtn = $("#failMoreBtn");
  const resumeBar = $("#resumeBar");
  const resumeText = $("#resumeText");
  const resumeBtn = $("#resumeBtn");
  const resumeX = $("#resumeX");
  const importEmptyBtn = $("#importEmptyBtn");
  const importBtn = $("#importBtn");
  const clearBtn = $("#clearBtn");
  const fileInput = $("#fileInput");
  const preflightWarn = $("#preflightWarn");
  const settingsToggle = $("#settingsToggle");
  const settingsBadge = $("#settingsBadge");
  const settingsDrawer = $("#settingsDrawer");
  const presetBtns = [...document.querySelectorAll("[data-preset]")];
  const concurrencyEl = $("#concurrency");
  const delayEl = $("#delay");
  const folderEl = $("#folder");
  const beltEl = $("#belt");
  const barEl = $("#bar");

  let settingsLoaded = false;
  let settingsTouched = false;
  let pendingStart = false;
  let starting = false;
  let composingNew = false;
  let lastState = null;
  let stopConfirmTimer = null;
  let stopConfirming = false;

  function resetStopConfirm() {
    clearTimeout(stopConfirmTimer);
    stopConfirmTimer = null;
    stopConfirming = false;
    stopBtn.textContent = M("stop");
    stopBtn.className = "btn btn-danger-ghost btn-compact";
  }

  function readSettings() {
    const parsedConc = parseInt(concurrencyEl.value, 10);
    const parsedDelay = parseInt(delayEl.value, 10);
    return {
      concurrency: Math.max(1, Math.min(200, isNaN(parsedConc) ? 10 : parsedConc)),
      delay: Math.max(0, Math.min(10000, isNaN(parsedDelay) ? 0 : parsedDelay)),
      subfolder: folderEl.checked,
    };
  }

  function updateSettingsUI() {
    const s = readSettings();
    const isCustom = s.concurrency !== 10 || s.delay !== 0 || !s.subfolder;
    settingsBadge.hidden = !isCustom;
    const summary = `${M("concurrency")} ${s.concurrency} · ${M("delay")} ${s.delay}ms · ${s.subfolder ? M("subfolderOn") : M("subfolderOff")}`;
    settingsToggle.title = `${M("settingsTip")} (${summary})`;
    settingsToggle.setAttribute("aria-label", M("settingsTip"));
    const key = `${s.concurrency},${s.delay}`;
    for (const btn of presetBtns) {
      btn.setAttribute("aria-pressed", btn.dataset.preset === key ? "true" : "false");
    }
  }

  function saveSettings() {
    if (!settingsLoaded && !settingsTouched) return null;
    const settings = readSettings();
    chrome.storage.sync.set(settings);
    return settings;
  }

  chrome.storage.sync.get({ concurrency: 10, delay: 0, subfolder: true }, (s) => {
    if (!settingsTouched) {
      const parsedConc = parseInt(s.concurrency, 10);
      const parsedDelay = parseInt(s.delay, 10);
      concurrencyEl.value = Math.max(1, Math.min(200, isNaN(parsedConc) ? 10 : parsedConc));
      delayEl.value = Math.max(0, Math.min(10000, isNaN(parsedDelay) ? 0 : parsedDelay));
      folderEl.checked = !!s.subfolder;
    }
    settingsLoaded = true;
    updateSettingsUI();
    if (pendingStart) {
      pendingStart = false;
      start();
    }
  });

  function markSettingsTouched(save) {
    settingsTouched = true;
    updateSettingsUI();
    if (save) saveSettings();
  }

  concurrencyEl.addEventListener("input", () => markSettingsTouched(false));
  delayEl.addEventListener("input", () => markSettingsTouched(false));
  concurrencyEl.addEventListener("change", () => markSettingsTouched(true));
  delayEl.addEventListener("change", () => markSettingsTouched(true));
  folderEl.addEventListener("change", () => markSettingsTouched(true));
  updateSettingsUI();

  function setSettingsOpen(open) {
    settingsDrawer.hidden = !open;
    settingsToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  settingsToggle.addEventListener("click", () => {
    setSettingsOpen(settingsDrawer.hidden);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!settingsDrawer.hidden) {
        setSettingsOpen(false);
        settingsToggle.focus();
      } else if (stopConfirming) {
        resetStopConfirm();
      }
    }
  });

  for (const btn of presetBtns) {
    btn.addEventListener("click", () => {
      if (concurrencyEl.disabled) return;
      const [c, d] = btn.dataset.preset.split(",");
      concurrencyEl.value = c;
      delayEl.value = d;
      markSettingsTouched(true);
    });
  }

  let draftTimer = null;
  let draftCache = "";
  let currentRunning = null;
  let initialFocused = false;

  function flushDraft() {
    clearTimeout(draftTimer);
    draftTimer = null;
    return chrome.storage.local.set({ draft: urlsEl.value });
  }

  function saveDraftSoon() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(flushDraft, 250);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return;
    if (draftTimer !== null) flushDraft();
    saveSettings();
  });

  function maybeRestoreDraft() {
    if (currentRunning === false && draftCache && !urlsEl.value && !urlsEl.disabled) {
      urlsEl.value = draftCache;
      updateStartLabel();
    }
  }

  async function loadDraft() {
    const { draft = "" } = await chrome.storage.local.get("draft").catch(() => ({}));
    if (urlsEl.value || starting) return;
    draftCache = draft;
    maybeRestoreDraft();
  }

  loadDraft();

  function validUrl(line) {
    const value = line.replace(/^\uFEFF/, "").trim();
    if (!/^https?:\/\//i.test(value)) return null;
    try {
      const u = new URL(value);
      return (u.protocol === "http:" || u.protocol === "https:") && u.hostname ? value : null;
    } catch {
      return null;
    }
  }

  function csvCells(line) {
    const cells = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"') {
          if (line[i + 1] === '"') {
            cur += '"';
            i++;
          } else quoted = false;
        } else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === "," || c === ";" || c === "\t") {
        cells.push(cur);
        cur = "";
      } else cur += c;
    }
    cells.push(cur);
    return cells;
  }

  function urlsFromCsv(text) {
    const urls = [];
    for (const line of text.split(/\r?\n/)) {
      for (const cell of csvCells(line)) {
        const url = validUrl(cell);
        if (url) urls.push(url);
      }
    }
    return urls;
  }

  function parseInput() {
    const lines = urlsEl.value
      .split("\n")
      .map((l) => l.replace(/^\uFEFF/, "").trim())
      .filter(Boolean);
    const valid = lines.map(validUrl).filter(Boolean);
    const seen = new Set();
    const urls = [];
    for (const u of valid) if (!seen.has(u)) { seen.add(u); urls.push(u); }
    return { urls, invalid: lines.length - valid.length, dups: valid.length - urls.length };
  }

  function updateStartLabel() {
    const hasRaw = urlsEl.value.trim().length > 0;
    const { urls, invalid, dups } = parseInput();
    const n = urls.length;

    canvasEmpty.hidden = hasRaw;
    canvasCorner.hidden = !hasRaw;

    startBtn.textContent = n ? `${M("start")} · ${n}` : M("startEmpty");
    startBtn.disabled = starting || !!currentRunning || n === 0;

    const warnParts = [];
    if (invalid) warnParts.push(M("ignoredInvalid", invalid));
    if (dups) warnParts.push(M("ignoredDuplicate", dups));
    const warnText = warnParts.join(" · ");
    preflightWarn.hidden = !warnText;
    preflightWarn.textContent = warnText;
  }

  updateStartLabel();
  urlsEl.addEventListener("input", () => {
    draftCache = urlsEl.value;
    updateStartLabel();
    saveDraftSoon();
  });

  clearBtn.addEventListener("click", () => {
    if (urlsEl.disabled) return;
    clearTimeout(draftTimer);
    draftTimer = null;
    urlsEl.value = "";
    draftCache = "";
    chrome.storage.local.remove("draft");
    updateStartLabel();
    urlsEl.focus();
  });

  const triggerFilePick = () => {
    if (!urlsEl.disabled) fileInput.click();
  };
  importEmptyBtn.addEventListener("click", triggerFilePick);
  importBtn.addEventListener("click", triggerFilePick);

  function renderFailRows(items, totalFailed) {
    failRows.innerHTML = "";
    const list = Array.isArray(items) ? items.slice(0, 3) : [];
    for (const item of list) {
      const row = document.createElement("div");
      row.className = item.web ? "fail-row is-web" : "fail-row";

      const glyph = document.createElement("span");
      glyph.className = "fail-glyph";
      glyph.textContent = "✗";

      const meta = document.createElement("div");
      meta.className = "fail-meta";

      const name = document.createElement("span");
      name.className = "fail-name";
      name.textContent = item.label || item.url;
      name.title = item.url || "";
      meta.appendChild(name);

      if (item.reason) {
        const reason = document.createElement("span");
        reason.className = "fail-reason";
        reason.textContent = item.reason;
        reason.title = item.reason;
        meta.appendChild(reason);
      }

      const cp = document.createElement("button");
      cp.type = "button";
      cp.className = "fail-copy";
      cp.innerHTML = COPY_SVG;
      cp.title = M("copyTip");
      cp.setAttribute("aria-label", M("copyTip"));
      cp.addEventListener("click", () => {
        if (!item.url) return;
        navigator.clipboard.writeText(item.url).then(() => {
          row.classList.add("copied");
          cp.innerHTML = CHECK_SVG;
          setTimeout(() => {
            row.classList.remove("copied");
            cp.innerHTML = COPY_SVG;
          }, 900);
        }).catch(() => {});
      });

      row.append(glyph, meta, cp);
      failRows.appendChild(row);
    }

    const showMore = totalFailed > list.length;
    failMoreBtn.hidden = !showMore;
    if (showMore) {
      failMoreBtn.textContent = `${M("viewAllFailed", totalFailed)} ↗`;
    }
    failList.hidden = totalFailed === 0;
  }

  function renderState(st) {
    lastState = st;
    if (st.running) composingNew = false;

    const done = st.stats.ok + st.stats.fail;
    const pct = st.stats.total ? Math.round((done / st.stats.total) * 100) : 0;
    const failed = st.failed || 0;
    const finished = !st.running && !st.paused && st.stats.total > 0;

    barEl.style.width = `${pct}%`;
    beltEl.setAttribute("aria-valuenow", pct);
    barEl.className = finished ? (failed ? "fill done-warn" : "fill done-ok") : "fill";

    currentRunning = st.running;
    urlsEl.disabled = starting || st.running;
    concurrencyEl.disabled = st.running;
    delayEl.disabled = st.running;
    folderEl.disabled = st.running;
    maybeRestoreDraft();
    updateStartLabel();

    const hasBatch = st.running || st.paused || st.stats.total > 0;
    const showMonitor = hasBatch && !composingNew;
    preparePane.hidden = showMonitor;
    monitorPane.hidden = !showMonitor;

    if (!showMonitor && !initialFocused) {
      initialFocused = true;
      urlsEl.focus();
    }

    const resumable = !st.running && (st.pendingResume || 0) > 0;
    resumeBar.hidden = !resumable;
    if (resumable) resumeText.textContent = M("resumeAsk", st.pendingResume);

    document.body.classList.toggle("paused", !!st.paused);
    if (!st.running && stopConfirming) resetStopConfirm();

    stopBtn.disabled = !st.running;
    stopBtn.hidden = !st.running;
    dashBtn.hidden = !hasBatch;

    if (st.running) {
      stageTitle.className = st.paused ? "stage-title is-paused" : "stage-title";
      stageTitle.textContent = st.paused
        ? `${M("statusPaused")} · ${done} / ${st.stats.total}`
        : `${M("downloading")} ${done} / ${st.stats.total}`;
      beltEl.hidden = false;

      if (failed > 0) {
        stageSub.hidden = false;
        stageNote.hidden = true;
        failJumpBtn.hidden = false;
        failJumpBtn.textContent = `${M("failed")}: ${failed} · ${M("viewDetails")} ↗`;
      } else {
        stageSub.hidden = false;
        stageNote.hidden = false;
        stageNote.className = "stage-note";
        stageNote.textContent = M("bgContinue");
        failJumpBtn.hidden = true;
      }

      failList.hidden = true;
      runningActions.hidden = false;
      doneActions.hidden = true;
      popupPause.hidden = !!st.paused;
      popupResume.hidden = !st.paused;
    } else if (finished) {
      beltEl.hidden = true;
      runningActions.hidden = true;
      doneActions.hidden = false;
      failJumpBtn.hidden = true;

      if (failed > 0) {
        stageTitle.className = "stage-title";
        stageTitle.textContent = st.stats.ok > 0
          ? `${M("savedCount", st.stats.ok)} · ${M("failed")}: ${failed}`
          : `${M("failed")}: ${failed}`;
        const showPath = !!st.folder && st.stats.ok > 0;
        stageSub.hidden = !showPath;
        stageNote.hidden = !showPath;
        if (showPath) {
          stageNote.className = "stage-note is-path";
          stageNote.textContent = st.folder;
        }
        renderFailRows(st.failedItems, failed);

        retryBtn.hidden = false;
        retryBtn.textContent = `${M("retryFailed")} · ${failed}`;
        openFolderBtn.hidden = true;
        openFolderSubBtn.hidden = st.stats.ok === 0;
        newBatchBtn.hidden = false;
        doneSecondary.hidden = false;
      } else {
        stageTitle.className = "stage-title is-ok";
        stageTitle.textContent = M("savedCount", st.stats.ok);
        const showPath = !!st.folder && st.stats.ok > 0;
        stageSub.hidden = !showPath;
        stageNote.hidden = !showPath;
        if (showPath) {
          stageNote.className = "stage-note is-path";
          stageNote.textContent = st.folder;
        }
        failList.hidden = true;

        retryBtn.hidden = true;
        openFolderBtn.hidden = false;
        openFolderSubBtn.hidden = true;
        newBatchBtn.hidden = false;
        doneSecondary.hidden = false;
      }
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.evt === "sync") renderState(msg.state);
  });

  chrome.runtime.sendMessage({ cmd: "getState" }, (resp) => {
    if (chrome.runtime.lastError) return;
    if (resp && resp.state) renderState(resp.state);
  });

  async function start() {
    if (starting || currentRunning) return;
    if (!settingsLoaded && !settingsTouched) {
      pendingStart = true;
      return;
    }
    settingsTouched = true;
    const { urls, invalid, dups } = parseInput();
    if (!urls.length) return;
    const draft = urlsEl.value;
    starting = true;
    urlsEl.disabled = true;
    newBatchBtn.disabled = true;
    setSettingsOpen(false);
    updateStartLabel();
    const settings = readSettings();
    concurrencyEl.value = settings.concurrency;
    delayEl.value = settings.delay;
    chrome.storage.sync.set(settings);
    updateSettingsUI();
    const wasComposingNew = composingNew;
    let accepted = false;
    try {
      if (draftTimer !== null) await flushDraft().catch(console.error);
      composingNew = false;
      const response = await chrome.runtime.sendMessage({
        cmd: "start",
        urls,
        draft,
        ...settings,
        invalid,
        dups,
      });
      accepted = response?.ok === true;
      if (accepted) {
        urlsEl.value = "";
        draftCache = "";
      }
    } catch (error) {
      console.error(error);
    } finally {
      starting = false;
      newBatchBtn.disabled = false;
      if (!accepted && !currentRunning) composingNew = wasComposingNew;
      urlsEl.disabled = !!currentRunning;
      updateStartLabel();
    }
  }

  startBtn.addEventListener("click", start);
  retryBtn.addEventListener("click", () => {
    retryBtn.hidden = true;
    composingNew = false;
    chrome.runtime.sendMessage({ cmd: "retry" });
  });

  function showPrepare() {
    composingNew = true;
    if (lastState) renderState(lastState);
    else {
      preparePane.hidden = false;
      monitorPane.hidden = true;
    }
    urlsEl.focus();
  }

  newBatchBtn.addEventListener("click", () => {
    showPrepare();
    loadDraft();
  });

  const openFolder = () => chrome.runtime.sendMessage({ cmd: "openFolder" });
  openFolderBtn.addEventListener("click", openFolder);
  openFolderSubBtn.addEventListener("click", openFolder);

  const openFailedDash = () =>
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html#failed") });
  failJumpBtn.addEventListener("click", openFailedDash);
  failMoreBtn.addEventListener("click", openFailedDash);
  dashBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  });

  popupPause.addEventListener("click", () => {
    resetStopConfirm();
    chrome.runtime.sendMessage({ cmd: "pause" });
  });
  popupResume.addEventListener("click", () => {
    resetStopConfirm();
    chrome.runtime.sendMessage({ cmd: "resume" });
  });
  resumeBtn.addEventListener("click", () => {
    composingNew = false;
    chrome.runtime.sendMessage({ cmd: "resumeBatch" });
  });
  resumeX.addEventListener("click", () => {
    chrome.runtime.sendMessage({ cmd: "dismissResume" });
  });

  // Inline two-step stop confirmation (zero extra modals).
  stopBtn.addEventListener("click", () => {
    if (stopBtn.disabled) return;
    if (!stopConfirming) {
      stopConfirming = true;
      stopBtn.textContent = M("confirmStop");
      stopBtn.className = "btn btn-danger-solid btn-compact";
      stopConfirmTimer = setTimeout(resetStopConfirm, 2500);
      return;
    }
    resetStopConfirm();
    stopBtn.disabled = true;
    chrome.runtime.sendMessage({ cmd: "stop" });
  });

  // Zero-friction paste on the Done screen jumps straight into Prepare.
  document.addEventListener("paste", (e) => {
    if (!preparePane.hidden || currentRunning || urlsEl.disabled) return;
    const text = (e.clipboardData?.getData("text") || "").trim();
    if (!text) return;
    e.preventDefault();
    const cur = urlsEl.value.trim();
    urlsEl.value = (cur ? cur + "\n" : "") + text + "\n";
    draftCache = urlsEl.value;
    showPrepare();
    saveDraftSoon();
  });

  const MAX_DROP_BYTES = 5 * 1024 * 1024;
  async function ingestFiles(fileList) {
    if (urlsEl.disabled) return;
    const files = [...(fileList || [])].filter(
      (f) =>
        f.size <= MAX_DROP_BYTES &&
        (f.type.startsWith("text/") || /\.(txt|csv)$/i.test(f.name))
    );
    if (!files.length) return;
    const blocks = await Promise.all(
      files.map(async (f) => {
        const text = (await f.text().catch(() => "")).replace(/^\uFEFF/, "");
        if (f.type === "text/csv" || /\.csv$/i.test(f.name)) {
          const urls = urlsFromCsv(text);
          if (urls.length) return urls.join("\n");
        }
        return text.trim();
      })
    );
    const block = blocks.filter(Boolean).join("\n");
    if (!block || urlsEl.disabled) return;
    if (preparePane.hidden && !urlsEl.value) await loadDraft();
    if (urlsEl.disabled) return;
    const cur = urlsEl.value.trim();
    urlsEl.value = (cur ? cur + "\n" : "") + block + "\n";
    draftCache = urlsEl.value;
    if (preparePane.hidden) showPrepare();
    else updateStartLabel();
    saveDraftSoon();
  }

  fileInput.addEventListener("change", async () => {
    await ingestFiles(fileInput.files);
    fileInput.value = "";
  });

  document.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (!urlsEl.disabled) document.body.classList.add("dragging");
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) document.body.classList.remove("dragging");
  });
  document.addEventListener("drop", async (e) => {
    e.preventDefault();
    document.body.classList.remove("dragging");
    await ingestFiles(e.dataTransfer?.files);
  });

  urlsEl.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !startBtn.disabled) {
      e.preventDefault();
      start();
    }
  });
})();
