// background.js — MV3 batch download engine using immutable batch manifests
// (dlBatch) + compact columnar checkpoints (dlMeta) + incremental sync deltas.

const M = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

const STATE_V = 3;
const DEFAULT_CONCURRENCY = 6;
const WAIT = 0;
const ACTIVE = 1;
const OK = 2;
const FAIL = 3;
const BAD_NAME = /[\/\\:*?"<>|\x00-\x1f]|[. ]$|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

function sanitizeFolderPath(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return { ok: true, value: "" };
  const norm = trimmed.replace(/\\/g, "/");
  if (/^[a-zA-Z]:/.test(norm) || norm.startsWith("/")) return { ok: false, value: "" };
  const clean = norm.replace(/\/+$/, "");
  if (!clean || clean.length > 120) return { ok: false, value: "" };
  const parts = clean.split("/");
  for (const part of parts) {
    if (!part || part === "." || part === ".." || /^\s/.test(part) || BAD_NAME.test(part)) {
      return { ok: false, value: "" };
    }
  }
  return { ok: true, value: parts.join("/") };
}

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
const pendingDelta = new Set();

let persistTimer = null;
let broadcastTimer = null;
let mirrorTimer = null;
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

function decodeStatus(b64, len) {
  const u8 = new Uint8Array(len);
  if (!b64) return u8;
  const bin = atob(b64);
  const n = Math.min(len, bin.length);
  for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

function filenameFromUrl(url) {
  const schemeEnd = url.indexOf("://");
  if (schemeEnd === -1) return null;
  const pathStart = url.indexOf("/", schemeEnd + 3);
  if (pathStart === -1) return null;
  let end = url.length;
  const q = url.indexOf("?", pathStart);
  if (q !== -1 && q < end) end = q;
  const h = url.indexOf("#", pathStart);
  if (h !== -1 && h < end) end = h;
  const slash = url.lastIndexOf("/", end - 1);
  if (slash < pathStart) return null;
  const last = url.slice(slash + 1, end);
  if (!last) return null;
  try {
    const decoded = last.includes("%") ? decodeURIComponent(last) : last;
    return BAD_NAME.test(decoded) ? null : decoded;
  } catch {
    return null;
  }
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
    counts: [0, 0, 0, 0],
    failedHead: [],
    concurrency: DEFAULT_CONCURRENCY,
    delay: 0,
    folder: null,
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

let pendingResumePromise = readStorage(chrome.storage.local, ["dlResumeUrls", "dlResumeMeta"]).then((s) => {
  pendingResume = parseResume(s);
  return pendingResume;
});

function loadState() {
  if (state) return Promise.resolve(state);
  if (!statePromise) {
    statePromise = readStorage(chrome.storage.session, ["dlBatch", "dlMeta"]).then((stored) => {
      const batch = stored && stored.dlBatch;
      const meta = stored && stored.dlMeta;
      if (!batch || !meta || batch.v !== STATE_V || meta.v !== STATE_V || batch.batchId !== meta.batchId || !Array.isArray(batch.urls)) {
        state = blankState();
        return state;
      }
      const urls = batch.urls;
      const status = decodeStatus(meta.statusB64, urls.length);
      const counts = [0, 0, 0, 0];
      const failedHead = [];
      for (let i = 0; i < status.length; i++) {
        const s = status[i] <= FAIL ? status[i] : WAIT;
        status[i] = s;
        counts[s]++;
        if (s === FAIL && failedHead.length < 3) failedHead.push(i);
      }
      const labels = new Map();
      for (const [k, v] of Object.entries(meta.labels || {})) labels.set(Number(k), v);
      const reasons = new Map();
      for (const [k, v] of Object.entries(meta.reasons || {})) reasons.set(Number(k), v);
      const active = new Map();
      for (const pair of meta.active || []) active.set(Number(pair[0]), Number(pair[1]));
      state = {
        batchId: batch.batchId,
        phase: meta.phase || "idle",
        urls,
        status,
        labels,
        reasons,
        web: new Set((meta.web || []).map(Number)),
        cursor: Math.max(0, Math.min(urls.length, meta.cursor || 0)),
        active,
        counts,
        failedHead,
        concurrency: batch.concurrency || DEFAULT_CONCURRENCY,
        delay: batch.delay || 0,
        folder: batch.folder || null,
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
  if (next === FAIL && state.failedHead.length < 3 && !state.failedHead.includes(idx)) {
    state.failedHead.push(idx);
  }
  pendingDelta.add(idx);
}

function publicState() {
  return {
    running: isRunning(),
    paused: state.phase === "paused",
    concurrency: state.concurrency,
    stats: { total: state.urls.length, ok: state.counts[OK], fail: state.counts[FAIL] },
    failed: state.counts[FAIL],
    failedItems: state.failedHead.map((idx) => ({
      url: state.urls[idx],
      label: itemLabel(idx),
      reason: state.reasons.get(idx) || "",
      web: state.web.has(idx),
    })),
    pendingResume: pendingResume ? pendingResume.count : 0,
    folder: state.folder,
  };
}

function snapshotPayload() {
  return {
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

function scheduleMirror() {
  if (!isRunning() || unfinishedCount() === 0) {
    clearMirror();
    return;
  }
  if (mirrorTimer) return;
  mirrorTimer = setTimeout(() => {
    mirrorTimer = null;
    if (!isRunning() || unfinishedCount() === 0) {
      clearMirror();
      return;
    }
    writeStorage(chrome.storage.local, { dlResumeMeta: resumeMetaPayload() });
  }, 1000);
}

function clearMirror() {
  clearTimeout(mirrorTimer);
  mirrorTimer = null;
  pendingResume = null;
  removeStorage(chrome.storage.local, ["dlResumeUrls", "dlResumeMeta"]);
}

function markFail(idx, reason) {
  if (reason) state.reasons.set(idx, reason);
  setStatus(idx, FAIL);
}

function startDownload(idx) {
  const url = state.urls[idx];
  const filename = filenameFromUrl(url);
  const opts = { url, saveAs: false };
  if (filename && filename.includes(".")) opts.filename = filename;
  const myEpoch = epoch;
  launching.set(url, idx);

  chrome.downloads.download(opts, (downloadId) => {
    if (myEpoch !== epoch) {
      if (!chrome.runtime.lastError && downloadId != null) {
        chrome.downloads.cancel(downloadId, () => void chrome.runtime.lastError);
      }
      return;
    }
    launching.delete(url);
    if (chrome.runtime.lastError) {
      markFail(idx, chrome.runtime.lastError.message);
      onSettle();
      return;
    }
    state.active.set(downloadId, idx);
    setStatus(idx, ACTIVE);
    persist(false);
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
  scheduleMirror();
  broadcast(false);
}

function checkDone() {
  if (state.phase !== "running") return;
  if (state.active.size === 0 && launching.size === 0 && state.cursor >= state.urls.length) {
    state.phase = "done";
    clearMirror();
    persist(true);
    broadcast(true);
  }
}

function onSettle() {
  persist(false);
  scheduleMirror();
  broadcast(false);
  pump();
  checkDone();
}

function start({ urls, concurrency, delay, subfolder = false, folder = null }) {
  if (isRunning()) return false;
  const list = Array.isArray(urls) ? urls.slice() : [];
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
    counts: [list.length, 0, 0, 0],
    failedHead: [],
    concurrency: conc,
    delay: del,
    folder: targetFolder,
    lastSavedId: null,
    seq: 0,
  };

  pendingResume = null;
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

function stop() {
  if (!isRunning()) return;
  epoch++;
  clearNextLaunch();
  const abandoned = M("stopped");
  for (let i = state.cursor; i < state.urls.length; i++) markFail(i, abandoned);
  state.cursor = state.urls.length;
  for (const [id, idx] of state.active) {
    chrome.downloads.cancel(id, () => void chrome.runtime.lastError);
    markFail(idx, abandoned);
  }
  for (const idx of launching.values()) markFail(idx, abandoned);
  launching.clear();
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
  if (!delta.state || !state.active.has(delta.id)) return;
  const idx = state.active.get(delta.id);
  if (delta.state.current === "complete") {
    const myEpoch = epoch;
    chrome.downloads.search({ id: delta.id }, (items) => {
      if (myEpoch !== epoch || !state.active.has(delta.id)) return;
      const item = items && items[0];
      const saved = item && item.filename;
      const finalLabel = saved ? saved.split(/[\\/]/).pop() : null;
      if (finalLabel && finalLabel !== defaultLabel(idx)) state.labels.set(idx, finalLabel);
      if (item && (item.mime || "").startsWith("text/html")) state.web.add(idx);
      if (state.web.has(idx)) state.reasons.set(idx, M("webPage"));
      state.lastSavedId = delta.id;
      state.active.delete(delta.id);
      setStatus(idx, OK);
      onSettle();
    });
  } else if (delta.state.current === "interrupted") {
    state.active.delete(delta.id);
    const reason = (delta.error && delta.error.current) || M("interrupted");
    markFail(idx, reason);
    onSettle();
  }
});

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  loadState().then(() => {
    const idx = state.active.has(item.id) ? state.active.get(item.id) : launching.get(item.url);
    const ours = idx !== undefined;
    if (ours) {
      const base = (item.filename || "").split(/[\\/]/).pop();
      let changed = false;
      if (base && base !== defaultLabel(idx) && state.labels.get(idx) !== base) {
        state.labels.set(idx, base);
        changed = true;
      }
      if (item.mime && item.mime.startsWith("text/html") && !state.web.has(idx)) {
        state.web.add(idx);
        changed = true;
      }
      if (changed) {
        pendingDelta.add(idx);
        persist(false);
        broadcast(false);
      }
    }
    if (ours && state.folder) {
      suggest({ filename: `${state.folder}/${item.filename}`, conflictAction: "uniquify" });
    } else {
      suggest();
    }
  });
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

chrome.contextMenus.create(
  { id: "addlink", title: M("menuAddLink"), contexts: ["link"] },
  () => void chrome.runtime.lastError
);

chrome.contextMenus.onClicked.addListener(async (info) => {
  const url = info.linkUrl;
  if (!/^https?:\/\//i.test(url)) return;
  await loadState();
  const added = await updateDraft(async (lines) => {
    if (lines.includes(url)) return false;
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
    await loadState();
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
    } else if (msg.cmd === "retry") {
      const failed = [];
      for (let i = 0; i < state.urls.length; i++) {
        if (state.status[i] === FAIL) failed.push(state.urls[i]);
      }
      if (!isRunning() && failed.length) {
        start({
          urls: failed,
          concurrency: state.concurrency,
          delay: state.delay,
          subfolder: !!state.folder,
          folder: state.folder,
        });
      }
      sendResponse({ ok: true });
    } else if (msg.cmd === "resumeBatch") {
      const m = await pendingResumePromise;
      if (m && !isRunning()) {
        const seen = new Set();
        const urls = [];
        for (const idx of m.inflight) {
          const u = m.urls[idx];
          if (u && !seen.has(u)) { seen.add(u); urls.push(u); }
        }
        for (let i = m.cursor; i < m.urls.length; i++) {
          const u = m.urls[i];
          if (u && !seen.has(u)) { seen.add(u); urls.push(u); }
        }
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
      const openDefault = () => {
        if (chrome.downloads && typeof chrome.downloads.showDefaultFolder === "function") {
          chrome.downloads.showDefaultFolder();
        }
      };
      if (state.lastSavedId != null && chrome.downloads && typeof chrome.downloads.show === "function") {
        await new Promise((resolve) => {
          chrome.downloads.search({ id: state.lastSavedId }, (items) => {
            if (!chrome.runtime.lastError && items && items[0] && items[0].exists !== false) {
              chrome.downloads.show(state.lastSavedId);
            } else {
              openDefault();
            }
            resolve();
          });
        });
      } else {
        openDefault();
      }
      sendResponse({ ok: true });
    }
  })();
  return true;
});
