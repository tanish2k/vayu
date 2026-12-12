# Two ways to sing through brass

Listen to what happens when the player runs out of a sentence. In *The Light Upstairs*, a note hangs unanswered until the next breath. In *Salt Meridian*, you can hear that same breath coming back from across the room.

Both pieces are original. One B♭ trumpet plays every line. The pitches below are concert pitches. On stage the larger note name is the one the trumpet player reads.

## The Light Upstairs

**4 min 42 s · Solo trumpet · Inspired by Chet Baker**

How long can the player leave a question open? [David Heyer’s study of Baker](https://scholarsbank.uoregon.edu/server/api/core/bitstreams/5585c279-b9bc-4b64-9682-30a534d988e9/content#page=109) follows a note that finds its resolution in the pickup to the next phrase, six beats of rest away. He also traces how a single horn can suggest two independent parts. Both ideas helped shape this tune.

The opening goes up from B♭ through D to G, then hangs on F. In E♭, that F is the ninth. Try singing the note you expect next. The player takes almost three seconds, goes just **below** it to D and only then slips into E♭.

| Time | Listen for |
| --- | --- |
| 0:40 | The familiar climb. This time the tongue touches G again, and the phrase reaches past it. B♭, A and A♭ fall towards G on the next breath. |
| 1:21 | Low G keeps returning under the melody. The lighter notes between arrivals take less air. |
| 2:06 | Two lines appear. Follow the low B♭, A and G while the higher pairs descend above them. There is only one player. |
| 2:31 | A quick run spills down from C. The player gathers air, reaches a high E♭ around 2:45, answers softly and leaves six seconds before starting the bridge. |
| 3:35 | The opening returns. The player holds G and skips straight over the familiar F. Listen for where it reappears. |
| 4:15 | Four opening notes once more. The answer gets shorter until only D and E♭ remain. |

There is another kind of restraint inside the notes. [Our earlier measurements](Phrasing.md) followed pitch and intensity through six Baker solos in the [Jazzomat archive](https://github.com/jazzomat/article_2016). Among 78 sustained notes that passed the screen, the median level trend was about −5.5 dB over a note. A test for pronounced, continuous vibrato found few signs of it in that small sample. Softer, shorter fluctuations can escape that test.

The player often gives the beginning of a note more support, then eases off while the pitch continues to move. On some long arrivals that order reverses. A little jaw movement can come in late. The score leaves the close sound of the instrument exposed. There is no accompaniment or harmonizer.

## Salt Meridian

**5 min 18 s · Trumpet and live electronics · Inspired by Jon Hassell**

[Hassell described learning by singing with Pandit Pran Nath](https://marcusboon.com/jon-hassell-there-was-no-avant-garde/). He recalled how much music could unfold within the first three notes of a raga. In [World Music](https://jonhassell.com/world/) he described carrying curved phrases onto the trumpet and letting a harmonizer follow at another interval.

For the first 45 seconds here, the player explores D, E♭ and C. Try following the changes in the vowel of the sound as closely as the changes in pitch. Each return to D takes a different route.

| Time | Listen for |
| --- | --- |
| 0:01 | One long D. The fingers stay down while the lips bend the pitch and the tongue reshapes the air passage. |
| 0:47 | A low G opens the range. The sound under the trumpet separates into a lower fifth and a slightly sharp octave. |
| 1:36 | Count five attacks. A slower pulse in the air pressure swells three times underneath. The two patterns drift apart. |
| 2:34 | The extra voices retreat. A low G lasts more than seven seconds, sinks and gradually comes back up. |
| 3:31 | A high D cuts through. Hear how the tongue breaks the line on the repeated D at 3:59 and how the echoes carry across the break. |
| 4:20 | The line returns to the low register and begins to shed its upper voice. |
| 4:54 | E♭ leans towards D. From 5:04 one long breath outlasts the harmonizer. |

The lip muscles, the jaw and the shape of the mouth change together. The instrument resists them. A change in lip tension can bend the tone, colour it, or push the trumpet into a different register. The player leaves the slow bends alone even when they pass a neighbouring pitch.

The electronic voices come from sound the player has already made. Two moving reading positions in each short delay line trade places, resetting when their own contribution falls to zero. This changes pitch and preserves the contour of the bend. Longer echoes travel between the two ears at different times. When the player stops, those voices decay on their own.

Try **Hear trumpet alone** in the three-dot menu during the long bend just before 3:00. The extra voices disappear while the player keeps going. **Restore live harmonies** brings them back at their current place in the phrase. This listening control leaves the saved score and audio export intact.

## Watch a breath

Open **Playlist** and choose a piece. During a held note, open **Inspect** and choose the lungs, lips or a valve. The pitch display follows pressure inside the mouthpiece, so it stays with the one physical player even when several voices reach your ears. Return to **Replay** for the transport.

The saved [scores](../vayu/performance/) contain 42 and 34 breath phrases. They specify timing, articulation and muscular effort. At each performance the engine calculates the air through the body, lip vibration, piston travel and waves in the tube at 48,000 samples per second. The visible player follows those measurements. Saving gestures preserves the instructions and the seed for the small involuntary movements. Saving audio runs the score through the instrument again.

The listening position also matters. In these pieces the path from the bell or mouth to each ear depends on distance. If the head blocks the straight path, the model follows a tangent and an arc, following the geometry of the [finite-distance Woodworth model](https://pmc.ncbi.nlm.nih.gov/articles/PMC3985894/). A faint reflection from below each source stands in for the shoulders. It is an approximation for headphones. Individual ear shapes differ.

The four earlier studies, manual playing and existing takes keep their original response. The film keeps its original instrument binary too.

## What we checked

For a soft note to sound alive, a small change of pitch should be possible without the whole sound getting louder or brighter at once. We held the original instrument, room and random seed fixed for each of 31 pitches. With the new coordination of breath, lips and aim, the median slow pitch variation rose from 1.04 to 1.58 cents. Slow level variation fell from 0.65 to 0.32 dB. The median correlation between brightness and level fell from 0.98 to 0.73. The [earlier study](Phrasing.md) explains the time scales and reference recordings.

A player also feels when the lips catch the wrong resonance. The [touch model](../lib/Feel.inc) checks the spacing of the lip strokes. A persistent irregularity in a high slur can prompt a brief opening of the jaw and a change in tension. In a fresh test of 992 transitions, six needed help. All six settled by 371 milliseconds. This response stays out of the way of the deliberate bends in *Salt Meridian*.

Across the two complete pieces we checked 335 note bodies against the pressure in the mouthpiece. A wider allowance for bends keeps a deliberate slide distinct from an accidental jump to another register. The [performance measurements](results/recital.json) include pitch ranges from the 5th to the 95th percentile inside each note, sampled every 20 milliseconds after allowing time for the initial attack. The median range is about 20 cents in the ballad and 33 cents in *Salt Meridian*. The long low G at 2:34 in the second piece travels more than a semitone.

For a narrower comparison, 158 sustained notes in the ballad passed the middle-of-note screen used in the [earlier solo study](Phrasing.md). Their median pitch variation was 9.8 cents and their median level trend was −5.5 dB. There are important differences between the measurements. One follows a modelled mouthpiece and the level at two ears. The other follows archival recordings that can include a whole band. A measurement can catch a missed note. Only a listener can tell whether the pause after it feels right.
