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
    afterReload.state.stats.ok === 1 && afterReload.state.stats.web === 1;

  await bg.send({ cmd: "resume" });
  await tick();

  // Remaining two downloads (items 3 & 4): fail item 3 with real error code, complete item 4
  const nextIds = [...bg.activeDownloads.keys()].filter((id) => !firstTwoIds.includes(id));
  await bg.fireChanged({ id: nextIds[0], state: { current: "interrupted" }, error: { current: "SERVER_FORBIDDEN" } });
  await tick();
  await bg.fireChanged({ id: nextIds[1], state: { current: "complete" } });
  await tick();

  const snap = (await bg.send({ cmd: "getSnapshot" })).snapshot;
  const doneCountsOk = snap.state.running === false && snap.state.stats.ok === 2 && snap.state.stats.fail === 1 && snap.state.stats.web === 1;
  const uniquifiedLabelOk = snap.labels[0] === "report-real (1).pdf";
  const webPageMarkedOk = snap.counts[5] === 1 && snap.web.includes(1) && snap.reasons[1] === bg.M("webPage");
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

  const file = (idx, batchId = snap.batchId) => bg.send({ cmd: "showFile", idx, batchId });
  const missingRejected = !(await file(3)).ok && !(await file(1)).ok && !(await file(0, snap.batchId - 1)).ok;
  const revealedExactFile = (await file(0)).ok && shownIds.length === 2 && shownIds[1] === firstTwoIds[0];

  chrome.downloads.show = origShow;
  chrome.downloads.showDefaultFolder = origShowDefault;

  const retry = (idx, batchId = snap.batchId) => bg.send({ cmd: "retryOne", idx, batchId });
  const rejectedWrongTarget = !(await retry(0)).ok && !(await retry(1)).ok &&
    !(await retry(2, snap.batchId - 1)).ok && !(await retry(-1)).ok;
  const singleRetry = (await retry(2)).ok && !(await retry(2)).ok;
  await tick();
  bg.dropMemoryForColdReload();
  const mid = (await bg.send({ cmd: "getSnapshot" })).snapshot;
  const singleId = [...bg.getState().active.keys()][0];
  const singlePreserved = mid.batchId === snap.batchId && mid.counts.join() === "0,1,2,0,0,1" &&
    !mid.reasons[2] && !mid.state.failedItems.length && mid.state.folder === snap.state.folder &&
    bg.activeDownloads.get(singleId)?.url === urls[2];
  await bg.fireChanged({ id: singleId, state: { current: "complete" } });
  const recovered = (await bg.send({ cmd: "getState" })).state;
  const singleCompleted = !recovered.running && recovered.stats.ok === 3 && recovered.stats.web === 1 &&
    recovered.failed === 0 && !bg.local.dlResumeMeta;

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

  // 5. Pausing after all items are launched still transitions to "done" when in-flight downloads finish.
  await bg.send({
    cmd: "start",
    urls: ["https://example.com/p1.bin", "https://example.com/p2.bin"],
    concurrency: 2,
    delay: 0,
    subfolder: false,
  });
  await tick();
  const pausedIds = [...bg.getState().active.keys()];
  await bg.send({ cmd: "pause" });
  for (const id of pausedIds) {
    await bg.fireChanged({ id, state: { current: "complete" } });
  }
  await tick();
  const pausedCompletesCleanly =
    bg.getState().phase === "done" &&
    bg.getState().counts[2] === 2 &&
    !bg.local.dlResumeMeta;

  // 6. Cold-reload startup race: getState awaits slow storage.local resume load,
  //    and dismissResume cannot be clobbered by a slow in-flight read.
  await bg.send({
    cmd: "start",
    urls: ["https://example.com/race1.bin", "https://example.com/race2.bin"],
    concurrency: 1,
    delay: 0,
    subfolder: false,
  });
  await tick();
  delete bg.session.dlBatch;
  delete bg.session.dlMeta;
  bg.dropMemoryForColdReload();
  const origLocalGet = chrome.storage.local.get;
  chrome.storage.local.get = (keys) => new Promise((resolve) => setTimeout(() => resolve(origLocalGet(keys)), 35));
  const firstColdState = (await bg.send({ cmd: "getState" })).state;
  const coldResumeVisibleFirstCall = firstColdState.pendingResume === 2 && !firstColdState.running;

  bg.dropMemoryForColdReload();
  const slowRead = bg.reloadResume();
  await bg.send({ cmd: "dismissResume" });
  await slowRead;
  const dismissNotClobbered = (await bg.send({ cmd: "getState" })).state.pendingResume === 0;
  chrome.storage.local.get = origLocalGet;

  // 7. Corrupted statusB64 does not poison loadState, and canonical URL + uppercase MIME match during launch race.
  const origDownload = chrome.downloads.download;
  let heldCb = null;
  let heldId = null;
  chrome.downloads.download = (opts, cb) => {
    heldId = 999999;
    bg.activeDownloads.set(heldId, {
      id: heldId,
      url: "https://example.com/Upper.pdf",
      filename: "Upper.pdf",
      mime: "TEXT/HTML; charset=utf-8",
      exists: true,
    });
    heldCb = () => cb(heldId);
  };
  await bg.send({
    cmd: "start",
    urls: ["https://EXAMPLE.COM/Upper.pdf#page=2"],
    concurrency: 1,
    delay: 0,
    subfolder: true,
    folder: "Canon",
  });
  // Before downloads.download callback resolves, fire onDeterminingFilename with Chrome-canonicalized URL + uppercase MIME
  const raceSug = await bg.fireDetermining({
    id: heldId,
    url: "https://example.com/Upper.pdf",
    filename: "Upper.pdf",
    mime: "TEXT/HTML; charset=utf-8",
  });
  chrome.downloads.download = origDownload;
  if (heldCb) heldCb();
  await tick();
  const canonicalLaunchRaceOk =
    !!(raceSug && raceSug.filename === "Canon/Upper.pdf") &&
    bg.getState().web.has(0);
  await bg.send({ cmd: "stop" });

  const corruptMeta = JSON.parse(bg.session.dlMeta);
  corruptMeta.statusB64 = "!!!not-base64!!!";
  bg.session.dlMeta = JSON.stringify(corruptMeta);
  bg.dropMemoryForColdReload();
  const corruptRecovered = (await bg.send({ cmd: "getState" })).state.stats.total === 1;

  const dup = "https://example.com/file.pdf";
  await bg.send({
    cmd: "start", concurrency: 2,
    urls: [dup + "#one", "https://EXAMPLE.com/file.pdf#two", dup + "?v=2", dup + "?v=3"],
  });
  await tick();
  const batch = (await bg.send({ cmd: "getSnapshot" })).snapshot;
  const boundedCanonical = batch.urls.join() === [dup + "#one", dup + "?v=2", dup + "?v=3"].join() &&
    batch.counts.join() === "1,2,0,0,0,0";
  const id = [...bg.getState().active.keys()][0];
  await bg.fireChanged({ id, state: { current: "interrupted" }, error: { current: "NETWORK_FAILED" } });
  await bg.send({ cmd: "stop" });
  const stopped = (await bg.send({ cmd: "getState" })).state;
  const stopDistinct = stopped.stats.cancelled === 2 && stopped.failed === 1 && stopped.failedItems.length === 1;
  await retry(1, batch.batchId);
  await tick();
  await bg.send({ cmd: "stop" });
  const retryStopped = (await bg.send({ cmd: "getState" })).state;
  const retryCanStop = retryStopped.stats.cancelled === 2 && !retryStopped.running && !bg.local.dlResumeMeta;
  await bg.send({ cmd: "retry" });
  const onlyFailed = (await bg.send({ cmd: "getSnapshot" })).snapshot;
  const skippedCancelled = onlyFailed.urls.length === 1 && onlyFailed.urls[0] === dup + "#one";
  const lastId = [...bg.getState().active.keys()][0];
  await bg.fireChanged({ id: lastId, state: { current: "interrupted" }, error: { current: "USER_CANCELED" } });
  const cancelled = (await bg.send({ cmd: "getState" })).state;
  const userCancelled = cancelled.stats.cancelled === 1 && !cancelled.failed;
  await retry(0, onlyFailed.batchId);
  delete bg.session.dlBatch;
  delete bg.session.dlMeta;
  bg.dropMemoryForColdReload();
  const pending = (await bg.send({ cmd: "getState" })).state;
  const retryRestartOffered = pending.pendingResume === 1;
  await bg.send({ cmd: "resumeBatch" });
  const resumed = (await bg.send({ cmd: "getSnapshot" })).snapshot;
  const retriedOnlyTarget = resumed.urls.length === 1 && resumed.urls[0] === dup + "#one";
  await bg.send({ cmd: "stop" });

  const nextUrls = ["https://example.com/a.bin", "https://example.com/b.bin"];
  await bg.send({ cmd: "start", urls: nextUrls, concurrency: 1, delay: 0 });
  await tick();
  const liveState = (await bg.send({ cmd: "getState" })).state;
  const staleResults = [];
  for (const cmd of ["pause", "resume", "stop", "retry", "openFolder"]) {
    staleResults.push(await bg.send({ cmd, batchId: resumed.batchId }));
  }
  // A second window may still show the discarded resume prompt.
  staleResults.push(await bg.send({ cmd: "dismissResume" }));
  const staleRejected = liveState.batchId === bg.getState().batchId &&
    (await chrome.storage.local.get("dlResumeUrls")).dlResumeUrls?.batchId === liveState.batchId &&
    staleResults.every(r => r.ok === false) && bg.getState().phase === "running";
  await bg.send({ cmd: "pause", batchId: bg.getState().batchId });
  const firstPausedId = [...bg.getState().active.keys()][0];
  await bg.fireChanged({ id: firstPausedId, state: { current: "complete" } });
  await tick();
  delete bg.session.dlBatch;
  delete bg.session.dlMeta;
  bg.dropMemoryForColdReload();
  await bg.send({ cmd: "resumeBatch" });
  const afterRestart = (await bg.send({ cmd: "getSnapshot" })).snapshot;
  const noReplay = afterRestart.urls.length === 1 && afterRestart.urls[0] === nextUrls[1];
  await bg.send({ cmd: "stop" });

  let releaseCallback, earlyId;
  chrome.downloads.download = (opts, cb) => origDownload(opts, id => {
    earlyId = id;
    releaseCallback = () => cb(id);
  });
  await bg.send({ cmd: "start", urls: nextUrls.slice(0, 1), concurrency: 1, delay: 0 });
  await tick();
  await bg.fireChanged({ id: earlyId, state: { current: "interrupted" }, error: { current: "SERVER_FORBIDDEN" } });
  chrome.downloads.download = origDownload;
  releaseCallback();
  await tick();
  const earlyState = (await bg.send({ cmd: "getState" })).state;
  const earlySettled = !earlyState.running && earlyState.failed === 1;
  await bg.send({ cmd: "stop" });

  return JSON.stringify({
    staleRejected,
    noReplay,
    earlySettled,
    missingRejected,
    revealedExactFile,
    rejectedWrongTarget,
    singleRetry,
    singlePreserved,
    singleCompleted,
    boundedCanonical,
    stopDistinct,
    retryCanStop,
    skippedCancelled,
    userCancelled,
    retryRestartOffered,
    retriedOnlyTarget,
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
    pausedCompletesCleanly,
    coldResumeVisibleFirstCall,
    dismissNotClobbered,
    canonicalLaunchRaceOk,
    corruptRecovered,
    sessionBytes: bg.stats.sessionBytes,
    sessionWrites: bg.stats.sessionWrites,
  });
})()
