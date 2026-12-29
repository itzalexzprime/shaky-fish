import { bus } from '../systems/bus.ts';

// Cards that open by themselves (name, daily reward, New Year gift, a friend's link) take turns: each waits until the screen is free.
let chain: Promise<unknown> = Promise.resolve();
let line = 'idle'; // what the fishing line is doing: a card that opens after a cast would cost the fish
const busy = () => line !== 'idle' || !!document.querySelector('.modal, .gull-layer, .santa') || !!document.querySelector('#ui.minigame');
const free = () => new Promise<void>((resolve) => { 
  const look = () => { if (busy() || document.hidden) return; off(); clearInterval(timer); resolve(); };
  const off = bus.on<string>('state', (s) => { line = s; look(); });
  const timer = setInterval(look, 300);
  look();
});
bus.on<string>('state', (s) => { line = s; });

// show() opens a card and returns a promise that ends when it is closed.
export function whenFree(show: () => unknown) {
  chain = chain.then(free).then(show).catch((err) => console.error('card:', err));
  return chain;
}
