// Cut-paper palette. Hex numbers for Phaser, strings for CSS.
export const PAL = {
  pond: 0x1f3b4d,
  lake: 0x3f7f8c,
  reed: 0x9bb86b,
  lantern: 0xf2b84b,
  bone: 0xede9e0,
  white: 0xffffff,
  coral: 0xe9806a,
  rust: 0xc8553d,
};

export const TIER_COLORS = [0x9aa5a8, 0x8fbf6a, 0x4f9fd0, 0xa56fd0, 0xf2b84b, 0xe9806a, 0xf2e06a];
export const TIER_CSS = TIER_COLORS.map((c) => `#${c.toString(16).padStart(6, '0')}`);

export const css = (n) => `#${n.toString(16).padStart(6, '0')}`;

export function mix(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

export const FONT_HEAD = 'Fredoka, system-ui, sans-serif';
export const FONT_BODY = 'Nunito, system-ui, sans-serif';
