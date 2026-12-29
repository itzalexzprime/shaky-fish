import Phaser from 'phaser';
import { fish } from '../data/fish.ts';
import { loadSheets, fishCanvas } from '../art/sheets.ts';
import { icons } from '../art/icons.ts';
import { loadArt } from '../art/raster.ts';

export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    // each fish becomes a texture for the scenes and a picture for the menus
    const drawFish = async () => {
      await loadSheets();
      for (const f of fish) {
        const canvas = await fishCanvas(f.id);
        if (!canvas) continue;
        icons[f.id] = canvas.toDataURL();
        this.textures.addCanvas(`fish_${f.id}`, canvas)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    };

    const fontsReady = document.fonts
      ? Promise.all([document.fonts.load('24px Monocraft', 'Aa1'), document.fonts.load('24px Monocraft', 'Яя')])
      : Promise.resolve();
    Promise.all([fontsReady.catch(() => {}), loadArt(), drawFish()]).finally(() => this.scene.start('Lake'));
  }
}
