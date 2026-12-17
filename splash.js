(() => {
  const splash = document.querySelector('#splash');
  if (!splash) return;
  const statusEl = document.querySelector('#splash-status');
  const fillEl = document.querySelector('#splash-fill');
  const tapEl = document.querySelector('#splash-tap');

  const skipDelay = new URLSearchParams(location.search).has('level');
  const startedAt = performance.now();
  const MIN_SHOW_MS = skipDelay ? 100 : 1400;
  let pct = 12;
  let ready = false;
  let dismissed = false;
  let autoTimer = 0;

  function renderBar(v, label) {
    pct = Math.max(pct, Math.min(100, v));
    if (fillEl) fillEl.style.width = `${pct}%`;
    if (label && statusEl) statusEl.textContent = label;
  }

  function setProgress(v, label) {
    if (label && statusEl) statusEl.textContent = label;
    if (skipDelay) renderBar(v);
  }

  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    clearTimeout(autoTimer);
    clearInterval(tick);
    splash.classList.add('is-leaving');
    setTimeout(() => { splash.hidden = true; }, 360);
  }

  splash.addEventListener('click', () => { if (ready) dismiss(); });
  const tick = setInterval(() => {
    if (dismissed) { clearInterval(tick); return; }
    const progressByTime = Math.min(96, 12 + ((performance.now() - startedAt) / Math.max(400, MIN_SHOW_MS - 260)) * 84);
    if (!ready) renderBar(Math.min(82, progressByTime));
    else if (pct < 98) renderBar(Math.min(98, progressByTime));
  }, 50);

  window.__gameSplash = Object.freeze({
    setProgress,
    finish() {
      ready = true;
      const elapsed = performance.now() - startedAt;
      const remain = Math.max(0, MIN_SHOW_MS - elapsed);
      setTimeout(() => {
        renderBar(100, 'Ready!');
        tapEl?.classList.add('visible');
        autoTimer = setTimeout(dismiss, skipDelay ? 40 : 260);
      }, Math.max(0, remain - 260));
    },
  });
})();
