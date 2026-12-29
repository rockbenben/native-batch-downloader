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

  return JSON.stringify(out);
})()
