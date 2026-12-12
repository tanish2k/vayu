# Before the note

A mouthpiece usually starts to carry load before the first audible vibration. In a soft attack, a player can already have most of the eventual force against the rim. That observation helped shape the live straight tube. Hold **Space** and watch **Lips** to see the load, opening and movement. Try a quick tap with **Air**, then try **Direct**.

## Data and method

I used the [2026 DigiMouth dataset](https://doi.org/10.5281/zenodo.18679877) from Paul Amann, Vasileios Chatziioannou and Pascal Nicolay. The authors describe the experiment in [Amann et al., 2025](https://dael.euracoustics.org/confs/fa2025/data/articles/000336.pdf). The data cover 31 trombonists. I calculated timing and distribution statistics from the published aligned records. These derived summaries are provided under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The application contains no recording, extracted control track, personal data or connection to the dataset.

The 32 audio and sensor pairs contain 4,772 matched note annotations. Their time axes have different origins. I matched part identifiers to the acoustic annotation, used the recorded microsecond timestamps for the sensors and interpolated between distinct timestamps for the coarsest file. Across the archive, 4,763 windows met the initial duration, boundary and pressure criteria. As a cross-check, I compared changes in log energy at the bell and cup near each annotated onset. Of the windows with a local correlation above 0.69, 4,504 yielded timing comparisons. The 10th, 50th and 90th percentiles of residual offset were −5, 4 and 11 ms. The comparison includes propagation delay, sensor response and performance transients. I compute pressure timing from the two pressure channels alone.

The first block is especially useful. The same 31 trials contain 18 long notes each. Each pitch occurs three times softly and three times loudly. I concentrated on concert B♭3 at approximately 233 Hz. A trombone at that pitch excites a different part of its spectrum from the straight cylinder. I used the timing, order of magnitude of effort and variation within the note to guide the player. A cup pressure match would require the actual instrument.

1. I removed a DC offset from oral pressure and from summed load using low-force frames with less than 33 Pa cup RMS. The oral channel was flat, drifted or had large negative excursions in several trials. I excluded it from pressure estimates if the block median was below 400 Pa, the estimated offset exceeded 600 Pa in magnitude or the 0.2 percentile of the raw pressure was below −2,500 Pa. Nineteen of 31 trials passed these conservative tests. The other channels remain in the comparison.
2. I used the middle half of each note for average gauge pressure, acoustic pressure in the cup and total rim force. The four load cells give an estimate of total axial load. They do not directly measure the short contact between the vibrating lips. I did not infer the distribution of load between lips.
3. I isolated the opening and closing notes using a gap of at least 245 ms in the annotations. I measured the final ascent from 10% to 80% of the central cup RMS around its first crossing of 50%. I measured the release in reverse. Very weak, continuous or incomplete crossings have no value. The 31 first soft B♭ notes gave 30 usable attacks. The 31 final notes gave 28 releases.
4. I used complex demodulation of the bell microphone to estimate pitch and changes in level around the fundamental. The microphone has no absolute SPL calibration. I rejected notes with excessive pitch error or weak signal. Repeating the analysis on the model includes its room and listening position. The experiments differ in microphone geometry.

## Result at concert B♭3

Each simulated condition uses 32 independent seeds. The command lasts 1.603 s. Mouth and cup come from the simulation at a sensor rate close to the measured 1.7 kHz. I used the same analysis for pressure, summed load and audio. Values below are medians. See the [distributions, counts and frequency bands](results/digimouth.json).

| Quantity | Soft trombone | Air | Bloom | Direct |
| --- | ---: | ---: | ---: | ---: |
| Cup rise, ms | 174 | 182 | 145 | 49 |
| Cup release, ms | 230 | 439 | 258 | 69 |
| Mouth, kPa | 2.10 | 1.93 | 2.03 | 1.98 |
| Cup RMS, kPa | 1.69 | 1.00 | 1.03 | 1.01 |
| Rim force, N | 7.16 | 7.33 | 7.36 | 7.37 |
| Pitch standard deviation, cents | 2.88 | 2.26 | 2.55 | 2.19 |
| Fundamental level deviation, dB | 0.46 | 0.68 | 0.74 | 0.39 |

**Bloom** brings pitch movement near the observed range. It has less acoustic pressure in the cup, and more variation in the fundamental level, than the real trombone cohort. Its pressure starts to decline relatively early on release. **Air** takes more time in the neighborhood of the oscillation threshold. Its 10% crossing is about 441 ms after the hand command. For fast attacks, **Direct** gives about 73 ms in the same test. These times reflect the physical gesture and acoustic build-up inside the tube. They exclude the sound device latency.

I searched 4,096 combinations of seven initial lip and pressure parameters. I repeated the best 171 across nine combinations of effort and motion. The chosen start uses a higher free frequency and a lower ratio of vertical to horizontal stiffness than the sustained setting. In an early version, a sudden increase in mouth volume at the end of the lead-in created a short low thump before voicing. I removed the volume step, eased the posture change and measured the first 200 ms separately. The old live rise of roughly 67 ms on the warm tube became about 145 ms with Bloom.

## Rim model

[Rim.h](../lib/Rim.h) loads a layer of tissue against a circular contact land. The nominal radius, width and tissue depth are 8.35, 3.15 and 4.9 mm. A [2024 measurement of perioral tissue](https://www.mdpi.com/1996-1944/17/15/3654) reports 45 kPa for an upper lip. I used this as the small-strain modulus. At greater compression the elastic force grows as EA ε(1 + 7.8 ε²). The cubic coefficient and the effective depth are assumptions. With the nominal contact area, 7.2 N gives about 1.87 mm of compression. [Force and tooth displacement measurements](https://pubmed.ncbi.nlm.nih.gov/8564150/) indicate how large mouthpiece load can become. The simulation does not model the teeth moving.

An effective axial instrument and hand mass loads the contact. A spring with a 161 ms relaxation branch adds creep. Cup pressure contributes an opposing force over the inner disk. The 1 kHz update uses the mean over 96 acoustic steps. A component of compression moves the rest gap, stiffness, mass, damping, forward posture and the leak around the rim. The transfer coefficients are estimates. The rim geometry sets the contact area and the effective pressure area. The separate **Cup volume** control sets acoustic compliance.

The hand moves with a mix of slower correlated intent, small muscle fluctuations and independent motor variation. **Rim coupling** can disable transmission to the lip patch. **Motion** changes the variation, while **Phrasing** changes the arc of pressure and posture. A long hold has no loop point. A sequence of changing pressure and tension goals evolves from the current state. No controller forces the acoustic amplitude to follow a curve.

The [rim test](../tests/rim.cpp) applies seven loads to each of 27 geometries and checks stored energy after each step under constant force. The worklet test verifies the change of aperture and natural frequency under load, then disables transmission and requires both audio buffers to agree exactly.

## Reproduce

Download the single ZIP from the [record](https://zenodo.org/records/18679877) to `lab/cache/brass-source.zip`. The script checks the published MD5 checksum. Processing creates about 1.2 GB of temporary local measurement arrays.

```sh
sh scripts/lab.sh session hand
python lab/digimouth.py
python lab/parcours.py
python lab/comparison.py
```

To repeat the starting posture search, run `python lab/hand.py 12`. This writes the candidates to the build directory. It leaves the instrument settings unchanged.
