(async () => {
  const ta = document.getElementById("urls");
  const clearBtn = document.getElementById("clearBtn");
  const startBtn = document.getElementById("startBtn");
  const drawer = document.getElementById("settingsDrawer");
  const toggle = document.getElementById("settingsToggle");
  const preparePane = document.getElementById("preparePane");
  const monitorPane = document.getElementById("monitorPane");
  const newBatchBtn = document.getElementById("newBatchBtn");

  ta.value = "https://a.example.com/1.pdf\nnot-a-link\nhttps://a.example.com/1.pdf\nhttps://b.example.com/2.zip";
  ta.dispatchEvent(new Event("input"));
  const preflightMain = document.getElementById("preflightMain").textContent;
  const preflightWarn = document.getElementById("preflightWarn").textContent;
  const clearVisible = !clearBtn.hidden;

  clearBtn.click();
  const clearedEmpty = ta.value === "";
  const clearHidden = clearBtn.hidden;
  const startDisabledWhenEmpty = startBtn.disabled;

  const drawerInitiallyHidden = drawer.hidden;
  toggle.click();
  const drawerOpened = !drawer.hidden;
  document.querySelector('[data-preset="3,500"]').click();
  const presetConc = document.getElementById("concurrency").value;
  const presetDelay = document.getElementById("delay").value;
  const savedConc = window.savedSettings && window.savedSettings.concurrency;
  const savedDelay = window.savedSettings && window.savedSettings.delay;
  const summaryHasPreset = document.getElementById("settingsSummary").textContent.includes("3");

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
    stats: { total: 2, ok: 0, fail: 0 }, failed: 0,
    log: [], dropped: 0, pendingResume: 0,
  };
  window.pushState(running);
  const monitorShownRunning = preparePane.hidden && !monitorPane.hidden;

  const finished = {
    running: false, paused: false,
    stats: { total: 2, ok: 1, fail: 1 }, failed: 1,
    log: [], dropped: 0, pendingResume: 0, folder: "BatchDL/2026-12-01",
  };
  window.pushState(finished);
  const newBatchVisible = !newBatchBtn.hidden;
  document.getElementById("openFolderBtn").click();
  const opensDefaultFolder = window.sent.some((msg) => msg.cmd === "openFolder");
  delete window.fakeLocal.draft; // The service worker consumes accepted drafts.
  newBatchBtn.click();
  const backToPrepare = !preparePane.hidden && monitorPane.hidden;
  const newBatchEmpty = ta.value === "" && startBtn.disabled;

  window.pushState(running);
  window.fakeLocal.draft = next;
  window.pushState(finished);
  newBatchBtn.click();
  await settle();
  const restoresNextDraft = ta.value === next && !startBtn.disabled;

  window.acceptStart = async () => {
    window.pushState(finished);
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
  // The drop handler reads from both the file and storage before rendering.
  for (let attempt = 0; attempt < 50 && preparePane.hidden; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const dropOpensPrepare = !preparePane.hidden && monitorPane.hidden;
  const dropKeepsDraft = ta.value.trim() === next + "\n" + imported;
  const dropReadyToStart = document.activeElement === ta && !startBtn.disabled &&
    document.getElementById("preflightMain").textContent === "Valid links: 2";

  return JSON.stringify({
    preflightMain,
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
    summaryHasPreset,
    monitorShownRunning,
    newBatchVisible,
    backToPrepare,
    newBatchEmpty,
    restoresNextDraft,
    showsFastBatchResult,
    invalidDropKeepsResult,
    dropOpensPrepare,
    dropKeepsDraft,
    dropReadyToStart,
    keptDraftAfterRejection,
    opensDefaultFolder,
  });
})()
