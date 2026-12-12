# Three feet away

The solo, the shots and the releases for X are reproducible from the browser instrument. The inputs are [gestures](../../room-score.ts) and [camera positions](camera.mjs). The score carries control values and timing. The instrument synthesises the audio.

## Start from a clean checkout

Run the following commands at the repository root. Use the version of Node.js and npm from the [main guide](../../../README.md).

```sh
npm ci
npm run release
npm run engine
node vayu/tools/lab.mjs sound
node vayu/tools/film/record.mjs
node vayu/tools/film/expose.mjs
```

Use a machine with WebGL 2 and hardware acceleration. Install Google Chrome or set `CHROME` to its executable. The optional WebKit check uses Playwright. The encoder requires FFmpeg and ffprobe with libx264, AAC and libvmaf. Packaging the transfer copy requires the zip and unzip command line tools. Keep at least 50 GB free for the two image sequences and conversions.

The first pass renders 4,224,000 stereo sample pairs. It records sensors and pressure and flow measurements at 30 fps. The second pass reads the same instrument every 100 audio samples. It compares the source WAV files byte by byte. It also compares live readings and the meters at every frame boundary.

The pitch detector smooths its estimated period at each observation. This can shift the slow view slightly when the observation rate changes. The film uses one consistent 480 Hz observation sequence. Its shutter samples the player and the room within the frame. There is no optical-flow interpolation.

`record.mjs` writes the raw take to `build/film/source.wav`. The film uses `Three-feet-away.wav`. It has 9.6 dB of gain and fades of 40 and 275 ms. There is no compression of dynamics. The extra caption layer and the camera path are for the film. The data, room, materials, HUD, score and player come from VĀYU.

## Review first

```sh
node vayu/tools/film/render.mjs --out preview --width 960 --shutter --fast --each .14,.5,.86
node vayu/tools/film/portrait.mjs --out vertical-proof --proof --width 432 --each .2,.4,.85
node vayu/tools/film/depth.mjs --proof
```

Choose `--frames 500,803,1207` for individual frames. Number the first frame zero. Use `--start` and the exclusive `--end` for a range. The portrait camera uses indices relative to its own first frame. Use `--clean` on the wide cut to omit titles. Use `--bare` to hide the instrument display as well.

## Render and check

```sh
node vayu/tools/film/render.mjs --out master --width 3840 --shutter --fast --resume
node vayu/tools/film/check.mjs master 3840
node vayu/tools/film/portrait.mjs --out portrait --width 1620 --resume
node vayu/tools/film/check-portrait.mjs
node vayu/tools/film/glass.mjs
node vayu/tools/film/depth.mjs
```

The wide film has 2,640 frames in 22 shots. The shutter uses up to nine full 3D renders per frame. The separate portrait film has 717 frames in seven shots. The camera reframes seconds 30.4 to 54.3 for a phone. The portrait cut has its own short boundary fades. Run each render separately to limit video memory pressure.

`--fast` changes the PNG compression strategy. The capture remains lossless. `--resume` skips complete images. The take manifest guards against mixing different scores, browser builds or camera programs. Use a fresh output directory after a change. Keep the browser build and graphics hardware consistent across a resumed shot.

`check.mjs` checks the clock, image dimensions, playing positions, valve combinations and lip openings. FFmpeg decodes the complete image sequence. The checker reports luminance changes inside each shot. Review flagged frames and the nearby images. A cut can change the camera instantaneously.

`glass.mjs` renders the same breath with two committed versions, `dc43f8b` and `4731343`. This comparison needs a clone with both objects. The test checks the player readings before it writes its report. The versions differ in arm geometry, a glass pass and how the light changes across the lungs.

The motion comparison uses both versions too. It covers frames 464 to 685. Run `depth.mjs` after the film renders. The tool compares the measurements at the centre of every exposure. It uses a common stereo track with two short fades. It checks the remaining samples against the original film. The controls in both views come from the same source.

## Check Replay from outside the app

Run `npm run preview` in a separate terminal. Then use these commands.

```sh
node vayu/tools/film/proof.mjs
node vayu/tools/film/residual.mjs
```

Set `VAYU_URL=https://playtime.sh/vayu` to test the hosted instrument. The browser uses a fresh temporary profile. The test downloads the built-in score, imports the original gestures and starts playback. It exports a WAV and checks storage after a reload. It requires the imported take to match `source.wav` exactly.

The control interpolation uses JavaScript trigonometric and exponential functions. Different runtimes can round their results differently. The comparison checks the timing and all control values. It also measures the effect on the 24-bit signal. A difference larger than one quantisation step fails the check. Use the supplied `.sotto.json` for exact replay of the source gestures.

## Encode and deliver

```sh
for edition in uhd x portrait phone depth
do
    node vayu/tools/film/finish.mjs "$edition" || exit 1
    node vayu/tools/film/inspect.mjs "$edition" || exit 1
done
node vayu/tools/film/pack.mjs
node vayu/tools/film/page.mjs build/Launch
node vayu/tools/film/pack.mjs --social
node vayu/tools/film/page.mjs build/Social
```

The encoder reads each image sequence directly. All five versions use progressive H.264, Rec. 709, stereo AAC-LC and a front-loaded MP4 header. The quality check decodes both audio channels and the video stream. It measures correlation, level and peak. Twice per second it compares a decoded frame to the original at the same size.

Use `build/Launch/index.html` to review the film and copy drafts. `build/Vayu-for-X.zip` contains the smaller transfer folder, including the three videos for social use. The 4K film and the 1080 × 1920 portrait master stay separate. No tool posts to X. Choose **Through glass** to compare the two stills. Choose **Watch both** to compare the moving views. The arrow keys step between frames. The volume readings stay visible when you pause. The release folder includes SRT captions, JPEGs, alt text, attribution, the score and an audio master.

The portrait transfer uses 1062 × 1888. This keeps the 9:16 composition within [the portrait height limit for uploads on the web](https://help.x.com/en/using-x/x-videos). The three social copies use the target bitrate range in the [Media Studio guide](https://help.x.com/en/using-x/media-studio-faqs). The check measures average video bitrate after encoding.

Set `WEBKIT=1` to repeat the page test in WebKit. In either folder, use `shasum -a 256 -c Checksums.sha256` to check every file. The browser test intercepts copy actions in its own context. It makes no network requests.

## Listen without the film

After `record.mjs`, `expose.mjs` and `glass.mjs`, use these commands from the repository root.

```sh
node vayu/tools/film/listen.mjs
node vayu/tools/film/listening/check.mjs
WEBKIT=1 node vayu/tools/film/listening/check.mjs --edge
```

Open `build/Listening/index.html` to play the eight studies. Use `build/Vayu-listening.zip` to move the folder to another computer. The player needs no network connection. The Apple Lossless file also works on its own. It contains eight chapters and the cover.

The first seven studies come from Sotto. The last track is the 88-second VĀYU solo. The player uses the waveform of the finished recording for navigation. The synthesiser has no dependency on these recordings.

The program measures each duration in stereo sample pairs. The first and last studies keep their original samples. The middle six use static gains and triangular dither. The two tube comparisons use the same gain adjustment. The program checks the Apple Lossless file against the complete 24-bit PCM signal. It verifies the embedded cover and all chapter start times.

## Assemble the offline collection

Use a full Git clone of the release and Python 3.12. First complete the renders, Replay checks, encodes, viewing pages and listening release above. Then run the following commands.

```sh
python3 vayu/tools/film/collect.py
node vayu/tools/film/collection-check.mjs build/Vayu-Release
WEBKIT=1 node vayu/tools/film/collection-check.mjs build/Vayu-Release
(cd build/Vayu-Release && shasum -a 256 -c Checksums.sha256)
```

Open `build/Vayu-Release/index.html`. Choose **Hear one breath** and switch between **Earlier** and **Revised**. Both views use the same video frame. The light and materials change, and the performance clock keeps running. Drag along the curve to inspect the lung volume. The pressure reading is the signed drive of the respiratory model. Each point uses the sample at the centre of one film frame. The album image uses the first study's amplitude envelope.

The collection uses the committed source and the two standalone apps in that revision. The package checks the scores, player, audio exports, films, album, transfer kit and report files. It writes a new folder and ZIP under `build/`. Use `--name` to create another copy. Use `--ref` to specify the source commit. The release tool checks that the player matches the captured performance.

Use `python3 vayu/tools/film/collect.py --preview` to review the page during development. Run `node vayu/tools/film/collection-check.mjs` without a directory to check that preview. It includes the viewing and listening folders. Only the full release contains the player, source, transfer archive and verification files. All page checks run with the network disabled.
