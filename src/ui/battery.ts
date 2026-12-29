import { h } from './dom.ts';
import { bus } from '../systems/bus.ts';
import { POWER, batterySaver, setBatterySaver } from '../systems/power.ts';
type BatteryNavigator = Navigator & { getBattery?: () => Promise<Battery> };
interface Battery extends EventTarget { charging: boolean; level: number }

// Suggests Battery Saver (never turns it on by itself) when the battery is low and the phone is not charging.
// It only works where the browser has the Battery API (Chrome and Android browsers; Safari and Firefox do not). It asks once per visit.
const root = () => (document.getElementById('ui') as HTMLElement);

function ask(level: number) {
  const veil = h('div', { class: 'veil' });
  const close = () => { card.classList.add('out'); veil.classList.add('out'); setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); }, 170); };
  const card = h('div', { class: 'modal catch-card', role: 'dialog', 'aria-label': 'Battery Saver' },
    h('h2', {}, `Battery at ${Math.round(level * 100)}%`),
    h('p', { class: 'center' }, 'Turn on Battery Saver? The game draws at a lower resolution with fewer particles and lighter weather, and runs at 30 FPS. It restarts the game once. You can switch it off any time in Settings.'),
    h('button', { class: 'btn big', onclick: () => { close(); setBatterySaver(true); } }, 'Turn on Battery Saver'),
    h('button', { class: 'btn ghost', onclick: close }, 'Not now'));
  bus.emit('menu', true);
  root().append(veil, card);
}

export async function initBatterySuggest() {
  if (!(globalThis.navigator as BatteryNavigator | undefined)?.getBattery || batterySaver()) return;
  let battery: Battery;
  try { battery = await (navigator as BatteryNavigator).getBattery!(); } catch { return; }
  let asked = false;
  const check = () => {
    if (asked || batterySaver() || battery.charging || battery.level > POWER.suggestAt) return;
    asked = true;
    ask(battery.level);
  };
  battery.addEventListener('levelchange', check);
  battery.addEventListener('chargingchange', check);
  check();
}
