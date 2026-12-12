# Six milliseconds at the bell

A held note sends air out of the player. Within that note the local acoustic velocity can reverse many times a second. Sound can also leave the bell while part of the wave returns to the lips.

In Inspect, select the bell. Turn on Flow and Section. Hold A and press T. Move the probe from the centre towards the wall. Watch the pressure and the two velocity components. The sound keeps its pitch.

## An outline and a load

The early [exterior study](Exterior.md) asked what the bell reflects. For VĀYU the instrument also had to show the same wall in a close view. We first estimated a profile from two [long side views of commercial trumpets](https://usa.yamaha.com/products/musical_instruments/winds/trumpets/bb_trumpets/ytr-8335s/index.html). The [published dimensions](https://usa.yamaha.com/products/musical_instruments/winds/trumpets/bb_trumpets/ytr-8335s/specs.html) set a scale.

A tilted ring projects as an ellipse. We corrected the silhouette for tilt and estimated a 0.54 mm wall thickness along its normal. We varied the edge threshold, the scale and the allowance for a rolled rim. The resulting spread helped constrain the design. These estimates do not recover a manufacturer's bore. Compare the measurements in [Janelle Resch's thesis, pp. 116–117](https://uwspace.uwaterloo.ca/items/771faf44-1337-4c26-a6c2-6a87af8af093).

A continuous tangent connects the throat of the flare to the rim. We varied the slope and compared the assembled load with nine impedance peaks from [Kausel and colleagues](https://doi.org/10.1121/10.0004303). Impedance measures how the instrument resists driving flow at each frequency. The closest peak alone cannot predict the pitch of a living lip.

The resulting profile has 148 rings. The simulated end section encloses about 223.31 mL. The render mesh, acoustic junction and field probes all use the same profile.

## Time and space

The bell model solves a linear wave equation on a meridian through the axis. Rotating that section recovers the volume under the assumption of axial symmetry. This admits radial pressure structure. It leaves out asymmetric radiation, vibration of the metal and a full three-dimensional model of turbulence.

A finite element calculation gives the responses to an incident wave. These filters feed both the return path and the sound that leaves the bell. The running voice uses a 96 kHz internal clock and supplies 48 kHz audio. Only the responses to unit excitation are stored. There is no recording of an instrument in the filters.

We found that the coarse mesh shifted the phase of the higher partials. A local correction to the mass matrix reduced that error. The idea draws on [mass redistribution](https://www.sciencedirect.com/science/article/pii/S0021999116303205) and [Ainsworth and Wajid](https://epubs.siam.org/doi/10.1137/090754017).

For the row-sum mass L and the consistent mass C, our approximate inverse is `L⁻¹ + 0.49 L⁻¹ (L − C) L⁻¹`. We remove complete graph edges that touch the ports. This preserves the constant mode and leaves the coupling conditions unchanged. The time-domain mesh has 44,443 points, with a target spacing of 0.765 mm.

## A separate calculation

We solved the harmonic problem on two other meshes. We extrapolated with squared spacing using 0.87 and 0.56 mm. The table gives relative error in the complex responses across 124 test frequencies. U is volume velocity. P is pressure. Each number is a percentage.

| Frequency in Hz | Earlier U | New U | Earlier P | New P |
| --- | ---: | ---: | ---: | ---: |
| 140–1,700 | 0.156 | 0.150 | 0.176 | 0.172 |
| 1,700–3,600 | 0.180 | 0.158 | 0.150 | 0.135 |
| 3,600–7,200 | 0.392 | 0.223 | 0.192 | 0.113 |
| 7,200–15,100 | 3.030 | 0.504 | 1.577 | 0.318 |

The comparison includes the change in mesh size. The extrapolated reference has its own uncertainty, particularly in the top band. Agreement between solvers cannot establish the error relative to a real trumpet.

## A moving section

The field spans about 220 mm inside the bell and 72 mm beyond the rim. At 137 axial stations, 25 radial positions give 3,425 sample points. We retain pressure and axial and radial particle velocity at each point. Conservation across successive sections helps determine the volume flow through each disk.

The response at a point depends on the last 448 incident samples. A decomposition into 160 time functions keeps the calculation small. The observer retains 1,024 samples. That leaves 577 successive output samples, or six milliseconds between the endpoints.

We compared the reduced responses with the original impulses. The relative errors were 0.0080% for pressure, 0.0069% for axial velocity and 0.0460% for radial velocity. The [compression checks](results/meridian.json) include a breakdown by frequency. A second test integrates the visible disk during a valve change. It compares the result with the original radiation calculation.

## What slow motion means

The player keeps making sound in real time. The observer keeps recent pressure and movement measurements at 12 kHz. On a stable note it finds the maximum cup pressure and samples successive phases at 1.25 cycles per second. During a tongue or valve movement it reads a short history at one eighth speed. The view then rejoins the performance.

The arrows show direction. Their length compresses a large range of velocities. The glow adjusts to the energy near the probe. Use the trace and units for a numerical comparison. A bright streak is not a tagged parcel of air.

### Reproduce

`vayu/tools/mandrel.py` estimates the wall. `scripts/spin.mjs` builds the response. `vayu/tools/dispersion.py` compares the meshes. `vayu/tools/mapping.sh` regenerates the field basis. `tests/wind/field.mjs` checks the disk integral and the complete history. The browser uses `engine/bell/map.ts` for both views.
