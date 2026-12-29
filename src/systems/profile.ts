// Section timers for the dev overlay. In a production build pStart returns 0 and pEnd does nothing, so there is no cost and no allocation.
const ON = import.meta.env.DEV || import.meta.env.MODE === 'profile';
const acc: Record<string, { n: number; ms: number }> = {};
export const pStart: () => number = ON ? () => performance.now() : () => 0;
export const pEnd: (name: string, t: number) => void = ON ? (name, t) => { const d = performance.now() - t; const a = (acc[name] ??= { n: 0, ms: 0 }); a.n += 1; a.ms += d; } : () => {};
export const profSections = () => Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, +(v.ms / Math.max(1, v.n)).toFixed(3)]));
export const profReset = () => { for (const k of Object.keys(acc)) delete acc[k]; };
