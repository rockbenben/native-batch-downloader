// background.js — MV3 batch download engine using immutable batch manifests
// (dlBatch) + compact columnar checkpoints (dlMeta) + incremental sync deltas.

if (typeof importScripts === "function") importScripts("ui-shared.js");
const { M, sanitizeFolderPath, filenameFromUrl, canonicalUrl, decodeStatus } = globalThis.NBD;

const STATE_V = 3;
const DEFAULT_CONCURRENCY = 6;
const WAIT = 0;
const ACTIVE = 1;
const OK = 2;
const FAIL = 3;
const CANCELLED = 4;
const WEB = 5;

chrome.action.setBadgeBackgroundColor({ color: "#f5b80c" });
chrome.action.setBadgeTextColor({ color: "#20242e" });

let state = null;
let statePromise = null;
let epoch = 0;
let nextLaunchTimer = null;
let lastLaunch = -Infinity;
// URLs whose chrome.downloads.download callback has not yet returned an id.
// Map<url, idx> reserves concurrency slots and lets onDeterminingFilename claim
// downloads that race ahead of the callback.
const launching = new Map();
// Keep terminal events only until the outstanding launch callbacks return IDs.
const earlyTerminal = new Map();
const pendingDelta = new Set();

let persistTimer = null;
let broadcastTimer = null;
let pendingResume = null;

function readStorage(area, keys) {
  return Promise.resolve(area.get(keys)).catch(() => ({}));
}

function writeStorage(area, items) {
  return Promise.resolve(area.set(items)).catch(() => {});
}

function removeStorage(area, keys) {
  return Promise.resolve(area.remove(keys)).catch(() => {});
}

function encodeStatus(u8) {
  let bin = "";
  for (let i = 0; i < u8.length; i += 8192) {
    bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  }
  return btoa(bin);
}

function defaultLabel(idx) {
  const url = state.urls[idx];
  return filenameFromUrl(url) || url;
}

function itemLabel(idx) {
  return state.labels.get(idx) || defaultLabel(idx);
}

function isRunning() {
  return state.phase === "running" || state.phase === "paused";
}

function blankState() {
  return {
    batchId: 0,
    phase: "idle", // idle | running | paused | done
    urls: [],
    status: new Uint8Array(0),
    labels: new Map(),
    reasons: new Map(),
    web: new Set(),
    cursor: 0,
    active: new Map(), // downloadId -> idx
    counts: [0, 0, 0, 0, 0, 0],
    failedHead: [],
    concurrency: DEFAULT_CONCURRENCY,
    delay: 0,
    folder: null,
    savedIds: [],
    lastSavedId: null,
    seq: 0,
  };
}

function parseResume(stored) {
  const urlsObj = stored && stored.dlResumeUrls;
  const meta = stored && stored.dlResumeMeta;
  if (!urlsObj || !meta || urlsObj.v !== STATE_V || meta.v !== STATE_V) return null;
  if (urlsObj.batchId !== meta.batchId || !Array.isArray(urlsObj.urls)) return null;
  const inflight = Array.isArray(meta.inflight) ? meta.inflight : [];
  const cursor = Math.max(0, Math.min(urlsObj.urls.length, meta.cursor || 0));
  const count = inflight.length + (urlsObj.urls.length - cursor);
  if (count <= 0) return null;
  return {
    batchId: meta.batchId,
    urls: urlsObj.urls,
    cursor,
    inflight,
    count,
    concurrency: meta.concurrency || DEFAULT_CONCURRENCY,
    delay: meta.delay || 0,
    folder: meta.folder || null,
  };
}

let pendingResumePromise = null;
let resumeGen = 0;

function loadPendingResume() {
  if (!pendingResumePromise) {
    const gen = resumeGen;
    pendingResumePromise = readStorage(chrome.storage.local, ["dlResumeUrls", "dlResumeMeta"]).then((s) => {
      if (gen === resumeGen) pendingResume = parseResume(s);
      return pendingResume;
    });
  }
  return pendingResumePromise;
}

function loadState() {
  if (state) return Promise.resolve(state);
  if (!statePromise) {
    statePromise = Promise.all([
      readStorage(chrome.storage.session, ["dlBatch", "dlMeta"]),
      loadPendingResume(),
    ]).then(([stored]) => {
      const batch = stored && stored.dlBatch;
      const meta = stored && stored.dlMeta;
      if (!batch || !meta || batch.v !== STATE_V || meta.v !== STATE_V || batch.batchId !== meta.batchId || !Array.isArray(batch.urls)) {
        state = blankState();
        return state;
      }
      const urls = batch.urls;
      const status = decodeStatus(meta.statusB64, urls.length);
      const counts = [0, 0, 0, 0, 0, 0];
      const failedHead = [];
      const web = new Set((meta.web || []).map(Number));
      const reasons = new Map();
      for (const [k, v] of Object.entries(meta.reasons || {})) reasons.set(Number(k), v);
      const stopped = M("stopped");
      for (let i = 0; i < status.length; i++) {
        let s = status[i] <= WEB ? status[i] : WAIT;
        if (s === OK && web.has(i)) s = WEB;
        if (s === FAIL && (reasons.get(i) === stopped || reasons.get(i) === "USER_CANCELED")) {
          s = CANCELLED;
          reasons.delete(i);
          web.delete(i);
        }
        status[i] = s;
        counts[s]++;
        if (s === FAIL && failedHead.length < 3) failedHead.push(i);
      }
      const labels = new Map();
      for (const [k, v] of Object.entries(meta.labels || {})) labels.set(Number(k), v);
      const active = new Map();
      for (const pair of meta.active || []) active.set(Number(pair[0]), Number(pair[1]));
      state = {
        batchId: batch.batchId,
        phase: meta.phase || "idle",
        urls,
        status,
        labels,
        reasons,
        web,
        cursor: Math.max(0, Math.min(urls.length, meta.cursor || 0)),
        active,
        counts,
        failedHead,
        concurrency: batch.concurrency || DEFAULT_CONCURRENCY,
        delay: batch.delay || 0,
        folder: batch.folder || null,
        savedIds: Array.isArray(meta.savedIds) ? meta.savedIds : [],
        lastSavedId: typeof meta.lastSavedId === "number" ? meta.lastSavedId : null,
        seq: meta.seq || 0,
      };
      return state;
    });
  }
  return statePromise;
}

function serializeMeta() {
  return {
    v: STATE_V,
    batchId: state.batchId,
    phase: state.phase,
    cursor: state.cursor,
    statusB64: encodeStatus(state.status),
    labels: Object.fromEntries(state.labels),
    reasons: Object.fromEntries(state.reasons),
    web: [...state.web],
    active: [...state.active.entries()],
    savedIds: state.savedIds,
    lastSavedId: state.lastSavedId,
    seq: state.seq,
  };
}

function persist(immediate = false) {
  if (!immediate) {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      writeStorage(chrome.storage.session, { dlMeta: serializeMeta() });
    }, 200);
    return;
  }
  clearTimeout(persistTimer);
  persistTimer = null;
  writeStorage(chrome.storage.session, { dlMeta: serializeMeta() });
}

function setStatus(idx, next) {
  const prev = state.status[idx];
  if (prev === next) return;
  state.counts[prev]--;
  state.counts[next]++;
  state.status[idx] = next;
  if (next === CANCELLED || next === FAIL) state.web.delete(idx);
  if (next === FAIL && state.failedHead.length < 3 && !state.failedHead.includes(idx)) {
    state.failedHead.push(idx);
  }
  pendingDelta.add(idx);
}

function publicState() {
  return {
    batchId: state.batchId,
    running: isRunning(),
    paused: state.phase === "paused",
    concurrency: state.concurrency,
    stats: {
      total: state.urls.length,
      ok: state.counts[OK],
      fail: state.counts[FAIL],
      cancelled: state.counts[CANCELLED],
      web: state.counts[WEB],
    },
    failed: state.counts[FAIL],
    failedItems: state.failedHead.map((idx) => ({
      url: state.urls[idx],
      label: itemLabel(idx),
      reason: state.reasons.get(idx) || "",
      web: state.web.has(idx),
    })),
    pendingResume: !isRunning() && pendingResume ? pendingResume.count : 0,
    folder: state.folder,
  };
}

function snapshotPayload() {
  // Older v3 batches recorded only the last download ID.
  const missingIds = [];
  for (let i = 0; i < state.status.length; i++) {
    if (state.status[i] === OK && state.savedIds[i] == null) missingIds.push(i);
  }
  return {
    missingIds,
    batchId: state.batchId,
    seq: state.seq,
    state: publicState(),
    urls: state.urls,
    statusB64: encodeStatus(state.status),
    labels: Object.fromEntries(state.labels),
    reasons: Object.fromEntries(state.reasons),
    web: [...state.web],
    counts: state.counts.slice(),
  };
}

function updateBadge() {
  const remaining = state.counts[WAIT] + state.counts[ACTIVE];
  const running = isRunning();
  const paused = state.phase === "paused";
  const text = running ? (paused ? "II" : remaining > 999 ? "999+" : String(remaining)) : "";
  chrome.action.setBadgeText({ text });
  chrome.action.setTitle({ title: paused ? M("paused") : M("extName") });
}

function broadcastNow() {
  updateBadge();
  const changes = [];
  if (pendingDelta.size > 0) {
    for (const idx of pendingDelta) {
      changes.push([
        idx,
        state.status[idx],
        state.labels.get(idx) || null,
        state.reasons.get(idx) || null,
        state.web.has(idx) ? 1 : 0,
      ]);
    }
    pendingDelta.clear();
  }
  state.seq++;
  chrome.runtime
    .sendMessage({
      evt: "sync",
      batchId: state.batchId,
      seq: state.seq,
      state: publicState(),
      changes,
    })
    .catch(() => {});
}

function broadcast(immediate = false) {
  if (immediate || !isRunning()) {
    clearTimeout(broadcastTimer);
    broadcastTimer = null;
    broadcastNow();
    return;
  }
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    broadcastNow();
  }, 150);
}

function unfinishedCount() {
  return (state.urls.length - state.cursor) + state.active.size + launching.size;
}

function resumeMetaPayload() {
  return {
    v: STATE_V,
    batchId: state.batchId,
    cursor: state.cursor,
    inflight: [...state.active.values(), ...launching.values()],
    concurrency: state.concurrency,
    delay: state.delay,
    folder: state.folder,
  };
}

function clearMirror() {
  resumeGen++;
  pendingResume = null;
  pendingResumePromise = Promise.resolve(null);
  removeStorage(chrome.storage.local, ["dlResumeUrls", "dlResumeMeta"]);
}

function markFail(idx, reason) {
  if (reason) state.reasons.set(idx, reason);
  setStatus(idx, FAIL);
}

function startDownload(idx, retrying = false) {
  const url = state.urls[idx];
  const filename = filenameFromUrl(url);
  const opts = { url, saveAs: false };
  if (filename && filename.includes(".")) opts.filename = filename;
  const myEpoch = epoch;
  const launchKey = canonicalUrl(url);
  launching.set(launchKey, idx);

  chrome.downloads.download(opts, (downloadId) => {
    if (myEpoch !== epoch) {
      if (!chrome.runtime.lastError && downloadId != null) {
        chrome.downloads.cancel(downloadId, () => void chrome.runtime.lastError);
      }
      return;
    }
    launching.delete(launchKey);
    const terminal = earlyTerminal.get(downloadId);
    earlyTerminal.delete(downloadId);
    if (!launching.size) earlyTerminal.clear();
    if (chrome.runtime.lastError) {
      markFail(idx, chrome.runtime.lastError.message);
      onSettle();
      return;
    }
    state.active.set(downloadId, idx);
    setStatus(idx, ACTIVE);
    if (terminal) {
      settleDownload(terminal);
      return;
    }
    persist(retrying);
    broadcast(false);
  });
}

function clearNextLaunch() {
  if (nextLaunchTimer) {
    clearTimeout(nextLaunchTimer);
    nextLaunchTimer = null;
  }
}

function scheduleNextLaunch(wait) {
  if (nextLaunchTimer) return;
  const myEpoch = epoch;
  nextLaunchTimer = setTimeout(() => {
    nextLaunchTimer = null;
    if (myEpoch !== epoch) return;
    pump();
    checkDone();
  }, wait);
}

function pump() {
  if (state.phase !== "running") return;
  while (state.active.size + launching.size < state.concurrency && state.cursor < state.urls.length) {
    if (state.delay > 0) {
      const wait = lastLaunch + state.delay - Date.now();
      if (wait > 0) {
        scheduleNextLaunch(wait);
        break;
      }
      lastLaunch = Date.now();
    }
    startDownload(state.cursor++);
  }
  persist(false);
  broadcast(false);
}

function checkDone() {
  if (!isRunning()) return;
  if (state.active.size === 0 && launching.size === 0 && state.cursor >= state.urls.length) {
    state.phase = "done";
    clearMirror();
    persist(true);
    broadcast(true);
  }
}

function onSettle() {
  persist(false);
  // Launching only moves unfinished items from the queue into flight. Checkpoint
  // the small cursor/inflight record as soon as an item leaves that set.
  if (unfinishedCount()) writeStorage(chrome.storage.local, { dlResumeMeta: resumeMetaPayload() });
  broadcast(false);
  pump();
  checkDone();
}

function start({ urls, concurrency, delay, subfolder = false, folder = null }) {
  if (isRunning() || !Array.isArray(urls)) return false;
  const seen = new Set();
  const list = [];
  for (const url of urls) {
    const key = canonicalUrl(url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    list.push(url);
  }
  if (!list.length) return false;
  epoch++;
  clearNextLaunch();
  launching.clear();
  pendingDelta.clear();
  lastLaunch = -Infinity;

  const d = new Date();
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const nextBatchId = Math.max(Date.now(), (state.batchId || 0) + 1);
  const conc = Math.max(1, Math.min(200, concurrency || DEFAULT_CONCURRENCY));
  const del = Math.max(0, Math.min(10000, delay || 0));
  const parsedFolder = folder ? sanitizeFolderPath(folder) : { ok: true, value: "" };
  const customFolder = parsedFolder.ok && parsedFolder.value ? parsedFolder.value : null;
  const targetFolder = (subfolder !== false && customFolder)
    ? customFolder
    : (subfolder ? `BatchDL/${ymd}` : null);

  state = {
    batchId: nextBatchId,
    phase: "running",
    urls: list,
    status: new Uint8Array(list.length),
    labels: new Map(),
    reasons: new Map(),
    web: new Set(),
    cursor: 0,
    active: new Map(),
    counts: [list.length, 0, 0, 0, 0, 0],
    failedHead: [],
    concurrency: conc,
    delay: del,
    folder: targetFolder,
    savedIds: [],
    lastSavedId: null,
    seq: 0,
  };

  resumeGen++;
  pendingResume = null;
  pendingResumePromise = Promise.resolve(null);
  writeStorage(chrome.storage.session, {
    dlBatch: { v: STATE_V, batchId: nextBatchId, urls: list, concurrency: conc, delay: del, folder: targetFolder },
    dlMeta: serializeMeta(),
  });
  writeStorage(chrome.storage.local, {
    dlResumeUrls: { v: STATE_V, batchId: nextBatchId, urls: list },
    dlResumeMeta: resumeMetaPayload(),
  });
  broadcast(true);
  pump();
  return true;
}

function retryOne(idx) {
  if (state.phase !== "done" || (state.status[idx] !== FAIL && state.status[idx] !== CANCELLED)) return false;
  state.phase = "running";
  state.reasons.delete(idx);
  state.web.delete(idx);
  state.labels.delete(idx);
  setStatus(idx, WAIT);
  state.failedHead = [];
  for (let i = 0; i < state.status.length && state.failedHead.length < 3; i++) {
    if (state.status[i] === FAIL) state.failedHead.push(i);
  }
  startDownload(idx, true);
  writeStorage(chrome.storage.local, {
    dlResumeUrls: { v: STATE_V, batchId: state.batchId, urls: state.urls },
    dlResumeMeta: resumeMetaPayload(),
  });
  broadcast(true);
  return true;
}

function revealDownload(id) {
  if (!Number.isInteger(id) || !chrome.downloads?.show) return false;
  const batchId = state.batchId;
  return new Promise((resolve) => {
    chrome.downloads.search({ id }, (items) => {
      const file = items?.[0];
      if (chrome.runtime.lastError || batchId !== state.batchId || !file || file.exists === false) {
        resolve(false);
        return;
      }
      chrome.downloads.show(id);
      resolve(true);
    });
  });
}

function stop() {
  if (!isRunning()) return;
  epoch++;
  clearNextLaunch();
  for (let i = state.cursor; i < state.urls.length; i++) setStatus(i, CANCELLED);
  state.cursor = state.urls.length;
  for (const [id, idx] of state.active) {
    chrome.downloads.cancel(id, () => void chrome.runtime.lastError);
    setStatus(idx, CANCELLED);
  }
  for (const idx of launching.values()) setStatus(idx, CANCELLED);
  launching.clear();
  earlyTerminal.clear();
  state.active.clear();
  state.phase = "done";
  clearMirror();
  persist(true);
  broadcast(true);
}

function pause() {
  if (state.phase !== "running") return;
  state.phase = "paused";
  clearNextLaunch();
  persist(true);
  broadcast(true);
}

function resume() {
  if (state.phase !== "paused") return;
  state.phase = "running";
  persist(true);
  broadcast(true);
  pump();
  checkDone();
}

chrome.downloads.onChanged.addListener(async (delta) => {
  await loadState();
  if (delta.state?.current !== "complete" && delta.state?.current !== "interrupted") return;
  if (state.active.has(delta.id)) settleDownload(delta);
  else if (launching.size) earlyTerminal.set(delta.id, delta);
});

function settleDownload(delta) {
  const idx = state.active.get(delta.id);
  if (delta.state.current === "complete") {
    const myEpoch = epoch;
    chrome.downloads.search({ id: delta.id }, (items) => {
      if (myEpoch !== epoch || !state.active.has(delta.id)) return;
      const item = items && items[0];
      const saved = item && item.filename;
      const finalLabel = saved ? saved.split(/[\\/]/).pop() : null;
      if (finalLabel && finalLabel !== defaultLabel(idx)) state.labels.set(idx, finalLabel);
      if (item && (item.mime || "").toLowerCase().startsWith("text/html")) state.web.add(idx);
      state.active.delete(delta.id);
      if (state.web.has(idx)) {
        state.reasons.set(idx, M("webPage"));
        setStatus(idx, WEB);
      } else {
        state.savedIds[idx] = delta.id;
        state.lastSavedId = delta.id;
        setStatus(idx, OK);
      }
      onSettle();
    });
  } else if (delta.state.current === "interrupted") {
    state.active.delete(delta.id);
    const reason = (delta.error && delta.error.current) || M("interrupted");
    if (reason === "USER_CANCELED") setStatus(idx, CANCELLED);
    else markFail(idx, reason);
    onSettle();
  }
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  loadState()
    .then(() => {
      const idx = state.active.has(item.id)
        ? state.active.get(item.id)
        : launching.get(canonicalUrl(item.url));
      const ours = idx !== undefined;
      if (ours) {
        const base = (item.filename || "").split(/[\\/]/).pop();
        let changed = false;
        if (base && base !== defaultLabel(idx) && state.labels.get(idx) !== base) {
          state.labels.set(idx, base);
          changed = true;
        }
        if (item.mime && item.mime.toLowerCase().startsWith("text/html") && !state.web.has(idx)) {
          state.web.add(idx);
          changed = true;
        }
        if (changed) {
          pendingDelta.add(idx);
          persist(false);
          broadcast(false);
        }
      }
      if (ours && state.folder && item.filename) {
        suggest({ filename: `${state.folder}/${item.filename}`, conflictAction: "uniquify" });
      } else {
        suggest();
      }
    })
    .catch(() => suggest());
  return true;
});

const draftLines = (draft) => draft.split("\n").map((line) => line.trim()).filter(Boolean);
let draftUpdate = Promise.resolve();

function updateDraft(change) {
  const update = draftUpdate.then(async () => {
    const { draft = "" } = await readStorage(chrome.storage.local, "draft");
    return change(draftLines(draft));
  });
  draftUpdate = update.catch(() => {});
  return update;
}

function ensureContextMenu() {
  chrome.contextMenus.create(
    { id: "addlink", title: M("menuAddLink"), contexts: ["link"] },
    () => void chrome.runtime.lastError
  );
}

if (chrome.runtime.onInstalled && chrome.runtime.onStartup) {
  chrome.runtime.onInstalled.addListener(ensureContextMenu);
  chrome.runtime.onStartup.addListener(ensureContextMenu);
} else {
  ensureContextMenu();
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  const url = info.linkUrl;
  const key = canonicalUrl(url);
  if (!key) return;
  await loadState();
  const added = await updateDraft(async (lines) => {
    if (lines.some((line) => canonicalUrl(line) === key)) return false;
    lines.push(url);
    await writeStorage(chrome.storage.local, { draft: lines.join("\n") });
    return true;
  });
  if (!isRunning() && added) {
    chrome.action.setBadgeText({ text: "+" });
    setTimeout(() => {
      if (!isRunning()) chrome.action.setBadgeText({ text: "" });
    }, 900);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (!msg || typeof msg !== "object") {
        sendResponse({ ok: false });
        return;
      }
      await loadState();
      if (msg.batchId != null && msg.batchId !== state.batchId &&
          ["stop", "pause", "resume", "retry", "openFolder"].includes(msg.cmd)) {
        sendResponse({ ok: false });
        return;
      }
      if (msg.cmd === "start") {
        const ok = start(msg);
        if (ok && msg.draft) {
          const submitted = draftLines(msg.draft);
          await updateDraft((lines) => {
            if (!submitted.every((line, index) => line === lines[index])) return;
            const remaining = lines.slice(submitted.length);
            return remaining.length
              ? writeStorage(chrome.storage.local, { draft: remaining.join("\n") })
              : removeStorage(chrome.storage.local, "draft");
          }).catch(console.error);
        }
        sendResponse({ ok });
      } else if (msg.cmd === "stop") {
        stop();
        sendResponse({ ok: true });
      } else if (msg.cmd === "pause") {
        pause();
        sendResponse({ ok: true });
      } else if (msg.cmd === "resume") {
        resume();
        sendResponse({ ok: true });
      } else if (msg.cmd === "retryOne" || msg.cmd === "showFile") {
        const { batchId, idx } = msg;
        const valid = batchId === state.batchId && Number.isInteger(idx) && idx >= 0 && idx < state.urls.length;
        if (!valid) sendResponse({ ok: false });
        else if (msg.cmd === "retryOne") sendResponse({ ok: retryOne(idx) });
        else sendResponse({ ok: state.status[idx] === OK && await revealDownload(state.savedIds[idx]) });
      } else if (msg.cmd === "retry") {
        const failed = [];
        for (let i = 0; i < state.urls.length; i++) {
          if (state.status[i] === FAIL) failed.push(state.urls[i]);
        }
        const ok = !isRunning() && failed.length
          ? start({
              urls: failed,
              concurrency: state.concurrency,
              delay: state.delay,
              subfolder: !!state.folder,
              folder: state.folder,
            })
          : false;
        sendResponse({ ok });
      } else if (msg.cmd === "resumeBatch") {
        const m = await loadPendingResume();
        if (m && !isRunning()) {
          const urls = m.inflight.map((idx) => m.urls[idx]).concat(m.urls.slice(m.cursor));
          clearMirror();
          if (urls.length) {
            start({
              urls,
              concurrency: m.concurrency,
              delay: m.delay,
              subfolder: !!m.folder,
              folder: m.folder || null,
            });
          }
        }
        sendResponse({ ok: true });
      } else if (msg.cmd === "dismissResume") {
        // A stale prompt must never delete a running batch's recovery record.
        if (isRunning()) {
          sendResponse({ ok: false });
          return;
        }
        clearMirror();
        broadcast(true);
        sendResponse({ ok: true });
      } else if (msg.cmd === "getState") {
        sendResponse({ state: publicState() });
        if (state.phase === "running" && state.active.size === 0 && launching.size === 0 && state.cursor < state.urls.length) {
          pump();
        }
      } else if (msg.cmd === "getSnapshot") {
        sendResponse({ snapshot: snapshotPayload() });
      } else if (msg.cmd === "openFolder") {
        if (!await revealDownload(state.lastSavedId)) chrome.downloads?.showDefaultFolder?.();
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false });
      }
    } catch (err) {
      console.error(err);
      sendResponse({ ok: false });
    }
  })();
  return true;
});
