import { h, setText } from './dom.ts';
import { bus } from '../systems/bus.ts';
import { audio } from '../systems/audio.ts';
import { validateName } from '../../shared/names.ts';
import { ensureIdentity, hasName, setLocalName } from '../online/identity.ts';
import * as net from '../online/net.ts';
import { characterImg, characterOf } from './characters.ts';
import { store } from '../systems/store.ts';
import { langSwitch } from './langswitch.ts';
import { getLang } from '../systems/lang.ts';
import { whenFree } from './queue.ts';
import type { Dict } from '../../shared/types.ts';
import type { On } from './dom.ts';

// Everyone fishes under a name. It is asked for before the first cast, and once from players who never picked one.
// Without a connection the name is kept here and registered when the server answers again (online/net.ts).
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
const IDEAS: Dict<string[][]> = {
  en: [['Soggy', 'Damp', 'Brave', 'Sleepy', 'Salty', 'Lost', 'Wobbly', 'Hungry'], ['Boot', 'Walrus', 'Bobber', 'Cod', 'Captain', 'Worm', 'Paddle', 'Noodle']],
  ru: [['Мокрый', 'Сонный', 'Храбрый', 'Солёный', 'Голодный', 'Дикий', 'Важный'], ['Сапог', 'Морж', 'Поплавок', 'Карась', 'Капитан', 'Червяк', 'Боцман']],
};
const idea = () => { const [a, b] = IDEAS[getLang()]; return `${pick(a)} ${pick(b)}`; };

let open = false;
export function askName({ taken = null }: { taken?: string | null } = {}): Promise<void> {
  if (open || hasName()) return Promise.resolve();
  open = true;
  return new Promise<void>((resolve) => {
    const input = h('input', { type: 'text', class: 'text-input', maxlength: 16, placeholder: 'Your name', 'aria-label': 'Your name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false' });
    const msg = h('p', { class: 'muted small', role: 'status' }, taken ? 'Somebody else has that name already. Pick another' : '3 to 16 letters or numbers');
    const go: HTMLButtonElement = h('button', { class: 'btn big', type: 'submit' }, 'Start fishing');
    const dice = h('button', { class: 'btn', type: 'button', onclick: () => { input.value = idea(); setText(msg, 'Suits you'); } }, 'Surprise me');
    const form = h('form', { class: 'name-ask' }, h('div', { class: 'row gap' }, input, dice), msg, go);
    const card = h('div', { class: 'modal catch-card username-card', role: 'dialog', 'aria-label': 'What should we call you?' },
      h('div', { class: 'username-top' }, characterImg(characterOf(store.get()).id, 'player-pic'), h('div', {}, h('h2', {}, 'What should we call you?'), h('p', { class: 'muted' }, 'Friends find you by this name'))),
      form, langSwitch());
    const veil = h('div', { class: 'veil' });
    const close = () => { card.classList.add('out'); veil.classList.add('out'); setTimeout(() => { card.remove(); veil.remove(); open = false; bus.emit('menu', false); bus.emit('named', {}); resolve(); }, 170); };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (go.disabled) return;
      const v = validateName(input.value);
      if (!v.ok) { setText(msg, v.reason); return; }
      go.disabled = true;
      setText(msg, 'One moment…');
      for (let i = 0; i < 12 && net.getStatus() === 'connecting'; i++) await new Promise((r) => setTimeout(r, 250));
      const r = await net.setName(v.name);
      go.disabled = false;
      if (r.ok || r.offline) {
        if (r.offline) { await ensureIdentity(); setLocalName(v.name, false); }
        input.blur();
        audio.play('gift');
        return close();
      }
      setText(msg, r.reason);
    });
    bus.emit('menu', true);
    (document.getElementById('ui') as HTMLElement).append(veil, card);
  });
}

export async function initUsername() {
  await ensureIdentity();
  if (!hasName()) whenFree(() => askName());
  bus.on<{ taken?: string | null } | undefined>('need-name', (d) => whenFree(() => askName(d)));
}
