(async () => {
  const search = document.getElementById("dashSearch");
  const stopBtn = document.getElementById("stopBtn");
  const out = {
    chipTotal: document.getElementById("total").textContent,
    chipActive: document.getElementById("activeCount").textContent,
    chipWait: document.getElementById("wait").textContent,
    chipOk: document.getElementById("ok").textContent,
    chipFail: document.getElementById("fail").textContent,
  };

  out.percent = document.getElementById("percent").innerText;
  window.pushDelta({ seq: 2, state: { ...window.fakeFull, paused: true } });
  out.pauseExplained = document.querySelector(".dash-lead").innerText.includes("downloads already running will finish");
  window.pushDelta({ seq: 3, state: window.fakeFull });
  out.pauseCleared = document.getElementById("pausedNote").hidden;

  let finishWrite;
  let clipboardText;
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: (text) => {
      clipboardText = text;
      return new Promise((resolve) => { finishWrite = resolve; });
    } },
  });
  const copyVisible = document.getElementById("copyVisibleBtn");
  copyVisible.click();
  out.visibleCopied = clipboardText.split("\n").length;

  search.value = "403";
  search.dispatchEvent(new Event("input"));
  out.searchRows = document.querySelectorAll(".row").length;
  finishWrite();
  await Promise.resolve();
  out.visibleFeedback = copyVisible.textContent;

  search.value = "nonexistent-xyz";
  search.dispatchEvent(new Event("input"));
  out.noMatchRows = document.querySelectorAll(".row").length;
  out.noMatchMsg = !document.getElementById("empty").hidden;

  search.value = "";
  search.dispatchEvent(new Event("input"));
  document.querySelector('[data-f="fail"]').click();
  out.failFilterRows = document.querySelectorAll(".row").length;

  // Merged copy button switches context to copy failed links when on fail filter.
  copyVisible.click();
  out.failedCopied = clipboardText.split("\n").length;
  finishWrite();
  await Promise.resolve();
  out.failedFeedback = copyVisible.textContent;

  // Inline two-click stop confirm on dashboard too.
  stopBtn.click();
  out.stopArmed = stopBtn.textContent === "Confirm stop" && !window.sent.some((m) => m.cmd === "stop");
  stopBtn.click();
  out.stopSent = window.sent.some((m) => m.cmd === "stop");

  // Once finished with 0 active / 0 wait, those transient filter chips hide automatically.
  window.pushState({
    ...window.fakeFull, running: false, stats: { total: 3, ok: 1, fail: 2 }, failed: 2,
    entries: {
      "https://example.com/c.pdf": { label: "c.pdf", status: "ok" },
      "https://example.com/d.bin": { label: "d.bin", status: "fail", reason: "HTTP 403 Forbidden" },
      "https://example.com/e.bin": { label: "e.bin", status: "fail" },
    },
  });
  await Promise.resolve();
  await Promise.resolve();
  out.transientHiddenWhenDone =
    document.querySelector('[data-f="active"]').hidden &&
    document.querySelector('[data-f="wait"]').hidden;
  out.openDefaultFolder = document.getElementById("dashFolderBtn").textContent;
  out.newBatchResetsView = document.querySelector('[data-f="all"]').getAttribute("aria-pressed") === "true" &&
    document.querySelectorAll(".row").length === 3;

  document.querySelector('[data-f="all"]').click();
  const failures = document.getElementById("failureCount");
  out.failureLabel = failures.innerText;
  failures.click();
  out.failedFiles = [...document.querySelectorAll(".row .lb")].map(el => el.innerText).join(",");
  document.querySelector(".row .rs").click();
  const dialog = document.querySelector("dialog");
  out.errorDetails = dialog.open && dialog.innerText.includes("d.bin") && dialog.innerText.includes("HTTP 403 Forbidden");
  dialog.querySelector("button").click();
  out.errorClosed = !dialog.open;

  search.value = "403";
  search.dispatchEvent(new Event("input"));
  document.querySelector(".row .file-action").click();
  out.retryTarget = window.sent.some(m => m.cmd === "retryOne" && m.batchId === 2 && m.idx === 1);
  await Promise.resolve();
  await Promise.resolve();
  out.retryResetsView = search.value === "" && document.querySelectorAll(".row").length === 3;

  window.rejectedCommands = ["showFile"];
  document.querySelector(".row .file-action").click();
  await Promise.resolve();
  out.revealTarget = window.sent.some(m => m.cmd === "showFile" && m.batchId === 2 && m.idx === 0);
  out.revealMissing = dialog.open && dialog.innerText.includes("c.pdf") && dialog.innerText.includes("File not found");
  dialog.close();

  const mixed = {
    running: false, stats: { total: 3, ok: 1, fail: 0, cancelled: 1, web: 1 }, failed: 0,
    entries: {
      "https://example.com/a.pdf": { label: "a.pdf", status: "ok" },
      "https://example.com/b.bin": { label: "b.bin", status: "cancelled", reason: "Stopped" },
      "https://example.com/c.html": { label: "c.html", status: "web", web: true, reason: "Web page" },
    },
  };
  window.pushState(mixed);
  await Promise.resolve();
  await Promise.resolve();
  document.getElementById("webCount").click();
  out.webFilter = document.getElementById("dashRetry").hidden &&
    document.querySelector(".row .lb").innerText === "c.html" && document.querySelector(".row .file-action").hidden;
  document.getElementById("cancelledCount").click();
  out.cancelledFilter = document.querySelector(".row .lb").innerText === "b.bin" &&
    document.querySelector(".row .file-action").title === "Retry file";
  window.pushDelta({
    seq: 2, state: { ...mixed, running: true, stats: { total: 3, ok: 1, fail: 0, web: 1 } },
    changes: [[1, 1, "b.bin", null, 0]],
  });
  out.clearedReason = document.querySelectorAll(".row").length === 3 &&
    document.querySelectorAll(".row .rs")[1].hidden && document.querySelectorAll(".row .file-action")[1].hidden;

  // Neither a pending confirmation nor clipboard writes belong to the next batch.
  document.querySelector(".row .cp").click();
  const finishRow = finishWrite;
  copyVisible.click();
  stopBtn.click();
  const next = { ...mixed, running: true };
  window.pushState(next);
  await new Promise(resolve => setTimeout(resolve, 350));
  finishRow();
  finishWrite();
  await Promise.resolve();
  out.newBatchStopSafe = stopBtn.textContent === "Stop";
  out.newBatchCopyClean = !document.querySelector(".row.copied") && copyVisible.textContent === "Copy visible · 3";

  // A snapshot taken on pause arrives after a live update from the same batch.
  const send = chrome.runtime.sendMessage;
  let release;
  chrome.runtime.sendMessage = (msg, cb) => send(msg, response => {
    if (msg.cmd === "getSnapshot") release = () => cb(response);
    else cb(response);
  });
  document.getElementById("pauseBtn").click();
  await Promise.resolve();
  chrome.runtime.sendMessage = send;
  out.commandScoped = window.sent.some(m => m.cmd === "pause" && m.batchId === 4);
  window.pushDelta({
    seq: 2, state: { ...next, stats: { total: 3, ok: 2, fail: 0, web: 1 } },
    changes: [[1, 2, "b.bin", null, 0]],
  });
  release();
  await Promise.resolve();
  out.latestProgress = document.getElementById("ok").textContent;

  return JSON.stringify(out);
})()
