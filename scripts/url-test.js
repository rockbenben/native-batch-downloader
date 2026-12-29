(() => {
  const ta = document.getElementById("urls");
  ta.value = [
    "\uFEFFhttp://example.com/bom.pdf",
    "https://",
    "ftp://example.com/x",
    "not a link",
    "http://example.com/ok.pdf",
    "https://example.com:8080/port-ok.zip",
    "https://example.com:99999/port-bad.zip",
    "http://127.0.0.1/ip-ok.zip",
    "https://999.999.999.999/ip-bad.zip",
  ].join("\n");
  ta.dispatchEvent(new Event("input"));
  const original = {
    label: document.getElementById("startBtn").textContent,
    bomAccepted: document.getElementById("startBtn").textContent.endsWith("· 4"),
    warn: document.getElementById("preflightWarn").textContent,
  };
  ta.value = "https://EXAMPLE.com:443/a#abc\nhttps://example.com/a#xyz\nhttps://example.com/a?v=2";
  ta.dispatchEvent(new Event("input"));
  return JSON.stringify({ ...original, canonicalCount: document.getElementById("startBtn").textContent });
})()
