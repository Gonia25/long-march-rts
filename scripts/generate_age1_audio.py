#!/usr/bin/env python3
"""Generate original Age 1 (Hearth Age) audio for Long March RTS.

All samples are original procedural work or espeak-ng TTS processed locally.
No third-party sample packs are used.
"""

from __future__ import annotations

import math
import os
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "assets" / "age1" / "audio"
SR = 44100
RNG = np.random.default_rng(0xA6E1A0D1)


def write_wav(path: Path, samples: np.ndarray, sr: int = SR) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(samples, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1 if pcm.ndim == 1 else pcm.shape[1])
        handle.setsampwidth(2)
        handle.setframerate(sr)
        handle.writeframes(pcm.tobytes())


def fade(samples: np.ndarray, attack: float = 0.004, release: float = 0.02) -> np.ndarray:
    n = samples.shape[0]
    env = np.ones(n, dtype=np.float64)
    a = min(n, max(1, int(attack * SR)))
    r = min(n, max(1, int(release * SR)))
    env[:a] *= np.linspace(0.0, 1.0, a)
    env[-r:] *= np.linspace(1.0, 0.0, r)
    if samples.ndim == 2:
        return samples * env[:, None]
    return samples * env


def noise(n: int) -> np.ndarray:
    return RNG.uniform(-1.0, 1.0, n)


def sine(n: int, freq: float, phase: float = 0.0) -> np.ndarray:
    t = np.arange(n) / SR
    return np.sin(2.0 * math.pi * freq * t + phase)


def exp_env(n: int, decay: float) -> np.ndarray:
    t = np.arange(n) / SR
    return np.exp(-t / max(decay, 1e-4))


def lowpass(samples: np.ndarray, cutoff: float) -> np.ndarray:
    rc = 1.0 / (2.0 * math.pi * cutoff)
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    out = np.empty_like(samples)
    acc = 0.0
    for i, value in enumerate(samples):
        acc += alpha * (value - acc)
        out[i] = acc
    return out


def highpass(samples: np.ndarray, cutoff: float) -> np.ndarray:
    return samples - lowpass(samples, cutoff)


def bandpass(samples: np.ndarray, low: float, high: float) -> np.ndarray:
    return highpass(lowpass(samples, high), low)


def normalize(samples: np.ndarray, peak: float = 0.89) -> np.ndarray:
    mag = float(np.max(np.abs(samples))) if samples.size else 1.0
    if mag < 1e-9:
        return samples
    return samples * (peak / mag)


def mix(*parts: np.ndarray) -> np.ndarray:
    length = max(p.shape[0] for p in parts)
    out = np.zeros(length, dtype=np.float64)
    for part in parts:
        out[: part.shape[0]] += part
    return out


def place(base: np.ndarray, extra: np.ndarray, at: int) -> np.ndarray:
    end = at + extra.shape[0]
    if end > base.shape[0]:
        grown = np.zeros(end, dtype=np.float64)
        grown[: base.shape[0]] = base
        base = grown
    base[at:end] += extra
    return base


def encode_ogg(wav_path: Path, ogg_path: Path, bitrate: str) -> None:
    ogg_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-c:a",
            "libopus",
            "-b:a",
            bitrate,
            "-vbr",
            "on",
            "-application",
            "audio",
            str(ogg_path),
        ],
        check=True,
    )


def encode_m4a(wav_path: Path, m4a_path: Path, bitrate: str) -> None:
    m4a_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-c:a",
            "aac",
            "-b:a",
            bitrate,
            str(m4a_path),
        ],
        check=True,
    )


def render_clip(name: str, samples: np.ndarray, bitrate: str = "48k", safari: bool = False) -> None:
    samples = fade(normalize(samples), 0.003, 0.03)
    with tempfile.TemporaryDirectory() as tmp:
        wav_path = Path(tmp) / f"{name}.wav"
        write_wav(wav_path, samples)
        encode_ogg(wav_path, OUT / f"{name}.ogg", bitrate)
        encode_m4a(wav_path, OUT / f"{name}.m4a", "64k")
        _ = safari


def wood_click(freq: float = 920.0, body: float = 180.0) -> np.ndarray:
    n = int(0.09 * SR)
    click = highpass(noise(n), 1800) * exp_env(n, 0.012) * 0.55
    tone = sine(n, freq) * exp_env(n, 0.028) * 0.35
    thud = sine(n, body) * exp_env(n, 0.04) * 0.28
    return mix(click, tone, thud)


def wood_hover() -> np.ndarray:
    n = int(0.05 * SR)
    return mix(sine(n, 1240) * exp_env(n, 0.018) * 0.18, highpass(noise(n), 2400) * exp_env(n, 0.01) * 0.12)


def axe_chop(seed_shift: float) -> np.ndarray:
    n = int(0.22 * SR)
    impact = sine(n, 140 + seed_shift) * exp_env(n, 0.05) * 0.7
    crack = bandpass(noise(n), 800, 4200) * exp_env(n, 0.035) * 0.55
    wood = sine(n, 310 + seed_shift * 0.4) * exp_env(n, 0.08) * 0.25
    return mix(impact, crack, wood)


def berry_rustle() -> np.ndarray:
    n = int(0.28 * SR)
    leaves = bandpass(noise(n), 1800, 7000) * (0.35 + 0.2 * sine(n, 11.0))
    leaves *= np.linspace(0.2, 1.0, n) * exp_env(n, 0.18)
    return leaves


def stone_pick() -> np.ndarray:
    n = int(0.2 * SR)
    ping = sine(n, 1680) * exp_env(n, 0.04) * 0.28
    chip = highpass(noise(n), 2200) * exp_env(n, 0.025) * 0.5
    body = sine(n, 210) * exp_env(n, 0.06) * 0.4
    return mix(ping, chip, body)


def water_scoop() -> np.ndarray:
    n = int(0.26 * SR)
    splash = bandpass(noise(n), 400, 2800) * exp_env(n, 0.09) * 0.45
    drip = sine(n, 740) * exp_env(n, 0.05) * 0.12
    return mix(splash, drip)


def hammer_hit(pitch: float) -> np.ndarray:
    n = int(0.16 * SR)
    hit = sine(n, pitch) * exp_env(n, 0.035) * 0.62
    knock = bandpass(noise(n), 500, 2400) * exp_env(n, 0.02) * 0.4
    return mix(hit, knock)


def footsteps() -> np.ndarray:
    n = int(0.42 * SR)
    out = np.zeros(n, dtype=np.float64)
    for i, delay in enumerate((0.0, 0.11, 0.21, 0.32)):
        step_n = int(0.08 * SR)
        step = mix(
            sine(step_n, 78 + i * 6) * exp_env(step_n, 0.03) * 0.45,
            lowpass(noise(step_n), 700) * exp_env(step_n, 0.025) * 0.35,
        )
        out = place(out, step, int(delay * SR))
    return out


def club_thud(weight: float) -> np.ndarray:
    n = int(0.24 * SR)
    body = sine(n, 86 * weight) * exp_env(n, 0.07) * 0.75
    slap = lowpass(noise(n), 900) * exp_env(n, 0.04) * 0.4
    return mix(body, slap)


def whoosh(bright: float) -> np.ndarray:
    n = int(0.18 * SR)
    air = bandpass(noise(n), 600 * bright, 4200 * bright)
    env = np.concatenate(
        [np.linspace(0.05, 1.0, n // 3), np.linspace(1.0, 0.0, n - n // 3)]
    )
    return air * env * 0.55


def impact_thud() -> np.ndarray:
    n = int(0.16 * SR)
    return mix(sine(n, 160) * exp_env(n, 0.04) * 0.55, highpass(noise(n), 1500) * exp_env(n, 0.02) * 0.35)


def sling_snap() -> np.ndarray:
    n = int(0.14 * SR)
    snap = bandpass(noise(n), 1800, 5200) * exp_env(n, 0.02) * 0.6
    zip_tone = sine(n, 980) * exp_env(n, 0.03) * 0.18
    return mix(snap, zip_tone)


def death_cry() -> np.ndarray:
    n = int(0.38 * SR)
    fall = sine(n, 220) * exp_env(n, 0.16) * 0.28
    drop = np.linspace(1.0, 0.4, n)
    body = sine(n, 90) * exp_env(n, 0.12) * 0.5
    grit = lowpass(noise(n), 800) * exp_env(n, 0.1) * 0.25
    return mix(fall * drop, body, grit)


def building_complete() -> np.ndarray:
    n = int(0.7 * SR)
    out = np.zeros(n, dtype=np.float64)
    for i, freq in enumerate((392.0, 494.0, 587.0)):
        note_n = int(0.28 * SR)
        note = sine(note_n, freq) * exp_env(note_n, 0.16) * 0.32
        out = place(out, note, int(i * 0.12 * SR))
    knock = hammer_hit(210)
    out = place(out, knock * 0.6, 0)
    return out


def age_up_fanfare() -> np.ndarray:
    n = int(1.6 * SR)
    out = np.zeros(n, dtype=np.float64)
    notes = (261.63, 329.63, 392.0, 523.25, 659.25)
    for i, freq in enumerate(notes):
        note_n = int(0.42 * SR)
        t = np.arange(note_n) / SR
        vibr = 1.0 + 0.012 * np.sin(2 * math.pi * 5.5 * t)
        flute = np.sin(2 * math.pi * freq * vibr * t) * exp_env(note_n, 0.22) * 0.28
        drum_n = int(0.18 * SR)
        drum = sine(drum_n, 72) * exp_env(drum_n, 0.08) * 0.45
        out = place(out, flute, int(i * 0.18 * SR))
        out = place(out, drum, int(i * 0.18 * SR))
    return out


def under_attack_horn() -> np.ndarray:
    n = int(0.85 * SR)
    t = np.arange(n) / SR
    freq = 196.0 + 18.0 * np.sin(2 * math.pi * 3.2 * t)
    horn = np.sin(2 * math.pi * freq * t) * 0.42
    horn += 0.18 * np.sin(2 * math.pi * freq * 2.01 * t)
    env = np.minimum(1.0, t / 0.08) * np.exp(-t / 0.55)
    breath = bandpass(noise(n), 300, 1400) * 0.08 * env
    return horn * env + breath


def bird_chirp() -> np.ndarray:
    n = int(0.18 * SR)
    t = np.arange(n) / SR
    freq = 2400 + 900 * np.sin(2 * math.pi * 18 * t)
    chirp = np.sin(2 * math.pi * freq * t) * exp_env(n, 0.05) * 0.22
    return chirp


def ambience_birds(seconds: float = 12.0) -> np.ndarray:
    n = int(seconds * SR)
    bed = lowpass(noise(n), 1800) * 0.04
    out = bed.copy()
    t = 0.4
    while t < seconds - 0.3:
        chirp = bird_chirp()
        if RNG.random() > 0.35:
            chirp = chirp * RNG.uniform(0.5, 1.0)
            out = place(out, chirp, int(t * SR))
        t += float(RNG.uniform(0.45, 1.4))
    return out


def ambience_wind(seconds: float = 12.0) -> np.ndarray:
    n = int(seconds * SR)
    wind = lowpass(noise(n), 420) * 0.22
    gust = 0.55 + 0.45 * np.sin(2 * math.pi * 0.07 * np.arange(n) / SR)
    rustle = bandpass(noise(n), 900, 2800) * 0.05 * gust
    return wind * gust + rustle


def ambience_stream(seconds: float = 12.0) -> np.ndarray:
    n = int(seconds * SR)
    water = bandpass(noise(n), 280, 2400) * 0.28
    bubble = 0.7 + 0.3 * np.sin(2 * math.pi * 1.7 * np.arange(n) / SR)
    trickle = highpass(noise(n), 3000) * 0.06
    return water * bubble + trickle


def drum_hit(kind: str) -> np.ndarray:
    if kind == "kick":
        n = int(0.22 * SR)
        t = np.arange(n) / SR
        freq = 92 * np.exp(-t * 9)
        phase = np.cumsum(2 * math.pi * freq / SR)
        return np.sin(phase) * exp_env(n, 0.09) * 0.9
    if kind == "tom":
        n = int(0.18 * SR)
        return mix(sine(n, 148) * exp_env(n, 0.07) * 0.55, lowpass(noise(n), 600) * exp_env(n, 0.04) * 0.2)
    n = int(0.08 * SR)
    return highpass(noise(n), 4000) * exp_env(n, 0.02) * 0.28


def flute_note(freq: float, dur: float) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    vibr = 1.0 + 0.01 * np.sin(2 * math.pi * 5.2 * t)
    tone = np.sin(2 * math.pi * freq * vibr * t)
    breath = bandpass(noise(n), 1200, 4000) * 0.04
    env = np.minimum(1.0, t / 0.04) * np.minimum(1.0, (dur - t) / 0.08)
    return (tone * 0.28 + breath) * env


def chant_note(freq: float, dur: float) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    # crude formant-ish vowel from stacked sines
    voice = (
        0.45 * np.sin(2 * math.pi * freq * t)
        + 0.22 * np.sin(2 * math.pi * freq * 2 * t)
        + 0.12 * np.sin(2 * math.pi * freq * 3 * t)
    )
    env = np.minimum(1.0, t / 0.06) * np.minimum(1.0, (dur - t) / 0.1)
    return voice * env * 0.22


def compose_track(kind: str, seconds: float = 36.0) -> np.ndarray:
    n = int(seconds * SR)
    out = np.zeros(n, dtype=np.float64)
    bpm = 84 if kind != "chant" else 76
    beat = 60.0 / bpm
    step = 0.0
    scale = [196.00, 220.00, 246.94, 261.63, 293.66, 329.63, 349.23]
    i = 0
    while step < seconds - 0.2:
        pos = int(step * SR)
        beat_i = i % 8
        if kind in ("drums", "chant"):
            if beat_i in (0, 4):
                out = place(out, drum_hit("kick"), pos)
            if beat_i in (2, 6):
                out = place(out, drum_hit("tom"), pos)
            if beat_i % 2 == 1:
                out = place(out, drum_hit("hat"), pos)
        if kind == "flute" and beat_i in (0, 3, 5):
            note = flute_note(scale[(i * 3) % len(scale)] * 2, beat * 1.4)
            out = place(out, note, pos)
        if kind == "chant" and beat_i in (0, 4):
            note = chant_note(scale[i % 5], beat * 2.2)
            out = place(out, note, pos)
        if kind == "drums" and beat_i == 0 and i % 16 == 0:
            out = place(out, flute_note(scale[2] * 2, beat * 2), pos)
        step += beat * 0.5
        i += 1
    # loop-friendly fades
    fade_n = int(0.4 * SR)
    out[:fade_n] *= np.linspace(0.0, 1.0, fade_n)
    out[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)
    return out


VOICE_LINES = {
    "civilian": {
        "select": ["Ready.", "Yes?", "I am here.", "What work?"],
        "command": ["On my way.", "Gathering.", "Building now.", "As you say."],
        "pitch": 48,
        "speed": 138,
        "voice": "en-us",
    },
    "clubman": {
        "select": ["Club ready.", "I stand.", "Speak.", "Warrior here."],
        "command": ["To battle.", "Moving.", "For the hearth.", "Strike."],
        "pitch": 28,
        "speed": 128,
        "voice": "en-us+m3",
    },
    "slinger": {
        "select": ["Sling ready.", "I see them.", "Waiting.", "Stones ready."],
        "command": ["Throwing.", "Advancing.", "On the mark.", "Loose."],
        "pitch": 42,
        "speed": 142,
        "voice": "en-us+f3",
    },
    "hunter": {
        "select": ["Tracking.", "Quiet now.", "Bow ready.", "I hunt."],
        "command": ["After it.", "Moving soft.", "The trail.", "Shot ready."],
        "pitch": 36,
        "speed": 132,
        "voice": "en-us+m2",
    },
    "scout": {
        "select": ["Watching.", "Path clear?", "Scout here.", "Eyes open."],
        "command": ["Scouting.", "I go ahead.", "Checking ridge.", "Moving fast."],
        "pitch": 52,
        "speed": 150,
        "voice": "en-us+f2",
    },
    "shaman": {
        "select": ["Spirits hear.", "I listen.", "Hearth keep.", "Speak, child."],
        "command": ["So it is.", "The fire guides.", "I walk.", "Omens move."],
        "pitch": 22,
        "speed": 118,
        "voice": "en-us+m4",
    },
    "ram": {
        "select": ["Ram ready.", "Crew set.", "We wait.", "Timber hide."],
        "command": ["Push.", "Rolling.", "Break it.", "Forward."],
        "pitch": 18,
        "speed": 120,
        "voice": "en-us+m5",
    },
    "hero": {
        "select": ["Korr stands.", "Name it.", "Flint and fire.", "I lead."],
        "command": ["With me.", "Break them.", "Advance.", "For the march."],
        "pitch": 16,
        "speed": 124,
        "voice": "en-us+m7",
    },
}


def process_voice(src_wav: Path, dst_wav: Path, pitch: int) -> None:
    # Lower, grit, short room: tribal bark without extra licensed samples.
    cents = -180 if pitch < 40 else -80
    subprocess.run(
        [
            "sox",
            str(src_wav),
            str(dst_wav),
            "pitch",
            str(cents),
            "overdrive",
            "8",
            "highpass",
            "180",
            "lowpass",
            "4200",
            "reverb",
            "18",
            "norm",
            "-1.5",
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def render_voices() -> None:
    if shutil.which("espeak-ng") is None:
        raise RuntimeError("espeak-ng is required to generate unit voices")
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        for unit_class, spec in VOICE_LINES.items():
            for kind in ("select", "command"):
                for index, line in enumerate(spec[kind], start=1):
                    raw = tmp_path / f"{unit_class}_{kind}_{index}_raw.wav"
                    cooked = tmp_path / f"{unit_class}_{kind}_{index}.wav"
                    subprocess.run(
                        [
                            "espeak-ng",
                            "-v",
                            str(spec["voice"]),
                            "-p",
                            str(spec["pitch"]),
                            "-s",
                            str(spec["speed"]),
                            "-a",
                            "140",
                            "-w",
                            str(raw),
                            line,
                        ],
                        check=True,
                    )
                    process_voice(raw, cooked, int(spec["pitch"]))
                    encode_ogg(cooked, OUT / "voice" / f"{unit_class}_{kind}_{index}.ogg", "40k")
                    encode_m4a(cooked, OUT / "voice" / f"{unit_class}_{kind}_{index}.m4a", "64k")


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    sfx = {
        "ui_click": wood_click(),
        "ui_hover": wood_hover(),
        "ui_confirm": wood_click(760, 150),
        "ui_cancel": wood_click(540, 120),
        "axe_chop_1": axe_chop(0),
        "axe_chop_2": axe_chop(18),
        "axe_chop_3": axe_chop(-12),
        "berry_rustle_1": berry_rustle(),
        "berry_rustle_2": berry_rustle() * 0.9,
        "stone_pick_1": stone_pick(),
        "stone_pick_2": stone_pick() * 0.92,
        "water_scoop": water_scoop(),
        "hammer_1": hammer_hit(190),
        "hammer_2": hammer_hit(220),
        "hammer_3": hammer_hit(170),
        "footsteps_group": footsteps(),
        "club_thud_1": club_thud(1.0),
        "club_thud_2": club_thud(0.86),
        "spear_whoosh": whoosh(1.1),
        "spear_impact": impact_thud(),
        "sling_whoosh": whoosh(1.35),
        "sling_snap": sling_snap(),
        "death_1": death_cry(),
        "death_2": death_cry() * 0.9,
        "building_complete": building_complete(),
        "age_up_fanfare": age_up_fanfare(),
        "under_attack_horn": under_attack_horn(),
    }
    for name, samples in sfx.items():
        render_clip(f"sfx/{name}", samples, "56k")

    render_clip("ambience/birds", ambience_birds(), "48k", safari=True)
    render_clip("ambience/wind", ambience_wind(), "48k", safari=True)
    render_clip("ambience/stream", ambience_stream(), "48k", safari=True)
    render_clip("music/hearth_drums", compose_track("drums"), "56k", safari=True)
    render_clip("music/hearth_flute", compose_track("flute"), "56k", safari=True)
    render_clip("music/hearth_chant", compose_track("chant"), "56k", safari=True)
    render_voices()

    total = 0
    files = sorted(p for p in OUT.rglob("*") if p.is_file())
    for path in files:
        total += path.stat().st_size
        print(f"{path.relative_to(OUT)}  {path.stat().st_size}")
    print(f"TOTAL_BYTES {total}  FILES {len(files)}")
    if total > 10 * 1024 * 1024:
        raise SystemExit("Audio pack exceeds 10 MB")


if __name__ == "__main__":
    main()
