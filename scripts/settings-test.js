(async () => {
  const c = document.querySelector("#concurrency");
  const d = document.querySelector("#delay");
  const f = document.querySelector("#folder");
  const folderWrap = document.querySelector("#folderInputWrap");
  const folderName = document.querySelector("#folderName");
  const folderError = document.querySelector("#folderError");
  const drawer = document.querySelector("#settingsDrawer");
  const toggle = document.querySelector("#settingsToggle");
  const ta = document.querySelector("#urls");
  const start = document.querySelector("#startBtn");
  const out = {};

  out.defaultC = c.value;
  out.defaultD = d.value;
  out.folderWrapVisibleDefault = !folderWrap.hidden;

  // A change saves immediately, before any batch is started.
  c.value = "3";
  d.value = "500";
  c.dispatchEvent(new Event("change", { bubbles: true }));
  d.dispatchEvent(new Event("change", { bubbles: true }));
  out.savedC = window.savedSettings.concurrency;
  out.savedD = window.savedSettings.delay;
  out.savedFolder = window.savedSettings.subfolder;

  // Custom subfolder normalizes backslashes and trailing slashes, persists, and updates title.
  folderName.value = "Work\\Q4\\";
  folderName.dispatchEvent(new Event("change", { bubbles: true }));
  out.normalizedFolder = folderName.value;
  out.savedFolderName = window.savedSettings.folderName;
  out.titleHasFolder = toggle.title.includes("Work/Q4");
  out.presetSummary = toggle.innerText.includes("Gentle") && toggle.innerText.includes("Work/Q4");
  toggle.click();
  c.value = "7";
  c.dispatchEvent(new Event("change", { bubbles: true }));
  toggle.click();
  out.customSummary = toggle.innerText.includes("7×") && toggle.innerText.includes("500ms") &&
    toggle.innerText.includes("Work/Q4") && !toggle.innerText.includes("Gentle");

  // Invalid folder (drive letter / traversal) shows accessible error, preserves last valid setting, and blocks Start.
  folderName.value = "D:\\escape";
  folderName.dispatchEvent(new Event("change", { bubbles: true }));
  out.invalidAria = folderName.getAttribute("aria-invalid");
  out.invalidErrorVisible = !folderError.hidden;
  out.keptLastValidFolder = window.savedSettings.folderName === "Work/Q4";

  ta.value = "https://example.com/one.pdf";
  ta.dispatchEvent(new Event("input"));
  start.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  out.blockedInvalidStart = window.sent.filter((m) => m.cmd === "start").length === 0;
  out.drawerOpenedOnInvalid = !drawer.hidden;
  out.focusedOnInvalid = document.activeElement === folderName;

  // Fixing to a valid folder clears the error and sends it with Start.
  folderName.value = "Invoices";
  folderName.dispatchEvent(new Event("input", { bubbles: true }));
  folderName.dispatchEvent(new Event("change", { bubbles: true }));
  out.recoveredAria = folderName.getAttribute("aria-invalid");
  out.recoveredErrorHidden = folderError.hidden;
  start.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const customMsg = window.sent.filter((m) => m.cmd === "start").pop();
  out.customStartFolder = customMsg && customMsg.folder;
  out.customStartSubfolder = customMsg && customMsg.subfolder;

  // Closing without a change event still saves, clamped.
  c.value = "999";
  d.value = "99999";
  let vis = "visible";
  Object.defineProperty(document, "visibilityState", { get: () => vis, configurable: true });
  vis = "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
  out.hiddenC = window.savedSettings.concurrency;
  out.hiddenD = window.savedSettings.delay;

  // Folder off hides input, persists, and Start writes clamped values back + sends folder: null.
  vis = "visible";
  f.checked = false;
  f.dispatchEvent(new Event("change", { bubbles: true }));
  out.directSummary = toggle.innerText.includes("Direct save") && !toggle.innerText.includes("Invoices");
  out.folderOff = window.savedSettings.subfolder;
  out.folderWrapHiddenOff = folderWrap.hidden;
  ta.value = "https://example.com/two.pdf";
  ta.dispatchEvent(new Event("input"));
  start.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const msg = window.sent.filter((m) => m.cmd === "start").pop();
  out.startC = msg.concurrency;
  out.startD = msg.delay;
  out.startSubfolder = msg.subfolder;
  out.startFolderWhenOff = msg.folder;
  out.inputC = c.value;
  out.inputD = d.value;
  out.startSent = !!msg;
  return JSON.stringify(out);
})()
