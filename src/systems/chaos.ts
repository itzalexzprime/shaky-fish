// Itz's Chaos: the rod's stats are re-rolled on a timer (like a Random Rod). The numbers come from the event's own ranges.
import type { Rod } from '../../shared/types.ts';
import type { Chaos } from '../../shared/events.ts';

let slot = -1;
let stats: Pick<Rod, 'luck' | 'lure' | 'control' | 'haste'> | null = null;
const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

export function chaosRod(rod: Rod, chaos: Chaos): Rod {
  const index = Math.floor(Date.now() / (chaos.everySec * 1000));
  if (index !== slot) {
    slot = index;
    const r = chaos.ranges;
    stats = { luck: Math.round(between(...r.luck)), lure: Math.round(between(...r.lure)), control: Math.round(between(...r.control)), haste: Math.round(between(...r.haste)) };
  }
  return { ...rod, ...stats };
}
