(async () => {
  document.querySelector("#presetFast").click();
  const folderUntouched = !("subfolder" in window.savedSettings || "folderName" in window.savedSettings);
  const input = document.querySelector("#urls");
  input.value = "https://example.com/preset.pdf";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  document.querySelector("#startBtn").click();
  const beforeStartSent = window.sent.some(m => m.cmd === "start");
  await new Promise(resolve => setTimeout(resolve, 800));
  const msg = window.sent.find(m => m.cmd === "start");
  return JSON.stringify({
    beforeStartSent, folderUntouched,
    startC: msg?.concurrency, startD: msg?.delay, startSubfolder: msg?.subfolder,
  });
})()
