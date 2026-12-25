(async () => {
  const submitted = "https://example.com/previous.zip";
  const next = "https://example.com/next.zip";
  const send = window.__bg.send;
  const draft = async () => (await chrome.storage.local.get("draft")).draft;

  window.__bg.resetState();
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

  let folderOpens = 0;
  chrome.downloads.showDefaultFolder = () => { folderOpens++; };
  await send({ cmd: "openFolder" });

  return JSON.stringify({
    startAccepted: ok,
    keptNextDraft,
    rejectedKeptDraft,
    removedSubmittedDraft,
    folderOpensOnce: folderOpens === 1,
  });
})()
