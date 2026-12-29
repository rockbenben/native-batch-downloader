(() => {
  const {
    $, M, COPY_SVG, setAction, canonicalUrl,
    initLocale, send, sanitizeFolderPath, bindStopConfirm, copyWithFeedback, renderProgress, renderResumeBar, stageHeadline,
  } = window.NBD;

  const DEFAULT_CONCURRENCY = 6;
  const DEFAULT_DELAY = 0;

  initLocale();
  $("#cabinet").dataset.dropHint = M("dropHint");
  const textMap = {
    emptyPrompt: "emptyPrompt",
    emptySub: "emptySub",
    importEmptyLabel: "importFile",
    importBtnLabel: "importFile",
    clearBtn: "clearList",
    settingsLabel: "settingsTip",
    presetGentle: "presetGentle",
    presetStandard: "presetStandard",
    presetFast: "presetFast",
    concLabel: "concurrency",
    delayLabel: "delay",
    folderLabel: "subfolder",
    folderSub: "folderHint",
    folderError: "folderInvalid",
    advancedLabel: "customSpeed",
    prepareTitle: "title",
    prepareDashLabel: "openDash",
    dashBtnLabel: "openDash",
    resumeBtn: "resume",
    resumeX: "resumeDismiss",
  };
  for (const [id, key] of Object.entries(textMap)) $(`#${id}`).textContent = M(key);
  setAction($("#popupPause"), "pause", M("pause"));
  setAction($("#popupResume"), "resume", M("resume"));
  setAction($("#stopBtn"), "stop", M("stop"));
  setAction($("#openFolderBtn"), "folder", M("openFolder"));
  setAction($("#openFolderSubBtn"), "folder", M("openFolder"));
  setAction($("#newBatchBtn"), "add", M("newBatch"));
  $("#presetGentle").title = `${M("concurrency")} 3 · ${M("delay")} 500ms`;
  $("#presetStandard").title = `${M("concurrency")} ${DEFAULT_CONCURRENCY} · ${M("delay")} ${DEFAULT_DELAY}ms`;
  $("#presetFast").title = `${M("concurrency")} 20 · ${M("delay")} 0ms`;
  $("#folderDial").title = M("subfolderTip");
  $("#folderName").setAttribute("aria-label", M("subfolder"));
  $("#urls").setAttribute("aria-label", M("urlsAria"));
  $("#belt").setAttribute("aria-label", M("progressAria"));
  $("#popupResume").title = M("paused");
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
  const fileInput = $("#fileInput");
  const preflightWarn = $("#preflightWarn");
  const settingsToggle = $("#settingsToggle");
  const settingsDrawer = $("#settingsDrawer");
  const presetBtns = [...document.querySelectorAll("[data-preset]")];
  const concurrencyEl = $("#concurrency");
  const delayEl = $("#delay");
  const folderEl = $("#folder");
  const folderInputWrap = $("#folderInputWrap");
  const folderNameEl = $("#folderName");
  const folderErrorEl = $("#folderError");
  const beltEl = $("#belt");
  const barEl = $("#bar");

  let settingsLoaded = false;
  const editedSettings = new Set();
  let lastValidFolderName = "";
  let folderTouched = false;
  let pendingStart = false;
  let starting = false;
  let composingNew = false;
  let currentRunning = null;
  let initialFocused = false;
  let lastState = null;

  const stopCtrl = bindStopConfirm(stopBtn, {
    idleClass: "btn btn-danger-ghost btn-compact",
    armedClass: "btn btn-danger-solid btn-compact",
    onConfirm: () => {
      stopBtn.disabled = true;
      send("stop", { batchId: lastState?.batchId });
    },
  });

  function syncFolderValidation(forceShow = false) {
    const enabled = folderEl.checked;
    folderInputWrap.hidden = !enabled;
    const parsed = sanitizeFolderPath(folderNameEl.value);
    const bad = enabled && !parsed.ok && (forceShow || folderTouched);
    folderNameEl.classList.toggle("is-invalid", bad);
    folderNameEl.setAttribute("aria-invalid", bad ? "true" : "false");
    folderNameEl.setAttribute("aria-describedby", bad ? "folderSub folderError" : "folderSub");
    folderErrorEl.hidden = !bad;
    return parsed;
  }

  function readSettings() {
    const parsedConc = parseInt(concurrencyEl.value, 10);
    const parsedDelay = parseInt(delayEl.value, 10);
    const parsedFolder = sanitizeFolderPath(folderNameEl.value);
    return {
      concurrency: Math.max(1, Math.min(200, isNaN(parsedConc) ? DEFAULT_CONCURRENCY : parsedConc)),
      delay: Math.max(0, Math.min(10000, isNaN(parsedDelay) ? DEFAULT_DELAY : parsedDelay)),
      subfolder: folderEl.checked,
      folderName: parsedFolder.ok ? parsedFolder.value : lastValidFolderName,
    };
  }

  function updateSettingsUI() {
    syncFolderValidation(false);
    const s = readSettings();
    const folderSummary = s.subfolder ? (s.folderName || folderNameEl.placeholder) : M("subfolderOff");
    const summary = `${M("concurrency")} ${s.concurrency} · ${M("delay")} ${s.delay}ms · ${folderSummary}`;
    settingsToggle.title = `${M("settingsTip")} (${summary})`;
    const key = `${s.concurrency},${s.delay}`;
    const preset = presetBtns.find(btn => btn.dataset.preset === key);
    const speed = preset ? preset.textContent : `${s.concurrency}× · ${s.delay}ms`;
    $("#settingsSummary").textContent = `${speed} · ${folderSummary}`;
    for (const btn of presetBtns) {
      btn.setAttribute("aria-pressed", String(btn === preset));
    }
  }

  function saveSettings() {
    const settings = readSettings();
    // During sync, defaults in untouched controls do not represent saved preferences.
    if (!settingsLoaded) {
      for (const key of Object.keys(settings)) {
        if (!editedSettings.has(key)) delete settings[key];
      }
    }
    if (!sanitizeFolderPath(folderNameEl.value).ok) delete settings.folderName;
    if (!Object.keys(settings).length) return;
    chrome.storage.sync.set(settings);
  }

  chrome.storage.sync.get(
    { concurrency: DEFAULT_CONCURRENCY, delay: DEFAULT_DELAY, subfolder: true, folderName: "" },
    (s) => {
      if (!editedSettings.has("concurrency")) {
        const parsedConc = parseInt(s.concurrency, 10);
        concurrencyEl.value = Math.max(1, Math.min(200, isNaN(parsedConc) ? DEFAULT_CONCURRENCY : parsedConc));
      }
      if (!editedSettings.has("delay")) {
        const parsedDelay = parseInt(s.delay, 10);
        delayEl.value = Math.max(0, Math.min(10000, isNaN(parsedDelay) ? DEFAULT_DELAY : parsedDelay));
      }
      if (!editedSettings.has("subfolder")) folderEl.checked = !!s.subfolder;
      if (!editedSettings.has("folderName")) {
        const parsedFolder = sanitizeFolderPath(s.folderName);
        lastValidFolderName = parsedFolder.ok ? parsedFolder.value : "";
        folderNameEl.value = lastValidFolderName;
      }
      settingsLoaded = true;
      updateSettingsUI();
      if (pendingStart) {
        pendingStart = false;
        start();
      }
    }
  );

  function markSettingsEdited(save, ...keys) {
    for (const key of keys) editedSettings.add(key);
    updateSettingsUI();
    if (save) saveSettings();
  }

  concurrencyEl.addEventListener("input", () => markSettingsEdited(false, "concurrency"));
  delayEl.addEventListener("input", () => markSettingsEdited(false, "delay"));
  concurrencyEl.addEventListener("change", () => markSettingsEdited(true, "concurrency"));
  delayEl.addEventListener("change", () => markSettingsEdited(true, "delay"));
  folderEl.addEventListener("change", () => markSettingsEdited(true, "subfolder"));
  folderNameEl.addEventListener("input", () => {
    const parsed = sanitizeFolderPath(folderNameEl.value);
    if (parsed.ok) lastValidFolderName = parsed.value;
    markSettingsEdited(false, "folderName");
  });
  folderNameEl.addEventListener("change", () => {
    folderTouched = true;
    const parsed = sanitizeFolderPath(folderNameEl.value);
    if (parsed.ok) {
      folderNameEl.value = parsed.value;
      lastValidFolderName = parsed.value;
      markSettingsEdited(true, "folderName");
    } else {
      editedSettings.add("folderName");
      syncFolderValidation(true);
    }
  });
  folderNameEl.addEventListener("blur", () => {
    if (!folderNameEl.value && !folderTouched) return;
    folderTouched = true;
    const parsed = sanitizeFolderPath(folderNameEl.value);
    if (parsed.ok) {
      folderNameEl.value = parsed.value;
      lastValidFolderName = parsed.value;
    }
    syncFolderValidation(true);
  });
  updateSettingsUI();

  function setSettingsOpen(open) {
    settingsDrawer.hidden = !open;
    settingsToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  settingsToggle.addEventListener("click", () => setSettingsOpen(settingsDrawer.hidden));
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!settingsDrawer.hidden) {
      setSettingsOpen(false);
      settingsToggle.focus();
    } else if (stopCtrl.isArmed()) {
      stopCtrl.reset();
    }
  });

  for (const btn of presetBtns) {
    btn.addEventListener("click", () => {
      if (concurrencyEl.disabled) return;
      const [c, d] = btn.dataset.preset.split(",");
      concurrencyEl.value = c;
      delayEl.value = d;
      markSettingsEdited(true, "concurrency", "delay");
    });
  }

  let draftTimer = null;
  let draftCache = "";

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
    if (editedSettings.size) saveSettings();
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

  function urlsFromCsv(text) {
    const urls = [];
    for (const line of text.split(/\r?\n/)) {
      let cur = "";
      let quoted = false;
      const emit = () => {
        const url = cur.trim();
        if (canonicalUrl(url)) urls.push(url);
        cur = "";
      };
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (quoted) {
          if (c === '"') {
            if (line[i + 1] === '"') { cur += '"'; i++; }
            else quoted = false;
          } else cur += c;
        } else if (c === '"') quoted = true;
        else if (c === "," || c === ";" || c === "\t") emit();
        else cur += c;
      }
      emit();
    }
    return urls;
  }

  let cachedRaw = null;
  let cachedParse = { urls: [], invalid: 0, dups: 0, hasRaw: false };

  function parseInput() {
    const raw = urlsEl.value;
    if (raw === cachedRaw) return cachedParse;
    const seen = new Set();
    const urls = [];
    let nonEmpty = 0;
    let validCount = 0;
    let startIdx = 0;
    const len = raw.length;
    while (startIdx <= len) {
      let nl = raw.indexOf("\n", startIdx);
      if (nl === -1) nl = len;
      let a = startIdx;
      let b = nl;
      if (a < b && raw.charCodeAt(a) === 0xfeff) a++;
      while (a < b && raw.charCodeAt(a) <= 32) a++;
      while (b > a && raw.charCodeAt(b - 1) <= 32) b--;
      if (b > a) {
        nonEmpty++;
        const line = raw.slice(a, b);
        const key = canonicalUrl(line);
        if (key) {
          validCount++;
          if (!seen.has(key)) {
            seen.add(key);
            urls.push(line);
          }
        }
      }
      startIdx = nl + 1;
    }
    cachedRaw = raw;
    cachedParse = {
      urls,
      invalid: nonEmpty - validCount,
      dups: validCount - urls.length,
      hasRaw: nonEmpty > 0,
    };
    return cachedParse;
  }

  function updateStartLabel() {
    const { urls, invalid, dups, hasRaw } = parseInput();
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

  $("#clearBtn").addEventListener("click", () => {
    if (urlsEl.disabled) return;
    clearTimeout(draftTimer);
    draftTimer = null;
    urlsEl.value = "";
    draftCache = "";
    chrome.storage.local.remove("draft");
    updateStartLabel();
    urlsEl.focus();
  });

  const triggerFilePick = () => { if (!urlsEl.disabled) fileInput.click(); };
  $("#importEmptyBtn").addEventListener("click", triggerFilePick);
  $("#importBtn").addEventListener("click", triggerFilePick);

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
      cp.addEventListener("click", () => copyWithFeedback(item.url, cp, row));
      row.append(glyph, meta, cp);
      failRows.appendChild(row);
    }
    const showMore = totalFailed > list.length;
    failMoreBtn.hidden = !showMore;
    if (showMore) failMoreBtn.textContent = `${M("viewAllFailed", totalFailed)} ↗`;
    failList.hidden = totalFailed === 0;
  }

  function renderState(st) {
    if (stopCtrl.isArmed() && (!st.running || st.batchId !== lastState?.batchId)) stopCtrl.reset();
    lastState = st;
    if (st.running) composingNew = false;

    const progress = renderProgress(barEl, beltEl, st);
    const { failed, finished } = progress;

    currentRunning = st.running;
    urlsEl.disabled = starting || st.running;
    concurrencyEl.disabled = st.running;
    delayEl.disabled = st.running;
    folderEl.disabled = st.running;
    folderNameEl.disabled = st.running;
    maybeRestoreDraft();

    const hasBatch = st.running || st.paused || st.stats.total > 0;
    const showMonitor = hasBatch && !composingNew;
    preparePane.hidden = showMonitor;
    monitorPane.hidden = !showMonitor;
    if (!showMonitor) updateStartLabel();

    if (!showMonitor && !initialFocused) {
      initialFocused = true;
      urlsEl.focus();
    }

    renderResumeBar(resumeBar, resumeText, st);

    stopBtn.disabled = !st.running;
    stopBtn.hidden = !st.running;
    dashBtn.hidden = !hasBatch;

    const head = stageHeadline(st, progress);
    stageTitle.className = head.cls;
    stageTitle.textContent = head.text;
    if (st.running) {
      beltEl.hidden = false;
      stageSub.hidden = false;
      stageNote.hidden = failed > 0 && !st.paused;
      stageNote.className = "stage-note";
      stageNote.textContent = M(st.paused ? "paused" : "bgContinue");
      failJumpBtn.hidden = failed === 0;
      if (failed > 0) {
        failJumpBtn.textContent = `${M("failed")}: ${failed} · ${M("viewDetails")} ↗`;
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
      const showPath = !!st.folder && st.stats.ok > 0;
      stageSub.hidden = !showPath;
      stageNote.hidden = !showPath;
      if (showPath) {
        stageNote.className = "stage-note is-path";
        stageNote.textContent = st.folder;
      }
      for (const [filter, label] of [["failed", head.failure], ["cancelled", head.cancelled], ["web", head.web]]) {
        if (!label) continue;
        const badge = document.createElement("button");
        badge.type = "button";
        badge.className = `failure-count ${filter}-count`;
        badge.textContent = label;
        badge.title = M("openDash");
        badge.addEventListener("click", () => openDashboard(filter));
        stageTitle.append(badge);
      }
      if (failed > 0) {
        renderFailRows(st.failedItems, failed);
        retryBtn.hidden = false;
        setAction(retryBtn, "retry", `${M("retryFailed")} · ${failed}`);
        openFolderBtn.hidden = true;
        openFolderSubBtn.hidden = st.stats.ok === 0;
      } else {
        failList.hidden = true;
        retryBtn.hidden = true;
        openFolderBtn.hidden = !st.stats.ok;
        openFolderSubBtn.hidden = true;
      }
      newBatchBtn.hidden = false;
      doneSecondary.hidden = false;
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.evt === "sync" && msg.state) renderState(msg.state);
  });

  send("getState").then((resp) => {
    if (resp && resp.state) renderState(resp.state);
  });

  async function start() {
    if (starting || currentRunning) return;
    if (!settingsLoaded) {
      pendingStart = true;
      return;
    }
    const { urls } = parseInput();
    if (!urls.length) return;
    if (folderEl.checked) {
      const parsedFolder = sanitizeFolderPath(folderNameEl.value);
      if (!parsedFolder.ok) {
        folderTouched = true;
        setSettingsOpen(true);
        syncFolderValidation(true);
        folderNameEl.focus();
        return;
      }
      folderNameEl.value = parsedFolder.value;
      lastValidFolderName = parsedFolder.value;
    }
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
        concurrency: settings.concurrency,
        delay: settings.delay,
        subfolder: settings.subfolder,
        folder: settings.subfolder ? (settings.folderName || null) : null,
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
    send("retry", { batchId: lastState?.batchId }).then((resp) => {
      if (!resp?.ok && lastState) renderState(lastState);
    });
  });

  function showPrepare() {
    composingNew = true;
    if (lastState) renderState(lastState);
    else {
      preparePane.hidden = false;
      monitorPane.hidden = true;
      updateStartLabel();
    }
    urlsEl.focus();
  }

  newBatchBtn.addEventListener("click", () => {
    showPrepare();
    loadDraft();
  });

  const openFolder = () => send("openFolder", { batchId: lastState?.batchId });
  openFolderBtn.addEventListener("click", openFolder);
  openFolderSubBtn.addEventListener("click", openFolder);

  function openDashboard(filter) {
    const hash = filter ? `#${filter}` : "";
    chrome.tabs.create({ url: chrome.runtime.getURL(`dashboard.html${hash}`) });
  }

  const openFailedDash = () => openDashboard("failed");
  failJumpBtn.addEventListener("click", openFailedDash);
  failMoreBtn.addEventListener("click", openFailedDash);
  for (const button of [$("#prepareDashBtn"), dashBtn]) {
    button.addEventListener("click", () => openDashboard());
  }

  popupPause.addEventListener("click", () => {
    stopCtrl.reset();
    send("pause", { batchId: lastState?.batchId });
  });
  popupResume.addEventListener("click", () => {
    stopCtrl.reset();
    send("resume", { batchId: lastState?.batchId });
  });
  $("#resumeBtn").addEventListener("click", () => {
    composingNew = false;
    send("resumeBatch");
  });
  $("#resumeX").addEventListener("click", () => send("dismissResume"));

  document.addEventListener("paste", async (e) => {
    if (!preparePane.hidden || currentRunning || urlsEl.disabled) return;
    const text = (e.clipboardData?.getData("text") || "").trim();
    if (!text) return;
    e.preventDefault();
    if (!urlsEl.value) await loadDraft();
    if (urlsEl.disabled) return;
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
      (f) => f.size <= MAX_DROP_BYTES && (f.type.startsWith("text/") || /\.(txt|csv)$/i.test(f.name))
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
