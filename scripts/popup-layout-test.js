(async () => {
  // Chrome may give the action popup less than its maximum 600px height.
  const frame = document.createElement("iframe");
  frame.width = 450;
  frame.height = 510;
  frame.src = "dev-harness.html";
  const loaded = new Promise(resolve => frame.onload = resolve);
  document.body.append(frame);
  await loaded;
  const w = frame.contentWindow;
  const doc = w.document;
  const get = id => doc.getElementById(id);
  w.pushState({ running: false, stats: { total: 0, ok: 0, fail: 0 }, failed: 0, pendingResume: 120 });
  get("urls").value = "https://example.org/a.zip\nhttps://example.org/a.zip\ninvalid";
  get("urls").dispatchEvent(new w.Event("input"));
  get("settingsToggle").click();
  get("advancedLabel").click();
  const folder = get("folderName");
  folder.focus();
  const thin = el => w.getComputedStyle(el).boxShadow === "none";
  const folderThin = thin(folder);
  folder.value = "../bad";
  folder.dispatchEvent(new w.Event("change"));
  const visible = el => {
    const r = el.getBoundingClientRect();
    return r.bottom <= w.innerHeight && r.top >= 0 &&
      doc.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
  };
  w.scrollTo(0, 0);
  const startVisible = visible(get("startBtn"));
  const delay = get("delay");
  delay.focus();
  delay.scrollIntoView({ block: "nearest" });
  const delayReachable = visible(delay) && visible(get("startBtn"));
  const noHalo = folderThin && thin(delay);
  frame.remove();
  return JSON.stringify({ startVisible, delayReachable, noHalo });
})()
