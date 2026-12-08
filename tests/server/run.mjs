// Starts two local copies of the real Worker (wrangler dev), runs the integration tests against them, then stops them.
//   server A (port 8787): normal rules, with test hooks and fast timings
//   server B (port 8788): same, but species come back on their own after zero (ZERO_BEHAVIOR=restock)
import { spawn, spawnSync } from 'node:child_process';
import { rmSync, existsSync, openSync, mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', '..');
const serverDir = path.join(root, 'server');
const common = ['--ip', '127.0.0.1', '--var', 'ALLOW_TEST_HOOKS:true', '--var', 'ALLOW_LOCAL_ORIGINS:true', '--var', 'HOOK_CHANCE:1', '--var', 'MIN_CATCH_MS:1500',
  '--var', 'CAST_MIN_INTERVAL_MS:300', '--var', 'STATE_CACHE_SECONDS:0', '--var', 'NAME_CHANGE_COOLDOWN_MS:1000', '--var', 'ADMIN_TOKEN:test-admin-token',
  '--var', 'AGONOIC_MIN_INTERVAL_MS:200', '--var', 'BOSS_MIN_STRIKE_MS:200', '--var', 'WAKE_MIN_CATCH_MS:100', '--var', 'WAKE_CAPACITY:60', '--var', 'BOSS_HP:1000',
  '--var', 'BOSS_FINAL_WINDOW_MS:1200', '--var', 'BOSS_COOLDOWN_MINUTES:0', '--var', 'BOSS_DURATION_MINUTES:60',
  '--var', 'TOURNAMENT_MIN_SUBMIT_MS:300', '--var', 'PROFILE_PUT_MIN_MS:4000'];

const servers = [
  { port: 8787, state: '.wrangler/itest-a', extra: [] },
  { port: 8788, state: '.wrangler/itest-b', extra: ['--var', 'ZERO_BEHAVIOR:restock', '--var', 'RESTOCK_AFTER_HOURS:0.0004', '--var', 'RESTOCK_AMOUNT:5'] },
];
const procs = [];

function stopAll() {
  for (const p of procs) {
    try { spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
    try { p.kill(); } catch { /* ignore */ }
  }
}
process.on('exit', stopAll);
process.on('SIGINT', () => { stopAll(); process.exit(1); });

async function waitHealthy(port) {
  for (let i = 0; i < 90; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(4000) }); if (r.ok) return; } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error(`server on ${port} did not start`);
}

for (const s of servers) {
  const dir = path.join(serverDir, s.state);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  mkdirSync(path.join(serverDir, '.wrangler'), { recursive: true });
  const log = openSync(path.join(serverDir, '.wrangler', `itest-${s.port}.log`), 'w');
  const p = spawn('npx', ['wrangler', 'dev', '--port', String(s.port), '--persist-to', s.state, ...common, ...s.extra], { cwd: serverDir, shell: true, stdio: ['ignore', log, log] });
  procs.push(p);
}
await Promise.all(servers.map((s) => waitHealthy(s.port)));
console.log('servers up, running tests');

// usage: node tests/server/run.mjs [3a|3b|3c|all]
import { readdirSync } from 'node:fs';
const stage = process.argv[2] ?? 'all';
const all = readdirSync(path.join(root, 'tests', 'server')).filter((f) => f.endsWith('.itest.mjs')).sort();
const files = (stage === 'all' ? all : all.filter((f) => f.startsWith(stage))).map((f) => path.join('tests', 'server', f));
if (!files.length) { console.error('no test files for', stage); stopAll(); process.exit(1); }
const res = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { cwd: root, stdio: 'inherit', env: { ...process.env, SERVER_URL: 'http://127.0.0.1:8787', SERVER2_URL: 'http://127.0.0.1:8788' } });
stopAll();
process.exit(res.status ?? 1);
