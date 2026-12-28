import Phaser from 'phaser';
import { fish } from '../data/fish.js';
import { drawFish, FISH_W, FISH_H } from '../art/fishArt.js';
import { icons } from '../art/icons.js';
import { loadArt } from '../art/raster.js';

export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    for (const f of fish) {
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      drawFish(g, f.look);
      g.generateTexture(`fish_${f.id}`, FISH_W, FISH_H);
      g.destroy();
      try {
        icons[f.id] = this.textures.get(`fish_${f.id}`).getSourceImage().toDataURL();
      } catch (err) {
        console.warn('No icon for', f.id, err);
        icons[f.id] = '';
      }
    }

    const fontsReady = document.fonts
      ? Promise.all([document.fonts.load('24px Monocraft', 'Aa1'), document.fonts.load('24px Monocraft', 'Яя')])
      : Promise.resolve();
    Promise.all([fontsReady.catch(() => {}), loadArt()]).finally(() => this.scene.start('Lake'));
  }
}
