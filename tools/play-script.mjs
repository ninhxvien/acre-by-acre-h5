import { sleep } from './cdp.mjs';
export const snap = cdp => cdp.evaluate('window.__acreDebug.getSnapshot()');

export async function waitPatrol(cdp, timeoutMs = 5000) {
  const t0 = Date.now();
  let s = await snap(cdp);
  while (Date.now() - t0 < timeoutMs) {
    if (s.mode !== 'live' || s.phase === 'patrol') return s;
    await sleep(90);
    s = await snap(cdp);
  }
  return s;
}

export async function handlePopup(cdp) {
  const r = await cdp.evaluate(`(() => {
    const p = document.querySelector('#game-panel');
    if (!p || !p.open) return 'alive';
    const b = p.querySelector('.continue-btn');
    if (b) { b.click(); return 'revived'; }
    const c = p.querySelector('#panel-close');
    if (c && !c.hidden) { c.click(); return 'closed'; }
    return 'locked';
  })()`);
  if (r !== 'alive') await sleep(520);
  return r;
}

// Press, hold until the beam resolves (split or hit), release. Optional screenshot mid-beam.
export async function doCut(cdp, { maxHoldMs = 3200, onMid = null, midAtMs = 700 } = {}) {
  const before = await waitPatrol(cdp);
  if (before.mode !== 'live') return { before, after: before, pressed: false };
  const pressed = await cdp.evaluate('window.__acreDebug.debugPress()');
  if (!pressed) return { before, after: before, pressed: false };
  const t0 = Date.now();
  let s = before, midFired = false, events = 0;
  while (Date.now() - t0 < maxHoldMs) {
    await sleep(80);
    s = await snap(cdp);
    if (s.combo > (before.combo || 0)) events++;
    if (!midFired && onMid && Date.now() - t0 >= midAtMs) { midFired = true; await onMid(s, before); }
    if (s.mode !== 'live' || s.phase !== 'beam') break;
  }
  await cdp.evaluate('window.__acreDebug.debugRelease()');
  await sleep(120);
  const after = await snap(cdp);
  const popup = await handlePopup(cdp);
  return { before, after, pressed: true, popup };
}

// Play cuts until predicate(after, before) is true or maxCuts reached.
export async function playCuts(cdp, { maxCuts = 12, holdMs = 3200, onCut = null, onMid = null, until = null, midAtMs = 700 } = {}) {
  const history = [];
  for (let i = 0; i < maxCuts; i++) {
    const res = await doCut(cdp, { maxHoldMs: holdMs, onMid: onMid ? (s, b) => onMid(i, s, b) : null, midAtMs });
    history.push(res);
    if (onCut) await onCut(i, res);
    if (res.after.mode !== 'live') break;
    if (until && until(res.after, res.before, i, history)) break;
    await sleep(120);
  }
  return history;
}
