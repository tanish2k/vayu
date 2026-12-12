"""Build a self-contained edition of the player, films, album and release notes."""

import argparse
import json
import os
import shutil
import subprocess
import zipfile
from hashlib import sha256
from pathlib import Path

if not __debug__:
    raise RuntimeError("Checks require Python without -O")

cmd = argparse.ArgumentParser(description=__doc__)
cmd.add_argument("--ref", default="HEAD", help="clean release commit to archive")
cmd.add_argument("--preview", action="store_true", help="write only the start page for local review")
cmd.add_argument("--name", default="Vayu-Release", help="new folder name under build/")
args = cmd.parse_args()
repo = Path.cwd()
build = repo / "build"
film = build / "film"
template = Path(__file__).with_name("collection.html")


def read(p):
    return json.loads((film / p).read_text(encoding="utf-8"))


glass = read("depth-sides/comparison.json")
assert len(glass["rows"]) == glass["frames"] == 222 and glass["fps"] == 30


def clock(mark):
    h, m, s = mark.replace(",", ".").split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def collection():
    cues = []
    captions = (build / "Launch" / "Vayu-Glass.en.srt").read_text(encoding="utf-8")
    for cue in captions.strip().split("\n\n"):
        _, times, words = cue.split("\n", 2)
        a, b = map(clock, times.split(" --> "))
        assert 0 <= a < b <= glass["frames"] / glass["fps"]
        cues.append([a, b, words])
    points = []
    for i, row in enumerate(glass["rows"]):
        assert row["frame"] == glass["start"] + i
        points.append([row["gas"], row["pressure"]])
    data = json.dumps(
        {"fps": glass["fps"], "points": points, "cues": cues}, allow_nan=False, separators=(",", ":")
    )
    page = template.read_text(encoding="utf-8")
    assert page.count("/*breath*/") == 1
    # The album tile uses the actual envelope of the opening straight tube.
    listing = (build / "Listening" / "support" / "tracks.js").read_text(encoding="utf-8")
    bins = json.loads(listing.split("=", 1)[1].strip().rstrip(";"))["waves"][0]
    bars = []
    for i in range(50):
        level = max(bins[len(bins) * i // 50 : len(bins) * (i + 1) // 50])
        height = max(0.5, level * 44 / 255)
        bars.append(f"M{2 + 4 * i} {48 - height:.1f}V{48 + height:.1f}")
    return page.replace("/*breath*/", data.replace("<", r"\u003c")).replace(
        "/*audio*/", "".join(bars)
    )


if args.preview:
    # Use the exact same assets as the release. Do not change existing kits.
    target = film / "collection-preview"
    target.mkdir(exist_ok=True)
    for name, source in [("Film", "Launch"), ("Listening", "Listening")]:
        folder = target / name
        shutil.copytree(build / source, folder, dirs_exist_ok=True)
    (target / "index.html").write_text(collection(), encoding="utf-8")
    print(target / "index.html")
    raise SystemExit


def git(*args):
    return subprocess.check_output(["git", *args])


ref = git("rev-parse", "--verify", "--end-of-options", args.ref + "^{commit}").strip().decode()
name = args.name
assert name and name not in [".", ".."] and Path(name).name == name
stage = build / name
fresh = build / (name + ".assembling")
bundle = build / (name + ".zip")
assert not stage.exists() and not fresh.exists() and not bundle.exists()
assert not git(
    "diff", "--name-only", "4731343.." + ref, "--", "engine", "vayu/stage", "Vayu.html", "Sotto.html"
)
assert git("show", ref + ":vayu/tools/film/collection.html") == template.read_bytes()
assert git("show", ref + ":vayu/tools/film/collect.py") == Path(__file__).read_bytes()


def sha(file):
    h = sha256()
    with file.open("rb") as f:
        for b in iter(lambda: f.read(1024 * 1024), b""):
            h.update(b)
    return h.hexdigest()


def put(src, dst, expected=None):
    assert src.is_file() and not src.is_symlink(), src
    dest = fresh / dst
    assert fresh in dest.resolve().parents
    assert not dest.exists()
    dest.parent.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(src, dest)
    if expected:
        assert sha(dest) == expected, src


def export(name, target):
    src = build / name
    ledger = src / "Checksums.sha256"
    entries = ledger.read_text().strip().splitlines()
    for line in entries:
        want, path = line.split("  ", 1)
        assert path and ".." not in path and not path.startswith(("/", "."))
        put(src / path, target + "/" + path, want)
    put(ledger, target + "/Checksums.sha256")
    print("Checked", len(entries), "files from", name, flush=True)


def text(name, body):
    (fresh / name).write_text(body, encoding="utf-8")


fresh.mkdir()
export("Launch", "Film")
export("Listening", "Listening")
text("index.html", collection())
src = fresh / "Source.zip"
git("archive", "--format=zip", "-6", "--prefix=Vayu/", "--output=" + str(src), ref)
with zipfile.ZipFile(src) as z:
    assert z.comment.decode() == ref
    assert z.testzip() is None
    for n in ["Vayu.html", "Sotto.html"]:
        data = z.read("Vayu/" + n)
        assert data == git("show", ref + ":" + n)
        (fresh / n).write_bytes(data)
    manifest = git("ls-tree", "--name-only", "-r", ref).decode().splitlines()
    assert sorted(f for f in z.namelist() if not f.endswith("/")) == sorted(
        "Vayu/" + f for f in manifest
    )
    print("Verified", len(manifest), "source files at", ref, flush=True)
post = build / "Vayu-for-X.zip"
with zipfile.ZipFile(post) as z:
    assert z.testzip() is None
    assert not any(
        x.endswith((".mjs", "Vayu-4K.mp4", "Vayu-Portrait-HD.mp4", "Vayu.html", "Sotto.html"))
        for x in z.namelist()
    )
    sums = z.read("Social/Checksums.sha256").decode().strip().splitlines()
    assert len(sums) + 1 == len(z.namelist())
    for video in ["Vayu-Glass.mp4", "Vayu-X.mp4", "Vayu-Portrait.mp4"]:
        assert sha256(z.read("Social/" + video)).hexdigest() == sha(fresh / "Film" / video)
    for row in sums:
        h, p = row.split("  ", 1)
        assert sha256(z.read("Social/" + p)).hexdigest() == h
put(post, "For X.zip")
movies = ["Vayu-4K", "Vayu-X", "Vayu-Portrait", "Vayu-Portrait-HD", "Vayu-Glass"]
summary = []
proof = [
    "master/report.json",
    "master/take.json",
    "portrait/report.json",
    "portrait/take.json",
    "depth/take.json",
    "glass/compare.json",
    "comparison.json",
    "exposure.json",
]
for movie in movies:
    s = read(movie + "-quality.json")
    v = fresh / "Film" / s["file"]
    assert sha(v) == s["sha256"]
    proof.append(movie + "-quality.json")
    q = s["quality"]
    quality = f"VMAF {q['mean']:.2f} mean, {q['min']:.2f} minimum across {q['compared']} frame pairs"
    correlation = min(c["correlation"] for c in s["sound"])
    summary.append(
        f"{s['file']}   /   {s['width']} × {s['height']}   /   {s['duration']:g} s   /   {s['count']:,} frames\n   {quality}\n   Lower of the two audio channel correlations {correlation:.6f}"
    )
for f in proof:
    put(film / f, "Verification/" + f)
r = read("master/report.json")
assert len(r["frames"]) == 0
assert r["count"] == 2640 and len(r["combinations"]) == 8
wide = read("master/take.json")
narrow = read("portrait/take.json")
assert narrow["app"] == wide["app"] == sha(fresh / "Vayu.html")
assert narrow["eye"] == wide["exposure"] == read("exposure.json")["sha256"]
assert narrow["score"] == wide["score"] == read("exposure.json")["score"]
assert wide["frames"] == read("Vayu-4K-quality.json")["count"] == read("Vayu-X-quality.json")["count"]
assert (
    narrow["frames"]
    == read("Vayu-Portrait-quality.json")["count"]
    == read("Vayu-Portrait-HD-quality.json")["count"]
)
portrait = read("portrait/report.json")
comp = read("comparison.json")
assert comp["maximum"] <= 1 and comp["fromFile"] == "identical"
assert sha(fresh / "Film" / "Three-feet-away.sotto.json") == wide["score"]
# proof-ui records the actual download after importing the saved gestures.
# A fresh evaluation of the built-in score can differ by one quantisation step.
source = sha(film / "source.wav")
assert sha(film / "proof-ui" / "performance.wav") == source
generated = sha(film / "score-from-public.wav")
assert (generated == source) == (comp["changes"] == 0)
assert glass["score"] == wide["score"]
assert glass["frames"] == read("Vayu-Glass-quality.json")["count"]
assert portrait["count"] == 717 and len(portrait["paths"]) == 8 and portrait["audio"] == 1147200
put(film / "depth-sides/comparison.json", "Verification/depth/measurements.json")
url = "https://playtime.sh/vayu"
links = "https://github.com/tanish2k/vayu"
text(
    "Start here.txt",
    f"""VĀYU
A B♭ trumpet for the browser

Open index.html to start. Choose Hear one breath to compare two versions of the glass.
Choose Earlier or Revised while you listen. The sound and timing stay the same.
Drag along the lung volume curve to pause the film. Use the arrow keys to step between frames.
The preview uses a clip from the film. The instruments generate sound from the model.

1   PLAY

Open Vayu.html on a desktop computer. Use headphones at a comfortable volume.
Click once for sound. Hold A. Press J, K and L in different combinations.
Release A and hold Shift to inhale. Open the playing guide with ?.
Hover over the chest to reveal more detail. Double-click it to explore the five lobes.
Press T for slow motion. Press N for the notebook.

The hosted edition is at {url}
The research, timeline, prompts and credits are in the notebook at {url}#notes

2   LISTEN

Open Listening/index.html for eight studies. The first is a breath through a straight tube.
The last is the full performance in the film.
Listening/Vayu-Studies.m4a is a lossless album with eight chapters.
The WAV has identical audio. Both files contain 24-bit stereo at 48 kHz.

3   WATCH

Open Film/index.html for the films, stills, scene guide and X drafts.
The wide film is 88 seconds. The 4K master is Film/Vayu-4K.mp4.
Film/Vayu-Portrait-HD.mp4 is the full 1080 × 1920 phone copy.
Use the slightly smaller Film/Vayu-Portrait.mp4 for the web upload.
Select Glass to compare the same breath in two versions of the player.
Select Watch both to see the two versions in motion.
Use the left and right arrows to step through the frames.
On a tall phone screen, the lower view shows the revision.

Open Replay in VĀYU and select Three feet away to explore the performance.
Import Film/Three-feet-away.sotto.json for the original engine controls.

4   SHARE

Only For X.zip is the social transfer package. Extract it before use.
Use its 1080p film for the opening post. Add the matching SRT if required.
Choose either the single post or the eight-post thread. The launch kit also includes alt text.
Review each attachment before you publish it. No post has been sent to X.

5   EXPLORE

Open Sotto.html for the earlier workbench. Try a straight tube, a wide bore, a trumpet or a single reed.
Source.zip contains the code for the two browser instruments and the material in this release.
To render the historic glass comparison, use a Git clone that contains both versions.
Read README.md and vayu/tools/film/README.md in the source archive.

Private repository   {links}
Instrument and film  vayu-browser-film
Revision             {ref}

Keep the files inside Film and Listening together. Both pages work offline.
Use a local server if your browser restricts local files. See the source README for commands.
""",
)
text(
    "Verification/Results.txt",
    f"""VĀYU   /   Checks on the release files

Source commit  {ref}
Player commit  4731343
First glass    dc43f8b

This edition adds film tools, an offline collection and documentation to the player commit.
The source archive includes both standalone apps. The browser instrument contains no recorded playing samples.
The recording comes from control values. The video uses a separate camera and an offline shutter.
The source output receives 9.6 dB of gain and two short fades for the film.

FULL CUT

{r["count"]:,} frames at 30 fps. The shutter used {r["exposures"]:,} views of the 3D scene.
The capture provides 42,240 sets of measurements over 88 seconds.
The image check decoded every frame. It found all eight valve combinations.
The playback check imported Three-feet-away.sotto.json into the browser player.
The exported WAV matched all {comp["samples"]:,} sample pairs before the film gain and fades.
The built-in score can differ slightly across JavaScript runtimes.
In this comparison {comp["changes"]:,} channel samples differed by one 24-bit step.
{f"The difference signal measured {comp['levelDBFS']:.1f} dBFS." if comp["changes"] else "The two output signals matched exactly."}

SHA-256 of the raw source and the WAV from the imported gestures
{source}
SHA-256 of the WAV from the built-in gesture file
{generated}

OTHER CUTS

The portrait camera uses {portrait["count"]} frames. The shutter used {portrait["samples"]:,} views.
Its {portrait["audio"]:,} stereo sample pairs follow the same phrase as the wide film.
The short boundary fades differ. The samples between the fades match exactly.
The glass study compares {glass["frames"]} pairs. The player readings match in both versions.
The lung volume during that phrase ranges from {glass["low"]:.3f} to {glass["high"]:.3f} litres.

COMPRESSION

Each quality test decoded the full MP4 and checked the sound against its own WAV.
The video test compares two frames per second with the source at the same output size.
The scores measure compression before upload. They cannot establish acoustic realism or anatomical accuracy.

{chr(10).join(summary)}

LIMITS

The app fits five lobe surfaces to a seated figure. The smaller airways are synthetic.
The model shares sensor values across airways of the same generation.
The light shows the air and the travelling wave. We chose the brightness for visibility.
The display and the musical instrument respond to the same simulated player.
The realism of the result remains a listening judgement.

See {url}#study/glass for details. See {url}#credits for asset attribution.
""",
)


def files():
    return [p for p in sorted(fresh.rglob("*")) if p.is_file()]


text("Checksums.sha256", "".join(sha(p) + "  " + str(p.relative_to(fresh)) + "\n" for p in files()))
archive = film / (name + ".new.zip")
with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_STORED) as z:
    for f in files():
        z.write(f, name + "/" + str(f.relative_to(fresh)))
    z.comment = ref.encode()
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert len(z.namelist()) == len(files()) and z.comment.decode() == ref
os.rename(fresh, stage)
os.rename(archive, bundle)
print("Packaged", bundle, bundle.stat().st_size, sha(bundle))
