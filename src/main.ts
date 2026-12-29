import '@fontsource/monocraft/400.css';
import './style.css';
import './pixel.css';
import './newyear.css';
import './social.css';
import './profile.css';
import Phaser from 'phaser';
import { Boot } from './scenes/Boot.ts';
import { Lake } from './scenes/Lake.ts';
import { Shake } from './scenes/Shake.ts';
import { Reel } from './scenes/Reel.ts';
import { Titan } from './scenes/Titan.ts';
import { initHud } from './ui/hud.ts';
import { initIntegrity } from './ui/integrity.ts';
import { initEvents } from './ui/events.ts';
import { initGifts } from './ui/gifts.ts';
import { initNewYear } from './ui/wish.ts';
import './online/gifts.ts';
import './online/friendship.ts';
import './online/advent.ts';
import './ui/tabs-invite.ts';
import { initUsername } from './ui/username.ts';
import { initAddFriend } from './ui/addfriend.ts';
import { initLink } from './ui/link.ts';
import { initSync } from './ui/sync.ts';
import { start as startOnline } from './online/net.ts';
import { S, LOGICAL_W, LOGICAL_H } from './art/scale.ts';
import { screenText } from './art/screenText.ts';
import { pixelGraphics } from './art/pixelGraphics.ts';
import { initView } from './art/view.ts';
import { fpsLimit } from './systems/power.ts';
import { initBatterySuggest } from './ui/battery.ts';

screenText(Phaser);
pixelGraphics(Phaser);

// In-app browsers (Google app, etc.) ignore user-scalable=no, so fast taps in the shake minigame zoomed the page. Block page zoom ourselves.
{
  const opt = { passive: false };
  let lastTouchEnd = 0;
  const stop = (e: Event) => { if (e.cancelable) e.preventDefault(); };
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((n) => document.addEventListener(n, stop, opt));
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || !(e.target as Element).closest?.('.modal, .menu-body')) stop(e); }, opt);
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouchEnd < 350 && (e.target as Element).tagName === 'CANVAS') stop(e); // only the game canvas: stopping touchend elsewhere would eat button clicks
    lastTouchEnd = now;
  }, opt);
  document.addEventListener('dblclick', stop, opt);
  document.addEventListener('wheel', (e) => { if (e.ctrlKey) stop(e); }, opt);
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: LOGICAL_W * S,
  height: LOGICAL_H * S,
  backgroundColor: '#131c46',
  render: { pixelArt: true, roundPixels: true },
  scale: { mode: Phaser.Scale.NONE }, // art/view.ts places the picture
  input: { activePointers: 3 },
  fps: { limit: fpsLimit() }, // 0 = no limit, so the game runs at the screen's rate (60 FPS stays 60 FPS); 30 only when Battery Saver is on
  disableContextMenu: true,
  scene: [Boot, Lake, Shake, Reel, Titan],
});

initView(game);

// dev server and profile builds only: the performance overlay (absent from the production build)
if (import.meta.env.DEV || import.meta.env.MODE === 'profile') import('./dev/perf.ts').then((m) => m.installPerfOverlay(game));

// A call, notification or app switch can swallow the finger-up, leaving a pointer "held" (the reel would keep pulling): release everything.
const releasePointers = () => game.input?.pointers?.forEach((p) => { if (p.isDown) { p.isDown = false; p.primaryDown = false; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) releasePointers(); });
window.addEventListener('blur', releasePointers);
window.addEventListener('pagehide', releasePointers);

initHud();
initUsername();
initAddFriend();
initIntegrity();
initEvents();
initGifts();
initNewYear();
initBatterySuggest();
initLink();
initSync();
startOnline();

