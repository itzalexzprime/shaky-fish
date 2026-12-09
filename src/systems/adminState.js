import { mergeFx, eventById } from '../../shared/events.js';
import { bus } from './bus.js';

// What the admin panel has switched on, as the game last heard it from the server (see online/net.js).
// With nothing active every number below is neutral and the normal clock-based conditions run.
//   events: running events, with the end time converted to this computer's clock
//   world:  forced season / day-night / weather, or null
let events = [];
let world = null;
let lastRev = null;
let memo = { key: '', fx: mergeFx([]) };

export function applyAdminState(admin, serverTime) {
  if (!admin) { if (events.length || world) { events = []; world = null; lastRev = null; bus.emit('admin', { events: [], world: null }); } return; }
  const offset = serverTime ? Date.now() - serverTime : 0; // this clock minus the server clock
  events = (admin.events ?? []).filter((e) => eventById[e.id]).map((e) => ({ id: e.id, endsAt: e.endsAt + offset }));
  world = admin.world ? { season: admin.world.season, night: admin.world.night, weather: admin.world.weather, until: admin.world.until == null ? null : admin.world.until + offset } : null;
  if (admin.rev !== lastRev) { lastRev = admin.rev; bus.emit('admin', { events, world }); }
}

export const activeEvents = () => events.filter((e) => e.endsAt > Date.now());
const worldNow = () => (world && (world.until == null || world.until > Date.now()) ? world : null);
export const activeWorld = worldNow;

// The merged effects of everything running right now. Cheap: at most a handful of events.
export function fx() {
  const ids = activeEvents().map((e) => e.id);
  const key = ids.join(',');
  if (key !== memo.key) memo = { key, fx: mergeFx(ids) };
  return memo.fx;
}

// What to hand to conditionsAt(): the admin's overrides plus anything an event forces (Cosmic Night forces night).
export function worldForce() {
  const w = worldNow();
  const f = fx();
  if (!w && !f.forceNight) return {};
  const force = { allowAnyWeather: true };
  if (w?.season) force.season = w.season;
  if (w?.weather) force.weather = w.weather;
  if (w?.night != null) force.night = w.night;
  if (f.forceNight) force.night = true;
  return force;
}
