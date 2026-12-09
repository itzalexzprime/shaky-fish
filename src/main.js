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
import { start as startOnline } from './online/net.js';
import { S, LOGICAL_W, LOGICAL_H, sharpText } from './art/scale.js';

sharpText(Phaser);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: LOGICAL_W * S,
  height: LOGICAL_H * S,
  backgroundColor: '#1F3B4D',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 3 },
  disableContextMenu: true,
  scene: [Boot, Lake, Shake, Reel, Titan],
});

initHud();
initIntegrity();
initEvents();
initGifts();
startOnline();

