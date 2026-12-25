(() => {
  const rowsEl = document.getElementById("rows");
  const initialRendered = document.querySelectorAll(".row").length;
  const totalChip = document.getElementById("total").textContent;
  const firstLabelBefore = document.querySelector(".row .lb")?.textContent || "";

  // Scroll deep into a 5,000-row virtualized list and verify only a small window mounts.
  rowsEl.scrollTop = 4500 * 37;
  rowsEl.dispatchEvent(new Event("scroll"));
  const scrolledRendered = document.querySelectorAll(".row").length;
  const labelsAfter = [...document.querySelectorAll(".row .lb")].map((el) => el.textContent);
  const reachedDeepItem = labelsAfter.some((name) => name.includes("item-04500.bin"));

  return JSON.stringify({
    totalChip,
    initialWindowBounded: initialRendered > 0 && initialRendered <= 28,
    scrolledWindowBounded: scrolledRendered > 0 && scrolledRendered <= 28,
    firstLabelBefore,
    reachedDeepItem,
    noMoreButton: document.getElementById("more") === null,
  });
})()
