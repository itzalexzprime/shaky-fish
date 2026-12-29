// Cards that open by themselves (name, daily reward, New Year gift, a friend's link) take turns: each waits until the screen is free.
let chain: Promise<unknown> = Promise.resolve();
const busy = () => !!document.querySelector('.modal, .gull-layer, .santa') || !!document.querySelector('#ui.minigame');
const free = () => new Promise<void>((resolve) => { const look = () => (busy() || document.hidden ? setTimeout(look, 300) : resolve()); look(); });

// show() opens a card and returns a promise that ends when it is closed.
export function whenFree(show: () => unknown) {
  chain = chain.then(free).then(show).catch((err) => console.error('card:', err));
  return chain;
}
