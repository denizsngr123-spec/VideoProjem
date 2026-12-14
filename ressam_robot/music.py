"""Kurguya ozel, telifsiz muzik + ses efektleri (120 BPM, Do majör).

Bolumler (saniye):
  0-4   giris (pad + arp, baslik vuruslari 0.5 / 1.0)
  4-10  insa (davul girer), 8-10 yukselis + geri sayim, 9.875 sessizlik
  10-20 DROP (tam ritim + zil melodisi)
  20-26 duygusal bolum (yumusak), 25-26 yukselis
  26-28 final ritim, 28 kapanis akoru
"""
import sys
import numpy as np
from scipy import signal
from scipy.io import wavfile

from config import BEAT, TOTAL, TRANSITIONS

SR = 48000
N = int(SR * TOTAL)
rng = np.random.default_rng(7)
BAR = 4 * BEAT


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


def tt(dur):
    return np.arange(int(dur * SR)) / SR


def sos_filter(x, kind, f, order=2):
    if isinstance(f, (list, tuple)):
        wn = [v / (SR / 2) for v in f]
    else:
        wn = f / (SR / 2)
    sos = signal.butter(order, wn, btype=kind, output="sos")
    return signal.sosfilt(sos, x)


class Track:
    def __init__(self):
        self.L = np.zeros(N + SR * 3)
        self.R = np.zeros(N + SR * 3)

    def add(self, x, t0, gain=1.0, pan=0.0):
        i = int(round(t0 * SR))
        if i < 0:
            x = x[-i:]
            i = 0
        n = min(len(x), len(self.L) - i)
        if n <= 0:
            return
        gl = gain * np.cos((pan + 1) * np.pi / 4) * np.sqrt(2)
        gr = gain * np.sin((pan + 1) * np.pi / 4) * np.sqrt(2)
        self.L[i:i + n] += x[:n] * gl
        self.R[i:i + n] += x[:n] * gr

    def stereo(self):
        return np.stack([self.L[:N], self.R[:N]], 1)


# ------------------------------------------------------------------ sounds
def kick(punch=1.0):
    t = tt(0.5)
    f = 46 + 120 * np.exp(-t * 32)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t * 6.5)
    click = sos_filter(rng.standard_normal(len(t)), "highpass", 2500) * np.exp(-t * 400) * 0.35
    x = np.tanh((x + click * punch) * 1.6) / np.tanh(1.6)
    return x


def clap():
    t = tt(0.4)
    n = sos_filter(rng.standard_normal(len(t)), "bandpass", [900, 3200])
    env = np.zeros_like(t)
    for k, d in enumerate([0.0, 0.011, 0.022]):
        m = t >= d
        env[m] += np.exp(-(t[m] - d) * 90) * (0.8 if k < 2 else 1.0)
    m = t >= 0.022
    env[m] += 0.45 * np.exp(-(t[m] - 0.022) * 14)
    return n * env / 2.2


def snare():
    t = tt(0.25)
    n = sos_filter(rng.standard_normal(len(t)), "bandpass", [1200, 7000]) * np.exp(-t * 22)
    tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30)
    return (n * 0.7 + tone * 0.5) / 1.4


def hat(open_=False):
    d = 0.32 if open_ else 0.07
    t = tt(d)
    n = sos_filter(rng.standard_normal(len(t)), "highpass", 7500, 4)
    return n * np.exp(-t * (11 if open_ else 65)) * 0.5


def crash():
    t = tt(2.5)
    n = sos_filter(rng.standard_normal(len(t)), "highpass", 4500, 2)
    return n * np.exp(-t * 1.6) * 0.5


def impact():
    t = tt(2.2)
    f = 32 + 70 * np.exp(-t * 9)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.0)
    body = sos_filter(rng.standard_normal(len(t)), "lowpass", 900) * np.exp(-t * 7) * 0.6
    return np.tanh((boom + body) * 1.4)


def riser(dur, f0=300, f1=7000):
    t = tt(dur)
    n = rng.standard_normal(len(t))
    out = np.zeros_like(t)
    seg = 2048
    for i in range(0, len(t), seg):
        p = i / len(t)
        fc = f0 * (f1 / f0) ** p
        y = sos_filter(n[max(0, i - 4096):i + seg], "bandpass", [fc * 0.7, min(fc * 1.4, 20000)])
        out[i:i + seg] = y[-len(out[i:i + seg]):]
    sweep = np.sin(2 * np.pi * np.cumsum(220 * (6 ** (t / dur))) / SR) * 0.25
    env = (t / dur) ** 2.2
    return (out * 1.4 + sweep) * env


def whoosh(dur=0.5, up=True):
    t = tt(dur)
    n = rng.standard_normal(len(t))
    out = np.zeros_like(t)
    seg = 1024
    for i in range(0, len(t), seg):
        p = i / len(t)
        p = p if up else 1 - p
        fc = 400 * (12 ** p)
        y = sos_filter(n[max(0, i - 2048):i + seg], "bandpass", [fc * 0.6, fc * 1.6])
        out[i:i + seg] = y[-len(out[i:i + seg]):]
    env = np.sin(np.pi * t / dur) ** 2
    return out * env


def blip(m):
    t = tt(0.25)
    f = midi(m)
    x = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    return x * np.exp(-t * 18) * 0.6


def saw(f, t, detune_cents=(0,)):
    out = np.zeros_like(t)
    for c in detune_cents:
        ff = f * 2 ** (c / 1200)
        ph = rng.random()
        out += 2 * ((ff * t + ph) % 1.0) - 1
    return out / len(detune_cents)


def pad_note(m, dur, cutoff=1800):
    t = tt(dur + 0.6)
    x = saw(midi(m), t, (-14, -6, 0, 7, 15))
    x = sos_filter(x, "lowpass", cutoff, 2)
    a = np.clip(t / 0.25, 0, 1)
    r = np.clip((dur + 0.6 - t) / 0.6, 0, 1)
    return x * a * r


def pluck(m, dur=0.22, bright=3500):
    t = tt(dur + 0.2)
    x = saw(midi(m), t, (-5, 5)) * 0.7 + np.sign(np.sin(2 * np.pi * midi(m) * t)) * 0.3
    x = sos_filter(x, "lowpass", bright, 2)
    return x * np.exp(-t * 16)


def bell(m, dur=0.6):
    t = tt(dur + 0.8)
    f = midi(m)
    idx = 2.2 * np.exp(-t * 7)
    x = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * 3.5 * t))
    x += 0.35 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 5)
    return x * np.exp(-t * 3.2) * np.clip(t / 0.004, 0, 1)


def bass_note(m, dur):
    t = tt(dur)
    f = midi(m)
    x = np.sin(2 * np.pi * f * t) * 0.8 + sos_filter(saw(f, t, (-4, 4)), "lowpass", 520, 2) * 0.55
    env = np.clip(t / 0.005, 0, 1) * np.clip((dur - t) / 0.03, 0, 1)
    return x * env


def reverb(x, secs=1.8, wet=0.25, seed=1):
    r = np.random.default_rng(seed)
    t = tt(secs)
    ir = r.standard_normal(len(t)) * np.exp(-t * 3.2 / secs * 2)
    ir = sos_filter(ir, "lowpass", 6000)
    ir /= np.sqrt(np.sum(ir ** 2))
    y = signal.fftconvolve(x, ir)[:len(x)]
    return x * (1 - wet) + y * wet * 1.8


def delay(x, d, fb=0.35, mix=0.3):
    k = int(d * SR)
    y = x.copy()
    for i in range(1, 5):
        y[k * i:] += x[:-k * i] * (fb ** i) * mix / 0.35
    return y


# ------------------------------------------------------------------ song
CH = {  # chord tones (MIDI, around C4)
    "C": [60, 64, 67], "G": [55, 59, 62], "Am": [57, 60, 64], "F": [53, 57, 60],
}
ROOT = {"C": 36, "G": 31, "Am": 33, "F": 29}
BARS = ["C", "G", "Am", "F", "G", "C", "G", "Am", "F", "G", "Am", "F", "G", "C", "C"]

drums, bass, pads, arps, lead, fx = (Track() for _ in range(6))


def section(t):
    if t < 4: return "intro"
    if t < 8: return "build"
    if t < 10: return "rise"
    if t < 20: return "drop"
    if t < 26: return "joy"
    if t < 28: return "final"
    return "end"


K, CL, SN, HC, HO = kick(), clap(), snare(), hat(), hat(True)

# drums
for b in range(int(TOTAL / BEAT)):
    t = b * BEAT
    sec = section(t)
    beat_in_bar = b % 4
    if sec in ("build", "drop", "final") or (sec == "rise" and t < 9.5):
        drums.add(K, t, 0.9 if sec != "build" else 0.7)
    if sec == "joy" and t >= 22 and t < 25 and beat_in_bar in (0, 2):
        drums.add(K, t, 0.55)
    if sec in ("drop", "final") or (sec == "build" and t >= 6):
        if beat_in_bar in (1, 3):
            drums.add(CL, t, 0.75 if sec != "build" else 0.5)
    if sec in ("drop", "final"):
        drums.add(HO, t + BEAT / 2, 0.35, 0.2)
    if sec in ("build", "drop", "final", "rise") or (sec == "joy" and t >= 22 and t < 25):
        for k in range(4):
            if k != 2:
                drums.add(HC, t + k * BEAT / 4, (0.22 if k == 0 else 0.14) * (0.7 if sec == "joy" else 1), -0.25)

# snare roll 8-9.875 (accelerating) + fill 19.5-20 + 25-26
def roll(t0, t1, start_div, end_div, g0, g1):
    t = t0
    while t < t1 - 1e-6:
        p = (t - t0) / (t1 - t0)
        div = start_div if p < 0.5 else (end_div if p > 0.75 else (start_div + end_div) // 2)
        drums.add(SN, t, g0 + (g1 - g0) * p, 0.1)
        t += BEAT / div * 2
roll(8.0, 9.875, 2, 8, 0.15, 0.6)
roll(19.5, 20.0, 4, 8, 0.25, 0.55)
roll(25.0, 26.0, 2, 8, 0.1, 0.45)

# impacts and crashes
for t0, g in [(0.5, 0.9), (1.0, 0.55), (10.0, 1.0), (26.0, 0.9), (28.0, 1.0)]:
    fx.add(impact(), t0, g)
for t0, g in [(10.0, 0.6), (20.0, 0.35), (26.0, 0.55), (28.0, 0.6)]:
    fx.add(crash(), t0, g, 0.15)
    fx.add(crash(), t0, g * 0.8, -0.3)

# risers
fx.add(riser(0.5), 0.0, 0.35)
fx.add(riser(1.2), 2.8, 0.3)
fx.add(riser(1.95), 8.0 - 0.05, 0.55)
fx.add(riser(1.0), 25.0, 0.4)
fx.add(riser(0.95), 27.05, 0.3)

# countdown blips 3-2-1
for t0, m in [(8.5, 84), (9.0, 86), (9.5, 88)]:
    fx.add(blip(m), t0, 0.5)

# transition whooshes
for (tc, kind, d) in TRANSITIONS:
    if kind in ("drop",):
        continue
    dur = max(0.45, d * 1.4)
    pan = -0.5 if kind == "whipL" else (0.5 if kind == "whipR" else 0.0)
    fx.add(whoosh(dur, True), tc - dur / 2, 0.38 if kind not in ("leak", "white") else 0.22, pan)

# bass
for bi, ch in enumerate(BARS):
    t0 = bi * BAR
    sec = section(t0 + 0.01)
    r = ROOT[ch]
    if sec in ("intro",):
        continue
    if sec in ("drop", "final"):
        for k in range(8):           # offbeat house bass + octave pops
            if k % 2 == 1:
                bass.add(bass_note(r + (12 if k == 7 else 0), BEAT / 2 * 0.9), t0 + k * BEAT / 2, 0.75)
            elif k == 0:
                bass.add(bass_note(r, BEAT / 2 * 0.6), t0, 0.55)
    elif sec in ("build", "rise"):
        for k in range(8):
            if sec == "rise" and t0 + k * BEAT / 2 >= 9.75:
                break
            bass.add(bass_note(r, BEAT / 2 * 0.85), t0 + k * BEAT / 2, 0.55)
    elif sec == "joy":
        bass.add(bass_note(r, BAR * 0.95), t0, 0.45)
    elif sec == "end":
        bass.add(bass_note(36, 1.8) * np.linspace(1, 0, int(1.8 * SR)), 28.0, 0.6)

# pads (sustain), filter brighter in drop
for bi, ch in enumerate(BARS):
    t0 = bi * BAR
    sec = section(t0 + 0.01)
    cut = {"intro": 1500, "build": 1500, "rise": 2400, "drop": 3200, "joy": 1800, "final": 3200, "end": 2400}[sec]
    dur = BAR if sec != "end" else 2.6
    if bi == 14:
        continue
    for m in CH[ch] + [CH[ch][0] + 12]:
        g = {"intro": 0.2, "end": 0.16}.get(sec, 0.13)
        pads.add(pad_note(m, dur if bi != 13 else 1.95, cut), t0, g, rng.uniform(-0.4, 0.4))
# final ringing chord at 28
for m in [48, 60, 64, 67, 72]:
    pads.add(pad_note(m, 1.6, 2200) * np.concatenate([np.ones(int(1.0 * SR)), np.linspace(1, 0, int(1.2 * SR))])[:int(2.2 * SR)], 28.0, 0.12)

# arp (16ths)
pattern = [0, 1, 2, 3, 2, 1, 0, 1]
for bi, ch in enumerate(BARS):
    t0 = bi * BAR
    sec = section(t0 + 0.01)
    if sec in ("end",):
        continue
    tones = CH[ch] + [CH[ch][0] + 12]
    for k in range(16):
        t = t0 + k * BEAT / 4
        if 9.875 <= t < 10.0:
            continue
        m = tones[pattern[k % 8]] + 12
        bright = {"intro": 1800, "build": 2600, "rise": 2600 + (t - 8) * 1500, "drop": 4200, "joy": 2200, "final": 4200}[sec]
        g = {"intro": 0.15, "build": 0.11, "rise": 0.12, "drop": 0.10, "joy": 0.09, "final": 0.10}[sec]
        arps.add(pluck(m, bright=bright), t, g, 0.35 if k % 2 else -0.35)

# lead bell melody
DROP_MEL = {
    5: [76, 79, 81, 79, 76, None, 72, 74],
    6: [74, None, 71, 74, 79, None, 74, None],
    7: [72, 76, 81, None, 79, 76, None, 72],
    8: [69, 72, 77, None, 76, None, 72, None],
    9: [74, 79, 83, None, 86, None, 83, 79],
    13: [84, None, 79, None, 76, None, 79, None],
}
JOY_MEL = {  # quarter notes
    10: [76, 72, 69, 71],
    11: [69, 72, 77, 76],
    12: [74, 71, 67, 74],
}
for bi, notes in DROP_MEL.items():
    for k, m in enumerate(notes):
        if m is not None:
            lead.add(bell(m), bi * BAR + k * BEAT / 2, 0.28, 0.1)
for bi, notes in JOY_MEL.items():
    for k, m in enumerate(notes):
        lead.add(bell(m, 1.0), bi * BAR + k * BEAT, 0.3, -0.1)
lead.add(bell(84, 1.5), 28.0, 0.3)
lead.add(bell(76, 1.5), 28.0, 0.22)
# title sparkle bells
for t0, m in [(0.5, 84), (1.0, 88), (1.5, 91)]:
    lead.add(bell(m, 0.8), t0, 0.16, 0.3)

# ------------------------------------------------------------------ mix
def sidechain(t_arr):
    g = np.ones_like(t_arr)
    for b in range(int(TOTAL / BEAT)):
        t0 = b * BEAT
        sec = section(t0)
        if sec in ("drop", "final", "build") or (sec == "rise" and t0 < 9.5):
            depth = 0.6 if sec in ("drop", "final") else 0.35
            m = (t_arr >= t0) & (t_arr < t0 + BEAT)
            x = (t_arr[m] - t0) / 0.22
            g[m] = np.minimum(g[m], 1 - depth * np.exp(-x * 2.2))
    return g


tvec = np.arange(N) / SR
sc = sidechain(tvec)[:, None]

mix = (drums.stereo() * 0.9
       + bass.stereo() * 0.8 * sc
       + pads.stereo() * 0.9 * sc
       + arps.stereo() * 0.9 * sc
       + lead.stereo() * 0.9
       + fx.stereo() * 0.8)

# reverb on musical parts
wet = np.stack([reverb(pads.L[:N] + arps.L[:N] * 0.6 + lead.L[:N] * 0.8, wet=1.0, seed=3),
                reverb(pads.R[:N] + arps.R[:N] * 0.6 + lead.R[:N] * 0.8, wet=1.0, seed=4)], 1)
mix += wet * 0.18

# pre-drop silence gap
gap = (tvec >= 9.875) & (tvec < 10.0)
fade = np.ones(N)
fade[gap] = 0.08
mix *= fade[:, None]

# gentle master: highpass, soft clip, final fade
mix = np.stack([sos_filter(mix[:, 0], "highpass", 28), sos_filter(mix[:, 1], "highpass", 28)], 1)
mix /= np.max(np.abs(mix)) + 1e-9
mix = np.tanh(mix * 1.5) / np.tanh(1.5)
endfade = np.clip((TOTAL - tvec) / 0.6, 0, 1)
mix *= endfade[:, None]
mix *= 0.89

out = sys.argv[1] if len(sys.argv) > 1 else "muzik.wav"
wavfile.write(out, SR, (mix * 32767).astype(np.int16))
print("yazildi", out, "peak", np.max(np.abs(mix)), "rms", np.sqrt(np.mean(mix ** 2)))
