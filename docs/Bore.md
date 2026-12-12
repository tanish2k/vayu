# How far does a valve move the resonances?

Two independent experiments ask different questions. Can the model predict a combination of valves after measuring them one at a time? Can it predict a different leadpipe? The [test file](results/bore.json) keeps the input settings separate. The playing instrument in the browser has its own geometry.

## From throat to bell

The [shaped cup](Mouthpiece.md) ends in a narrow throat. From there a pressure wave advances 3.60625 mm in one sample at 96 kHz. The first 19 stations approximate the mouthpiece backbore. A small adjustable air space separates this part from the venturi. The air volume exposed across each side of the gap varies with insertion. Four further sections span 220 mm. Air then travels through a cylinder, three working pistons and a widening bore. The [bell solver](Exterior.md) provides the returning wave as well as the radiation toward the listener.

Near the mouth and on the way to the bell the numbers of stations are 80 and 87. In the detailed model I calculate viscous loss and heat flow at each change of area. The wall at each junction receives power from the difference of pressure times mean volume velocity, plus the difference of volume velocity times mean pressure. I solve both conditions together. An abrupt area change still scatters a wave even in the absence of losses. `tests/lining.cpp` checks the change in stored energy under simultaneous illumination from both sides.

The cylinder, valve loops and final bell section still use aggregate propagation losses. The cone model is one dimensional upstream of the bell. Each piston switches a real length of air. The model uses an effective length measured along each loop. It cannot resolve transverse modes at a bend. [Jensen and Brambley, JFM 1030, A19 (2026)](https://doi.org/10.1017/jfm.2026.11220) show why a single length correction cannot describe every effect of bending. Shock formation is approximate in this model. Each travelling wave steepens over an equivalent distance in the main bore.

## After measuring the valves one at a time

I used the [eight B♭ measurements in the Illinois archive](https://courses.physics.illinois.edu/phys406/sp2017/406pom_reu.html). [Pignotti's thesis, p. 35](https://courses.physics.illinois.edu/phys406/sp2017/NSF_REU_Reports/2007_reu/David_Pignotti_Senior_Thesis/David_Pignotti_Senior_Thesis.pdf) explains that this instrument had its main slide all the way in. I extracted the input impedance trace on page 15 of each separate graph file. These plots show specific impedance measured with a probe in the cup. I compared peak positions and gave only low weight to the shape of the normalized amplitude curve in the open fit. The absolute impedance cannot go straight into a volume-flow calculation.

1. Fit the open instrument to the peak frequencies. The input geometry is an acoustic equivalent. Different profiles can give similar results.
2. Fit the three effective additional lengths from the single-valve sweeps. They came to 177.2, 92.9 and 291.2 mm. No slide movements between fingerings.
3. Close two and three valves together in the model. Compare the shift of each peak from its open position, in cents. No adjustment uses the combined sweeps.

| Test on four combinations | Initial tube design | Fitted equivalent |
| --- | ---: | ---: |
| RMS error, resonances 2 through 8 | 37.53 cents | 2.90 cents |
| Largest error, same 28 shifts | 57.43 cents | 6.22 cents |
| RMS error, first 11 resonances | 33.89 cents | 6.38 cents |

The initial design was a different trumpet. The improvement includes changing the dimensions as well as the model. A scan in 1 Hz steps and a vector drawing give finite precision, particularly near the foot of the range. Several errors are within this uncertainty. These measurements describe fluctuations too small to vibrate a player's lips. The frequencies during playing must be tested separately.

## After changing the leadpipe

[Tournemenne et al., Acta Acustica 102 (2016), Fig. 3 and Table II](https://doi.org/10.3813/AAA.919020) used three leadpipes on a common instrument. I fitted the model using curve C. For A and B I changed only the radii specified in their table. This comparison uses the first ten visible peaks, starting near 230 Hz.

| Leadpipe | RMS error, frequency | RMS error, height | RMS error, shift from C |
| --- | ---: | ---: | ---: |
| C, used in design | 4.71 Hz | 0.77 dB | — |
| A, held out | 6.62 Hz | 1.64 dB | 10.27 cents |
| B, held out | 6.25 Hz | 1.24 dB | 9.77 cents |

The larger differences on A are audible in principle. On B some predicted shifts are of the same order as the change being predicted. Similarity in the model cannot establish whether a musician could tell two horns apart.

## Repeat

Run `sh scripts/lab.sh session`, then `PYTHONPATH=lab python tests/bore.py`. These commands need only the supplied summaries and C++ model.

For the full experiment, `python lab/pignotti.py` fetches the eight graph files if absent and extracts the curves. Put a copy of the [leadpipe paper](https://dael.euracoustics.org/bin/EAA/aaua_dl?document_id=52260) in `lab/cache/three26.pdf`. Run `python lab/omega.py fit` and `python lab/omega.py bach`. The last step is `PYTHONPATH=lab python tests/bore.py --import-figures`.
