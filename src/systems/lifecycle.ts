// What the game does when the tab is hidden or the phone is locked: everything stops, and when it comes back everything is
// caught up from timestamps (conditions, events and gifts are clock-based, so nothing needs to be replayed).
const onHidden = new Set();
const onVisible = new Set();

export const isHidden = () => typeof document !== 'undefined' && document.hidden;
export const whenHidden = (fn) => { onHidden.add(fn); return () => onHidden.delete(fn); };
export const whenVisible = (fn) => { onVisible.add(fn); return () => onVisible.delete(fn); };

// A repeating timer that does not run while the tab is hidden and starts again (immediately, once) when it comes back.
export function visibleInterval(fn, ms, { immediate = false } = {}) {
  let t = null;
  const start = () => { if (t == null && !isHidden()) { t = setInterval(fn, ms); if (immediate) fn(); } };
  const stop = () => { if (t != null) { clearInterval(t); t = null; } };
  whenHidden(stop);
  whenVisible(start);
  start();
  return stop;
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => (document.hidden ? onHidden : onVisible).forEach((fn) => { try { fn(); } catch (err) { console.warn('lifecycle handler failed', err); } }));
}
