// Input: keyboard (WASD/arrows + P/M/R/Enter), pointer click-to-move and
// an on-screen D-pad for touch. Exposes held direction + event callbacks.
export function createInput(canvas, handlers) {
  const held = new Set();
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  };
  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) { held.add(KEYMAP[e.code]); e.preventDefault(); handlers.onAnyKey?.(); }
    else if (e.code === 'KeyP' || e.code === 'Escape') handlers.onPause?.();
    else if (e.code === 'KeyM') handlers.onMute?.();
    else if (e.code === 'KeyR') handlers.onRestart?.();
    else if (e.code === 'Enter' || e.code === 'Space') { handlers.onConfirm?.(); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) held.delete(KEYMAP[e.code]); });
  window.addEventListener('blur', () => held.clear());

  let padDir = null;
  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }
  canvas.addEventListener('pointerdown', (e) => {
    const p = canvasPos(e);
    const dir = handlers.dpadHit?.(p.x, p.y);
    if (dir) { padDir = dir; held.add(dir); canvas.setPointerCapture(e.pointerId); }
    else handlers.onTap?.(p.x, p.y);
    handlers.onAnyKey?.();
  });
  const release = () => { if (padDir) { held.delete(padDir); padDir = null; } };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {
    heldDirection() {
      // Most recently meaningful priority: vertical/horizontal both allowed,
      // caller tries in this order and takes the first open passage.
      for (const d of ['up', 'down', 'left', 'right']) if (held.has(d)) return d;
      return null;
    },
    clear() { held.clear(); padDir = null; },
  };
}
export const DIR_VECTORS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
