# How a note moves

A soft note can sound quite steady and still travel a long way in pitch. I used two kinds of listening reference. Isolated sustained notes are useful for measuring the little variations of a player at rest. A solo has movement in and out of a note, other instruments in the room and a different sense of time.

## Tones in isolation

[modulation.py](../lab/modulation.py) starts with a pitch estimate, follows the phase of the strong harmonics and measures pitch in cents, level in dB and spectral centroid in dB relative to 1 Hz. The centre of the sound supplies up to 2.12 seconds of data. Gaussian smoothing at 2.9, 14 and 56 ms separates changes by time scale. [grain.py](../lab/grain.py) measures energy away from the harmonic centres with 86 ms Blackman–Harris windows. The estimate includes detuning during a window, reflections and background noise. It is an imperfect proxy for breath.

The first pass used the two trumpet collections in [Research](Research.md). These are medians of the standard deviation over the middle of each sound at the softest available dynamic.

| Source | Notes | Slow pitch, cents | Intermediate pitch, cents | Fine pitch, cents | Slow level, dB | Fine level, dB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| TinySOL | 28 | 1.66 | 0.50 | 0.27 | 0.316 | 0.022 |
| Iowa | 31 | 1.93 | 0.79 | 0.44 | 0.346 | 0.041 |
| Early B♭ design | 3 | 1.96 | 1.07 | 0.57 | 0.350 | 0.067 |

The third row was a listening probe on B♭3, F4 and B♭4. It is too small for a population comparison. When I reduced the intensity of the simulated shearing layer and wake, radiated noise in the band from 1.9 to 3.8 kHz fell by about 6 dB. Fast pitch motion hardly changed. A second run without motor variations or vibrato, with low airflow noise, left only 0.03 cents of fine movement in those three notes. Slower changes in support persisted.

[sensitivity.py](../lab/sensitivity.py) saves a complete equilibrium, varies one motor command at a time and examines both sides of each change. At the first soft B♭3 setting a 3% rise in pressure gave a local pitch slope of about +1.7 cents per step. Raising the lips' mechanical frequency by 1.2% gave about +4.3 cents and reduced radiated level by 0.96 dB per step. Opening the lips another 18 µm gave about −1.25 cents and +0.30 dB. The same movements have quite different effects on other notes. They can even reverse direction.

## Notes in a phrase

I measured the [Jazzomat score-informed analysis archives](https://github.com/jazzomat/article_2016). These contain transcribed times and pitch labels, estimates of recorded tuning, and pitch and intensity contours. I used the rows marked *tp* in the solo table and the accompanying time series. [Abeßer and colleagues](https://www.dafx.de/paper-archive/2014/dafx14_jakob_abesser_score_informed_tracking_a.pdf) describe the challenges of measuring trumpet pitch in polyphonic music. The contours are restricted by the score and show quantization in steps of about 4 cents. Leakage, errors in the transcribed boundaries and tape speed can all affect these results.

[weimar.py](../lab/weimar.py) takes notes of 435 ms to 5.5 s, checks pitch stability in the middle 62.5%, rejects dropouts and keeps the edges for separate measurements. Results depend on the archive version. Counts below come from the actual score CSVs. The files of derived features sometimes have fewer rows.

| Group | Solos | Notes passing screen | Median spread, cents | Median pitch SD, cents | Median level SD, dB | Median slope, dB per note |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chet Baker | 6 | 78 of 85 | 36 | 9.58 | 1.69 | −5.46 |
| Miles Davis | 8 | 128 of 130 | 37 | 10.38 | 1.71 | −5.67 |
| Other trumpet solos | 43 | 434 of 501 | 42.2 | 11.53 | 1.82 | −5.03 |

Spread is the 5th to 95th percentile distance. Slope is a straight line fitted to the middle of the sound and expressed per unit of relative note duration. It describes a tendency to start with more support and relax. It does not imply a fixed decay or a ten-cent periodic vibrato.

I also looked for at least 2.67 cycles of a 3.25 to 8.47 Hz sinusoid after removing a linear pitch trend. A fit had to account for over 37.3% of the residual variance and reach 5.1 cents of amplitude. For notes longer than 697 ms, 0 of 29 Baker notes, 0 of 39 Davis notes and 16 of 185 others passed this deliberately narrow test. A partial shake, irregular jaw movement and a bent ending can all be audible without passing. These statistics guided the freedom and timing of the movements. No individual performance contour, melody or audio is played back.

The complete [summary](results/weimar.json) includes the 10th, 50th and 90th percentiles. To repeat the experiment, put `f0.zip`, `intensity.zip`, `score.zip` and `pandas_data_frames.zip` from the linked project in `lab/cache/weimar`. Run `python lab/weimar.py`. The result goes to `build/weimar.json`.
