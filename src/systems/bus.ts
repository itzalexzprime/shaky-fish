const target = new EventTarget();

export const bus = {
  on(name, fn) {
    const handler = (e) => fn(e.detail);
    target.addEventListener(name, handler);
    return () => target.removeEventListener(name, handler);
  },
  emit(name, detail) {
    target.dispatchEvent(new CustomEvent(name, { detail }));
  },
};
