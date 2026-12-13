# VĀYU · One breath

This edition asks what happens when the player has a single exposed note, with no arrangement to hide behind. It also lets you fit three mutes, follow the air through them and compare the results against real performances.

The starting point is [VĀYU at a5b39c7](https://github.com/tanish2k/vayu/commit/a5b39c727484d5ebd026c1c9b94651a31e945775). The [original stage](https://playtime.sh/vayu#playlist) keeps its solver, scores and take library. Choose **One breath** in its playlist to open the second stage.

## A first listen

If you want to listen blind, [start with the unlabelled pairs](https://playtime.sh/vayu/listen). Open the comparisons only after your first run. Use a comfortable headphone volume. Answers stay in the tab until you save a copy to your device.

On [the stage](https://playtime.sh/vayu/breath), try **F4 · Soft tongue**, then **Air first**. Listen to how long it takes for the buzz to settle and how the last pulse gives way to air. **Late swell** gives the note an arc, with delayed vibrato. **Let the player adjust** changes effort and tuning for each mute. Turn it off to compare identical movements and seed through four different bells.

* **Play it yourself** keeps the chosen bell under your hands. Use the pad or keyboard, record a take and reopen its `.sotto.json` file in this edition. The experiment uses its own local library, even offline. You can import gesture files from the release. A muted take carries its mute type. The release cannot reproduce that load.
* In **Inspect → Bell → Flow**, place the probe in the neck, inside a mute or beyond its outlet. **T** slows the motion and shows the direction of the air. The readout changes from 6 ms RMS to signed values. An arrow can point inward while the player breathes out. The air oscillates in both directions.
* On the open instrument, **From recordings** offers F4, B4 and E5. With a mute, **Hear rising fourths** plays a seven-note climb on a single breath. The [labelled comparisons](https://playtime.sh/vayu/listen#compare) also let you download the gestures or open any of the six reconstructions on stage. Try **Attack**, **Sustain** or **Release** on a full Iowa note, or choose an individual pitch in a muted climb. **Repeat** alternates both takes when you use **Play both**.

For a quick listen, open [Four comparisons](https://playtime.sh/vayu/Four-comparisons.wav). This 40-second sampler has eight cue points. Each pair puts the reference first. The online SWAM mix stays out of the file.

| Seconds from the start | Reference | VĀYU |
| --- | ---: | ---: |
| Open F4 | 0 | 5.50 |
| Straight | 12 | 16.50 |
| Cup | 21.50 | 26 |
| Stemless Harmon | 31.50 | 35.75 |

The stage creates the sound from simulated breath, lips, vocal tract, valves, bore, bell and room. The rig and the audio share the player's movements and the instrument's measurements. The separate listening page plays clips so it can conceal the source, equalise loudness and repeat exactly.

## What changed in the quiet note

[The player's instructions](../../vayu/performance/breath.ts) give the lungs 1.24 s to draw air and the fingers time to set the valves. During the note a 40 Hz sequence changes rib pressure, tongue, lip tension, gap, stretch, mouthpiece contact and the direction of the bell. The lip and air dynamics run at 96 kHz. As the breath ends the corners ease open and the contact with the rim lightens. A seeded drift gives the player repeatable small changes of balance and posture. The existing compositions keep their own phrasing.

We measured the non-vibrato, open-bell pianissimo gesture. The **release control** reproduces the earlier soft-note preparation from [the original lab](../../vayu/tools/soft.mjs). The **new player** uses Soft tongue. Each plays all 31 concert pitches from E3 through B♭5 with a 4.06 s hold and three seeds per pitch. Both use the concert player mode, a dry, initially centred listener 1.524 m away, a short 250 ms preparation and no staged inhalation. The on-stage performer includes the intake and the room.

| Median over takes | Takes | Attack, ms | Release, ms | Slow pitch SD, cents | Slow level SD, dB | Harmonic centre, Hz |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Iowa B♭ trumpet | 31 | 32 | 310 | 1.93 | 0.346 | 1,218 |
| TinySOL C trumpet | 28 | 86.5 | 304 | 1.66 | 0.317 | 836 |
| Release control | 93 | 64 | 198 | 1.72 | 0.266 | 799 |
| New player | 93 | 47 | 344 | 2.06 | 0.343 | 800 |

**What got closer?** Pairing each recording with the same pitch in each seed gives the following median absolute differences. Each arrow goes from the release control to the new player. Taking a difference per pair matters because the two libraries sound quite different.

| Reference | Attack, ms | Release, ms | Slow pitch SD, cents | Slow level SD, dB | Harmonic centre, Hz |
| --- | ---: | ---: | ---: | ---: | ---: |
| Iowa | 41 → 23 | 107 → 76 | 0.655 → 0.681 | 0.098 → 0.112 | 430 → 429 |
| TinySOL | 48 → 60.5 | 105.5 → 75.5 | 0.828 → 0.844 | 0.134 → 0.120 | 56 → 57 |

The new note disappears more like the recordings in both collections. Iowa entrances also got closer. The TinySOL entrance result got worse, and several of its files already contain sound at the first sample. The blind trials use their sustain only. Level movement now has a similar overall scale to the recordings, although the pitch-by-pitch differences remain mixed. The ordinary quiet preparation is still markedly darker than Iowa. These are descriptive comparisons against recordings used during development. They do not establish a listening preference.

### Measurement protocol

[The analysis](metrics.py) works on the emitted waveform. The 300 signals comprise the 245 open-bell takes above, 16 muted recordings and 39 muted simulations. The latter cover 13 notes per mute. The fitted examples below are separate. [The summary](summary.json) contains the comparisons rounded to four decimal places.

* [Preparation](bench.py) converts both sides to mono at 48 kHz and applies the same second-order 45 Hz high-pass filter. A millisecond power trace is smoothed with a Gaussian of σ = 4 ms and referenced to its central half. Attack is the time from the first −24 dB crossing to the first −3 dB crossing. Release runs between the corresponding last crossings in reverse order.
* The steady pitch is measured independently from peaks of 86 ms spectra. We then follow complex amplitudes over four periods every 2 ms for up to 16 harmonics below 8.9 kHz. The centre is the power-weighted mean frequency of those partials. Slow variation is the standard deviation after Gaussian smoothing with σ = 56 ms, over up to 2.124 s in the middle of the sounding interval. The middle band measures the difference between 14 and 56 ms smooths.
* Seeds are 32748, 213027 and 84043 plus 51 times the concert MIDI note. The one TinySOL pp file labelled A3 that measures 234.19 Hz is excluded. The quantitative TinySOL set includes library transpositions. The listening test uses only untransposed takes.
* On eight matched VSCO tones per mute, median absolute pitch differences were 0.41 cents for straight and 3.05 cents for Harmon. Their respective harmonic-centre differences were 362 and 336 Hz. Harmon's third partial differed by 11.52 dB relative to the fundamental. The held-note comparison has no equivalent cup recordings.

## Blind test

The [listening room](https://playtime.sh/vayu/listen) presents two recordings of the same concert pitch. Listen to both all the way through and choose the human. Repeats are allowed. Confidence is optional. The answer key, per-group counts and a downloadable JSON report appear at the end. The browser sends no answers anywhere, requests no microphone and makes no network requests during the test. Closing the tab or reloading discards the session.

| Set | Trials | Material |
| --- | ---: | --- |
| Open bell | 16 | Eight complete Iowa notes, eight TinySOL sustained centres. Within each source four are paired with the release control and four with the new player. |
| With mutes | 8 | Four straight, four Harmon sustains from VSCO 2, all paired with the new player. |

[Assembly](listening.py) uses equal-length clips, matched within 0.01 LU of −24 LUFS by one constant gain each. The 48 kHz mono clips have the same fades on both sides and a peak below 0.35 full scale. To match a complete note, the simulated player changes when to let go, then plays again. The −24 dB durations must agree within 8 ms. The clips include 160 ms of lead and 240 ms of tail. Sustains use the middle 2.8 seconds with 35 ms fades. No pitch correction, time stretching, dynamic compression or noise matching is applied to the clips.

The order and assignment are shuffled. Within each source and player group of four the human is A twice and B twice. The [chance calculation](placements.mjs) holds the listener's choices fixed and counts all balanced human-side assignments, 1,296 for open and 36 for muted. Always choosing A gives exactly half in either set. These are short, paired identification exercises. The two players face different pitches in a given run, and the different horns, rooms, recording chains and breaths can all be cues. A near-chance result alone cannot establish equivalence.

A second calculation asks whether the two players were identified equally often on the open test. Keep each note, recording side and answer fixed. In each collection, separately for human A and human B, reassign two trials to each player. The contrast counts how often the **absolute** gap in hits equals or exceeds the observed gap across all 1,296 permitted assignments. A positive signed gap means more correct identifications against the release.

**No human listening results are included.** The automated test deliberately chooses A to check counterbalancing, blocking the labels until the set ends, and local export. For an independent run, use a fresh tab and finish the blind sets before the comparisons. Exposure to an answer key or labelled comparisons within the same tab is recorded in the report.


### Reviewing listener exports

For a shared test, give each listener the same [portable edition](#reproduce-the-experiment). Ask them to save their first set before reviewing the key. The browser stores no name or listener ID. To combine files you have received, pass them explicitly to the [local analysis](tally.mjs). For example, with files saved under `build/responses/`, run

```sh
node lab/breath/tally.mjs build/responses/*.json
```

It verifies trial counts, clip-set fingerprints, unique pitches within each collection, source and player balance, and checks that the choices agree with the reported hits. It rejects repeated answer sequences and separates sessions with prior exposure in the same tab. It recalculates the chance distributions from the assignments and choices, then combines them assuming independent randomisations. The two fractions describe scores at least as high and player gaps at least as large under those respective assumptions. The unit is a session. An anonymous file cannot tell whether the same person has already listened in another tab. Keep one initial run per person per test for interpretation.

## Six performances based on recordings

These are **fits to specific examples**. [The study measurements](studies.json) include individual partial levels for the three exposed notes and a pitch and centre for each of the 21 muted notes. The recordings guide when and how the player moves. No recording drives the solver, and the fitted takes are excluded from the blind trials. A close pitch match alone says very little about how alike two trumpets sound.

To fit a performance, I varied the timing, air pressure, lip tension and opening, tongue, and direction of the bell. Each trial ran the physical model at 96 kHz. I compared the 48 kHz output with the recording for pitch, timing, energy and the balance of the partials. For the climbs I tested alternative movements from the state reached at the preceding note, then checked the chosen sequence again from the initial breath. The saved parts contain the resulting movements. The build reproduces the performances and measurements without rerunning the search.

### Three exposed notes

[The gestures](../../vayu/performance/echo.ts) shape pressure, lip posture, tongue, air and orientation. B4 starts softly, then the jaw and lips move together into an accelerating vibrato. E5 uses a narrower opening, firmer air, a different projection angle and a more distant-sounding space. Both gestures set the attack, then ease the lips and vocal tract into position. The musician interpolates pressure, lip tension, gap, stretch, bell angle, distance and pivot from markings every 50 ms. These three reconstructions start just before the attack. Use **Play one breath** to hear the longer intake.

| Play the pair | Reference | Pitch error from equal temperament, reference / VĀYU | Harmonic centre, reference / VĀYU |
| --- | --- | ---: | ---: |
| [B4](https://playtime.sh/vayu/listen#compare/demo/71) | SWAM mix, 0.456–1.680 s | +4.46 / +4.24 cents | 728 / 723 Hz |
| [E5](https://playtime.sh/vayu/listen#compare/demo/76) | SWAM mix, 207.425–208.825 s | −4.83 / −4.69 cents | 1,640 / 1,624 Hz |
| [F4](https://playtime.sh/vayu/listen#compare/study/65) | Iowa, non-vibrato pp | −18.63 / −18.64 cents | 1,342 / 1,343 Hz |

**SWAM is a listening reference only.** The two short windows come from the public 2025 mix of *Ostinato Largo*. Its orchestration, instrument settings, room and processing are unknown. A dominant harmonic series can include more than one source. These comparisons cannot isolate the dry SWAM instrument. In E5, the model's third harmonic is 3.19 dB weaker and the fourth is 4.59 dB stronger, even though the two centres are within 16 Hz.

### Listening to the F4

Compare the [Iowa reconstruction](https://playtime.sh/vayu/listen#compare/study/65) with the [standard F4](https://playtime.sh/vayu/listen#compare/iowa/65). The first reconstruction was close in pitch and overall brightness, yet its fourth harmonic was about 14 dB too weak relative to the fundamental. It also approached the note from above. The recording rises into the pitch from below.

For this take, the player pulls the main slide 1.77 mm, starts with less lip tension and briefly opens the aperture a further 0.059 mm as the oscillation settles. A quieter jet and a steadier jaw reduce extra vibration between harmonics. [The longer gesture](../../vayu/performance/echo-movements.json) marks changes to lip tension, distance, azimuth and pressure every 150 ms. The release begins before the sound has died away. Lip support shifts late in the fade to keep the pitch from falling as the air runs out.

| Measure | Iowa | VĀYU |
| --- | ---: | ---: |
| Attack | 42 ms | 43 ms |
| Sounding time between −24 dB crossings | 4,433 ms | 4,433 ms |
| Release | 389 ms | 389 ms |
| Pitch movement | 2.99 cents | 2.77 cents |
| Level movement | 0.28 dB | 0.26 dB |
| Fourth harmonic relative to the fundamental | +15.66 dB | +13.14 dB |

The close numbers apply only to this particular recording and measurement window. The attack and individual harmonics still differ. The second harmonic is 2.83 dB weaker in VĀYU and the fourth is 2.52 dB weaker.

[The labelled charts](demo.py) use a separate descriptive analysis for playback. Every 10 ms a 70 ms Hann window looks for a fundamental within 4.5% of the concert pitch. The centre weights energy within 26 Hz of each partial up to 7.8 kHz. The table uses the centre two seconds of a complete note or the part of a short window after 200 ms and before its final 130 ms. Pitch is relative to A4 = 440 Hz. Movement is the standard deviation within the window. The public demo windows and model excerpts are matched by constant loudness gain and short edge fades. The live studies include the model's full release in stereo.

I checked the decoded buffers just before playback in Chrome and WebKit. In both browsers the two public excerpts and their VĀYU counterparts measured within 0.001 LU of −24 LUFS. The pitch and harmonic centres agreed with the table above at the displayed precision. This checks the playback comparison with the current stream. It cannot remove the ambience or other instruments in the published mix.

### Following the note over time

Two notes can have equal median pitches while bending in opposite directions. [The tracking comparison](listening.py) uses the points in the graphs, 30 ms apart in the two short windows and 50 ms apart on the full F4. Each point is the median of three or five estimates. The last group can be shorter. The level is relative to each take’s own median in the analysis window. The pitch trace has a gap if the relative level is at or below −23 dB or at most 53% of the energy below 7.8 kHz falls in harmonic bands.

The table uses points with pitch in both traces. It takes the absolute difference at the same instant, without sliding either recording or stretching time. The 90th percentile is the smallest measured gap that covers at least 90% of points. In the player, open **Read the measurements** on any single-note pair to see these values.

| Pair | Points compared | Pitch gap, median / 90th | Relative level gap, median / 90th |
| --- | ---: | ---: | ---: |
| SWAM mix B4 | 36 / 39 | 4.00 / 9.40 cents | 1.00 / 2.30 dB |
| SWAM mix E5 | 44 / 45 | 0.50 / 1.20 cents | 0.55 / 1.60 dB |
| Iowa F4 | 88 / 96 | 1.50 / 3.90 cents | 0.10 / 0.70 dB |

In an earlier fit, the overall B4 pitch differed by 0.53 cents, yet the median gap at matching moments was 6 cents. Revising the entry, lip posture and timing of the movements reduced that gap to 4 cents. The E5 gap fell from 1.45 to 0.50 cents. The revised E5 has a slightly lower harmonic centre than the previous 1,626 Hz. Neither comparison separates vibrato from the effects of the other sounds in the mix.

### Three short phrases

[The three exercises](../../vayu/performance/fourths.ts) start with a draw of air. Each climbs through F3, B♭3, E♭4, A♭4, D♭5, G♭5 and B5 with a single continuous air column. The highest note sits above the normal fingering table. The player tightens from the B♭5 preparation and uses the second valve. Pitch, articulation and level are consequences of the controls. The model plays the transitions and the release too.

| Play the pair | Median absolute pitch difference | Median absolute harmonic-centre difference |
| --- | ---: | ---: |
| [Straight](https://playtime.sh/vayu/listen#compare/fourths/straight) | 0.64 cents | 61 Hz |
| [Cup](https://playtime.sh/vayu/listen#compare/fourths/cup) | 0.56 cents | 32 Hz |
| [Stemless Harmon](https://playtime.sh/vayu/listen#compare/fourths/harmon) | 2.32 cents | 319 Hz |

The medians conceal misses. The Harmon B♭3 and E♭4 sit 23.44 and 21.77 cents below the recordings. The straight B♭3 and G♭5 have centres 538 and 474 Hz too low. On the cup B5, the first attempt produced almost only the fundamental. Changing lip posture and air raised the centre from 996 to 1,870 Hz against 1,902 Hz in the recording. The third harmonic is still weak and the fifth is too strong.

For each mute the fitted [part](../../vayu/performance/fourths.json) gives attack times and seven rows of motor instructions. In order, each row specifies effort, lip-frequency multiplier, pressure multiplier, gap change, stretch, pivot, closure and attack offsets, attack length, glottis, tongue, lean, aim, pressure slope, quality factor and third-valve slide. The last eight columns adjust lip width, weight, arch, roll, tongue position, contact, thickness and rim force. These are relative to the usual preparation for the note. Times are in seconds, angles in degrees and slide travel in millimetres.

[The short-note analysis](fourths.py) uses eight 74 ms Hann windows, starting 120 ms into each interval and advancing by 25 ms. The first five partials vote on the spacing, weighted by peak power. The centre includes energy within 28 Hz of each harmonic up to 7.8 kHz. These medians cover only seven note interiors per mute. The full phrase is where attacks, intonation between notes and the change of colour in the upper register can be heard.

## What a mute changes

The mute changes the load seen by the lips. Some air returns into the tube, some circulates in cavities and some radiates toward the listener. This changes how the note starts and where it settles, even when all the player's movements stay the same.

[The cross-sections](../../engine/bell/inserts.json) are axial distance from the bell rim and radius, in millimetres. The acoustic mesh, stage metal and menu drawings read these profiles. Straight leaves a gap around a narrow-necked cone. Cup adds a shell facing back toward the bell. The stemless Harmon seals the outer gap with cork and vents through the centre of the bulb. These are idealised designs. The calculation has rigid axisymmetric walls, omits the three individual straight/cup supports and approximates losses. It does not resolve metal flex or the detailed boundary layers around the cork and walls.

1. [Mesh the air](../inserts/mesh.py) inside the flare, between the surfaces and out to a 136 mm sphere. Use the existing [linear triangular finite-element solver](../../lib/Exterior.cpp) for a 6,144-sample response at 96 kHz. There are 29 substeps per sample for straight and cup, 46 for Harmon. The solver's energy balance and aperture flux are checked before fitting.
2. [Fit the return and the outgoing field together](../inserts/modes.py). ESPRIT identifies stable complex conjugate modes on multiple channels. The recursion starts after 320 samples. The return has 640 direct coefficients, the other channels 448. The fitted lifetime is capped at 42 ms and Q at 140 to regularise poorly observed, nearly lossless modes. These limits are modelling choices.
3. [Audit the actual stored float32 responses](../inserts/audit.py). The reflection amplitude bound covers the interval between FFT bins using a second-derivative bound, plus the remaining geometric tail. The three bounded returns are below 0.9996. This tests the passive bell return. The breathing, non-linear player still supplies energy.
4. At performance time [the bell](../../lib/Bell.h) and [the cavity state](../../engine/native/Cavity.inc) run inside the AudioWorklet. The three `.bank` files each hold 140,416 bytes of model coefficients. There are no recorded trumpet samples in the instrument.

| Model | Vertices at 1.15 mm | Returned + radiated energy / input | Mode pairs | Low mouthpiece peaks, Hz |
| --- | ---: | ---: | ---: | --- |
| Release, open | — | — | — | 82, 229.5, 344.5 |
| Straight | 31,557 | 0.99798 | 45 | 81, **144.5**, 231.5, 345.5 |
| Cup | 31,530 | 0.99748 | 39 | 81, **144**, 231.5, 345 |
| Harmon | 31,476 | 0.99918 | 43 | 79.5, **156**, 238, 349 |

The bold peak is absent in the open instrument. A coarser 1.9 mm solve gave 145, 144.5 and 157 Hz. The reported frequency grid is 0.5 Hz. An additional low impedance peak is qualitatively consistent with [Matthias Bertsch's measurements, page 4](https://matthias-bertsch.at/Downloads/MB-PDF/1995e_MB-CAC-mutes.pdf#page=4). Matching a qualitative feature is weaker evidence than measuring the same physical bell and insert.

[The 168-case performance sweep](sweep.mjs) covers eight pitches, three articulations and seven settings. No case clipped or triggered a numerical reset. The largest absolute median tuning error on the open instrument was 3.79 cents. The same measure for straight, cup and Harmon was 9.95, 9.85 and 41.14 cents with the original movements, and 4.29, 3.92 and 8.90 cents with adjustment enabled. The sweep uses the player's pressure-based pitch sensor. The recording comparisons use the audio itself.

### Seeing the air

[Observation](../inserts/observation.py) samples the same time integration on a 145 by 29 lattice from 219.98 mm inside the bell to 110 mm beyond its rim. Pressure comes from the centred derivative of potential. Velocity comes from the volume-weighted gradient, with wall and axis constraints. The aperture retains the summed normal force of the original mesh. [Reduction](../inserts/plane.py) fits these observations to the same delays and poles as the audio, preserves two directions for the rim averages, and compresses to 256 joint directions with signed 12-bit weights.

| Insert | Pressure | Axial speed | Radial speed | Live rim pressure | Live rim flow |
| --- | ---: | ---: | ---: | ---: | ---: |
| Straight | 0.087% | 0.085% | 0.083% | 0.065% | 0.032% |
| Cup | 0.181% | 0.134% | 0.132% | 0.039% | 0.037% |
| Harmon | 0.075% | 0.074% | 0.073% | 0.038% | 0.020% |

The first three columns are compression errors against the fitted grid, measured in the impulse-energy norm. The last two are relative RMS differences against the engine over 791 [live observations](../../tests/breath/fields.mjs). The area integrals are constrained to match the solver before compression. These numbers measure internal agreement. A microphone and a real velocity probe would be needed to assess accuracy against a particular physical mute.

[The display](../../engine/bell/chamber.ts) starts with the measured complex state 576 acoustic ticks ago and advances the same equations to the displayed instant. This yields six milliseconds of phase-resolved history, including energy stored before the observation window. Interpolation across a metal boundary is forbidden. Inside a wall or an unresolved slit the probe gives no reading. A hosted stage requests the selected field once and checks its hash. A missing field does not interrupt a note.

## Recordings and attribution

The recording sources are independent of the physical model. [The fetcher](sources.py) pins the collection revision or checks the file digests. Local source files, rendered comparisons and answers are excluded from the repository.

* [University of Iowa Musical Instrument Samples](https://theremin.music.uiowa.edu/MISBbtrumpet.html), created by Lawrence Fritts. Aren Van Houzen played a Bach 180S37. Jean-Paul Perrotte recorded it on 16 May 2003 with a Neumann KM 84 in an anechoic chamber at five feet. The three non-vibrato pp scales cover E3–B3, C4–B4 and C5–B5.
* [TinySOL](https://zenodo.org/records/3685367), Carmine-Emanuele Cella, Daniele Ghisi, Vincent Lostanlen, Fabien Lévy, Joshua Fineberg and Yan Maresz, 2020. The selected pianissimo C trumpet sustains are trimmed, converted, filtered, faded and level matched under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
* [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Brass/Trumpet), Versilian Studios, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Straight and Harmon sustains use the first velocity and first round robin. The library calls MIDI 60 C3. This study calls it C4.
* Ovinus Real, 2020, [straight](https://commons.wikimedia.org/wiki/File:Straight_mute_trumpet_demo.ogg), [cup](https://commons.wikimedia.org/wiki/File:Cup_mute_trumpet_demo.ogg) and [stemless Harmon](https://commons.wikimedia.org/wiki/File:Harmon_no_stem_trumpet_demo.ogg) on Wikimedia Commons. The opening interval exercises are trimmed, converted, filtered, faded and level matched. The adapted recordings remain under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The subsequent improvisations are excluded.
* [Audio Modeling's SWAM Trumpets](https://audiomodeling.com/products/swam-trumpets), [Ostinato Largo by S. Lucato](https://audius.co/audiomodeling/swam-trumpets-ostinato-largo-2025-demo-by-s-lucato), 2025. Only the time windows, loudness calibration and descriptive measurements of the published mix are included. The original stream is requested from Audius on the first explicit playback of a demo reference. Availability depends on that service.

## Reproduce the experiment

Use Node.js 22, Python 3.12 and a browser with WebGL 2, Web Audio, WebAssembly SIMD and gzip decompression. Run these commands in the root of this worktree. Use an existing compatible virtual environment if available.

```sh
npm ci
python3.12 -m venv .venv
.venv/bin/python -m pip install -r lab/breath/requirements.txt -r lab/inserts/requirements.txt
npm run breath
npm run breath:serve
```

The stage alone needs only the checked-in coefficients and Python's `ziglang` package from the requirements. It builds both `build/breath/Vayu.html` and `build/breath/vayu/`. The server binds only to `127.0.0.1` on port 4181. Set `PORT` to change it. The regular `npm run web` uses the original instrument, with no experimental fields.

In another terminal, build the optional listening material.

```sh
npm run breath:listen -- --fetch
npm run breath:pack
```

The first command downloads missing sources, including a roughly 1.03 GB TinySOL archive, to a temporary file or `lab/cache/`. It keeps the required takes, renders the comparisons and rebuilds the stage with listening links. The archive is checked before extraction. This can take several minutes. The second command creates `build/breath/Vayu-One-Breath.zip`, also available through the [local server](http://127.0.0.1:4181/Vayu-One-Breath.zip). Unzip the entire folder. Both pages and their relative links work without a server. Only the two online references require internet for playback.

* `npm run breath:listen` reruns the complete offline analysis from the source cache. Compare `build/breath/bench/summary.json` and `build/breath/bench/studies.json` with the checked [summary](summary.json) and [reconstructions](studies.json).
* `npm run breath:listen -- --reuse` keeps the existing measurements and matched trials. It renders the six labelled fits again and rebuilds the two pages. Rerun the complete analysis after changing the engine or general playing instructions.
* `npm run breath:listen -- --reuse --demo` optionally remeasures the Audius stream with FFmpeg in memory and updates [demo.json](demo.json). No SWAM installation is needed.

### Publish both stages on one site

Build the listening material once with `--fetch` to fill the local cache. Then run these commands.

```sh
npm run stage:breath
npm run breath:serve -- --portal
```

The combined build writes both players and the listening room to `build/site/`. The staging script checks the asset names, references and SHA-256 digests. It copies only the public files to `build/publish/`. Use that directory for the `vayu` project on Vercel. The separate `npm run stage` command still stages only the original instrument.

The [local site](http://127.0.0.1:4182/vayu#playlist) uses the same paths as the public site. Run these checks in a second terminal.

```sh
python3 tests/breath/artifacts.py
node tests/breath/site.mjs
LISTEN_URL=http://127.0.0.1:4182/vayu/listen node tests/breath/listening.mjs --full
VAYU_URL=http://127.0.0.1:4182/vayu/breath node tests/breath/stage.mjs --samples
```

Each trial fetches one file with all the local takes for that note. Either button requests the same bytes. The fitted Iowa F4 and its blind pair share a file. Only the two labelled demo excerpts use an external stream. The [portable edition](https://playtime.sh/vayu/Vayu-One-Breath.zip) stores the same local audio in its HTML.

### Checks

```sh
npm run verify:breath
node lab/breath/control.mjs
node lab/breath/sweep.mjs
.venv/bin/python lab/inserts/audit.py engine/bell/mutes build/inserts
npm run verify:listening
VAYU_FULL=1 npm run verify:wind
```

Use an installed Chrome on macOS, set `CHROME` to an executable path, or install Chromium with `npx playwright install chromium`. For WebKit use `npx playwright install webkit` and set `WEBKIT=1`.

The listening checks need the previously built room. They block the public stream once and verify that the local performance remains playable. `node tests/breath/listening.mjs --full --demo` adds the real online request and [checks the decoded waveform](../../tests/breath/decode.py) for duration, loudness, pitch and harmonic centre. The check needs the Python dependencies above.

The [stage check](../../tests/breath/stage.mjs) tests live playing, the separate take library and importing a release score. On a hosted copy it also delays and blocks mute fields to check recovery. Add `--shots` to capture the bell sections. Add `--samples` to compare the six entire stereo performances, including release tails, with independent 24-bit renders of their gestures. The browser receives no reference audio.

```sh
VAYU_URL=http://127.0.0.1:4181/vayu node tests/breath/stage.mjs --samples --shots
```

The hosted Chrome check and standalone WebKit check each matched **1,249,200 stereo frames** for the six reconstructions. These checks compare VĀYU with its own offline rendering. The differences from the external recordings are measured separately above.

[The release regression](control.mjs) compares score hashes and the 48 kHz float32 render in 128-frame stereo blocks with [the frozen reference](control.json). All **34,545,840 stereo frames** match across First breath, After hours, Eight paths, Three feet away, The Light Upstairs and Salt Meridian. To build independent controls from the original revision in a new worktree with no existing `build/control` folder, use the commands below.

```sh
mkdir -p build/control
git archive a5b39c727484d5ebd026c1c9b94651a31e945775 | tar -x -C build/control
(cd build/control && node vayu/tools/lab.mjs sound)
node lab/breath/control.mjs --capture
cmp build/control/control.json lab/breath/control.json
```

For the ten-minute browser comparison, put the two original WAV and gesture pairs from `npm run render:playlist` at the frozen revision in `build/vayu/playlist/`. Run `npm run engine` and then `VAYU_URL=http://127.0.0.1:4181/vayu node vayu/tools/playlist.mjs --compare` with the local server running. This compares the worklet output before the audio device against the 24-bit originals, including the silent tails. The Chrome and WebKit runs each matched all 13,536,000 stereo frames of The Light Upstairs and 15,264,000 of Salt Meridian, with no reported drops.

### Rebuild the three acoustic loads and fields

The full numerical solve is optional. With a C++20 compiler and the dependencies above, run the following from the repository root.

```sh
sh lab/inserts/rebuild.sh
sh lab/inserts/observe.sh
```

Both scripts write to `build/inserts/`. The first builds the meshes and impulse responses, fits the small audio banks and audits them. The second observes the same integration and reduces it for the stage. Intermediate grids, pressure histories and matrices take several GB. The scripts do not replace the checked files. Different triangulation or linear algebra libraries can change the coefficients. Check the numerical diagnostics before comparing bytes. Use `STEP=1.9 sh lab/inserts/rebuild.sh` last if you want the coarser comparison, since it reuses the output directory.
