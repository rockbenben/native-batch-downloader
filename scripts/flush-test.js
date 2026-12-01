(async () => {
  const ta = document.getElementById("urls");
  const results = {};
  // make visibilityState controllable, count session writes
  let vis = "visible";
  Object.defineProperty(document, "visibilityState", { get: () => vis, configurable: true });
  const rawSet = chrome.storage.local.set;
  let writes = 0;
  chrome.storage.local.set = (o) => { writes++; return rawSet(o); };
  const hide = () => { vis = "hidden"; document.dispatchEvent(new Event("visibilitychange")); vis = "visible"; };

  // 1. pending debounce + popup hides -> flushed immediately (no 250ms wait)
  ta.value = "https://flush.example.com/a.zip";
  ta.dispatchEvent(new Event("input"));
  hide(); // within the debounce window
  results.flushedImmediately = window.fakeLocal.draft === ta.value;
  results.writesAfterFlush = writes;

  // 2. hide again with nothing pending -> no extra write
  hide();
  results.noRedundantWrite = writes === results.writesAfterFlush;

  // 3. start commits -> hide must NOT resurrect the cleared draft
  ta.dispatchEvent(new Event("input")); // re-arm debounce
  document.getElementById("startBtn").click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const writesAfterStart = writes;
  hide();
  results.noResurrectionAfterStart = ta.value === "" && writes === writesAfterStart;

  // 4. debounce still works on its own (timer nulls itself, flush stays quiet)
  return new Promise((r) => {
    ta.value = "https://later.example.com/b.zip";
    ta.dispatchEvent(new Event("input"));
    setTimeout(() => {
      results.debouncedSaveStillWorks = window.fakeLocal.draft === ta.value;
      const w = writes;
      hide(); // timer already fired and nulled itself -> no write
      results.timerSelfNulls = writes === w;
      r(JSON.stringify(results));
    }, 400);
  });
})()
