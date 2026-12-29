(async () => {
  const ta = document.getElementById("urls");
  const clearBtn = document.getElementById("clearBtn");
  const startBtn = document.getElementById("startBtn");
  const drawer = document.getElementById("settingsDrawer");
  const toggle = document.getElementById("settingsToggle");
  const preparePane = document.getElementById("preparePane");
  const monitorPane = document.getElementById("monitorPane");
  const newBatchBtn = document.getElementById("newBatchBtn");
  const stopBtn = document.getElementById("stopBtn");

  // Budget & first-impression invariants on initial open
  const autoFocusedOnOpen = document.activeElement === ta;
  function opensManager(id) {
    const button = document.getElementById(id);
    const count = window.sent.length;
    button.click();
    return button.offsetWidth > 0 && button.textContent.trim() === "Download manager" &&
      window.sent[count]?.cmd === "openTab" && window.sent[count].url === "dashboard.html";
  }
  const idleManager = opensManager("prepareDashBtn");
  const visibleControlsEmpty = [...preparePane.querySelectorAll("button, textarea, input")]
    .filter((el) => el.offsetParent !== null).length;
  const noOverflow = document.body.scrollWidth <= 420 && document.body.clientWidth === 420;

  ta.value = "https://a.example.com/1.pdf\nnot-a-link\nhttps://a.example.com/1.pdf\nhttps://b.example.com/2.zip";
  ta.dispatchEvent(new Event("input"));
  const startCountLabel = startBtn.textContent;
  const preflightWarn = document.getElementById("preflightWarn").textContent;
  const clearVisible = !document.getElementById("canvasCorner").hidden;

  clearBtn.click();
  const clearedEmpty = ta.value === "";
  const clearHidden = document.getElementById("canvasCorner").hidden;
  const startDisabledWhenEmpty = startBtn.disabled;

  const drawerInitiallyHidden = drawer.hidden;
  toggle.click();
  const drawerOpened = !drawer.hidden;
  document.querySelector('[data-preset="3,500"]').click();
  const presetConc = document.getElementById("concurrency").value;
  const presetDelay = document.getElementById("delay").value;
  const savedConc = window.savedSettings && window.savedSettings.concurrency;
  const savedDelay = window.savedSettings && window.savedSettings.delay;
  const toggleTitleHasPreset = toggle.title.includes("3");

  const submitted = "https://example.com/previous.zip";
  const next = "https://example.com/next.zip";
  ta.value = submitted;
  ta.dispatchEvent(new Event("input"));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  window.acceptStart = async () => ({ ok: false });
  startBtn.click();
  await settle();
  const keptDraftAfterRejection = ta.value === submitted && !startBtn.disabled;
  window.acceptStart = async () => ({ ok: true });
  startBtn.click();
  await settle();

  const running = {
    running: true, paused: false,
    stats: { total: 4, ok: 1, fail: 0 }, failed: 0, failedItems: [],
    log: [], dropped: 0, pendingResume: 0,
  };
  window.pushState(running);
  const runningManager = opensManager("dashBtn");
  const monitorShownRunning = preparePane.hidden && !monitorPane.hidden;
  const noLogPanel = document.querySelector(".log-panel") === null;

  // Inline two-click stop confirmation (zero extra modals)
  stopBtn.click();
  const stopArmedText = stopBtn.textContent;
  const stopNotSentOnFirstClick = !window.sent.some((m) => m.cmd === "stop");
  stopBtn.click();
  const stopSentOnSecondClick = window.sent.some((m) => m.cmd === "stop");

  const finishedWithErrors = {
    running: false, paused: false,
    stats: { total: 5, ok: 1, fail: 4 }, failed: 4,
    failedItems: [
      { url: "https://example.com/a.csv", label: "a.csv", reason: "HTTP 403 Forbidden", web: false },
      { url: "https://example.com/b.html", label: "b.html", reason: "Web page", web: true },
      { url: "https://example.com/c.zip", label: "c.zip", reason: "ERR_RESET", web: false },
    ],
    log: [], dropped: 0, pendingResume: 0, folder: "BatchDL/2026-12-01",
  };
  window.pushState(finishedWithErrors);
  const title = document.getElementById("stageTitle");
  const mixedCounts = title.innerText.includes("Saved: 1") && title.innerText.includes("Failed: 4");
  const inlineFailRows = document.querySelectorAll(".fail-row").length;
  const failMoreVisible = !document.getElementById("failMoreBtn").hidden;
  const newBatchVisible = !newBatchBtn.hidden;
  document.getElementById("openFolderSubBtn").click();
  const opensDefaultFolder = window.sent.some((msg) => msg.cmd === "openFolder");

  window.pushState({ ...finishedWithErrors, stats: { total: 5, ok: 0, fail: 5 }, failed: 5 });
  const allFailedTitle = title.innerText.trim();

  // All-OK happy path promotes Open Folder to primary CTA
  const finishedClean = {
    running: false, paused: false,
    stats: { total: 2, ok: 2, fail: 0 }, failed: 0, failedItems: [],
    log: [], dropped: 0, pendingResume: 0, folder: "BatchDL/2026-12-01",
  };
  window.pushState(finishedClean);
  const successTitle = title.innerText.trim();
  const openFolderIsPrimaryOnCleanDone =
    !document.getElementById("openFolderBtn").hidden &&
    document.getElementById("openFolderBtn").classList.contains("btn-primary") &&
    document.getElementById("retryBtn").hidden;

  window.pushState({
    ...finishedClean, stats: { total: 2, ok: 0, fail: 0, web: 1, cancelled: 1 },
  });
  const separatedResults = title.innerText.includes("Cancelled: 1") && title.innerText.includes("Web pages: 1") &&
    !title.innerText.includes("Saved") && document.getElementById("retryBtn").hidden &&
    document.getElementById("openFolderBtn").hidden;
  title.querySelector(".web-count").click();
  const opensWebFilter = window.sent.some(msg => msg.cmd === "openTab" && msg.url === "dashboard.html#web");

  delete window.fakeLocal.draft;
  newBatchBtn.click();
  const backToPrepare = !preparePane.hidden && monitorPane.hidden;
  const newBatchEmpty = ta.value === "" && startBtn.disabled;

  window.pushState(running);
  window.fakeLocal.draft = next;
  window.pushState(finishedWithErrors);
  newBatchBtn.click();
  await settle();
  const restoresNextDraft = ta.value === next && !startBtn.disabled;

  window.acceptStart = async () => {
    window.pushState(finishedWithErrors);
    return { ok: true };
  };
  startBtn.click();
  await settle();
  const showsFastBatchResult = !monitorPane.hidden && preparePane.hidden;

  const drop = (file) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    document.body.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  };
  drop(new File(["ignored"], "image.png", { type: "image/png" }));
  await settle();
  const invalidDropKeepsResult = !monitorPane.hidden && preparePane.hidden;

  const imported = "https://example.com/imported.zip";
  drop(new File([imported], "links.txt", { type: "text/plain" }));
  for (let attempt = 0; attempt < 50 && preparePane.hidden; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const dropOpensPrepare = !preparePane.hidden && monitorPane.hidden;
  const dropKeepsDraft = ta.value.trim() === next + "\n" + imported;
  const dropReadyToStart = document.activeElement === ta && !startBtn.disabled &&
    startBtn.textContent === "Start Download · 2";

  // Paste on finished monitor screen also preserves queued context-menu draft.
  clearBtn.click();
  window.fakeLocal.draft = "https://example.com/queued.zip";
  window.pushState(running);
  window.pushState(finishedClean);
  const pasteEv = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(pasteEv, "clipboardData", {
    value: { getData: () => "https://example.com/pasted.zip" },
  });
  document.dispatchEvent(pasteEv);
  for (let attempt = 0; attempt < 50 && preparePane.hidden; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const pasteKeepsQueuedDraft =
    !preparePane.hidden &&
    ta.value.trim() === "https://example.com/queued.zip\nhttps://example.com/pasted.zip";

  return JSON.stringify({
    autoFocusedOnOpen,
    visibleControlsEmpty, idleManager, runningManager,
    noOverflow,
    startCountLabel,
    preflightWarn,
    clearVisible,
    clearedEmpty,
    clearHidden,
    startDisabledWhenEmpty,
    drawerInitiallyHidden,
    drawerOpened,
    presetConc,
    presetDelay,
    savedConc,
    savedDelay,
    toggleTitleHasPreset,
    monitorShownRunning,
    noLogPanel,
    stopArmedText,
    stopNotSentOnFirstClick,
    stopSentOnSecondClick,
    inlineFailRows,
    mixedCounts,
    allFailedTitle,
    successTitle,
    separatedResults,
    opensWebFilter,
    failMoreVisible,
    newBatchVisible,
    openFolderIsPrimaryOnCleanDone,
    backToPrepare,
    newBatchEmpty,
    restoresNextDraft,
    showsFastBatchResult,
    invalidDropKeepsResult,
    dropOpensPrepare,
    dropKeepsDraft,
    dropReadyToStart,
    pasteKeepsQueuedDraft,
    keptDraftAfterRejection,
    opensDefaultFolder,
  });
})()
