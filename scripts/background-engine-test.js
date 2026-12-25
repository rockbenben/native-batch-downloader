(async () => {
  const bg = window.__bg;
  const tick = () => new Promise((r) => setTimeout(r, 0));

  // 1. Start a 4-item batch with concurrency 2, verify onDeterminingFilename rename,
  //    subfolder routing, HTML warning, conflict uniquification, interruption, and retry.
  bg.resetState();
  const urls = [
    "https://example.com/a.pdf",
    "https://example.com/page.html",
    "https://example.com/fail.bin",
    "https://example.com/dup.zip",
  ];
  await bg.send({ cmd: "start", urls, concurrency: 2, delay: 0, subfolder: true });
  await tick();

  // First two downloads launched (ids 1 and 2)
  const firstTwoIds = [...bg.activeDownloads.keys()];
  const launchedTwo = firstTwoIds.length === 2;

  // Rename item 1 via Content-Disposition + verify subfolder suggestion
  const item1 = bg.activeDownloads.get(firstTwoIds[0]);
  item1.filename = "report-real.pdf";
  const sug1 = await bg.fireDetermining(item1);
  const subfolderSuggested = !!(sug1 && sug1.filename.startsWith("BatchDL/") && sug1.filename.endsWith("/report-real.pdf"));
  // Conflict uniquification on completion
  item1.filename = "C:\\Downloads\\BatchDL\\2026-12-25\\report-real (1).pdf";
  await bg.fireChanged({ id: firstTwoIds[0], state: { current: "complete" } });
  await tick();

  // Item 2 completes as text/html web page
  const item2 = bg.activeDownloads.get(firstTwoIds[1]);
  item2.mime = "text/html; charset=utf-8";
  await bg.fireChanged({ id: firstTwoIds[1], state: { current: "complete" } });
  await tick();

  // Simulate MV3 cold service worker eviction & reload mid-batch!
  // Force persist first (mimics Chrome keeping last flushed session state)
  await bg.send({ cmd: "pause" });
  bg.dropMemoryForColdReload();
  const afterReload = await bg.send({ cmd: "getState" });
  const coldReloadPreserved =
    afterReload.state.running === true &&
    afterReload.state.paused === true &&
    afterReload.state.stats.total === 4 &&
    afterReload.state.stats.ok === 2;

  await bg.send({ cmd: "resume" });
  await tick();

  // Remaining two downloads (items 3 & 4): fail item 3 with real error code, complete item 4
  const nextIds = [...bg.activeDownloads.keys()].filter((id) => !firstTwoIds.includes(id));
  await bg.fireChanged({ id: nextIds[0], state: { current: "interrupted" }, error: { current: "SERVER_FORBIDDEN" } });
  await tick();
  await bg.fireChanged({ id: nextIds[1], state: { current: "complete" } });
  await tick();

  const snap = (await bg.send({ cmd: "getSnapshot" })).snapshot;
  const doneCountsOk = snap.state.running === false && snap.state.stats.ok === 3 && snap.state.stats.fail === 1;
  const uniquifiedLabelOk = snap.labels[0] === "report-real (1).pdf";
  const webPageMarkedOk = snap.web.includes(1) && snap.reasons[1] === bg.M("webPage");
  const failedPreviewOk =
    snap.state.failedItems.length === 1 &&
    snap.state.failedItems[0].url === urls[2] &&
    snap.state.failedItems[0].reason === "SERVER_FORBIDDEN" &&
    snap.reasons[2] === "SERVER_FORBIDDEN";

  // Verify openFolder reveals the last completed download even after cold reload,
  // and falls back to showDefaultFolder when the file was removed.
  const shownIds = [];
  let defaultFolderOpens = 0;
  const origShow = chrome.downloads.show;
  const origShowDefault = chrome.downloads.showDefaultFolder;
  chrome.downloads.show = (id) => { shownIds.push(id); };
  chrome.downloads.showDefaultFolder = () => { defaultFolderOpens++; };

  bg.dropMemoryForColdReload();
  await bg.send({ cmd: "openFolder" });
  const openFolderRevealsSaved = shownIds.length === 1 && shownIds[0] === nextIds[1] && defaultFolderOpens === 0;

  bg.activeDownloads.get(nextIds[1]).exists = false;
  await bg.send({ cmd: "openFolder" });
  const openFolderFallsBackWhenMissing = shownIds.length === 1 && defaultFolderOpens === 1;

  chrome.downloads.show = origShow;
  chrome.downloads.showDefaultFolder = origShowDefault;

  // 2. Bounded storage.session write volume on 200-item batch (O(N), never O(N^2))
  bg.stats.sessionWrites = 0;
  bg.stats.sessionBytes = 0;
  const bigUrls = Array.from({ length: 200 }, (_, i) => `https://cdn.example.com/items/file-${i}.bin`);
  await bg.send({ cmd: "start", urls: bigUrls, concurrency: 20, delay: 0, subfolder: false });
  while (bg.getState().phase === "running") {
    await tick();
    const ids = [...bg.getState().active.keys()];
    for (const id of ids) {
      await bg.fireChanged({ id, state: { current: "complete" } });
    }
  }
  const bigOk = bg.getState().counts[2] === 200;
  // Old architecture wrote >15 MB on 200 items (600+ full rewrites); V3 writes <100 KB total.
  const boundedSessionWrites = bg.stats.sessionBytes < 100000 && bg.stats.sessionWrites <= 10;

  // 3. Restart-resume mirror (dlResumeUrls + dlResumeMeta) round-trip
  await bg.send({ cmd: "start", urls: ["https://example.com/r1.bin", "https://example.com/r2.bin"], concurrency: 1, delay: 0, subfolder: true });
  await tick();
  // Simulate browser restart: keep local storage mirror, wipe session & memory
  delete bg.session.dlBatch;
  delete bg.session.dlMeta;
  bg.dropMemoryForColdReload();
  await bg.reloadResume();
  const resumeState = (await bg.send({ cmd: "getState" })).state;
  const resumeOffered = resumeState.pendingResume === 2 && !resumeState.running;
  await bg.send({ cmd: "resumeBatch" });
  await tick();
  const resumedRunning = bg.getState().phase === "running" && bg.getState().urls.length === 2;
  await bg.send({ cmd: "stop" });

  // 4. Custom subfolder normalization, retry preservation, invalid fallback, and subfolder=false override
  await bg.send({
    cmd: "start",
    urls: ["https://example.com/inv.pdf"],
    concurrency: 1,
    delay: 0,
    subfolder: true,
    folder: "Invoices\\Q4\\",
  });
  await tick();
  const customId = [...bg.activeDownloads.keys()].pop();
  const customItem = bg.activeDownloads.get(customId);
  const customSug = await bg.fireDetermining(customItem);
  const customFolderRouted =
    bg.getState().folder === "Invoices/Q4" &&
    !!(customSug && customSug.filename === "Invoices/Q4/inv.pdf");
  await bg.fireChanged({ id: customId, state: { current: "interrupted" } });
  await tick();
  const fallbackInterruptedReason = (await bg.send({ cmd: "getSnapshot" })).snapshot.reasons[0] === bg.M("interrupted");
  await bg.send({ cmd: "retry" });
  await tick();
  const retryPreservedCustomFolder = bg.getState().folder === "Invoices/Q4";
  await bg.send({ cmd: "stop" });

  await bg.send({
    cmd: "start",
    urls: ["https://example.com/safe.pdf"],
    concurrency: 1,
    delay: 0,
    subfolder: true,
    folder: "../outside",
  });
  await tick();
  const invalidFolderFallback = /^BatchDL\/\d{4}-\d{2}-\d{2}$/.test(bg.getState().folder || "");
  await bg.send({ cmd: "stop" });

  await bg.send({
    cmd: "start",
    urls: ["https://example.com/direct.pdf"],
    concurrency: 1,
    delay: 0,
    subfolder: false,
    folder: "Invoices",
  });
  await tick();
  const directSaveIgnoresFolder = bg.getState().folder === null;
  await bg.send({ cmd: "stop" });

  return JSON.stringify({
    launchedTwo,
    subfolderSuggested,
    coldReloadPreserved,
    doneCountsOk,
    uniquifiedLabelOk,
    webPageMarkedOk,
    failedPreviewOk,
    openFolderRevealsSaved,
    openFolderFallsBackWhenMissing,
    bigOk,
    boundedSessionWrites,
    resumeOffered,
    resumedRunning,
    customFolderRouted,
    fallbackInterruptedReason,
    retryPreservedCustomFolder,
    invalidFolderFallback,
    directSaveIgnoresFolder,
    sessionBytes: bg.stats.sessionBytes,
    sessionWrites: bg.stats.sessionWrites,
  });
})()
