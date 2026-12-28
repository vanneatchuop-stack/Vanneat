"""Speaks the words of the film in Khmer: each sentence in voice/words.json becomes voice/<name>.m4a.

    python tools/guide/voice.py [<name> ...]       all of them, or only these

Only needed when the words change, because the finished clips are in voice/. It needs a Mac with an Apple chip and
`pip install mlx-audio`. The first time, it loads two free models from Hugging Face (Apache 2.0, about 5 GB). Nothing is
sent away: the voice is made on this computer. VOICE_MODEL and LISTEN_MODEL can name folders that have the models already.

VoxCPM2 speaks each sentence a few times, always with the voice of voice/sample.m4a. A second model, trained to write down
Khmer, listens to each try, and the one that it understands best is kept. That says that the words are clear. Whether they
sound natural, only a person can say.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile

VOICE = Path(__file__).parent / "voice"
SAMPLE = VOICE / "sample.m4a"
SPEAKER = "A Khmer woman, a friendly teacher who explains slowly and clearly, warm voice, studio recording"
SEED = 3  # of the sample. Every number gives this speaker another voice, and this one has the cleanest sound of those tried.
MODELS = [os.environ.get("VOICE_MODEL", "mlx-community/VoxCPM2-8bit"), os.environ.get("LISTEN_MODEL", "seanghay/Qwen3-ASR-0.6B-Khmer")]
EXAMPLE = "គ្មានអ៊ីនធឺណិត ក៏ផ្ញើបាន។ ពេលមានអ៊ីនធឺណិតវិញ របាយការណ៍នឹងត្រូវបានផ្ញើដោយស្វ័យប្រវត្តិ។"  # what the sample says: more than five seconds, all of it Khmer
RATE = 48000  # samples per second
TRIES = 10
GOOD = 0.02  # share of the letters that may be heard wrong before it tries again
LOUD = 0.1  # how loud all clips are
QUIET = 0.02  # of the loudest part: anything below this at the start or the end is silence
ROOM = int(0.04 * RATE)  # that is left of it
# English words as they are said in Khmer: the voice says them more clearly when they are written like this, and the listener
# writes them down like this too. The last one is another spelling of the word for a phone.
SAID = {"Photo Report": "ហ្វូតូ រីផត", "Report": "រីផត", "ទូរស័ព្ទ": "ទូរសព្ទ"}
LATIN = r"[A-Za-z][A-Za-z ]*[A-Za-z]"  # words that are not Khmer
OTHER = "\0"  # stands for them, because the listener may write them down in either script


def as_said(words):
    for word, said in SAID.items():
        words = re.sub(word, said, words, flags=re.IGNORECASE)
    return words


def letters(words):
    """What counts when two texts are compared: the Khmer letters, and a mark for every other word."""
    words = re.sub(LATIN, OTHER, words)
    return re.sub(rf"[^\u1780-\u17d3{OTHER}]", "", words.replace("\u200b", ""))


def wrong(words, heard):
    """The share of the letters that were heard wrong. Words that are not Khmer may be heard as up to 12 Khmer letters each,
    but if they are written down in Latin letters, they have to be the right ones."""
    words, heard = as_said(words), as_said(heard)
    a, b = letters(words), letters(heard)
    strange = [one for one in re.findall(LATIN, heard) if one.lower() not in words.lower()]
    costs = list(range(len(b) + 1))
    for letter in a:
        if letter == OTHER:
            new = [min(costs[max(0, j - 12):j + 1]) for j in range(len(b) + 1)]
        else:
            new = [costs[0] + 1]
            for j, other in enumerate(b, 1):
                new.append(min(costs[j] + 1, new[-1] + 1, costs[j - 1] + (letter != other)))
        costs = new
    return (costs[-1] + len("".join(strange))) / max(1, len(a.replace(OTHER, "")))


def tidy(samples):
    """Cuts off the silence around the words, and makes all clips equally loud."""
    parts = np.abs(samples[: len(samples) // 480 * 480]).reshape(-1, 480).max(axis=1)  # of 10 milliseconds each
    loud = np.flatnonzero(parts > parts.max() * QUIET)
    samples = samples[max(0, loud[0] * 480 - ROOM):(loud[-1] + 1) * 480 + ROOM]
    parts = np.sqrt((samples[: len(samples) // 480 * 480].reshape(-1, 480) ** 2).mean(axis=1))
    level = np.sqrt((parts[parts > parts.max() * 0.1] ** 2).mean())  # without the pauses
    samples = samples * min(LOUD / level, 0.89 / np.abs(samples).max())
    fade = np.linspace(0, 1, ROOM // 2)
    samples[: len(fade)] *= fade
    samples[-len(fade):] *= fade[::-1]
    return samples


def save(samples, target):
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        soundfile.write(wav.name, samples, RATE)
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "96000", wav.name, target], check=True)


def load(path):
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        subprocess.run(["afconvert", "-f", "WAVE", "-d", f"LEI16@{RATE}", "-c", "1", path, wav.name], check=True)
        return soundfile.read(wav.name, dtype="float32")[0]


def main(names):
    from mlx_audio.stt import load as load_listener
    from mlx_audio.tts import load as load_speaker

    speaker, listener = load_speaker(MODELS[0]), load_listener(MODELS[1])

    def speak(words, seed, **voice):
        mx.random.seed(seed)
        samples = np.array(next(speaker.generate(as_said(words), inference_timesteps=20, **voice)).audio, dtype=np.float32)
        samples = tidy(samples)
        with tempfile.NamedTemporaryFile(suffix=".m4a") as clip, tempfile.NamedTemporaryFile(suffix=".wav") as wav:
            save(samples, clip.name)
            soundfile.write(wav.name, load(clip.name), RATE)  # what is left of it in the clip
            heard = listener.generate(wav.name, language="Khmer").text.strip()
        return wrong(words, heard), samples, heard

    def best(words, **voice):
        tries = []
        for seed in range(1, TRIES + 1):
            tries.append(speak(words, seed, **voice))
            if tries[-1][0] <= GOOD:
                break
        return min(tries, key=lambda one: one[0])

    texts = json.loads((VOICE / "words.json").read_text(encoding="utf8"))
    if not SAMPLE.exists():
        _, samples, heard = speak(EXAMPLE, SEED, instruct=SPEAKER)
        save(samples, SAMPLE)
        print("sample:", heard)
    sample = load(SAMPLE)
    for name, words in texts.items():
        if names and name not in names:
            continue
        share, samples, heard = best(words, ref_audio=sample)
        save(samples, VOICE / f"{name}.m4a")
        print(f"{'PASS' if share <= 0.1 else 'FAIL'} {name}, {len(samples) / RATE:.1f} seconds, {share:.0%} heard wrong: {heard}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
