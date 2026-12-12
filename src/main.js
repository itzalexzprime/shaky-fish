import '@fontsource/fredoka/500.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/500.css';
import './style.css';
import Phaser from 'phaser';
import { Boot } from './scenes/Boot.js';
import { Lake } from './scenes/Lake.js';
import { Shake } from './scenes/Shake.js';
import { Reel } from './scenes/Reel.js';
import { Titan } from './scenes/Titan.js';
import { initHud } from './ui/hud.js';
import { initIntegrity } from './ui/integrity.js';
import { initEvents } from './ui/events.js';
import { initGifts } from './ui/gifts.js';
import './online/gifts.js';
import './online/friendship.js';
import './online/advent.js';
import './ui/tabs-invite.js';
import { initLink } from './ui/link.js';
import { initSync } from './ui/sync.js';
import { start as startOnline } from './online/net.js';
import { S, LOGICAL_W, LOGICAL_H, sharpText } from './art/scale.js';
import { fpsLimit } from './systems/power.js';
import { initBatterySuggest } from './ui/battery.js';

sharpText(Phaser);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: LOGICAL_W * S,
  height: LOGICAL_H * S,
  backgroundColor: '#1F3B4D',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 3 },
  fps: { limit: fpsLimit() }, // 0 = no limit, so the game runs at the screen's rate (60 FPS stays 60 FPS); 30 only when Battery Saver is on
  disableContextMenu: true,
  scene: [Boot, Lake, Shake, Reel, Titan],
});

// dev server and profile builds only: the performance overlay (absent from the production build)
if (import.meta.env.DEV || import.meta.env.MODE === 'profile') import('./dev/perf.js').then((m) => m.installPerfOverlay(game));

initHud();
initIntegrity();
initEvents();
initGifts();
initBatterySuggest();
initLink();
initSync();
startOnline();

