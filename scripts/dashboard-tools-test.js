(async () => {
  const search = document.getElementById("dashSearch");
  const out = {
    chipTotal: document.getElementById("total").textContent,
    chipActive: document.getElementById("activeCount").textContent,
    chipWait: document.getElementById("wait").textContent,
    chipOk: document.getElementById("ok").textContent,
    chipFail: document.getElementById("fail").textContent,
    copyFailedVisible: !document.getElementById("copyFailedBtn").hidden,
  };

  let finishWrite;
  let clipboardText;
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: (text) => {
      clipboardText = text;
      return new Promise((resolve) => { finishWrite = resolve; });
    } },
  });
  const copyVisible = document.getElementById("copyVisibleBtn");
  const copyFailed = document.getElementById("copyFailedBtn");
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

  copyFailed.click();
  out.failedCopied = clipboardText.split("\n").length;
  window.pushState({
    ...window.fakeFull, running: false, failed: 2,
    entries: {
      ...window.fakeFull.entries,
      "https://example.com/e.bin": { label: "e.bin", status: "fail" },
    },
  });
  await Promise.resolve();
  await Promise.resolve();
  finishWrite();
  await Promise.resolve();
  out.failedFeedback = copyFailed.textContent;
  out.openDefaultFolder = document.getElementById("dashFolderBtn").textContent;

  return JSON.stringify(out);
})()
