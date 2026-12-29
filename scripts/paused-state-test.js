(() => {
  // A paused batch must freeze the conveyor belt animation. The running
  // animation is :has()-scoped, which out-specifies a plain `.paused` class —
  // verify `.paused` cleanly overrides it.
  const readBelt = () =>
    getComputedStyle(document.querySelector(".belt .fill"), "::after").animationName;
  const runningBelt = readBelt();
  window.pushState({
    running: true,
    paused: true,
    stats: { total: 2, ok: 0, fail: 0 },
    failed: 0,
    failedItems: [],
    log: [],
    dropped: 0,
    pendingResume: 0,
  });
  return new Promise((resolve) =>
    setTimeout(() => {
      resolve(
        JSON.stringify({
          runningBelt,
          pausedNote: document.querySelector("#stageSub").innerText.trim(),
          pausedBelt: readBelt(),
          bodyPaused: document.body.classList.contains("paused"),
        })
      );
    }, 120)
  );
})()
