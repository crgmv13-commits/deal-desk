#!/usr/bin/env python3
"""Records lesson narration with a free, open-source voice (Kokoro-82M, Apache 2.0).

Usage:  python3 tools/narrate.py [--force] [content/ib/lesson.json ...]
        With no files, it records every lesson whose audio is missing or out of date.
Needs:  pip install -r tools/requirements-tts.txt, and ffmpeg.
The model (about 350 MB) is downloaded once from the official kokoro-onnx GitHub release.
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

# The owner picked "voice C": af_heart raised about two semitones, then asked for it
# a little slower (2026-12-24). Praat's PSOLA raises the pitch and stretches the timing
# cleanly (Kokoro's own speed setting barely changes short sounds).
VOICE, PITCH, STRETCH = "af_heart", 1.1225, 1.10
VOICE_TAG = f"{VOICE}x{PITCH}t{STRETCH}-psola"

ROOT = Path(__file__).resolve().parent.parent
MODELS = Path(os.environ.get("DEALDESK_TTS_MODELS", Path.home() / ".cache" / "dealdesk-tts"))
RELEASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"


def models():
    MODELS.mkdir(parents=True, exist_ok=True)
    for name in ("kokoro-v1.0.onnx", "voices-v1.0.bin"):
        if not (MODELS / name).exists():
            subprocess.run(["curl", "-fsSL", "-o", str(MODELS / (name + ".part")), RELEASE + name], check=True)
            (MODELS / (name + ".part")).rename(MODELS / name)
    from kokoro_onnx import Kokoro
    return Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))


def shape_voice(x, sr):
    import parselmouth
    from parselmouth.praat import call
    sound = parselmouth.Sound(x.astype("float64"), sampling_frequency=sr)
    manipulation = call(sound, "To Manipulation", 0.01, 100, 600)
    pitch = call(manipulation, "Extract pitch tier")
    call(pitch, "Multiply frequencies", sound.xmin, sound.xmax, PITCH)
    call([pitch, manipulation], "Replace pitch tier")
    pace = call("Create DurationTier", "slow", sound.xmin, sound.xmax)
    call(pace, "Add point", sound.xmin, STRETCH)
    call([pace, manipulation], "Replace duration tier")
    return np.asarray(call(manipulation, "Get resynthesis (overlap-add)").values[0], dtype="float32")


def trim(x, sr):
    loud = np.nonzero(np.abs(x) > 0.004)[0]
    if not len(loud):
        return x
    pad = int(sr * 0.05)
    return x[max(0, loud[0] - pad): loud[-1] + pad]


def script_key(sentences):
    return hashlib.sha1("\n".join(s["text"] + "|" + s["spoken"] for s in sentences).encode()).hexdigest()[:12]


def up_to_date(timing_path, sentences):
    if not timing_path.exists() or not timing_path.with_suffix(".mp3").exists():
        return False
    old = json.loads(timing_path.read_text())
    return old.get("voice") == VOICE_TAG and old.get("script") == script_key(sentences)


def record(kokoro, lesson):
    pieces, timing, t, sr = [], [], 0.0, 24000
    for s in lesson["sentences"]:
        x, sr = kokoro.create(s["spoken"], voice=VOICE, speed=1.0, lang="en-us")
        x = shape_voice(trim(np.asarray(x, dtype="float32"), sr), sr)
        timing.append([s["text"], round(t, 3), round(t + len(x) / sr, 3)])
        gap = np.zeros(int(sr * s["gap"]), dtype="float32")
        pieces += [x, gap]
        t += (len(x) + len(gap)) / sr
    out_dir = ROOT / "content" / lesson["tab"] / "audio"
    out_dir.mkdir(exist_ok=True)
    mp3 = out_dir / f"{lesson['id']}.mp3"
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        sf.write(wav.name, np.concatenate(pieces), sr)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav.name,
                        "-af", "loudnorm=I=-16:TP=-1.5",
                        "-ar", "24000", "-ac", "1", "-b:a", "48k", str(mp3)], check=True)
    duration = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                              "-of", "csv=p=0", str(mp3)]).decode())
    (out_dir / f"{lesson['id']}.json").write_text(json.dumps(
        {"voice": VOICE_TAG, "script": script_key(lesson["sentences"]), "src": f"{lesson['id']}.mp3", "duration": round(duration, 2), "sentences": timing},
        ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"recorded {lesson['tab']}/{lesson['id']}: {int(duration // 60)}:{int(duration % 60):02d}, "
          f"{mp3.stat().st_size / 1e6:.1f} MB (speech ends {t:.1f}s)")


def mark_index(lesson):
    path = ROOT / "content" / lesson["tab"] / "index.json"
    text = path.read_text()
    index = json.loads(text)
    for entry in index["lessons"]:
        if entry["id"] == lesson["id"]:
            entry["audio"] = f"audio/{lesson['id']}.json"
    lines = ",\n".join("    " + json.dumps(e, ensure_ascii=False) for e in index["lessons"])
    path.write_text('{\n  "lessons": [\n' + lines + ("\n" if lines else "") + "  ]\n}\n")


def main():
    args = [a for a in sys.argv[1:] if a != "--force"]
    force = "--force" in sys.argv
    lessons = json.loads(subprocess.check_output(["node", str(ROOT / "tools" / "sentences.mjs"), *args], cwd=ROOT))
    todo = [l for l in lessons
            if force or not up_to_date(ROOT / "content" / l["tab"] / "audio" / f"{l['id']}.json", l["sentences"])]
    if todo:
        kokoro = models()
        for lesson in todo:
            record(kokoro, lesson)
    for lesson in lessons:
        mark_index(lesson)
    print(f"{len(todo)} recorded, {len(lessons) - len(todo)} already up to date.")


if __name__ == "__main__":
    main()
