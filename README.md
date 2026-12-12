# VĀYU

[Play the B♭ trumpet](https://playtime.sh/vayu) · [Open the notebook](https://playtime.sh/vayu#notes) · [Hear the first studies](demos/) · [Read the research](https://playtime.sh/vayu#research)

![A seated glass trumpet player in amber light. The lungs, lips, valves and bore share a live simulation.](vayu/public/share.jpg)

The first question was small. Could a breath, a pair of lips and a straight brass tube make one convincing note?

**Sotto** is the acoustic workbench. **VĀYU** puts the player and a B♭ trumpet in a room. Both run in the browser. The instrument synthesises each note from physical controls. It contains no recorded instrument samples.

## Play

Use a desktop browser with hardware acceleration, WebGL 2, WebAssembly SIMD and Web Audio. Use headphones at a comfortable level.

1. Open [VĀYU](https://playtime.sh/vayu). Click once to enable sound.
2. Hold **A**. Press **J**, **K** and **L** separately, then together.
3. Try a short touch of **Space**. Release **A**. Hold **Shift** to inhale.
4. Double-click the lungs. Observe their shape as you breathe. Double-click the bell and enable **Flow**.
5. Press **T** to see the pressure cycle or a valve stroke at reduced speed. The sound keeps its tempo.
6. Open **Replay**. Choose **Three feet away** for the film performance. You can inspect the player during playback.

| Control | Action |
| --- | --- |
| Trackpad up and down | Change breath pressure |
| Trackpad left and right | Change lip tension |
| Pinch | Change lip aperture |
| Lift | Let the note decay |
| Hold and drag | Play with a mouse or one finger |
| Hover over the chest or mouth | Adjust breath or embouchure |
| Shift / Space | Inhale / articulate with the tongue |
| J / K / L | Press the first / second / third valve |
| A / arrow keys / 1–6 | Sustain / adjust the player / choose a register |
| Double-click / drag / right-drag / scroll | Inspect / orbit / pan / zoom |
| T / C / H | Slow the view / expand controls / hide the display |
| F / R / Esc | Full screen / reset camera / leave inspection or stop |
| N / ? | Open the notebook / playing guide |

Trackpads send scrolling events to the browser. The player infers a lift from the gap between events. Gesture support varies by device and browser.

Use **Record** to save gestures to this browser. Under **Replay**, use the three-dot menu to move a take between computers. The download button renders a stereo 24-bit WAV at 48 kHz. Save important takes before you clear site data.

## Run locally

Open the included [Vayu.html](Vayu.html) or [Sotto.html](Sotto.html) from a local copy. Download the file before you open it. A source preview on GitHub cannot play the instrument. If local file restrictions interfere, use the server below.

Use Node.js 22 and npm. The repository includes the instrument binaries, geometry, materials and measurements for a normal build.

```sh
npm ci
npm run release
npm run preview
```

Open [localhost on port 4179](http://127.0.0.1:4179/vayu). Set `PORT` to choose another port. `npm run release` writes `Vayu.html` and `build/web/vayu/`. The hosted version uses the prefix `/vayu`.

Run `npm start` for the original [Sotto workbench](http://127.0.0.1:4178). The file at the root preserves the original workbench. `npm run build` rebuilds Sotto with the current shared code. Use the `sotto-before-vayu` tag to rebuild the original file exactly.

## Use another interface

`npm run engine` creates `build/wind.mjs`. The [public interface](engine/library.ts) has no dependency on the room, camera, canvas or three.js.

```js
import { Simulation, pair, cylinder, natural } from './build/wind.mjs'

const horn = await Simulation.create()
const tube = await Simulation.create({ strategy: pair(natural, cylinder()) })
for (const voice of [horn, tube]) {
  voice.motor({ effort: 0.45 })
  const { left, right, state } = voice.render(36000)
  console.log(left.length, right.length, state.frequency, state.thorax)
}
```

`render(n)` returns two new PCM buffers and the current state. Copy readings that you want to keep. The next call updates the same state object. Use `monitor(true)` for pressure and flow statistics. Use `motion(true)` for the history viewer. See [interface tests](tests/wind/interface.mjs) for examples.

| Area | Source |
| --- | --- |
| Native model and controls | [lib](lib/), [observer](engine/native/observer.cpp), [control ranges](lib/Controls.def) |
| Player, sensors and scores | [engine](engine/), [airway](engine/airway.ts), [biology](engine/biology.ts), [respiration](engine/pulmonary.ts) |
| Instrument and room | [bore](engine/brass/), [radiation](engine/bell/), [stage](vayu/stage/), [controls](vayu/ui/) |
| Studies and data | [research](docs/Research.md), [measurements](docs/results/), [bench scripts](lab/) |
| Film and release | [score](vayu/room-score.ts), [camera and editing tools](vayu/tools/film/) |

The interface supports several physical descriptions. New instruments can require a different exciter, bore solver, control strategy or geometry. The main room depicts a B♭ trumpet.

## Verify

Run the release build first. Then run these checks.

```sh
npx tsc --noEmit
npm run verify:wind
node vayu/tools/lab.mjs bronchi
node vayu/tools/lab.mjs volume --sweep
node vayu/tools/lab.mjs span
```

Run `npm run verify:book` with Chrome. Set `CHROME` to the Chrome executable if needed. Install the Playwright WebKit browser for `WEBKIT=1 npm run verify:book`. Run `node vayu/tools/live.mjs local --fault` with the preview server active. This test damages one response in its own browser and checks recovery.

For the older Sotto suite, run `npm run build` and `npm test` in a disposable checkout. A local `.venv` can select a compiler build. Without that directory, the default build uses the saved binaries.

### Optional native work

Use Python 3.12 with `ziglang==0.14.1` for these steps.

```sh
sh vayu/tools/observer.sh compare
cmp build/vayu/observer.wasm engine/native/observer.wasm
sh vayu/tools/project.sh
```

The comparison also rebuilds the earlier reference voice. The projector command writes `engine/native/map.wasm`. See [bell modelling](docs/VayuBell.md) for the larger numerical experiment. See [geometry sources](vayu/art/README.md) to reproduce the lung surfaces.

## What the pictures mean

The model couples respiratory pressure, a moving vocal tract, two vibrating lip masses, the mouthpiece and a resonant air column. The wave can return from the bell. It can change the next lip cycle.

The display uses the simulated pressure, volume velocity and valve positions. Light intensity helps the eye see a small change. The glow does not show oxygen concentration. During slow motion, periodic motion and short mechanical events use different time scales.

The five lung surfaces come from an adapted set of anatomical labels. The branches share measurements by generation. Tissue motion, glass depth and fine branches are approximations. See [the player in glass](docs/Glass.md), [the passages](docs/Passages.md) and [the bell](docs/VayuBell.md).

The tests measure stability, tuning, timing, volume, clearance and field agreement. They cannot establish that a listener will mistake the sound for a live player.

## Origins and credits

Saurabh Arora made VĀYU with OpenAI Codex. The starting text was Neville H. Fletcher and Thomas D. Rossing, [*The Physics of Musical Instruments*](https://doi.org/10.1007/978-1-4612-2980-3), Springer, 1991. See chapters 8 and 13–17.

The [notebook](https://playtime.sh/vayu#notes) includes [the original prompts](https://playtime.sh/vayu#prompts), [the two build phases](https://playtime.sh/vayu#timeline), [studies and sources](https://playtime.sh/vayu#research) and [credits](https://playtime.sh/vayu#credits).

The lung geometry adapts Jakob Wasserthal’s [TotalSegmentator v3](https://doi.org/10.5281/zenodo.22688904), University Hospital Basel, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We fitted and simplified the lobe surfaces. The airways are synthetic. The figure uses MPFB2. The room uses materials from Poly Haven. See the [asset credits](vayu/art/README.md).
