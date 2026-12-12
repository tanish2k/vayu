# A single breath

Start with **Threshold** and select **Airway**. The player breathes in through the corners of the mouth and both nostrils. Look for the brief negative pressure. Switch to **Lips** as the note appears. When the pressure falls again, contact ends before oscillation ends. In **Section**, the sound in the instrument persists after the player releases the note.

The pause symbol under the picture freezes the display. You can still rotate the model. Hover on a passage in the 3D Airway view to read its local pressure, flow and cross section. Positive flow goes up the airway toward the lips, or inwards from the nostrils toward the soft palate. The main flow meter reads the mean jet leaving the lips during playing. On a distributed intake it shows flow back to the lungs with a minus sign. The mouth pressure meter shows signed gauge pressure. Fast readings can jump around because they include the acoustic wave.

The glass model unfolds the airway to fit the display. The lengths of different parts are drawn to different scales. The paired lungs and small bronchi illustrate a symmetric branching model. They expand with the remaining volume. The positions of the branches are illustrative. The tubes above the glottis use the actual cross sections. The points show the pressure sign in amber or blue. Their motion indicates the direction and relative strength of flow. They do not represent individual particles. The two chambers option shows a simpler diagram and has no nasal path.

## The opening note

For live playing, try **Air**, **Bloom** or **Direct**. I used the [DigiMouth measurements](DigiMouth.md) to improve the attack and the small changes in a hold. **Hand force** controls the pressure of the rim against the lip tissue. **Rim coupling** changes how much of the motion transfers to the vibrating patch.

The full 13.117 seconds come from one simulation. The score contains movement and effort. It has no target audio envelope, waveform or pitch correction. A listener sits 0.914 m from the open end. The player's face is farther away.

| Event or measure | First release of Threshold |
| --- | ---: |
| Breath duration above 35% of its maximum | 470 ms |
| Breath energy centroid near its peak | 1,553 Hz |
| Air taken in | 0.59 L |
| First cup crossing at 50 Pa RMS | 2.23 s |
| Rise from 50 to 562 Pa RMS | 0.44 s |
| Median pitch in the central passage | 233.50 Hz |
| Pitch standard deviation | 7.84 cents |
| Jet flow in the central passage | 83 mL/s |
| Fraction of the central passage with lip closure | 3.9% |
| Fall from 562 to 50 Pa RMS | 1.54 s |
| Last crossing at 50 Pa RMS | 10.89 s |
| Air spent from the end of intake | 1.11 L |

The program measures the local standard deviation of pressure over 20 ms and smooths the sequence with a 42 ms standard deviation. The crossings use 34 and 55 dB relative to 1 Pa inside the cup. Those numbers are unrelated to the level at the ears. The pitch test takes short windows every 200 ms in the middle of the note. See [the measurements and repeat runs](results/threshold.json) and [the test](../tests/threshold.py). The lab sends a full control value every millisecond. The browser linearly interpolates compact tracks. Expect small differences.

I repeated the gesture with 32 new seeds. The resulting median pitches spanned 233.55 to 234.24 Hz. The time between the two upward pressure crossings ranged from 0.18 to 1.16 s. On some repetitions the note almost disappears in the soft valley. Lower **Motion** to reduce the variation in effort and muscle tone. Hold the breath control or Space for a fresh performance. The étude has a fixed seed for comparison.

## Chest to mouth

[Wolfe](https://www.phys.unsw.edu.au/jw/reprints/Wolfe-OUP-handbook.pdf) describes the different demands of woodwinds and brass. The [chest model](../lib/Respiration.h) tracks remaining air above a nominal residual volume of 1.25 L. Relaxation pressure changes with volume. The muscles oppose it on a soft note and add to it as the air runs out. The air available under pressure follows Boyle compression. At low volume, a scalar implicit solve prevents rapid alternation between emptying and refilling. The effort ceiling, recoil curve and time constants are estimated.

* The lung load uses ten generations from Weibel's symmetric geometry. See [Table 14, p. 83](https://digitallibrary.un.org/record/731287/files/A_8725_Vol.I_Annexes-EN.pdf). For each generation, parallel tubes have the combined area of their lumens and the combined perimeter of their walls. The smallest airways past generation nine have a common resistive and compliant termination.
* The [distributed model](../lib/Airway.h) uses 24 lower and 28 upper finite volumes. Each section stores pressure, momentum and compliant wall motion. At each 96 kHz step the model reduces the chain to a relation between pressure and flow at the mouth. After solving for the lips, a reverse pass updates every section. The numerical weight is 0.504. This adds a small amount of damping near the grid limit.
* The 28 sections above the glottis interpolate three idealized areas derived from Fig. 2 of [Kaburagi et al.](https://doi.org/10.1121/1.4799106). The default path is 170 mm. Moving the tongue can narrow the front cavity as the rear opens. **Tongue position** changes where it narrows. **Tongue seal** makes a separate closure near the teeth. The shape on intake anticipates the next posture. [Iltis et al.](https://www.mpinat.mpg.de/626939/411.pdf) use real-time MRI to study movement. [Chen, Smith and Wolfe](https://www.phys.unsw.edu.au/jw/reprints/TrumpetTract.pdf) found considerable variation between players and no systematic tuning in their trumpet experiment. There is no rule that forces a tract resonance onto the played note.
* Moving a wall displaces air. At each muscle update the model accounts for gas compression, boundary state and existing wall displacement as the geometry changes. A cubic spline spreads the change of volume over four control intervals. The integral equals the commanded change. The contact near the tongue can move faster than the broadly displaced volume. See the [sealed chamber and energy tests](../tests/tract.cpp).
* The tissue parameters draw on [Birkholz, Häsner and Kürbis](https://vocaltractlab.de/publications/birkholz-2022-icassp.pdf). The reference surface mass of the upper airway is 16 kg/m². Its passive wall motion also radiates at the front and rear of the mouth. I sum each half's volume acceleration and propagate it separately to the listener. [Birkholz and Zhang](https://www.isca-archive.org/interspeech_2025/birkholz25_interspeech.pdf) studied this effect in speech. The conversion to sound from the cheeks and neck in a brass player is an estimate.
* [Bilbao and Harrison](https://www.pure.ed.ac.uk/ws/portalfiles/portal/28265223/passive_domain_bilbao.pdf) describe viscothermal losses with a passive time-domain representation. I fit positive weights to the circular-duct Bessel functions for series viscosity and shunt heat flow. Six relaxation rates span 6.35 Hz to 9.78 kHz. Over the verification grid from 21 to 14,150 Hz the 95th percentile relative complex errors were 0.77% and 1.66%. These measure a numerical approximation to that theory. A human airway has irregular walls. See [the fit](../lab/boundary.py) and [error report](results/boundary.json).

## Nose, corners and noise

In **Build → Player**, select **Distributed** to open the intake controls. **Nasal intake** transfers effort toward the nose. **Palate leak** sets a residual velopharyngeal area between breaths. **Lip corner leak** lets a small amount of air escape even during a note. At very low pressures this small leak can change the time it takes the lips to stop.

[Dang, Honda and Suzuki](https://results.atr.jp/35th/techreport/TR-H-0030/TR-H-0030.pdf) report asymmetric passages. I estimated the combined cross section and split from subject 4 in Fig. 6 and used cavity dimensions in Tables III and IV. In the [network](../lib/Nasal.inc) each side has twelve sections, a maxillary sinus and a sphenoid sinus. Seven common sections connect to the soft palate. A moving aperture controls the coupling. With the velum shut, the detached network decays before it goes idle.

The isolated sinus frequency checks give about 529, 979, 675 and 648 Hz versus 534, 989, 678 and 654 Hz in the report. The [steady flow test](../tests/nose.cpp) gives about 0.65 L/s at 150 Pa with an aperture of 165 mm². I adjusted the dissipation around the nasal valves to put the effective resistance of 0.231 Pa·s/cm³ near [published adult rhinomanometry values](https://pubmed.ncbi.nlm.nih.gov/25479205/). This is a calibration measurement.

The pressure fluctuations at a constriction depend on local speed, hydraulic diameter, Reynolds number and the time needed for a jet to form. They feed into the airway, the throat of the instrument and the moving slit. At zero flow these sources decay. [Birkholz et al.](https://speechtrainer.eu/documents/Birkholz_2007_IEEE_ASLP.pdf) describe airflow noise in a tract model. [Zhang et al.](https://www.surgery.medsch.ucla.edu/spl/papers/2004JASA09.pdf) relate the characteristic frequencies of glottal jet noise to flow speed. [Werner et al.](https://www.coli.uni-saarland.de/moebius/documents/werner_etal_jslhr2023.pdf) compare a human intake with physical models. I used these studies to guide the location, bandwidth and time dependence of the sources. The exact strengths and transition thresholds are empirical. The system does not resolve turbulence.

The distributed model radiates the derivative of flow at the corners and nostrils. The lighter two-chamber model estimates the intake sound with resonant filters driven by a separate noise source. Both start from a random number generator and physical control states.

## Four directions of motion

**Lip motion → Coupled** gives each tip an axial coordinate and an opening coordinate. The two vertical coordinates have opposite orientations in space and add to give the gap. Asymmetry changes the relative natural frequencies of the tips. Each coordinate has inertia, a spring with cubic stiffening, damping and extra resistance near full extension. The two surfaces exchange a contact force along their shared normal. A parabolic arch leaves only part of the width open at first.

The model starts with the rotating and stretching elements in [Adachi and Sato](https://materias.df.uba.ar/fyma2023c2/files/2012/07/adachi1996.pdf). [Newton, Gilbert and Campbell](https://doi.org/10.1121/1.2805042) observed broad resonances in real lips, with Q around 1.2 to 1.8 for a lower resonance. Some fitted values of the isolated coordinate Q in Sotto are higher. The response of the loaded, contacting pair differs from that of the isolated coordinates. [Vilain et al.](https://www.gipsa-lab.grenoble-inp.fr/~coriandre.vilain/mes_documents/Articles/article_acta_acustica.pdf) also show the importance of distinguishing static and dynamic lip behavior. [Inomata et al.](https://doi.org/10.2299/jsp.30.119) investigate the effect of pressure on the natural frequencies of an artificial lip model. I keep mass, strain stiffening and the motion perpendicular to the aperture separately adjustable.

A small film force persists briefly as the surfaces separate. The model uses a nominal line tension scale of 0.052 N/m and a history of recent contact. This is a hypothesis motivated by work on [liquid bridges in vocal folds](https://pmc.ncbi.nlm.nih.gov/articles/PMC4297746/). I have no pressure or thickness data for the particular film that forms on a brass player's lips. Lower **Film damping** to zero to remove it.

### Work and flow

[Harrison, Kemp and Newton](https://doi.org/10.1121/1.4800567) discuss the source impedance of a lip reed. The air on both sides loads the moving tissue. In [Membrane.inc](../lib/Membrane.inc), the solver writes each half-step velocity as a free response plus one response for each port pressure. A rank-one contact update couples the vertical velocities. The effective areas that multiply pressure to give force also multiply velocity to give volume flow.

Let A and B be the upstream and downstream area vectors. B includes the opening of the small volume of the lip channel. With velocity v and signed jet flow U, the lossless power transfer at the ports obeys

    Um = U + A·v
    Uc = U + B·v
    pm Um − pc Uc = (pm − pc) U + (pm A − pc B)·v

The left side gives the power entering from the mouth less the power leaving to the cup. The right side splits it into a jet term and work on the lip surfaces. The equality is an algebraic check on the ports. It does not prove conservation for the full nonlinear time step. The comparison with [energy-balanced 2D jet models](https://dael.euracoustics.org/landing_pages/aaua/52151.html) is useful here. Sotto uses a shorter approximation. The pressure recovery and partial opening laws are estimates. The fluid stored in the channel sees approximate acceleration and a velocity-dependent loss. Contact uses a rounded transition. The surfaces can overlap by a small distance under compression.

The solver reduces the two pressure equations to a 2 × 2 system. Substituting the solution into the channel equation gives a quadratic in signed jet speed. The stable root determines the jet, both port pressures, the final lip velocities and the flow into the cup within one acoustic step. The moving surfaces can send air into the tube even when no jet passes through the gap.

### A check against high-speed imaging

[Boutin et al.](https://www.phys.unsw.edu.au/jw/reprints/Trombone1.pdf) measured the front and side of the lips and synchronized those views to pressure. Their Figs. 6–9 separate the flow displaced by the tissue from the total acoustic flow at the cup. I read approximate angles from their plots and computed the corresponding fundamental components from the simulation. Positive phase means the quantity leads cup pressure.

| Phase, degrees | B♭2, trombone | F4, trombone | Threshold at 7.16 s |
| --- | ---: | ---: | ---: |
| Upper lip forward | 44 | 62 | 42 |
| Lower lip forward | 5 | 13 | 25 |
| Opening | −25 | −10 | −6 |
| Swept flow | 116 | 124 | 127 |
| Total flow | 46 | 30 | 40 |

These are checks of ordering and magnitude. They are different players, lip sizes, instruments, dynamics and pitches. In the experiment the horizontal displacement comes from projected lip area divided by the height at the rim. The model reports the *tip*. For a triangular projection, halving tip travel gives a first estimate of mean travel. Even with this adjustment the sustained crest has too much axial movement relative to the opening. At other instants, particularly near onset and release, the total flow can lag cup pressure. The changing impedance near a resonance matters.

I tested 16,384 candidate poses at two pressures, screened out register errors, then optimized locally. A second search placed more weight on the horizontal excursion. It reduced the excursion but also reduced the phase lead of the total flow. A few of the quieter gestures broke briefly. I kept the score with the more gradual breath transition. The [search](../lab/outward.py) and the [gesture](../lab/nocturne.py) are separate, so a better pose can be tested on the same music.

### How to repeat these checks

Run from the source directory with the lab dependencies available.

```sh
sh scripts/lab.sh session
PYTHONPATH=lab python tests/threshold.py 32
node --test tests/engine.test.mjs
node tests/airway.mjs
node tests/performance.mjs Threshold 12
```

The browser test checks a frozen display, a live pressure probe, a nasal breath and the 2D fallback. A second test renders the same gesture with the airway sensors active and inactive and requires sample-by-sample equality. Airway snapshots use 83 pressure, 83 volume-flow and 83 area values. During periodic motion Sotto follows one recent cycle in slow motion. If periodicity is weak, the latest instantaneous values replace the phase view.
