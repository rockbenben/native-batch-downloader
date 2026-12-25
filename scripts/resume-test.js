(() => {
  const barVisible = !document.querySelector("#resumeBar").hidden;
  const dismiss = document.querySelector("#resumeX").textContent;
  const resume = document.querySelector("#resumeBtn").textContent;
  document.querySelector("#resumeBtn").click();
  const resumeSent = window.sent.some((m) => m.cmd === "resumeBatch");
  return JSON.stringify({ dismiss, resume, barVisible, resumeSent });
})()
