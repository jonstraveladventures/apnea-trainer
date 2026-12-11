#!/usr/bin/env python3
"""Record every sentence the app speaks, with Kokoro, into public/voice/.

The sentences come from the app's own code (src/audio/allVoiceSentences.ts),
compiled with the project's TypeScript, so the recordings always match what
the app asks for. Each sentence is spoken by Kokoro-82M (Apache 2.0) through
`tts` (~/bin/tts, which runs it locally on MLX), levelled to the same loudness
and saved as a small mono MP3. The countdown is built from five single words
placed exactly one second apart, so "five" plays as the timer shows 5 and
"one" as it shows 1.

    python3 scripts/make_voice.py               # record what is new or changed
    python3 scripts/make_voice.py --force       # record everything again
    python3 scripts/make_voice.py --voice bf_emma --speed 0.9 --pitch -0.7
    python3 scripts/make_voice.py --check       # also transcribe every file and compare

Writes public/voice/*.mp3, public/voice/index.json (read by the service
worker) and src/audio/voiceManifest.json (bundled into the app), which also
gives each recording's length in seconds. It also sets the offline cache's
version in public/service-worker.js from the recordings, so a change of sound
reaches browsers that saved the old files.
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOICE_DIR = ROOT / "public" / "voice"
APP_MANIFEST = ROOT / "src" / "audio" / "voiceManifest.json"
COMPILED = ROOT / "node_modules" / ".cache" / "apnea-voice"
TTS = os.path.expanduser("~/bin/tts")
TRANSCRIBE = os.path.expanduser("~/bin/transcribe")

COUNTDOWN_WORDS = ["Five.", "Four.", "Three.", "Two.", "One."]
COUNTDOWN_FILE = "countdown.mp3"
LOUDNESS = {"I": -16.0, "TP": -1.5, "LRA": 11.0}


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, text=True, capture_output=True, **kw)


def list_sentences():
    """Compile the app's sentence list; return it and the narration lines among it."""
    shutil.rmtree(COMPILED, ignore_errors=True)
    run([
        "node", str(ROOT / "node_modules" / "typescript" / "bin" / "tsc"),
        "--outDir", str(COMPILED), "--rootDir", str(ROOT / "src"),
        "--module", "commonjs", "--target", "es2019", "--esModuleInterop",
        "--skipLibCheck", "--strict", str(ROOT / "src" / "audio" / "allVoiceSentences.ts"),
    ], cwd=ROOT)
    out = run([
        "node", "-e",
        "const a = require(process.argv[1]), g = require(process.argv[2]);"
        "console.log(JSON.stringify([a.allVoiceSentences(), g.allGuidedLines()]))",
        str(COMPILED / "audio" / "allVoiceSentences.js"),
        str(COMPILED / "audio" / "guidedScripts.js"),
    ], cwd=ROOT).stdout
    sentences, narration = json.loads(out)
    return sentences, set(narration)


def file_id(sentence):
    slug = re.sub(r"[^a-z0-9]+", "-", sentence.lower()).strip("-")[:48]
    digest = hashlib.sha1(sentence.encode("utf-8")).hexdigest()[:6]
    return f"{slug}-{digest}"


PITCH = 0.0  # semitones, set from --pitch in main()


def pitch_filter():
    """Shift the pitch by PITCH semitones and keep the length: resample, then retime."""
    if not PITCH:
        return ""
    f = 2 ** (PITCH / 12)
    return f"asetrate={24000 * f:.1f},aresample=24000,atempo={1 / f:.5f},"


def level_to_mp3(src, dest, shift=True):
    """Pitch shift (unless done already), two-pass loudness levelling, then a small mono MP3."""
    target = "I={I}:TP={TP}:LRA={LRA}".format(**LOUDNESS)
    pf = pitch_filter() if shift else ""
    measured = run([
        "ffmpeg", "-hide_banner", "-nostats", "-i", str(src),
        "-af", f"{pf}loudnorm={target}:print_format=json", "-f", "null", "-",
    ]).stderr
    stats = json.loads(measured[measured.rindex("{"):measured.rindex("}") + 1])
    second = (
        f"{pf}loudnorm={target}:measured_I={stats['input_i']}:measured_TP={stats['input_tp']}"
        f":measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}"
        f":offset={stats['target_offset']}:linear=true"
    )
    run([
        "ffmpeg", "-hide_banner", "-y", "-i", str(src), "-af", second,
        "-ar", "24000", "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "48k", str(dest),
    ])


def duration(path):
    return float(run([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=nw=1:nk=1", str(path),
    ]).stdout.strip())


def render(entries, voice, speed, work):
    """Render [{id, text}] to WAVs in `work` with Kokoro."""
    batch = work / "batch.json"
    batch.write_text(json.dumps(entries, ensure_ascii=False))
    run([TTS, "--batch", str(batch), "--out-dir", str(work), "--format", "wav",
         "--voice", voice, "--speed", str(speed)])


def trim_trailing_hiss(src, dest, keep=0.04):
    """Cut a word `keep` s after its voice ends, with a short fade.

    Kokoro ends "Five." with a hiss after the vowel that reads as "Fives"
    (Whisper hears "Fives"; trimmed at the voice's end it hears "5").
    The voice's end is the last 20 ms frame that is loud (over a fifth of
    the peak) and mostly below 4 kHz.
    """
    import wave
    import numpy as np
    with wave.open(str(src)) as w:
        if w.getsampwidth() != 2:
            sys.exit(f"{src} is not 16-bit audio.")
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float)
    win = int(0.02 * sr)
    freqs = np.fft.rfftfreq(win, 1 / sr)
    frames = []
    for i in range(0, len(x) - win, win):
        f = x[i:i + win]
        spec = np.abs(np.fft.rfft(f * np.hanning(win)))
        frames.append((i, np.sqrt((f ** 2).mean()), spec[freqs > 4000].sum() / max(spec.sum(), 1e-9)))
    peak = max(e for _, e, _ in frames)
    voiced = [i for i, e, hi in frames if e > 0.2 * peak and hi < 0.2]
    if not voiced:
        sys.exit(f"No voiced sound found in {src}.")
    end = (voiced[-1] + win) / sr + keep
    run(["ffmpeg", "-hide_banner", "-y", "-i", str(src), "-af",
         f"atrim=0:{end:.3f},afade=t=out:st={end - keep:.3f}:d={keep}", str(dest)])


def build_countdown(voice, work):
    """Five words, each starting on a whole second, in a file exactly 5 s long."""
    words = [{"id": f"count-{i}", "text": w} for i, w in enumerate(COUNTDOWN_WORDS)]
    render(words, voice, 1.0, work)
    inputs, filters = [], []
    for i, w in enumerate(words):
        wav = work / f"{w['id']}.wav"
        trimmed = work / f"{w['id']}-trimmed.wav"
        trim_trailing_hiss(wav, trimmed)
        wav = trimmed
        if PITCH:
            shifted = work / f"{w['id']}-shifted.wav"
            run(["ffmpeg", "-hide_banner", "-y", "-i", str(wav), "-af", pitch_filter().rstrip(","), str(shifted)])
            wav = shifted
        length = duration(wav)
        if length > 0.95:
            sys.exit(f"Countdown word {w['text']!r} is {length:.2f} s, too long for its one-second slot.")
        inputs += ["-i", str(wav)]
        filters.append(f"[{i}:a]adelay={i * 1000}|{i * 1000}[w{i}]")
    mix = "".join(f"[w{i}]" for i in range(len(words)))
    filters.append(f"{mix}amix=inputs={len(words)}:normalize=0,apad,atrim=0:5[out]")
    assembled = work / "countdown.wav"
    run(["ffmpeg", "-hide_banner", "-y", *inputs, "-filter_complex", ";".join(filters),
         "-map", "[out]", str(assembled)])
    level_to_mp3(assembled, VOICE_DIR / COUNTDOWN_FILE, shift=False)


SPOKEN_FORMS = {"co2": "c o two", "o2": "o two"}


def words_of(text):
    text = text.lower().replace("-", " ").replace("%", " percent")
    text = re.sub(r"\bc0(\d)", r"co\1", text)  # Whisper writes CO2 with a zero at times
    for k, v in SPOKEN_FORMS.items():
        text = re.sub(rf"\b{k}\b", v, text)
    text = re.sub(r"\d+", lambda m: number_words(int(m.group())), text)
    return re.findall(r"[a-z]+", text)


def number_words(n):
    ones = ("zero one two three four five six seven eight nine ten eleven twelve thirteen "
            "fourteen fifteen sixteen seventeen eighteen nineteen").split()
    tens = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()
    if n < 20:
        return ones[n]
    if n < 100:
        return tens[n // 10] + ("" if n % 10 == 0 else " " + ones[n % 10])
    return str(n)


def check(manifest, work):
    """Transcribe every recording and compare its words with the sentence."""
    problems = []
    items = list(manifest["sentences"].items()) + [(" ".join(COUNTDOWN_WORDS), manifest["countdown"])]
    for sentence, name in items:
        copy = work / name
        shutil.copy(VOICE_DIR / name, copy)
        run([TRANSCRIBE, "-l", "en", str(copy)])
        heard = (work / (copy.stem + ".txt")).read_text()
        if words_of(heard) != words_of(sentence):
            problems.append((sentence, heard.strip()))
    for sentence, heard in problems:
        print(f"  MISMATCH  wanted: {sentence}\n            heard:  {heard}")
    print(f"Checked {len(items)} recordings: {len(items) - len(problems)} match, {len(problems)} differ.")
    return problems


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--voice", default="af_heart", help="Kokoro voice (tts --list-voices)")
    ap.add_argument("--speed", type=float, default=0.9, help="speaking speed for the cues")
    ap.add_argument("--narration-speed", type=float, default=0.85,
                    help="speaking speed for the guided narration, a little slower than the cues")
    ap.add_argument("--pitch", type=float, default=-0.7,
                    help="pitch shift in semitones, applied to every recording (negative is lower)")
    ap.add_argument("--force", action="store_true", help="record every sentence again")
    ap.add_argument("--check", action="store_true", help="transcribe every file and compare")
    args = ap.parse_args()
    global PITCH
    PITCH = args.pitch

    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    index_path = VOICE_DIR / "index.json"
    old = json.loads(index_path.read_text()) if index_path.exists() else {}
    same_voice = (old.get("voice") == args.voice and old.get("speed") == args.speed
                  and old.get("pitch", 0.0) == args.pitch and not args.force)

    same_narration = same_voice and old.get("narrationSpeed") == args.narration_speed

    sentences, narration = list_sentences()
    manifest = {"voice": args.voice, "speed": args.speed, "narrationSpeed": args.narration_speed, "pitch": args.pitch,
                "countdown": COUNTDOWN_FILE, "sentences": {}}
    todo, todo_narration = [], []
    for s in sentences:
        name = f"{file_id(s)}.mp3"
        manifest["sentences"][s] = name
        is_narration = s in narration
        if not ((same_narration if is_narration else same_voice) and (VOICE_DIR / name).exists()):
            (todo_narration if is_narration else todo).append({"id": file_id(s), "text": s})

    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for batch, speed in ((todo, args.speed), (todo_narration, args.narration_speed)):
            if not batch:
                continue
            print(f"Recording {len(batch)} of {len(sentences)} sentences with {args.voice} at speed {speed}...")
            render(batch, args.voice, speed, work)
            for e in batch:
                level_to_mp3(work / f"{e['id']}.wav", VOICE_DIR / f"{e['id']}.mp3")
        if not same_voice or not (VOICE_DIR / COUNTDOWN_FILE).exists():
            print("Building the countdown...")
            build_countdown(args.voice, work)

    keep = set(manifest["sentences"].values()) | {COUNTDOWN_FILE, "index.json"}
    for f in VOICE_DIR.iterdir():
        if f.name not in keep:
            f.unlink()

    # Each recording's length, so the app can space narration lines apart.
    manifest["lengths"] = {s: round(duration(VOICE_DIR / n), 2) for s, n in manifest["sentences"].items()}

    text = json.dumps(manifest, ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    index_path.write_text(text)
    APP_MANIFEST.write_text(text)

    # Name the offline cache after the recordings, so browsers holding older
    # copies of these files (same names, new sound) fetch them again.
    digest = hashlib.sha1()
    for name in sorted({*manifest["sentences"].values(), COUNTDOWN_FILE}):
        digest.update(name.encode() + (VOICE_DIR / name).read_bytes())
    sw = ROOT / "public" / "service-worker.js"
    sw.write_text(re.sub(r"const VOICE_VERSION = '[^']*';",
                         f"const VOICE_VERSION = '{digest.hexdigest()[:10]}';", sw.read_text(), count=1))

    total = sum(f.stat().st_size for f in VOICE_DIR.iterdir())
    print(f"{len(sentences)} sentences and the countdown in {VOICE_DIR.relative_to(ROOT)} "
          f"({total / 1024:.0f} KB). Countdown: {duration(VOICE_DIR / COUNTDOWN_FILE):.2f} s.")

    if args.check:
        with tempfile.TemporaryDirectory() as tmp:
            if check(manifest, Path(tmp)):
                sys.exit(1)


if __name__ == "__main__":
    main()
