// The game is designed on a 960x540 canvas. To stay sharp on big and high-density screens we draw
// it S times larger and zoom every camera by S, so all the drawing code keeps its 960x540 numbers.
export const LOGICAL_W = 960;
export const LOGICAL_H = 540;

function pickScale() {
  if (typeof window === 'undefined') return 1;
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min(window.innerWidth / LOGICAL_W, window.innerHeight / LOGICAL_H) * dpr;
  return Math.min(3, Math.max(1, Math.ceil(fit - 0.05)));
}

export const S = pickScale();

// Call at the start of every scene's create().
export function fitCamera(scene) {
  const cam = scene.cameras.main;
  cam.setOrigin(0, 0);
  cam.setZoom(S);
  cam.setScroll(0, 0);
}

// Text is drawn into a texture, so it needs to be rendered at the same scale to stay crisp.
export function sharpText(Phaser) {
  const factory = Phaser.GameObjects.GameObjectFactory.prototype;
  const original = factory.text;
  factory.text = function text(...args) {
    const t = original.apply(this, args);
    t.setResolution(S);
    return t;
  };
}
