(() => {
  const pause = document.getElementById("popupPause");
  const resume = document.getElementById("popupResume");
  const retry = document.getElementById("retryBtn");
  const before = {
    pauseVisible: !pause.hidden,
    pauseText: pause.textContent,
    resumeHidden: resume.hidden,
    retryHidden: retry.hidden,
    urlsDisabled: document.getElementById("urls").disabled,
  };
  const stop = document.getElementById("stopBtn");
  window.pushState({ ...window.fakeState, batchId: "A" });
  stop.click();
  window.pushState({ ...window.fakeState, batchId: "B" });
  stop.click();
  const stopReset = !window.sent.some((m) => m.cmd === "stop");
  stop.click();
  pause.click();
  const batchTargeted = ["pause", "stop"].every(cmd =>
    window.sent.some(m => m.cmd === cmd && m.batchId === "B"));
  return JSON.stringify({ ...before, pauseSent: window.sent.some((m) => m.cmd === "pause"), stopReset, batchTargeted });
})()
