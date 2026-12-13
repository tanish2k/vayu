# VĀYU usage

The instrument, One breath, listening room and article use Vercel Web Analytics on the playtime.sh website project.
The browser sends data to the same origin. The audio engine and its worklet have no analytics code.
The site does not send audio, gestures, file names, pitches, key values or answers from listening trials.

## Private report

Sign in to the Vercel CLI with access to the website project. Run `npm run usage` for the last seven days.
Run `npm run usage -- 1` for the last day. Open `build/Vayu-Analytics.html` to read the local snapshot.
Run the command again to refresh it. The report contains only aggregate results. Keep it out of the public build.

Use the website project's Analytics view for traffic sources, browsers, countries and daily trends.
Filter by `/vayu`, `/vayu/breath`, `/vayu/listen` or `/blog/vayu`.
The report excludes the two `Vayu check` events used to verify ingestion. The checks did not generate page views.

## Reading the numbers

- A view is a page load. A person can open several pages. Do not add visitor counts across pages.
- The app stores the last UTC visit day locally. It reports same-day and previous-day visits within 30 days as separate groups.
- **Ready** means the instrument opened. **First note** requires manual effort, an unmuted running audio context and a measured pitch.
- Each continuous run of detected pitch counts once. A valve change within a sustained note can keep the run open.
- **Visible** includes loading and idle time. **Active** includes the first 30 seconds after arrival, return or input, plus playing and listening.
- **Playing** counts manually sounded notes. **Listening** counts playback. **Inspect** can overlap either activity.
- Track starts require playback. A pause and resume keep the same start. A natural ending counts as a finish.
- Time counts only in visible tabs. The browser sends whole-second intervals each minute, when the page hides and on exit.
- The report multiplies each duration by its event count. A count of timing events alone does not measure duration.
- The app counts feature use once per load. Actions count each use. Recording and export events contain only the action name.
- The report cannot recover traffic from before deployment. Blocking, abrupt exits and rounding can affect totals.

## Privacy and verification

The hosted clients skip analytics for Do Not Track, Global Privacy Control, `?analytics=off` and `?test`.
They remove query strings and fragments from the reported page URL. The guide saves its completion preference independently.

Run `node --test tests/usage.test.mjs` to test time accounting.
After `npm run stage:breath`, run `node tests/first-notes.mjs` to check the guide and analytics in Chrome.
This test serves the staged files locally and intercepts analytics requests. It sends no test visits to the production project.
