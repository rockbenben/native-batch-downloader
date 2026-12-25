(async () => {
  const snapCount = () => window.sent.filter((m) => m.cmd === "getSnapshot").length;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let hidden = false;
  Object.defineProperty(document, "hidden", { get: () => hidden, configurable: true });

  // Seed a 2-item running batch via snapshot
  const seed = {
    running: true, paused: false,
    stats: { total: 2, ok: 0, fail: 0 }, failed: 0, pendingResume: 0, folder: null,
    entries: {
      "https://example.com/a.txt": { label: "a.txt", status: "wait" },
      "https://example.com/b.txt": { label: "b.txt", status: "wait" },
    },
  };
  window.pushState(seed);
  await sleep(400);
  const afterSeed = snapCount();

  // 1. Sequential delta stream applies in-memory with ZERO getSnapshot round-trips!
  window.pushDelta({
    batchId: 2,
    seq: 2,
    state: { running: true, paused: false, stats: { total: 2, ok: 1, fail: 0 }, failed: 0, pendingResume: 0, folder: null },
    changes: [[0, 2, null, null, 0]],
  });
  const afterDeltaSnaps = snapCount() - afterSeed;
  const okAfterDelta = document.querySelector("#ok").textContent;

  // 2. Hidden tab skips rendering & snapshot fetches, then resyncs once when visible again.
  hidden = true;
  window.fakeFull = {
    running: false, paused: false,
    stats: { total: 2, ok: 2, fail: 0 }, failed: 0, pendingResume: 0, folder: null,
    entries: {
      "https://example.com/a.txt": { label: "a.txt", status: "ok" },
      "https://example.com/b.txt": { label: "b.txt", status: "ok" },
    },
  };
  window.pushDelta({
    batchId: 2,
    seq: 3,
    state: { running: false, paused: false, stats: { total: 2, ok: 2, fail: 0 }, failed: 0, pendingResume: 0, folder: null },
    changes: [[1, 2, null, null, 0]],
  });
  const snapsWhileHidden = snapCount() - afterSeed;

  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  await sleep(50);
  const snapsAfterVisible = snapCount() - afterSeed;

  return JSON.stringify({
    afterDeltaSnaps,
    okAfterDelta,
    snapsWhileHidden,
    snapsAfterVisible,
    rows: document.querySelectorAll(".row").length,
    finalOk: document.querySelector("#ok").textContent,
  });
})()
