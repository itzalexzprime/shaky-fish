import { h, fmt } from './dom.ts';
import type { Child } from './dom.ts';
import { icons } from '../art/icons.ts';
import { funPic, itemPic } from '../art/sheets.ts';
import { icon } from './svg.ts';
import { audio } from '../systems/audio.ts';
import { bus } from '../systems/bus.ts';
import { displayName } from '../systems/roll.ts';
import { SURPRISE, winDouble, saveFromGull, loseFish } from '../systems/surprises.ts';
import { baitById } from '../data/bait.ts';
import { relicById } from '../data/relics.ts';
import { enchantById } from '../data/enchants.ts';
import { rodById } from '../data/rods.ts';
import '../fun.css';
import type { Fish } from '../../shared/types.ts';
import type { openChests } from '../systems/chests.ts';
import type { CatchShown } from './overlays.ts';

// The screens for the small events after a catch. Each returns a promise that resolves when the player is done with it.
const root = () => (document.getElementById('ui') as HTMLElement);
const GUARD_MS = 450; // the card opens where the last button was, so a double tap must not choose anything

function openCard(label: string, info: Child | Child[], foot: Child | Child[]) {
  const card = h('div', { class: 'modal catch-card fun-card stack', role: 'dialog', 'aria-label': label }, h('div', { class: 'card-info' }, info), h('div', { class: 'card-foot' }, foot));
  const veil = h('div', { class: 'veil' });
  bus.emit('menu', true);
  root().append(veil, card);
  return {
    card,
    close: () => new Promise<void>((resolve) => {
      card.classList.add('out'); veil.classList.add('out');
      setTimeout(() => { card.remove(); veil.remove(); bus.emit('menu', false); resolve(); }, 170);
    }),
  };
}

export function showDouble(main: CatchShown) {
  return new Promise<void>((resolve) => {
    const { f, item } = main;
    const line = h('p', { role: 'status' }, 'One buoy hides a second helping. The other lets your fish go');
    const buoys = ['buoy1', 'buoy2'].map((id, i) => h('button', { class: 'buoy', disabled: true, 'aria-label': i ? 'Yellow buoy' : 'Red buoy', onclick: () => choose(i) }, funPic(id, 4)));
    const keep = h('button', { class: 'btn', disabled: true, onclick: () => finish() }, 'Keep it');
    const box = openCard('Double or nothing', [
      h('h2', {}, 'Double or nothing?'),
      h('div', { class: 'fun-stake' }, h('img', { src: icons[f.id], alt: '', width: 100, height: 64 }), h('div', {}, h('strong', {}, displayName(f, item.mutations)), h('p', { class: 'price' }, `${fmt(item.price)} D`))),
      line, h('div', { class: 'buoys' }, buoys)], [keep]);
    const finish = () => box.close().then(resolve);
    setTimeout(() => { [...buoys, keep].forEach((b) => { b.disabled = false; }); keep.focus(); }, GUARD_MS);

    function choose(i: number) {
      [...buoys, keep].forEach((b) => { b.disabled = true; });
      buoys[i].classList.add('picked', 'up'); buoys[1 - i].classList.add('other');
      const win = Math.random() < 0.5;
      setTimeout(() => {
        if (win) {
          const got = winDouble(main);
          audio.play('rare');
          line.replaceChildren(h('strong', { class: 'price big' }, `Doubled! +${fmt(got.money)} D, +${fmt(got.xp)} XP`));
        } else {
          loseFish(item.uid);
          audio.play('lost');
          line.replaceChildren(h('strong', {}, 'Empty. Your fish waves goodbye'));
        }
        keep.replaceWith(h('button', { class: 'btn big', onclick: finish }, 'Keep fishing'));
        box.card.querySelector<HTMLElement>('.btn.big')!.focus();
      }, 700);
    }
  });
}

export function showFrenzy() {
  return new Promise<void>((resolve) => {
    audio.play('gift');
    const go: HTMLButtonElement = h('button', { class: 'btn big', disabled: true, onclick: () => box.close().then(resolve) }, 'Cast!');
    const box = openCard('Feeding frenzy', [h('h2', {}, 'Feeding frenzy'), h('div', {}, funPic('frenzy', 5)), h('p', {}, `Your next ${SURPRISE.frenzyCasts} casts bite at once and skip the shake`)], [go]);
    setTimeout(() => { go.disabled = false; go.focus(); }, GUARD_MS);
  });
}

// The gull hops around the screen with the fish in its beak. Three taps and it lets go.
export function showGull(main: CatchShown, { toast }: { toast: (msg: string) => void }) {
  return new Promise<boolean>((resolve) => {
    const { f, item } = main;
    let hits = 0, left = SURPRISE.gullSeconds * 1000, lastHit = 0, sinceHop = 0, x = 0, over = false;
    const hearts = Array.from({ length: SURPRISE.gullTaps }, () => h('i', {}));
    const time = h('i', {});
    const gull = h('button', { class: 'gull', 'aria-label': 'Seagull. Tap it three times' }, h('span', { class: 'gull-body' }, funPic('gull1', 4), funPic('gull2', 4), h('img', { class: 'gull-fish', src: icons[f.id], alt: '', width: 50, height: 32 })));
    const layer = h('div', { class: 'gull-layer', role: 'dialog', 'aria-label': 'Seagull thief' },
      h('div', { class: 'gull-note' }, h('strong', {}, 'A seagull stole your fish! Tap it'), h('div', { class: 'hearts' }, hearts), h('div', { class: 'gull-time' }, time)), gull);
    bus.emit('menu', true);
    root().append(layer);
    audio.play('miss');

    const place = (nx: number, ny: number) => { gull.classList.toggle('left', nx < x); x = nx; gull.style.transform = `translate(${Math.round(nx)}px, ${Math.round(ny)}px)`; };
    const hop = () => {
      sinceHop = 0;
      const w = layer.clientWidth - gull.offsetWidth, top = 84, hgt = Math.max(top + 20, layer.clientHeight - gull.offsetHeight - 12);
      // always a clear move, but never off the screen
      let nx = Math.random() * w;
      if (Math.abs(nx - x) < w * 0.25) nx = x > w / 2 ? x - w * 0.4 : x + w * 0.4;
      place(Math.min(w, Math.max(0, nx)), top + Math.random() * (hgt - top));
    };
    place(0, 110);
    requestAnimationFrame(hop);

    const end = (saved: boolean) => {
      if (over) return;
      over = true;
      clearInterval(timer);
      if (saved) {
        const { money } = saveFromGull(main);
        audio.play('catch');
        toast(`Got it back, and the gull dropped ${fmt(money)} D`);
      } else {
        loseFish(item.uid);
        audio.play('lost');
        toast('The gull is gone, and so is your fish');
      }
      place(layer.clientWidth + 40, -160); // flies off
      setTimeout(() => { layer.remove(); bus.emit('menu', false); resolve(saved); }, 620);
    };
    const hit = () => {
      if (over || performance.now() - lastHit < 160) return; // one tap can arrive as two events
      lastHit = performance.now();
      hearts[hits].className = 'on';
      hits += 1;
      audio.play('hit');
      gull.classList.add('hit');
      setTimeout(() => gull.classList.remove('hit'), 120);
      if (hits >= SURPRISE.gullTaps) return end(true);
      hop();
    };
    gull.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(); });
    gull.addEventListener('click', (e) => { if (e.detail === 0) hit(); }); // Enter or Space

    const STEP = 100;
    const timer = setInterval(() => {
      if (document.hidden) return; // a phone call must not cost the fish
      left -= STEP; sinceHop += STEP;
      time.style.width = `${Math.max(0, (left / (SURPRISE.gullSeconds * 1000)) * 100)}%`;
      gull.classList.toggle('flap', Math.floor(left / 200) % 2 === 0);
      if (left <= 0) return end(false);
      if (sinceHop >= 1100) hop();
    }, STEP);
    gull.focus();
  });
}

export function showChest(got: NonNullable<ReturnType<typeof openChests>>) {
  return new Promise<void>((resolve) => {
    audio.play('gift');
    const thing = (pic: Child, text: string) => h('div', { class: 'chest-item' }, pic, h('span', {}, text));
    const lv = got.levels.at(-1)!;
    const kind = lv >= 500 ? 'goldchest' : lv >= 100 ? 'silverchest' : 'woodchest';
    const ok: HTMLButtonElement = h('button', { class: 'btn big', disabled: true, onclick: () => box.close().then(resolve) }, 'Take it all');
    const box = openCard('Level chest', [h('h2', {}, `Level ${lv} chest`), h('div', {}, itemPic(kind, innerHeight < 420 ? 3 : 5)),
      h('div', { class: 'chest-items' },
        thing(icon('coin', 32), `${fmt(got.money)} D`),
        Object.entries(got.bait).map(([id, n]) => thing(itemPic(id, 2), `${n} ${baitById[id].name}`)),
        Object.entries(got.relics).map(([id, n]) => thing(itemPic(id, 2), `${n} ${relicById[id].name}`)),
        got.enchant ? thing(icon('rod', 32), `${enchantById[got.enchant.id].name} on ${rodById(got.enchant.rodId).name}`) : null)],
      [ok]);
    setTimeout(() => { ok.disabled = false; ok.focus(); }, GUARD_MS);
  });
}
