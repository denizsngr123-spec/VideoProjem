"""Ressam Robotlar - Instagram story kurgusu: zaman cizelgesi ve ayarlar."""
import os

W, H, FPS = 1080, 1920, 30
BPM = 120
BEAT = 60.0 / BPM            # 0.5 s
TOTAL = 30.0

SRC_DIR = os.environ.get("SRC_DIR", "/tmp/claude-0/s/171201640631/scratchpad/src")
WORK = os.environ.get("WORK_DIR", "/tmp/claude-0/s/171201640631/scratchpad/work")
FONT_DIR = os.environ.get("FONT_DIR", "/tmp/claude-0/s/171201640631/scratchpad/fonts")
OUT_DIR = os.environ.get("OUT_DIR", "/home/user/VideoProjem/cikti")

MARGIN = 0.35   # transition handles (s) rendered before/after each shot

# name, source, src_in (s), speed, output duration (s), zoom, crop center x/y (0..1),
# ken-burns end zoom multiplier (kb) around anchor ka=(x, y)
SHOTS = [
    # --- INTRO -------------------------------------------------------------
    dict(n="s01_intro",   src="v163752", tin=0.00, speed=0.5, dur=4.0, zoom=1.08, cx=0.50, cy=0.45, kb=1.10),
    # --- INSA ET -----------------------------------------------------------
    dict(n="s02_masa",    src="v162846", tin=1.75, speed=2.0, dur=1.0, zoom=1.10, cx=0.55, cy=0.35, kb=1.06),
    dict(n="s03_montaj",  src="v163331", tin=0.25, speed=2.0, dur=2.0, zoom=1.30, cx=0.42, cy=0.30, kb=1.08),
    dict(n="s04_gulus",   src="v163331", tin=4.90, speed=1.0, dur=1.5, zoom=1.25, cx=0.38, cy=0.35, kb=1.06),
    dict(n="s05_basla",   src="v183123", tin=7.60, speed=1.0, dur=1.5, zoom=1.10, cx=0.50, cy=0.45, kb=1.10),
    # --- DROP: CALISTIR ------------------------------------------------------
    dict(n="s06_pervane", src="v164021", tin=0.60, speed=1.0, dur=2.0, zoom=1.05, cx=0.50, cy=0.40, kb=1.06),
    dict(n="s07_daire",   src="v183123", tin=0.00, speed=2.0, dur=1.5, zoom=1.10, cx=0.50, cy=0.40, kb=1.06),
    dict(n="s08_cizim",   src="v164411", tin=0.00, speed=1.5, dur=1.5, zoom=1.10, cx=0.50, cy=0.45, kb=1.06),
    dict(n="s09_ikili",   src="v163804", tin=0.00, speed=1.0, dur=1.0, zoom=1.10, cx=0.45, cy=0.35, kb=1.05),
    dict(n="s10_pembe",   src="v183123", tin=10.25, speed=1.5, dur=2.0, zoom=1.08, cx=0.50, cy=0.45, kb=1.06),
    dict(n="s11_cocuk",   src="v183258", tin=0.25, speed=1.0, dur=2.0, zoom=1.08, cx=1.00, cy=0.30, kb=1.06, ka=(0.8, 0.3)),
    # --- MUTLULUK (agir cekim) ----------------------------------------------
    dict(n="s13_kahkaha", src="v163817", tin=0.00, speed=0.5, dur=2.5, zoom=1.00, cx=0.50, cy=0.50, kb=1.10, ka=(0.22, 0.12)),
    dict(n="s14_selam",   src="v164411", tin=5.50, speed=0.8, dur=2.5, zoom=1.08, cx=0.45, cy=0.35, kb=1.06),
    dict(n="s15_tebessum", src="v183123", tin=15.25, speed=1.0, dur=1.0, zoom=1.12, cx=1.00, cy=0.30, kb=1.05, ka=(0.8, 0.3)),
    # --- KAPANIS -----------------------------------------------------------
    dict(n="s16_final",   src="v164411", tin=8.25, speed=0.5, dur=4.0, zoom=1.10, cx=0.50, cy=0.45, kb=1.12),
]

# compute output start times
_t = 0.0
for s in SHOTS:
    s["start"] = round(_t, 4)
    s["end"] = round(_t + s["dur"], 4)
    _t += s["dur"]
assert abs(_t - TOTAL) < 1e-6, _t

# transitions at cut points: (time, type, duration)
TRANSITIONS = [
    (4.0,  "zoom",   0.40),
    (5.0,  "whipL",  0.30),
    (7.0,  "spin",   0.40),
    (8.5,  "whipU",  0.30),
    (10.0, "drop",   0.30),
    (12.0, "ring",   0.45),
    (13.5, "whipR",  0.30),
    (15.0, "zoom",   0.30),
    (16.0, "glitch", 0.24),
    (18.0, "spin",   0.40),
    (20.0, "white",  0.50),
    (22.5, "leak",   0.50),
    (25.0, "leak",   0.40),
    (26.0, "ring",   0.50),
]

# robot palette (from the footage: green propellers, pink/yellow/blue/purple pencils)
C_GREEN = (124, 255, 79)
C_PINK = (255, 62, 165)
C_YELLOW = (255, 214, 64)
C_CYAN = (51, 209, 255)
C_PURPLE = (155, 93, 229)
C_WHITE = (255, 255, 255)
