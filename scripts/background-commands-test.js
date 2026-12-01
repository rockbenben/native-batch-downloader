(async () => {
  const submitted = "https://example.com/previous.zip";
  const next = "https://example.com/next.zip";
  const send = window.__bg.send;
  const draft = async () => (await chrome.storage.local.get("draft")).draft;

  window.__bg.setState({ running: false });
  await chrome.storage.local.set({ draft: submitted });
  const collected = window.__bg.collect(next);
  const { ok } = await send({ cmd: "start", urls: [submitted], draft: submitted });
  await collected;
  const keptNextDraft = (await draft()) === next;
  const rejected = await send({ cmd: "start", urls: [next], draft: next });
  const rejectedKeptDraft = !rejected.ok && (await draft()) === next;
  await send({ cmd: "stop" });
  await send({ cmd: "start", urls: [next], draft: next });
  const removedSubmittedDraft = (await draft()) === undefined;

  const queries = [];
  let secondSize = 100;
  chrome.downloads.search = async ({ id }) => {
    if (!Number.isInteger(id)) throw new TypeError("Expected an integer download ID");
    queries.push(id);
    return id === 10
      ? [{ bytesReceived: 20, totalBytes: 50, fileSize: -1 }]
      : [{ bytesReceived: 45, totalBytes: secondSize, fileSize: -1 }];
  };
  window.__bg.getState().active = { 10: {}, 11: {} };
  const known = await send({ cmd: "bytes" });
  secondSize = -1;
  const unknown = await send({ cmd: "bytes" });
  window.__bg.getState().active = {};
  const idle = await send({ cmd: "bytes" });

  let folderOpens = 0;
  chrome.downloads.showDefaultFolder = () => { folderOpens++; };
  await send({ cmd: "openFolder" });

  return JSON.stringify({
    startAccepted: ok,
    keptNextDraft,
    rejectedKeptDraft,
    removedSubmittedDraft,
    integerQueries: queries.join(",") === "10,11,10,11",
    knownBytes: known.received === 65 && known.total === 150,
    unknownBytes: unknown.received === 65 && unknown.total === 0,
    idleBytes: idle.received === 0 && idle.total === 0,
    folderOpensOnce: folderOpens === 1,
  });
})()
