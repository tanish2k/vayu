# How much of the player can we see?

Press Shift. The diaphragm descends. Release Shift and hold A. The lung surface contracts as the player spends air. Watch it again with the tongue closed. The same effort can now build pressure with very little outward flow.

## One physical state, two views

Sotto began with [the sound of a single breath](Player.md). VĀYU asks which parts of that breath we can show. Each view reads the same player, instrument and moment in the score.

The chest model includes an elastic recoil, respiratory muscle effort and a finite gas supply. The tract loads the two moving lips. Their motion alters the flow into the cup. The reflected wave can help sustain that motion or stop it.

The browser runs the voice in WebAssembly. A separate observer reads its pressures, volume velocities, areas and displacements. At rest, a worker can run the player before the browser allows sound. A rendering frame does not advance the acoustic clock. For a replay we save timed motor commands and a random seed. We run the model again to produce audio.

## What a litre looks like

The breath gauge describes usable reserve. The surface encloses gas and tissue. At zero on the gauge, this player still has 1.25 L of residual gas. We estimate the compressed volume from absolute alveolar pressure and assume a constant temperature. We add 1.02 L of non-gas volume to the drawing. These are choices for one player.

[Houston and colleagues, Table 3](https://thorax.bmj.com/content/49/5/500) measured diaphragm movement with ultrasound. We used seated posterior excursions of 15.1 and 13.7 mm per litre on the right and left. We taper that movement towards the front and the airway junction. The rib cage then expands until the enclosed surface matches the target volume. [Lung volume on CT](https://pmc.ncbi.nlm.nih.gov/articles/PMC4057220/) provides context for the distinction between air and tissue.

We checked nine gas volumes from 1.25 to 8.25 L at 49 positions between lap and lips. Across those 441 checks, the smallest gap to the chest surface measured 3.05 mm. The volume error stayed below 0.00000003 L. This tests the drawing against the model. It cannot tell us the lung capacity of a particular musician.

## Five lobes

Choose Inspect, then Lungs. Move across the horizontal fissure on the player’s right. The upper and middle lobes light up separately. Turn the player to see the lower lobes wrap around the back. On the left, the heart leaves an indentation in the front edge.

We started with five lobe masks from [Jakob Wasserthal’s TotalSegmentator v3.0.0](https://doi.org/10.5281/zenodo.22688904) at University Hospital Basel. The masks label regions of a CT scan. [Wasserthal and colleagues](https://doi.org/10.1148/ryai.230024) describe the project. We smoothed the boundaries, reduced the mesh and fitted it to a seated figure. The fissures retain the boundaries between neighbouring labels. The diaphragm follows the lower surfaces of the two lungs.

The [anatomy of the main bronchi](https://pmc.ncbi.nlm.nih.gov/articles/PMC4775257/) guides the first fork. The right branch runs a shorter, steeper course. Each side divides again near the root of the lung. The intermediate bronchus on the right feeds the middle and lower lobes. The left upper branch also serves the lingula.

The smaller airways are synthetic. We partition points inside each lobe, following the [volume-filling approach of Tawhai and colleagues](https://pubmed.ncbi.nlm.nih.gov/11016416/). Every division serves a smaller territory.

Nine generations of the model supply pressure and volume velocity to 1,022 branches. Each generation shares one acoustic path. We draw two finer divisions at the ends. Those 3,072 twigs use their parent’s last sensor. They have no independent pressure measurement. The spatial curves fit the chest while the sound uses equivalent acoustic lengths.

A second view of the lung surface gives the distance from each visible airway to the front of the tissue. That distance controls how much of the amber light reaches the camera. Rotate the view and the nearest branches change. Inflation and the flow signals change their brightness.

## Tongue, glottis and nose

The player exposes 83 airway cells. Their cross sections change with the tongue, throat and soft palate. The observer reports pressure at a cell centre and flow through its inlet. Taking both readings at the same location requires interpolation.

* [Real-time MRI of trumpet playing](https://pmc.ncbi.nlm.nih.gov/articles/PMC6852982/) and [cine MRI](https://pubmed.ncbi.nlm.nih.gov/29231953/) informed the way the tongue can move independently of the lower jaw. Imaging studies show variation among players.
* [Laryngeal dimensions on CT](https://pmc.ncbi.nlm.nih.gov/articles/PMC12510738/) informed the scale of the throat. The narrow glottal opening has a pressure drop. It can change the attack while the player's lips stay in place.
* [Dang, Honda and Suzuki, Table III](https://results.atr.jp/35th/techreport/TR-H-0030/TR-H-0030.pdf#page=30) informed the four side cavities. Each has a compliant volume and a narrow neck. Two separate nasal ducts meet the passage behind the palate. Closing the palate isolates the ducts from the mouth. It leaves the nostrils open.

In 1,848 checks, the drawn cross sections differed from their targets by less than 0.04% after polygon correction. In 9,768 nasal checks, the largest absolute difference was below 0.00018 mm². These tests would catch a disconnected or incorrectly scaled passage. Many different shapes can have the same area.

## Contact

The lip slit has a changing width and curvature. We recover its opening from the integrated flow area. This avoids drawing a gap at a step where the lips already touch. [High-speed images with pressure traces](https://www.phys.unsw.edu.au/jw/reprints/Trombone1.pdf) and [the DigiMouth study](DigiMouth.md) informed the model. Both sources concern trombones. The player here uses a different mouthpiece.

The hand pose follows [standard trumpet technique](https://human.libretexts.org/Bookshelves/Music/Music_Performance/Brass_Techniques_and_Pedagogy_%28Weidner%29/02%3A_Instrument_Specific_Techniques_and_Pedagogies/2.01%3A_The_Trumpet). The left hand carries the instrument. Each right fingertip follows the travel of a button. We tested a grid of contact positions, the lift from the lap and the seal around the rim. The right shoulder moves forward as the hand reaches over the valves. Both shoulders follow the moving chest. An elliptical contact surface limits the inward motion of the upper arm. It approximates local compression of the soft tissue.

We checked the upper limbs against the trunk at 459 combinations of lift, gas volume and effort. We excluded the armpit joint where the surfaces join. The smallest clearances measured 6.88 mm on the right and 3.26 mm on the left.

## Seeing through the arm

Two rays through the same lung can meet different amounts of glass. A second surface tells us how far each ray travels inside the arm. A longer path attenuates more of the bronchial light. Reflections stay on the foreground arm. Hover over a lung to see through the arm more clearly. In Inspect, select Lungs to see all five lobes.

## The tension curve

The dot marks the current control setting. The curve estimates the relative movement of the two unloaded lips under a small oscillating force. We use the measured pitch when a note is sounding. At rest the drive follows the nominal transverse frequency. Distances along the curve represent logarithmic changes in lip frequency around the dot.

We combine the upper and lower responses with their relative phase, then display their magnitude scaled by the mechanical quality factor. The diagnostic leaves out contact and the pressure load. The playing model retains both. In assisted mode, the player also adjusts the lips for each register and valve combination.

## What we chose to show

The glass surface, reflected light and colour of the bronchi are visual choices. The muscle contours follow the pose and effort. We do not calculate each muscle fibre. This is a synthetic player. The figures describe the simulation and its numerical checks only.

The [valve study](Passages.md) follows the pressure into the instrument. The [bell study](VayuBell.md) explains how slow motion samples a real acoustic cycle.

### Reproduce

Run `node vayu/tools/lab.mjs` with `anatomy`, `volume` or `bronchi`. Use `fingering --full` and `seal --full` for contact. Set `SWEEP=512` for the `lift` test. The acoustic observer is in `engine/native/observer.cpp`. The geometry lives in `engine/biology.ts` and `engine/pulmonary.ts`.
