import { langSwitch } from './langswitch.ts';
import { h, setText } from './dom.ts';
import { settings } from '../systems/settings.ts';
import { audio } from '../systems/audio.ts';
import { openLab } from './lab.ts';
import { getServerUrl, setServerUrl, cleanUrl } from '../online/config.ts';
import * as net from '../online/net.ts';
import { toast } from './overlays.ts';
import { saveStatusRow } from './integrity.ts';
import { batterySaver, setBatterySaver } from '../systems/power.ts';
import type { Save } from '../../shared/types.ts';
import type { MenuCtx } from './menus-bridge.ts';
import type { On } from './dom.ts';

const slider = (label: string, hint: string, key: 'music' | 'sfx' | 'shake', min: number, max: number, step: number, fmt: (v: number) => string) => {
  const out = h('output', {}, fmt(settings.get()[key]));
  const input = h('input', { type: 'range', min, max, step, value: settings.get()[key], 'aria-label': label,
    oninput: (e: On<HTMLInputElement>) => { settings.set({ [key]: +e.target.value }); setText(out, fmt(+e.target.value)); },
    onchange: () => { if (key === 'sfx') audio.play('click'); } });
  return h('label', { class: 'setting' }, h('div', {}, h('strong', {}, label), h('span', { class: 'muted small' }, hint)), input, out);
};

export function settingsTab(_state: Save, ctx: MenuCtx) {
  const muted = h('input', { type: 'checkbox', checked: settings.get().muted, 'aria-label': 'Mute all sound', onchange: (e: On<HTMLInputElement>) => { settings.set({ muted: e.target.checked }); } });
  return h('div', { class: 'settings' },
    h('div', { class: 'setting lang-row' }, h('strong', {}, 'Language'), langSwitch()),
    h('h3', { class: 'section first' }, 'Sound'),
    h('label', { class: 'setting' }, h('div', {}, h('strong', {}, 'Mute everything'), h('span', { class: 'muted small' }, 'Music and sound effects')), muted, h('span', {})),
    slider('Music', 'Changes with the place, the season and the hour', 'music', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`),
    slider('Sound effects', 'Casting, bites, catches and more', 'sfx', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`),
    h('h3', { class: 'section' }, 'Battery'),
    h('label', { class: 'setting' }, h('div', {}, h('strong', {}, 'Battery Saver'), h('span', { class: 'muted small' }, 'Lower resolution, fewer particles, lighter weather and 30 FPS. Off by default. The game restarts to apply it.')),
      h('input', { type: 'checkbox', checked: batterySaver(), 'aria-label': 'Battery Saver', onchange: (e: On<HTMLInputElement>) => { toast(e.target.checked ? 'Battery Saver on. Restarting…' : 'Battery Saver off. Restarting…'); setBatterySaver(e.target.checked); } }), h('span', {})),
    h('h3', { class: 'section' }, 'Effects'),
    slider('Shake intensity', 'Screen shake, lightning flashes and the Shaky Wand wobble. Zero turns them off.', 'shake', 0, 1.5, 0.1, (v) => `${Math.round(v * 100)}%`),
    h('h3', { class: 'section' }, 'Online'),
    serverRow(),
    saveStatusRow(),
    h('h3', { class: 'section' }, 'Practice'),
    h('div', { class: 'setting' }, h('div', {}, h('strong', {}, 'Reel lab'), h('span', { class: 'muted small' }, 'Try the reel with any fish and your own numbers. Nothing is saved.')),
      h('button', { class: 'btn small', onclick: () => { ctx.close(); setTimeout(openLab, 220); } }, 'Open lab'), h('span', {})),
    h('p', { class: 'muted pad' }, 'Shaky Fish saves in this browser. Music: "Lo-Fi and Chill" by HoliznaCC0 (public domain).'));
}

// The address of the world server. Leave it empty to play single-player.
function serverRow() {
  const input = h('input', { type: 'url', class: 'text-input', placeholder: 'https://your-server.workers.dev', value: getServerUrl(), 'aria-label': 'World server address' });
  const state = h('span', { class: 'muted small' }, net.statusLabel());
  const save = h('button', { class: 'btn small', onclick: () => {
    const raw = input.value.trim();
    if (raw && !cleanUrl(raw)) { toast('That does not look like a web address'); return; }
    setServerUrl(raw);
    net.reconnect();
    toast(raw ? 'Connecting to the world server' : 'World server removed. Single-player mode');
  } }, 'Save');
  return h('div', { class: 'setting server-row' },
    h('div', {}, h('strong', {}, 'World server'), h('span', { class: 'muted small' }, 'Optional. Without one the game works fully offline.'), state),
    input, save);
}
