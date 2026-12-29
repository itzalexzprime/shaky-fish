import type PhaserNs from 'phaser';
import { S, LOGICAL_W } from './scale.ts';

// The game picture is drawn at most twice its size and then stretched to the screen, so on a phone one drawn pixel covers an uneven number
// of real ones. Art looks fine like that, thin letters do not. So the letters of every Phaser text are shown by the browser instead, on a
// layer above the picture and as sharp as the menus. The Phaser text stays the boss: scenes move, fade, scale, tap and destroy it as usual.
const GRID = 9; // Monocraft letters are drawn on 9 blocks per font size: at a multiple of it every block is a whole number of screen pixels
const SNAP_UP = 1.06, SNAP_DOWN = 0.88; // how much the size may change to reach one, so lines still fit

type Text = PhaserNs.GameObjects.Text;
interface Shown { el: HTMLElement; look: string; place: string }

// The font size in CSS pixels closest to the wanted one that fits the screen's pixels.
export function snapFont(css: number, dpr: number): number {
  const real = css * dpr, near = [Math.ceil(real / GRID), Math.floor(real / GRID)].map((n) => n * GRID);
  const fit = near.filter((v) => v > 0 && v / real <= SNAP_UP && v / real >= SNAP_DOWN).sort((a, b) => Math.abs(a - real) - Math.abs(b - real))[0];
  return (fit ?? real) / dpr;
}

// A hard outline out of copies of the letters. It looks the same in every browser.
const outline = (color: string, w: number) => [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([x, y]) => `${x * w}px ${y * w}px 0 ${color}`).join(', ');

function drawLetters(t: Text, el: HTMLElement, k: number, dpr: number) {
  const st = t.style, u = (n: number) => `${n * k}px`, pad = t.padding as { left: number; top: number; right: number; bottom: number };
  const edge = st.strokeThickness / 2;
  el.textContent = t.getWrappedText(t.text).join('\n');
  Object.assign(el.style, {
    font: `${st.fontStyle || 400} ${snapFont(parseFloat(String(st.fontSize)) * k, dpr)}px ${st.fontFamily}`,
    lineHeight: u(st.getTextMetrics().fontSize + st.strokeThickness + t.lineSpacing),
    color: String(st.color), textAlign: st.align || 'left', background: st.backgroundColor || 'none',
    padding: [pad.top, pad.right + edge, pad.bottom, pad.left + edge].map(u).join(' '),
    textShadow: edge ? outline(String(st.stroke), Math.max(1, Math.round(edge * k * dpr)) / dpr) : 'none',
  });
}

export function screenText(Phaser: typeof PhaserNs) {
  const shown = new Map<Text, Shown>();
  let layer: HTMLElement | null = null;

  const sync = (canvas: HTMLCanvasElement) => {
    if (!shown.size) return;
    const dpr = window.devicePixelRatio || 1, css = parseFloat(canvas.style.width) / (LOGICAL_W * S); // CSS pixels per drawn pixel
    const left = parseFloat(canvas.style.left), top = parseFloat(canvas.style.top);
    if (!css) return;
    const whole = (n: number) => Math.round(n * dpr) / dpr;
    for (const [t, s] of shown) {
      const on = t.visible && t.alpha > 0 && t.scaleX > 0 && t.text !== '' && t.scene.sys.isVisible() && !t.scene.sys.isSleeping();
      if (!on) { if (s.place !== '') { s.place = ''; s.el.hidden = true; } continue; }
      const cam = t.scene.cameras.main, k = cam.zoom * css;
      const look = [t.text, t.style.color, k, dpr].join('|');
      if (look !== s.look) { s.look = look; s.place = ''; s.el.hidden = false; drawLetters(t, s.el, k, dpr); }
      const x = left + (t.x - cam.scrollX) * k, y = top + (t.y - cam.scrollY) * k;
      const place = [x, y, t.scaleX, t.alpha].join('|');
      if (place === s.place) continue;
      s.place = place;
      s.el.hidden = false;
      const w = s.el.offsetWidth, h = s.el.offsetHeight;
      Object.assign(s.el.style, {
        transformOrigin: `${t.originX * 100}% ${t.originY * 100}%`, opacity: String(t.alpha),
        transform: `translate(${whole(x - w * t.originX)}px, ${whole(y - h * t.originY)}px)${t.scaleX === 1 ? '' : ` scale(${t.scaleX})`}`,
      });
    }
  };

  const factory = Phaser.GameObjects.GameObjectFactory.prototype, original = factory.text;
  factory.text = function text(this: PhaserNs.GameObjects.GameObjectFactory, ...args: Parameters<typeof original>) {
    const t = original.apply(this, args), game = t.scene.game;
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'game-text';
      layer.setAttribute('aria-hidden', 'true');
      game.canvas.after(layer);
      game.events.on('postrender', () => sync(game.canvas));
    }
    Object.assign(t, { renderWebGL() {}, renderCanvas() {} }); // the letters are not drawn into the picture
    const el = document.createElement('span');
    el.hidden = true;
    layer.append(el);
    shown.set(t, { el, look: '', place: '' });
    t.once('destroy', () => { shown.delete(t); el.remove(); });
    return t;
  };
}
