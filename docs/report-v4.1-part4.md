# v4.1 part 4: battery and performance

Goal: a much lighter game without removing any content, the same look by default, full 60 FPS everywhere by default.

## How it was measured
`src/dev/perf.js` is a dev-only overlay (dev server and `vite build --mode profile`; **the production bundle does not contain it**, checked: 0 matches).
It shows frame time, CPU time per frame (JS update plus render submission), draw calls, objects, tweens, heap and canvas size, and exposes
`__perf.snapshot()`. Five fixed scenarios were used (summer day clear, autumn night clear, winter snow, spring storm, summer fog), 4-6 s each, on a
visible page. This browser cannot apply a 4x CPU throttle, so the CPU numbers below are desktop numbers: compare them with each other, not with a phone.

## Before and after (default settings, Battery Saver off)
| | before | after |
|---|---|---|
| canvas | 2880 x 1620 (4.67 MP) | 1920 x 1080 (2.07 MP), 56% fewer pixels to fill |
| CPU per frame, clear day | 3.2 ms | 2.9 ms |
| CPU per frame, storm | 3.1 ms | 2.9 ms |
| CPU per frame, fog | 3.0 ms | 3.0 ms |
| CPU per frame, autumn night | 4.5 ms | 4.3 ms |
| CPU per frame, snow | not measured (tab throttled) | 5.5 ms |
| draw calls | 2 to 4 | 2 to 4 |
| frame rate | the screen's rate (about 139 FPS here) | the same, no cap: 60 FPS stays 60 FPS |
| hidden tab / locked phone | frames stop (Phaser), but the music scheduler (every 120 ms), a running audio context, the poll timer and 3 other intervals kept going | everything stops: audio suspended, scheduler cleared, polling and every interval paused; coming back resumes and re-syncs from timestamps |

Honest reading: with the default look the JS cost per frame is about the same (the lake and weather are Phaser Graphics, so most of the cost is the
renderer drawing them, not our code: the lake update itself is about 0.4 ms of the 3 ms). The default savings are the 56% smaller canvas (GPU fill rate)
and the background behaviour. A static-layer cache for the lake was considered and not done: waves, clouds, stars and tree sway are all time-based and
interleaved with static parts, so splitting them risks changing the look.

## Battery Saver (off by default, Settings > Battery)
Lower render resolution (1x: 960 x 540, 89% fewer pixels than before), half the particles (rain, snow, leaves, splashes, confetti), fewer fog layers,
and a 30 FPS limit. Measured: canvas 960 x 540, 29 FPS, snow CPU 5.5 -> 4.2 ms per frame, and with half the frames the CPU work per second is about half
of the default on a 60 Hz screen. Turning it on or off restarts the game once (the canvas size changes); the save is flushed first.
The game *suggests* it (a popup with Turn on / Not now, once per visit, never automatically) when the battery is at or below 20% and unplugged,
only where the browser has the Battery API (Chrome and Android browsers; Safari and Firefox do not). `POWER` in `src/systems/power.js` holds the numbers.

## Other changes
- **Background:** one lifecycle module (`src/systems/lifecycle.js`); audio `suspend()/resume()`; polling, the Titan wake flush, the World tab countdowns and the
  integrity re-check use `visibleInterval`, which stops while hidden.
- **Rendering:** render scale capped at 2x (1x in Battery Saver) instead of up to 3x; splash, burst and confetti objects are pooled and the number alive at once is capped
  (160) instead of creating and destroying a rectangle and three tweens per piece; weather particle counts scale with quality.
- **Saving and network:** localStorage writes are debounced (0.8 s, plus immediately on purchases and whenever the tab hides, from Part 2); the world server is polled every 30 s
  (it was 10 s) and not at all while hidden.
- Not needed after measuring: texture atlases (2 to 4 draw calls, about 10 objects on screen) and a `conditions()` cache (0.02 ms per call).

## Checked
`tools/test/power.test.mjs` (4): Battery Saver is off by default and then nothing is lowered; on it lowers scale, particles and FPS and restarts once; the scale never exceeds
the cap even at devicePixelRatio 3; timers stop while hidden and run again after. In the game build every scene (Shake, Reel with a normal and a lightning fish, Titan, the
Lake with casts and splashes) was launched and stepped with no errors; the local suite (migrate, integrity, events, power: 37 tests) passes, and so do the three Worker suites against `wrangler dev` (8 + 13 + 5). The Worker suites share one server and reset it, so run them one file at a time, not in parallel.

## Not verified here
Actual battery life: that needs a real phone running unplugged for hours. Try it with Battery Saver on and off and compare the percentage after an hour.
The low-battery popup was not triggered on a real low battery (no way to fake the Battery API in this browser).
