# A shaped mouthpiece

The detailed model splits the bowl into twelve sections between the rim and the throat. Four more sections carry the flow through the narrow cylindrical throat. Each section keeps both its momentum and the pressure in the adjacent air volumes. This lets the pressure change over the depth of the cup. Heat and drag have their own memory at each station. The same diffusion model serves the [player's airways](Player.md).

Moving the contour control changes depth to conserve volume. In the 1.445 cm³ test a change from −0.84 to +0.84 moves the throat from 16.62 mm to 13.14 mm behind the rim. A lower setting gives a longer funnel. For the axisymmetric shape I used the scale of a 5C profile from [Jackson and Scavone, POMA 54, 035004, Fig. 3](https://doi.org/10.1121/2.0001925). The model omits the intrusion of a stationary lip into the rounded edge. The player's moving lips displace air directly.

## Loss at the throat

[Elliott, University of Surrey, section 2.5](https://openresearch.surrey.ac.uk/esploro/outputs/doctoral/The-acoustics-of-brass-wind-instruments/99511550502346) gives the pressure head needed for steady flow. I used Fig. 2.22 as an order-of-magnitude check. The simulated loss includes laminar drag, a small linear resistance scaled with throat impedance, and a contraction loss proportional to velocity times absolute velocity. I estimated a coefficient of 0.275 per dynamic head. This is an effective loss. The actual separation point and three-dimensional wake depend on the contour and inlet jet.

At 5, 10, 20 and 30 m/s the test cup with a 1.83 mm throat radius and 5 mm throat length gives 0.164, 0.241, 0.394 and 0.548 MΩ of steady resistance before the backbore. The curve is of similar size to the published mouthpiece test. The apparatus, including the rest of the mouthpiece, is different.

## Closed end

[Fig. 7 of Jackson and Scavone](https://caml.music.mcgill.ca/lib/exe/fetch.php?media=publications%3Ajackson_poma_2024.pdf#page=9) gives three useful comparisons. I estimated positions of the peaks and dips from the vector artwork. The authors' full geometry was unavailable. I fitted a smooth backbore to the first three pairs in their transmission-matrix calculation. I kept that same termination for all three simulations below.

| Test | First five resonances, Hz |
| --- | --- |
| Published numerical transfer matrix | 1132, 3346, 5598, 7825, 10013 |
| Published finite element result | 1125, 3345, 5600, 7815, 9980 |
| Published measurement | 1217, 3246, 5607, 7790, 9954 |
| Independent frequency-domain solution of our assumed shape | 1123, 3343, 5612, 7830, 9982 |
| Time-domain cup driven at 96 kHz, same load | 1123, 3342, 5605, 7805, 9920 |
| Single volume with an extra 4 mm of neck | 1135, 3371, 5733, no more prominent peaks to 12 kHz |

Our first resonance is about 8% below the measured value. Even the published numerical models miss this one. The higher resonances agree much better. These checks cannot identify a unique backbore or validate absolute magnitude. The authors discuss sensitivity to measurement and termination conditions. The ear may be more sensitive to a change in how easily one register speaks than to the movement of a distant upper partial.

## Reproduction

1. Run `sh scripts/lab.sh session` with a C++20 compiler.
2. Compile and run `tests/bowl.cpp`. It checks the work through the two ports against the change in stored energy at each sample. It sweeps 144 geometries, then verifies steady pressure against the model's DC equation.
3. Run `PYTHONPATH=lab python tests/mouthpiece.py`. This compares the impulse responses to an independent solution with cylindrical slices and Bessel functions. It also checks singular values of the scattering matrix.
4. To repeat the figure reading, put the POMA PDF in `lab/cache/jackson.pdf`, set the same Python path, and add `--measured`. The [results](results/mouthpiece.json) include the assumed dimensions. `python lab/receiver.py` repeats the backbore fit.

The app calculates the time evolution in `lib/Bowl.h`. The reference curves, extracted data and fitting code never enter the audio thread.
