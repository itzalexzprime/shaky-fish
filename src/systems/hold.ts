// "Is a finger/button held down right now?", tracked straight from the browser's own events.
// Phaser's pointer.isDown can stay true when a finger-up is lost (a call, a notification, an app gesture,
// a second finger), which made the reel bar stick to the top. Here every way a touch can end clears it.
const down = new Set<number>();

export const isHeld = () => down.size > 0;
export const clearHold = () => down.clear();

if (typeof window !== 'undefined') {
  const opt = { capture: true, passive: true };
  window.addEventListener('pointerdown', (e) => down.add(e.pointerId), opt);
  const up = (e: PointerEvent) => down.delete(e.pointerId);
  window.addEventListener('pointerup', up, opt);
  window.addEventListener('pointercancel', up, opt);
  window.addEventListener('lostpointercapture', up, opt);
  window.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') up(e); }, opt);
  // when no finger is left on the screen, nothing can be held
  const touchEnd = (e: TouchEvent) => { if (!e.touches || e.touches.length === 0) down.clear(); };
  window.addEventListener('touchend', touchEnd, opt);
  window.addEventListener('touchcancel', touchEnd, opt);
  // a mouse button released outside the page never reports; a move with no button down proves it is up
  window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && e.buttons === 0) down.delete(e.pointerId); }, opt);
  const reset = () => down.clear();
  window.addEventListener('blur', reset);
  window.addEventListener('pagehide', reset);
  document.addEventListener('visibilitychange', reset);
}
