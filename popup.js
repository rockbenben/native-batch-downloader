(() => {
  const $ = (s) => document.querySelector(s);
  const M = (key, ...subs) =>
    chrome.i18n.getMessage(key, subs.map(String)) || key;

  // -- i18n UI --
  document.documentElement.dir = M("@@bidi_dir");
  document.documentElement.lang = M("@@ui_locale").replace(/_/g, "-");

  document.title = M("extName");
  $("#cabinet").dataset.dropHint = M("dropHint");
  $("#titleText").textContent = M("title");
  $("#dashBtnLabel").textContent = M("dashShort");
  $("#urlsLabel").textContent = M("urlsAria");
  $("#importBtnLabel").textContent = M("importFile");
  $("#clearBtn").textContent = M("clearList");
  $("#urls").placeholder = M("placeholder");
  $("#presetLabel").textContent = M("presetLabel");
  $("#presetGentle").textContent = `${M("presetGentle")} (3 / 500ms)`;
  $("#presetStandard").textContent = `${M("presetStandard")} (10 / 0ms)`;
  $("#presetFast").textContent = `${M("presetFast")} (20 / 0ms)`;
  $("#concLabel").textContent = M("concurrency");
  $("#delayLabel").textContent = M("delay");
  $("#stopBtn").textContent = M("stop");
  $("#folderLabel").textContent = M("subfolder");
  $("#folderDial").title = M("subfolderTip");
  $("#idleTip").textContent = M("idleTip");
  $("#lblTotal").textContent = M("total");
  $("#lblOk").textContent = M("success");
  $("#lblFail").textContent = M("failed");
  $("#lblWait").textContent = M("remaining");
  $("#openFolderBtn").textContent = M("openFolder");
  $("#newBatchBtn").textContent = M("newBatch");
  $("#logTitle").textContent = M("logTitle");

  const urlsEl = $("#urls");
  const preparePane = $("#preparePane");
  const monitorPane = $("#monitorPane");
  const startBtn = $("#startBtn");
  const stopBtn = $("#stopBtn");
  const retryBtn = $("#retryBtn");
  const newBatchBtn = $("#newBatchBtn");
  const popupPause = $("#popupPause");
  const popupResume = $("#popupResume");
  const dashBtn = $("#dashBtn");
  const tileTotal = $("#tileTotal");
  const tileFail = $("#tileFail");
  const tileWait = $("#tileWait");
  const statusPill = $("#statusPill");
  const pctText = $("#pctText");
  const fracText = $("#fracText");
  const heroSub = $("#heroSub");
  const popupConc = $("#popupConc");
  const popupBytes = $("#popupBytes");
  const folderStrip = $("#folderStrip");
  const folderPathText = $("#folderPathText");
  const openFolderBtn = $("#openFolderBtn");
  const resumeBar = $("#resumeBar");
  const resumeText = $("#resumeText");
  const resumeBtn = $("#resumeBtn");
  const resumeX = $("#resumeX");
  const importBtn = $("#importBtn");
  const clearBtn = $("#clearBtn");
  const fileInput = $("#fileInput");
  const preflightMain = $("#preflightMain");
  const preflightWarn = $("#preflightWarn");
  const settingsToggle = $("#settingsToggle");
  const settingsSummary = $("#settingsSummary");
  const settingsDrawer = $("#settingsDrawer");
  const presetBtns = [...document.querySelectorAll("[data-preset]")];
  const concurrencyEl = $("#concurrency");
  const delayEl = $("#delay");
  const folderEl = $("#folder");
  const totalEl = $("#total");
  const okEl = $("#ok");
  const failEl = $("#fail");
  const waitEl = $("#wait");
  const beltEl = $("#belt");
  const barEl = $("#bar");
  const logPanel = $("#logPanel");
  const logCountEl = $("#logCount");
  const logEl = $("#log");

  let settingsLoaded = false;
  let settingsTouched = false;
  let pendingStart = false;
  let starting = false;
  let composingNew = false;
  let lastState = null;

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
    settingsSummary.textContent = `${M("concurrency")} ${s.concurrency} · ${M("delay")} ${s.delay}ms · ${s.subfolder ? M("subfolderOn") : M("subfolderOff")}`;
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

  settingsToggle.addEventListener("click", () => {
    const open = settingsDrawer.hidden;
    settingsDrawer.hidden = !open;
    settingsToggle.setAttribute("aria-expanded", open ? "true" : "false");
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

  urlsEl.setAttribute("aria-label", M("urlsAria"));
  beltEl.setAttribute("aria-label", M("progressAria"));
  tileFail.title = M("viewDetails");
  dashBtn.title = M("openDash");
  dashBtn.setAttribute("aria-label", M("openDash"));
  popupResume.textContent = M("resume");
  popupResume.title = M("paused");
  popupPause.textContent = M("pause");
  resumeBtn.textContent = M("resume");
  resumeX.textContent = M("resumeDismiss");

  let seenTotal = 0;
  let seenDropped = 0;

  let draftTimer = null;
  let draftCache = "";
  let currentRunning = null;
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
    const { urls, invalid, dups } = parseInput();
    const n = urls.length;
    startBtn.textContent = n ? `${M("start")} · ${n}` : M("start");
    startBtn.disabled = starting || !!currentRunning || n === 0;
    clearBtn.hidden = !urlsEl.value.trim();

    preflightMain.textContent = n ? M("linksReady", n) : M("emptyHint");
    preflightMain.classList.toggle("has-links", n > 0);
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

  importBtn.addEventListener("click", () => {
    if (!urlsEl.disabled) fileInput.click();
  });

  function logLine(text, cls) {
    const d = document.createElement("div");
    d.className = cls;
    d.textContent = text;
    logEl.prepend(d);
  }

  function syncLogPanel() {
    const count = logEl.children.length;
    logCountEl.textContent = String(count);
    logPanel.hidden = count === 0;
  }

  function renderState(st) {
    lastState = st;
    if (st.running) composingNew = false;

    const done = st.stats.ok + st.stats.fail;
    const rem = Math.max(0, st.stats.total - done);
    totalEl.textContent = st.stats.total;
    okEl.textContent = st.stats.ok;
    failEl.textContent = st.stats.fail;
    waitEl.textContent = rem;

    const pct = st.stats.total ? Math.round((done / st.stats.total) * 100) : 0;
    pctText.textContent = `${pct}%`;
    fracText.textContent = `${done} / ${st.stats.total}`;
    barEl.style.width = `${pct}%`;
    beltEl.setAttribute("aria-valuenow", pct);

    const finished = !st.running && !st.paused && st.stats.total > 0;
    barEl.className = finished ? (st.stats.fail ? "fill done-warn" : "fill done-ok") : "fill";

    if (st.running && st.paused) {
      statusPill.className = "status-pill paused";
      statusPill.textContent = M("statusPaused");
    } else if (st.running) {
      statusPill.className = "status-pill running";
      statusPill.textContent = M("downloading");
    } else if (st.stats.fail > 0) {
      statusPill.className = "status-pill err";
      statusPill.textContent = M("statusDoneWarn");
    } else {
      statusPill.className = "status-pill ok";
      statusPill.textContent = M("statusDone");
    }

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

    tileTotal.hidden = st.running || st.paused;
    tileWait.hidden = !st.running && !st.paused;

    const conc = st.concurrency || readSettings().concurrency;
    popupConc.textContent = `${M("concurrency")} ${conc}`;
    heroSub.hidden = !st.running && !st.paused;
    if (!st.running) popupBytes.hidden = true;

    const showFolder = !!st.folder && !st.running && !st.paused && st.stats.ok > 0;
    folderStrip.hidden = !showFolder;
    if (showFolder) folderPathText.textContent = st.folder;

    stopBtn.disabled = !st.running;
    stopBtn.hidden = !st.running;
    const failed = st.failed || 0;
    retryBtn.hidden = st.running || !failed;
    retryBtn.textContent = `${M("retryFailed")} · ${failed}`;
    newBatchBtn.hidden = st.running;
    newBatchBtn.className = failed ? "btn btn-secondary" : "btn btn-primary";
    popupPause.hidden = !st.running || st.paused;
    popupResume.hidden = !st.paused;
    document.body.classList.toggle("paused", !!st.paused);
    tileFail.setAttribute("aria-disabled", failed ? "false" : "true");

    const resumable = !st.running && (st.pendingResume || 0) > 0;
    resumeBar.hidden = !resumable;
    if (resumable) resumeText.textContent = M("resumeAsk", st.pendingResume);
    dashBtn.hidden = !st.running && !st.paused && st.stats.total === 0 && !resumable;

    const dropped = st.dropped || 0;
    const total = dropped + st.log.length;
    if (total < seenTotal) {
      logEl.innerHTML = "";
      seenTotal = 0;
      seenDropped = 0;
    }
    if (dropped > seenDropped) {
      let remove = dropped - seenDropped;
      while (remove-- > 0 && logEl.lastElementChild) logEl.lastElementChild.remove();
      seenDropped = dropped;
    }
    for (let i = Math.max(seenTotal, dropped); i < total; i++) {
      const e = st.log[i - dropped];
      logLine(e.text, e.cls);
    }
    seenTotal = total;
    syncLogPanel();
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
    if (!urls.length) {
      logLine(M("noUrls"), "err");
      syncLogPanel();
      return;
    }
    const draft = urlsEl.value;
    starting = true;
    urlsEl.disabled = true;
    newBatchBtn.disabled = true;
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
      logEl.innerHTML = "";
      seenTotal = 0;
      seenDropped = 0;
      syncLogPanel();
      const response = await chrome.runtime.sendMessage({ cmd: "start", urls, draft, ...settings, invalid, dups });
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
  openFolderBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ cmd: "openFolder" });
  });
  tileFail.addEventListener("click", () => {
    if (tileFail.getAttribute("aria-disabled") === "true") return;
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html#failed") });
  });
  dashBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  });
  popupPause.addEventListener("click", () => {
    chrome.runtime.sendMessage({ cmd: "pause" });
  });
  popupResume.addEventListener("click", () => {
    chrome.runtime.sendMessage({ cmd: "resume" });
  });
  resumeBtn.addEventListener("click", () => {
    composingNew = false;
    chrome.runtime.sendMessage({ cmd: "resumeBatch" });
  });
  resumeX.addEventListener("click", () => {
    chrome.runtime.sendMessage({ cmd: "dismissResume" });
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

  stopBtn.addEventListener("click", () => {
    stopBtn.disabled = true;
    chrome.runtime.sendMessage({ cmd: "stop" });
  });

  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  setInterval(() => {
    if (document.hidden || !currentRunning) return;
    chrome.runtime.sendMessage({ cmd: "bytes" }, (b) => {
      if (chrome.runtime.lastError || !currentRunning) return;
      if (b && b.received > 0) {
        popupBytes.hidden = false;
        popupBytes.textContent = b.total ? `${mb(b.received)} / ${mb(b.total)}` : mb(b.received);
      } else {
        popupBytes.hidden = true;
      }
    });
  }, 1000);
})();
