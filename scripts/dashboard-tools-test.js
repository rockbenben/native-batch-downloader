(() => {
  const search = document.getElementById("dashSearch");
  const out = {
    chipTotal: document.getElementById("total").textContent,
    chipActive: document.getElementById("activeCount").textContent,
    chipWait: document.getElementById("wait").textContent,
    chipOk: document.getElementById("ok").textContent,
    chipFail: document.getElementById("fail").textContent,
    copyFailedVisible: !document.getElementById("copyFailedBtn").hidden,
  };

  search.value = "403";
  search.dispatchEvent(new Event("input"));
  out.searchRows = document.querySelectorAll(".row").length;

  search.value = "nonexistent-xyz";
  search.dispatchEvent(new Event("input"));
  out.noMatchRows = document.querySelectorAll(".row").length;
  out.noMatchMsg = !document.getElementById("empty").hidden;

  search.value = "";
  search.dispatchEvent(new Event("input"));
  document.querySelector('[data-f="fail"]').click();
  out.failFilterRows = document.querySelectorAll(".row").length;

  return JSON.stringify(out);
})()
