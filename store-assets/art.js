/* A continuous fold follows the stacked pages in the toolbar mark. */
for (const [i, panel] of document.querySelectorAll("section").entries()) {
  const id = "ink" + i;
  const curve = "M-100 733 C480 1000 640 450 1030 605 S1430 345 1410 10";
  panel.insertAdjacentHTML("afterbegin", `
    <svg class="wave" viewBox="0 0 1280 800" preserveAspectRatio="none" fill="none">
      <linearGradient id="${id}" x1="0" y1="1" x2="1" y2=".6">
        <stop stop-color="#1834c0"/><stop offset=".43" stop-color="#2e73ff"/>
        <stop offset=".75" stop-color="#71c4ff"/><stop offset="1" stop-color="#1d53e5"/>
      </linearGradient>
      <g stroke="url(#${id})">
        <path d="${curve}" stroke-width="258" opacity=".14"/>
        <path d="${curve}" stroke-width="202" opacity=".42"/>
        <path d="${curve}" stroke-width="152"/>
      </g>
      <path d="${curve}" stroke="#fff" stroke-width="2" opacity=".7" transform="translate(0 -45)"/>
      <path d="${curve}" stroke="#fff" stroke-width="2" opacity=".6" stroke-dasharray="10 9" transform="translate(0 -32)"/>
    </svg>`);
  if (panel.classList.contains("frame")) {
    panel.insertAdjacentHTML("afterbegin", `<header><img src="mark.svg" alt="">Native Batch Downloader<small>0${i + 1} / 05</small></header>`);
  }
}
