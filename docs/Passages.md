# Which way through a trumpet?

Hold A. Press J, K and L in turn. The index finger moves the first valve. The wave from the leadpipe reaches the third valve first. Follow that difference in Inspect.

## A route you can trace

The cup narrows to a throat, then widens into the backbore. The leadpipe runs past the valve block to the main tuning slide. Air returns through valves 3, 2 and 1. From there it travels around the rear bow into the bell. Reflections can run back through that same route.

The open instrument uses 1,351.6 mm from the model's mouthpiece junction to the outlet. The design has an 11.65 mm bore and a 123 mm bell. We pulled the main slide by 0.30 mm. That lengthens both legs of the bow.

| Button | From the player | Nominal added path | Approximate change |
| --- | --- | ---: | --- |
| J | First | 175.80 mm | Two semitones down |
| K | Second | 88.50 mm | One semitone down |
| L | Third | 285.55 mm | Three semitones down |

Combine buttons to connect more than one slide. A fixed length gives a different interval on a longer tube. The player still has to adjust. The measured pitch comes from the vibrating system.

## A valve in flight

An ideal switch can jump between two tube lengths. A real piston must pass through every intermediate position. [Harrison and colleagues](https://www.pure.ed.ac.uk/ws/portalfiles/portal/21585566/Harrison_etal_CMJ_2015_An_Articulated_Brass_Instrument_Synthesis.pdf#page=7) describe the challenge of modelling moving valves in time.

Each piston here has three separate passages. One passes straight through the block. Two connect opposite ends of a slide. At each end we compute the exposed area as the piston travels 14.7955 mm. During part of the stroke both routes communicate. Narrow openings load the air and dissipate energy. A closed opening admits zero flow. Air in an isolated passage can still carry pressure.

The mesh and the solver share port positions and contours. The rendered field uses separate pressure and flow samples on both sides of the openings. The water key stays closed. Mechanical braces, finger rings and the spring cavity are outside the acoustic path.

## A useful failure

An early model connected the right ports but squeezed the air too much inside each turning passage. A synthetic pulse gave a minimum apparent radius near 3.72 mm. The nominal radius was 5.825 mm. A smooth visual join had hidden the error.

We reshaped all nine passages. We then ran a three-dimensional finite element calculation for the open cavities. A second pulse test gave apparent radii between about 5.66 and 5.89 mm across all eight fingerings.

The comparison follows the principle in [David Sharp's thesis, figures 4.15 and 4.18](https://era.ed.ac.uk/server/api/core/bitstreams/635f37b9-fae8-4bd6-bc2f-4dd0fa759087/content#page=79). It uses matched leads, a 15 kHz bandwidth and nominal test slides. The inferred radius depends on bandwidth. We have no pulse measurement from a physical copy of this trumpet.

## Fitting the computation into a breath

We reduce the stationary cavity solutions to passive two-port models. Each has internal probes and can receive a wave at either end. Passive means the passage cannot add energy on its own. Reciprocity requires equal transmission in both directions. Reflections at the two ends may differ.

We compared impulse responses against the finite element solutions. Up to 12 kHz, the largest absolute difference in a scattering coefficient was 0.00264 or less. Interior pressure and flow errors grow faster at high frequencies. The model uses time-varying restrictions at the windows. It does not resolve vortices in the moving three-dimensional gap.

## How we checked

* We tested all eight settled routes and all 56 directed changes. The largest flow imbalance in the transition test was below 3 × 10⁻¹⁶ L/s.
* A separate stress test solved 8,064,000 interfaces. Both branches opened together in 1,046,457 solves. The largest closed-port flow was zero.
* We compared 2,424 rings in the drawn openings with the area model. The largest discrepancy was below 0.21%.
* We checked 31 pitches at nine effort levels with four different seeds. In these 1,116 attacks, the median absolute tuning error was 1.555 cents. Every trial stayed within 15 cents by the settled-note criterion. This tests repeatability with calibrated gestures. Free playing can miss a note.

See the [measurements by note](results/attacks.json) and [interface checks](results/passages.json). The [original bore study](Bore.md) documents the earlier model. The [bell study](VayuBell.md) follows the wave to the room.

### Reproduce

`scripts/ports.mjs` generates the shared port geometry. `vayu/tools/cavity.py`, `scatter.py` and `reduce.py` generate the cavity models. Run `reflect.py --formed` for the pulse check. The native tests are `windows.cpp`, `ports.cpp` and `cavity.cpp` under `tests/wind`. Run `node vayu/tools/intonation.mjs --full` after building the comparison modules.
