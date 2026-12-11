# What to listen for

Begin with **First light**. Listen first at low level. The intake of breath comes from the left of the tube.
At about 1.5 s, the faint pitch in the air becomes a note.
Around 3.4 s the upper harmonics recede as the two surfaces stop making regular contact.
The sound swells again. Near 8 s it sinks in pitch and gives way to the air stream.
**Held air** uses the same effort contour. A wider, slightly longer bore and a different lip pair change its response.

## Reading the instrument

Fletcher and Rossing, *The Physics of Musical Instruments*, Springer, 1991, [DOI](https://doi.org/10.1007/978-1-4612-2980-3).
Page numbers refer to the printed pages in the supplied edition. These are engineering notes.

| Chapter | Consequence for this project |
| --- | --- |
| 8, pp. 172–203 | At low frequency a closed–open cylinder supports the odd series. Wall drag changes phase and magnitude. The radiating load adds length at low frequency. Horn curvature changes reflection. Use delays, causal losses and an end load. Measure the assembled response. |
| 13, pp. 347–364 | The valve must supply energy to make up for the load. Include the player's acoustical impedance. Integrate the onset in time. Check both thresholds and the response to changes in pressure. |
| 14, pp. 365–393 | The cup stores compression. The narrow throat stores kinetic energy. The combined impedance peaks differ from those of the tube. The played frequency can differ again. Evaluate the radiated sound separately. Compare partials over a crescendo. |
| 15, pp. 394–423 | An inward reed responds with the opposite sign. A row of open holes changes cutoff and directivity. A change to lip tension cannot reproduce a clarinet. Distinguish a simple reed pipe from a clarinet. |
| 16, pp. 424–466 | For a flue, a disturbance travels along a moving jet at a fraction of its speed. The drive depends on the edge, opening and travel time. A jet source needs a separate feedback law. |
| 17, pp. 467–493 | Pipe diameter affects losses, buildup and balance across a rank. Wind supply and mouth geometry affect the attack. Check time-dependent partial levels, including upper modes during startup. |

Chapters 4–7 also connect mechanical impedance, nonlinear mode locking, acoustic power and radiation. These distinctions matter most at the threshold.

## Experiments and limits

* [Adachi and Sato, JASA 99 (1996), pp. 1200–1209](https://materias.df.uba.ar/fyma2023c2/files/2012/07/adachi1996.pdf) give two-dimensional tip motion, swept volume and a flow law. Tables I and II supply initial lip scales and a trumpet impedance reference. This implementation separates both lips, includes compliance on each side, and solves the pressure-dependent flow with the two loads. A change in free lip frequency also changes effective mass. Adjustable contact, width and asymmetry matter.
* [Boutin et al., high-speed imaging and simultaneous pressure measurements](https://www.phys.unsw.edu.au/jw/reprints/Trombone1.pdf) show forward travel and opening at different phases. Figure 6 includes side and front frames, flow and pressure. [UNSW's illustrated explanation](https://www.phys.unsw.edu.au/jw/brassacoustics.html) includes the synchronized sequence. I used the images and curves, including early swept flow, as qualitative checks. These are trombone data. Direct transfer of their aperture sizes to a trumpet would be inappropriate.
* [Lipping up and down](https://www.phys.unsw.edu.au/jw/reprints/lipping.pdf) documents pitch flexibility around bore peaks. A hard pitch lock would mask this response. [Strauss, lip vibration and tissue mechanics](https://arxiv.org/abs/2404.05056) considers the vibrating fraction and the limits of changing muscle stiffness alone. The simulated mass and tissue losses are effective parameters. There is no anatomical mesh of this player's muscles.
* [Real-time MRI, twelve professional trumpet players](https://pubmed.ncbi.nlm.nih.gov/23818231/), [cine MRI](https://pubmed.ncbi.nlm.nih.gov/29231953/) and the [30 fps pilot](https://pubmed.ncbi.nlm.nih.gov/26026291/) inform independent tongue constriction and cavity controls. Treat observed motion as a tendency. [Direct tract measurements](https://www.phys.unsw.edu.au/jw/reprints/TrumpetTract.pdf) caution against imposing automatic alignment of every oral resonance with a played note.
* [Fletcher and Tarnopolsky (1999)](https://pubmed.ncbi.nlm.nih.gov/9972572/) found a pressure threshold that increases with pitch. Their pressure series also shows two regimes of sound growth. Monitor pressure, supplied power, flow and harmonic content. The instrument can refuse to speak.
* [Silva et al., Table 1](https://arxiv.org/abs/0811.3625) give causal approximations for circular pipe radiation. [Cooper and Abel](https://www.dafx.de/paper-archive/2010/DAFx10/CooperAbel_DAFx10_P77.pdf) treat pressure-dependent wave speed. This implementation uses a bounded, weakly nonlinear travel time. It cannot resolve shocks.
* [Bilbao's time-domain treatment](https://www.pure.ed.ac.uk/ws/portalfiles/portal/12472754/Time_Domain_Simulation_of_Brass_Instruments.pdf) and [Harrison's thesis](https://era.ed.ac.uk/items/9aecc616-e05d-4237-a6aa-54b923da7d8c) motivate explicit geometry, valves and time evolution. [Soares et al., Forum Acusticum 2025](https://dael.euracoustics.org/confs/fa2025/data/articles/000572.pdf) study a two-dimensional axisymmetric exterior. That is a useful route to better directivity. The real-time model here uses a one-dimensional acoustic path and a separate listening model.
* [An artificial player with closed-loop pitch control (2026)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12899457/) illustrates the need to distinguish the instrument and the human controller. [SWAM Solo Brass manual](https://static.audiomodeling.com/manuals/brass/SWAM%20Solo%20Brass%20-%20User%20Manual%20-%20v3.7.0.pdf) documents expression, attack, valves, bends, articulations and player control. Its internals are proprietary. The distinct aim here is to build an unknown resonator, probe it and follow the pressure and tissue motion behind a sound. No claim of superiority follows from a feature comparison.

## Two different listening references

1. [UNSW Music Acoustics](https://www.phys.unsw.edu.au/jw/brassacoustics.html) provides a 110 cm cylindrical pipe clip. There is no cup. I measured approximately 235, 389 and 545 Hz in the first three registers used. I assumed an 8 mm radius. With the cup bypassed the simulated peaks are 232, 388 and 544 Hz. With a player the three test gestures give about 236, 391 and 546 Hz. These are different players and unmeasured geometries. The simple model underestimates some even harmonics, particularly on the high note.
2. [University of Iowa MIS, B-flat trumpet](https://theremin.music.uiowa.edu/MISBbtrumpet.html), Lawrence Fritts and the Electronic Music Studios, supplies real notes at several levels. A soft concert B-flat in the non-vibrato E3–B3 file has strong fifth and sixth harmonics. The 110 cm cylinder has a dominant fundamental. The two instruments need different targets. The noisy interval about one second before many Iowa notes contains a repeatable band near 1.5 kHz. I reduced the excessively bright intake using a moving resonant filter and a finite source bandwidth. Microphone position, unknown gain and room remain confounds.

All reference audio stays in the local, ignored analysis cache. There is no audio path from that cache to the instrument. Generated demonstrations are separate outputs.
