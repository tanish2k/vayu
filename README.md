# VĀYU

[Play the B♭ trumpet](https://playtime.sh/vayu) · [Open the notebook](https://playtime.sh/vayu#notes) · [Hear the first studies](demos/) · [Read the research](https://playtime.sh/vayu#research)

![A seated glass trumpet player in amber light. The lungs, lips, valves and bore share a live simulation.](vayu/public/share.jpg)

The first question was small. Could a breath, a pair of lips and a straight brass tube make one convincing note?

**Sotto** is the acoustic workbench. **VĀYU** puts the player and a B♭ trumpet in a room. Both run in the browser. The instrument synthesises each note from physical controls. It contains no recorded instrument samples.

## Play

Use a desktop browser with hardware acceleration, WebGL 2, WebAssembly SIMD and Web Audio. Use headphones at a comfortable level.

1. Open [VĀYU](https://playtime.sh/vayu). Click and hold on the scene. Follow the guide to shape your first note.
2. Hold **A**. Press **J**, **K** and **L** separately, then together.
3. Try a short touch of **Space**. Release **A**. Hold **Shift** to inhale.
4. Double-click the lungs. Observe their shape as you breathe. Double-click the bell and enable **Flow**.
5. Press **T** to see the pressure cycle or a valve stroke at reduced speed. The sound keeps its tempo.
6. Open **Replay**. Choose **Three feet away** for the film performance. You can inspect the player during playback.
7. Open **Playlist** to choose a live piece or play the full ten-minute set.

Press **?** and choose **Show first notes** to repeat the guide. On a touchscreen, hold **Breath** to inhale.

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

## The playlist

Open the [standalone playlist](Vayu.html#playlist) in a browser. Choose a title or **Play both**. **Listening notes** opens a [guide to the performances](docs/Recital.md) in the notebook. During playback, **Inspect** follows the player inside the instrument. **Replay** brings back the transport.

| Original composition | Duration | The player |
| --- | --- | --- |
| [The Light Upstairs](vayu/performance/upstairs.ts) | 4:42 | A solo ballad in E♭ inspired by Chet Baker. Listen for the two implied voices at 2:06. |
| [Salt Meridian](vayu/performance/meridian.ts) | 5:18 | A study of vocal bends inspired by Jon Hassell. Live harmonies follow one trumpet and fall away in the last breath. |

The [player](vayu/performance/player.ts) turns each score into timed changes of breath, lip tension, mouth shape, tongue and fingers. The real-time solver produces the sound and drives the visible musician. The [harmonizer](engine/prism.ts) starts with empty delay lines. In *Salt Meridian*, the three-dot menu lets you **Hear trumpet alone** and restore the live harmonies without interrupting the music. Both scores work offline and travel with the app. Saved gestures and audio exports keep the full arrangement.

## One breath

[Listen blind](https://playtime.sh/vayu/listen) · [Play One breath](https://playtime.sh/vayu/breath) · [Compare recordings](https://playtime.sh/vayu/listen#compare) · [Get the desktop edition](https://playtime.sh/vayu/Vayu-One-Breath.zip)

Choose **Playlist → One breath** to try a quiet note, three mutes and six live reconstructions of recorded trumpet gestures. Each stage keeps its own take library. Choose **Playlist → Back to VĀYU** to return to the original instrument and its saved takes.

The [research notes](lab/breath/README.md) cover the recordings, the physical model, the limits of the comparisons and the checks for both editions.

After installing the [experiment dependencies](lab/breath/README.md#reproduce-the-experiment), use `npm run breath` and `npm run breath:serve`. Open [One breath](http://127.0.0.1:4181/vayu#breath) or choose **Playlist → One breath**. For the listening room, build the comparison clips separately with `npm run breath:listen -- --fetch`.

## Usage on playtime.sh

The hosted site measures visits, first notes, time spent playing and listening, and use of the guide.
The standalone files run without analytics. See [measurement rules and the private report](docs/Usage.md).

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
| Music | [compositions](vayu/performance/), [playlist](vayu/ui/playlist.ts), [listening notes](docs/Recital.md) |
| Instrument and room | [bore](engine/brass/), [radiation](engine/bell/), [stage](vayu/stage/), [controls](vayu/ui/) |
| Studies and data | [research](docs/Research.md), [measurements](docs/results/), [bench scripts](lab/) |
| Film and release | [score](vayu/room-score.ts), [camera and editing tools](vayu/tools/film/) |

The interface supports several physical descriptions. New instruments can require a different exciter, bore solver, control strategy or geometry. The main room depicts a B♭ trumpet.

## Verify

Run the release build first. Then run these checks.

```sh
npx tsc --noEmit
npm run verify:wind
npm run verify:playlist
node vayu/tools/lab.mjs bronchi
node vayu/tools/lab.mjs volume --sweep
node vayu/tools/lab.mjs span
```

For a complete replay check, use `VAYU_FULL=1 node --test tests/wind/recital.mjs` after building the engine. It compares both channels of every earlier study, sample for sample, to the original observer. `npm run verify:playlist -- --full` runs the ten-minute set in a browser at performance speed and checks both endings, the handoff and the player's sensor readings. The browser test uses muted output.

`npm run render:playlist` checks the notes, breaths and pitch ranges and writes both gesture files, two reference WAVs and a [measurement report](docs/results/recital.json) to `build/vayu/playlist/`. These listening copies stay outside the app. Then `npm run verify:playlist -- --compare` can compare the complete live worklet output with both WAVs in a 48 kHz browser. To exercise the extremes of the seated player's movements, run the `fingering`, `seal` and `span` labs with `--recital`.

Run `npm run verify:book` with Chrome. Set `CHROME` to the Chrome executable if needed. Install the Playwright WebKit browser for `WEBKIT=1 npm run verify:book`. Run `node vayu/tools/live.mjs local --fault` with the preview server active. This test damages one response in its own browser and checks recovery.

For the older Sotto suite, run `npm run build` and `npm test` in a disposable checkout. A local `.venv` can select a compiler build. Without that directory, the default build uses the saved binaries.

### Performance measurements

With NumPy and SciPy, `python lab/recital.py ballad` applies the earlier contour screen to the exported trace. The two optional bench experiments need the acoustic lab environment and its fitted controls. Run `node vayu/tools/lab.mjs sound`, `node vayu/tools/soft.mjs` and `python lab/recital.py soft` for the matched 31-note test.

The transition experiment repeats the same change of pitch, pressure and fingering with and without tactile feedback. These are counts of transitions. A single transition can need two corrective movements.

| Player | Trials | Unsettled without feedback | Received feedback | Still unsettled at 371 ms |
| --- | ---: | ---: | ---: | ---: |
| Original VĀYU motor tables | 3,968 | 51 | 55 | 1 |
| Recital player, same inputs | 3,968 | 29 | 31 | 0 |
| Recital player, independent inputs | 992 | 6 | 6 | 0 |

The first set informed the adjustments. The independent set uses seed 13788417 with 32 approaches to each of 31 concert pitches. Two of the 31 corrected transitions in the development set would have settled on their own. The [test](lab/links.py) requires pitch within 36 cents, a fundamental energy ratio above 0.177 and pressure correlation across a period above 0.914. It checks the median of the final eight measurements. These thresholds describe a sustained landing. They are inappropriate for intentional bends.

To run the independent test on macOS with the fitted lab in place, use the following commands. The option `--previous lab/cache/craft/mech4.npz` repeats the original set when that cache is available.

```sh
clang++ -std=c++20 -O3 -fno-fast-math -ffp-contract=off -dynamiclib lab/assay.cpp -o build/assay.dylib
python lab/recital.py slurs
```

### Optional native work

Use Python 3.12 with `ziglang==0.14.1` for these steps.

```sh
sh vayu/tools/observer.sh compare
cmp build/vayu/observer.wasm engine/native/observer.wasm
cmp build/vayu/recital.wasm engine/native/recital.wasm
sh vayu/tools/project.sh
```

The comparison also rebuilds the earlier reference voice. The original observer stays with the film. The recital build embeds both sets of motor responses. Scores request the new player and listening geometry explicitly. The projector command writes `engine/native/map.wasm`. See [bell modelling](docs/VayuBell.md) for the larger numerical experiment. See [geometry sources](vayu/art/README.md) to reproduce the lung surfaces.

## What the pictures mean

The model couples respiratory pressure, a moving vocal tract, two vibrating lip masses, the mouthpiece and a resonant air column. The wave can return from the bell. It can change the next lip cycle.

The display uses the simulated pressure, volume velocity and valve positions. Light intensity helps the eye see a small change. The glow does not show oxygen concentration. During slow motion, periodic motion and short mechanical events use different time scales.

The five lung surfaces come from an adapted set of anatomical labels. The branches share measurements by generation. Tissue motion, glass depth and fine branches are approximations. See [the player in glass](docs/Glass.md), [the passages](docs/Passages.md) and [the bell](docs/VayuBell.md).

The tests measure stability, tuning, timing, volume, clearance and field agreement. They cannot establish that a listener will mistake the sound for a live player.

## Origins and credits

Saurabh Arora made VĀYU with OpenAI Codex. The starting text was Neville H. Fletcher and Thomas D. Rossing, [*The Physics of Musical Instruments*](https://doi.org/10.1007/978-1-4612-2980-3), Springer, 1991. See chapters 8 and 13–17.

The [notebook](https://playtime.sh/vayu#notes) includes [the original prompts](https://playtime.sh/vayu#prompts), [the two build phases](https://playtime.sh/vayu#timeline), [studies and sources](https://playtime.sh/vayu#research) and [credits](https://playtime.sh/vayu#credits).

The lung geometry adapts Jakob Wasserthal’s [TotalSegmentator v3](https://doi.org/10.5281/zenodo.22688904), University Hospital Basel, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We fitted and simplified the lobe surfaces. The airways are synthetic. The figure uses MPFB2. The room uses materials from Poly Haven. See the [asset credits](vayu/art/README.md).
