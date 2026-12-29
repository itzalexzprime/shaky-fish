const target = new EventTarget();

// Messages between parts of the game that do not know each other. A listener says what it expects to receive.
export const bus = {
  on<T = any>(name: string, fn: (detail: T) => void): () => void {
    const handler = (e: Event) => fn((e as CustomEvent<T>).detail);
    target.addEventListener(name, handler);
    return () => target.removeEventListener(name, handler);
  },
  emit(name: string, detail?: unknown): void {
    target.dispatchEvent(new CustomEvent(name, { detail }));
  },
};
