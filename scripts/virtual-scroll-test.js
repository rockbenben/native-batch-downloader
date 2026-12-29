(async () => {
  const rowsEl = document.getElementById("rows");
  const initialRendered = document.querySelectorAll(".row").length;
  const totalChip = document.getElementById("total").textContent;
  const firstLabelBefore = document.querySelector(".row .lb")?.textContent || "";

  // Click copy on row 0, then scroll deep and back to verify pooled rows never leak checkmark state.
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: () => Promise.resolve() },
    configurable: true,
  });
  document.querySelector(".row .cp").click();
  await Promise.resolve();
  await Promise.resolve();
  const row0CopiedBeforeScroll =
    document.querySelector(".row").classList.contains("copied") &&
    document.querySelector(".row .cp").innerHTML.includes("M5 13l4 4L19 7");

  // Scroll deep into a 5,000-row virtualized list and verify only a small window mounts.
  rowsEl.scrollTop = 4500 * 37;
  rowsEl.dispatchEvent(new Event("scroll"));
  const scrolledRendered = document.querySelectorAll(".row").length;
  const labelsAfter = [...document.querySelectorAll(".row .lb")].map((el) => el.textContent);
  const reachedDeepItem = labelsAfter.some((name) => name.includes("item-04500.bin"));
  const noCopiedLeakOnScroll =
    document.querySelector(".row.copied") === null &&
    ![...document.querySelectorAll(".row .cp")].some((b) => b.innerHTML.includes("M5 13l4 4L19 7"));

  // Scrolling back within 900ms preserves row 0's copied state.
  rowsEl.scrollTop = 0;
  rowsEl.dispatchEvent(new Event("scroll"));
  const row0CopiedRestored =
    document.querySelector(".row").classList.contains("copied") &&
    document.querySelector(".row .cp").innerHTML.includes("M5 13l4 4L19 7");

  const chipsRoleGroup = document.getElementById("chips").getAttribute("role") === "group";

  rowsEl.scrollTop = rowsEl.scrollHeight;
  rowsEl.dispatchEvent(new Event("scroll"));
  window.scrollTo(0, document.documentElement.scrollHeight);
  const last = [...rowsEl.querySelectorAll(".row")].find(row => row.querySelector(".lb").textContent === "item-04999.bin");
  const action = last?.querySelector(".cp");
  const rect = action?.getBoundingClientRect();
  const lastActionReachable = !!action && action.contains(document.elementFromPoint(
    rect.left + rect.width / 2, rect.top + rect.height / 2));

  return JSON.stringify({
    totalChip,
    initialWindowBounded: initialRendered > 0 && initialRendered <= 28,
    scrolledWindowBounded: scrolledRendered > 0 && scrolledRendered <= 28,
    firstLabelBefore,
    reachedDeepItem,
    noMoreButton: document.getElementById("more") === null,
    row0CopiedBeforeScroll,
    noCopiedLeakOnScroll,
    row0CopiedRestored,
    chipsRoleGroup,
    lastActionReachable,
  });
})()
