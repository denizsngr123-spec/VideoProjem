"""Ressam Robotlar - kare kare kompozisyon: gecisler, efektler, hareketli yazilar.

Kullanim:
  python3 compose.py video  <cikti.mp4>        -> sessiz video (ham)
  python3 compose.py stills <t1,t2,...> <png>  -> secili anlardan kontrol tablosu
"""
import json
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from config import (BEAT, C_CYAN, C_GREEN, C_PINK, C_PURPLE, C_WHITE, C_YELLOW, FONT_DIR, FPS, H,
                    SHOTS, TOTAL, TRANSITIONS, W, WORK)

BLACK = (12, 12, 18)


# ======================================================================= utils
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def smooth(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def ease_out(x, k=3):
    x = clamp(x)
    return 1 - (1 - x) ** k


def ease_in(x, k=3):
    return clamp(x) ** k


def ease_out_back(x, s=1.9):
    x = clamp(x) - 1
    return x * x * ((s + 1) * x + s) + 1


def font(name, size, var=None):
    f = ImageFont.truetype(os.path.join(FONT_DIR, name), int(size))
    if var:
        f.set_variation_by_name(var)
    return f


def MONT(size, w="Black"):
    return font("Montserrat.ttf", size, w)


def CAV(size):
    return font("Caveat.ttf", size, "Bold")


# ======================================================================= shots
meta = json.load(open(os.path.join(WORK, "meta.json")))


class Shot:
    def __init__(self, cfg):
        self.__dict__.update(cfg)
        m = meta[cfg["n"]]
        self.file, self.pre = m["file"], m["pre"]
        self.ka = cfg.get("ka", (0.5, 0.5))
        self.frames = None

    def load(self):
        if self.frames is None:
            raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", self.file, "-f", "rawvideo",
                                           "-pix_fmt", "rgb24", "-"])
            n = len(raw) // (W * H * 3)
            self.frames = np.frombuffer(raw, np.uint8)[:n * W * H * 3].reshape(n, H, W, 3)
        return self.frames

    def unload(self):
        self.frames = None

    def raw(self, t):
        fr = self.load()
        i = int(round((t - (self.start - self.pre)) * FPS))
        return fr[max(0, min(len(fr) - 1, i))]


shots = [Shot(s) for s in SHOTS]


# ======================================================================= global motion
HITS = [(0.5, 0.8), (1.0, 0.55), (8.5, 0.25), (9.0, 0.3), (9.5, 0.35), (10.0, 1.0),
        (26.5, 0.35), (27.0, 0.45), (28.0, 0.8)]


def hit_env(t, tau):
    v = 0.0
    for th, a in HITS:
        if t >= th:
            v += a * math.exp(-(t - th) / tau)
    return v


def shake(t):
    a = hit_env(t, 0.07) * 20
    if a < 0.3:
        return 0.0, 0.0
    r = np.random.default_rng(int(t * FPS) + 11)
    return float(r.uniform(-a, a)), float(r.uniform(-a, a))


def bounce(t):
    if 10.0 <= t < 20.0 or 26.0 <= t < 28.0:
        amp = 0.03
    elif 4.0 <= t < 9.75:
        amp = 0.012
    else:
        return 1.0
    tb = math.floor(t / BEAT) * BEAT
    return 1.0 + amp * math.exp(-(t - tb) / 0.09)


def view(shot, t, extra=1.0, dx=0.0, dy=0.0, angle=0.0):
    """Shot frame with ken-burns, beat bounce, shake, extra zoom, rotation."""
    p = clamp((t - shot.start) / shot.dur)
    s = (1 + (shot.kb - 1) * smooth(p)) * bounce(t) * extra
    sx, sy = shake(t)
    if sx or sy:
        s *= 1.03
    ax, ay = shot.ka
    bw, bh = W / s, H / s
    x0 = ax * W * (1 - 1 / s) - (dx + sx) / s
    y0 = ay * H * (1 - 1 / s) - (dy + sy) / s
    x0 = clamp(x0, 0, W - bw)
    y0 = clamp(y0, 0, H - bh)
    img = Image.fromarray(shot.raw(t))
    if abs(s - 1) > 1e-4 or x0 or y0:
        img = img.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + bw, y0 + bh))
    if angle:
        img = img.rotate(angle, Image.BILINEAR)
    return np.asarray(img)


# ======================================================================= transitions
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
DIST = np.hypot(XX - W * 0.5, YY - H * 0.45)


def avg(frames):
    acc = np.zeros((H, W, 3), np.float32)
    for f in frames:
        acc += f
    return acc / len(frames)


def zoom_blur(shot, t, s, q):
    k = 5 if q > 0.05 else 1
    return avg([view(shot, t, s * (1 + i * 0.045 * q)) for i in range(k)])


def flash(img, amount):
    if amount <= 0:
        return img
    img = img.astype(np.float32)
    return img + (255 - img) * amount


def box_blur(img, k, axis):
    k = int(k)
    if k < 2:
        return img.astype(np.float32)
    img = img.astype(np.float32)
    pad = [(0, 0)] * 3
    pad[axis] = (k // 2 + 1, k - k // 2)
    c = np.cumsum(np.pad(img, pad, mode="edge"), axis=axis)
    n = img.shape[axis]
    a = np.take(c, np.arange(k, k + n), axis=axis)
    b = np.take(c, np.arange(0, n), axis=axis)
    return (a - b) / k


def tr_zoom(A, B, t, p, d):
    if p < 0.5:
        q = p / 0.5
        out = zoom_blur(A, t, 1 + 0.9 * q ** 2.2, q)
    else:
        q = (1 - p) / 0.5
        out = zoom_blur(B, t, 1 + 0.9 * q ** 2.2, q)
    return flash(out, 0.35 * max(0, 1 - abs(p - 0.5) * 4) ** 2)


def tr_whip(A, B, t, p, d, axis, sign):
    e = 0.5 - 0.5 * math.cos(math.pi * p)
    a, b = view(A, t), view(B, t)
    L = W if axis == 1 else H
    if sign < 0:   # content moves left / up
        strip = np.concatenate([a, b], axis=axis)
        st = int(e * L)
    else:
        strip = np.concatenate([b, a], axis=axis)
        st = int((1 - e) * L)
    fr = strip[:, st:st + W] if axis == 1 else strip[st:st + H]
    v = (math.pi / 2) * math.sin(math.pi * p) * L / (d * FPS)
    return box_blur(fr, v * 0.9, axis)


def tr_spin(A, B, t, p, d):
    if p < 0.5:
        q, sh, sgn = p / 0.5, A, 1
    else:
        q, sh, sgn = (1 - p) / 0.5, B, -1
    ang = 40 * q ** 2 * sgn
    a = math.radians(abs(ang))
    cover = math.cos(a) + math.sin(a) * H / W
    s = cover * (1 + 0.3 * q ** 2)
    k = 4 if q > 0.1 else 1
    out = avg([view(sh, t, s, angle=ang - sgn * i * 4 * q) for i in range(k)])
    return flash(out, 0.25 * max(0, 1 - abs(p - 0.5) * 4) ** 2)


def tr_drop(A, B, t, p, d):
    if p < 0.5:
        q = p / 0.5
        return flash(view(A, t, 1 + 0.08 * q), 0.95 * q ** 3)
    q = (1 - p) / 0.5
    return flash(view(B, t, 1 + 0.15 * q), 0.9 * q ** 1.5)


def tr_ring(A, B, t, p, d):
    e = smooth(p)
    r = e * float(DIST.max()) * 1.02
    a = view(A, t, 1 + 0.06 * p).astype(np.float32)
    b = view(B, t, 1.15 - 0.15 * e).astype(np.float32)
    m = np.clip((r - DIST) / 3.0, 0, 1)[..., None]
    out = a * (1 - m) + b * m
    for k, col in enumerate([C_PINK, C_YELLOW, C_GREEN]):
        rk = r - k * 26
        if rk <= 0:
            continue
        w = np.clip(1 - np.abs(DIST - rk) / 7.0, 0, 1)[..., None]
        out = out * (1 - w) + np.array(col, np.float32) * w
    return out


def tr_glitch(A, B, t, p, d):
    inten = 1 - abs(p - 0.5) * 2
    src = view(A if p < 0.5 else B, t).copy()
    r = np.random.default_rng(int(t * FPS) * 7 + 3)
    sh = int(36 * inten)
    out = src.copy()
    out[..., 0] = np.roll(src[..., 0], sh, axis=1)
    out[..., 2] = np.roll(src[..., 2], -sh, axis=1)
    for _ in range(int(8 * inten) + 1):
        y = r.integers(0, H - 140)
        hgt = r.integers(16, 140)
        off = int(r.integers(-120, 120) * inten)
        out[y:y + hgt] = np.roll(out[y:y + hgt], off, axis=1)
        if r.random() < 0.3 * inten:
            out[y:y + hgt, :, r.integers(0, 3)] = 255
    return out


def tr_white(A, B, t, p, d):
    if p < 0.5:
        q = p / 0.5
        return flash(view(A, t, 1 + 0.05 * q), q ** 2)
    q = (1 - p) / 0.5
    return flash(view(B, t, 1 + 0.05 * q), q ** 2)


def leak_layer(t, strength):
    h, w = 240, 135
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    acc = np.zeros((h, w, 3), np.float32)
    blobs = [((255, 150, 50), 0.15 + 0.5 * math.sin(t * 1.3), 0.25, 70),
             ((255, 70, 140), 0.85 - 0.4 * math.sin(t * 1.1), 0.55, 80),
             ((255, 225, 140), 0.5 + 0.3 * math.cos(t * 0.9), 0.85, 60)]
    for col, bx, by, rad in blobs:
        g = np.exp(-(((xx - bx * w) ** 2 + (yy - by * h) ** 2) / (2 * rad ** 2)))
        acc += g[..., None] * np.array(col, np.float32)
    acc = np.clip(acc * strength, 0, 255).astype(np.uint8)
    return np.asarray(Image.fromarray(acc).resize((W, H), Image.BILINEAR)).astype(np.float32)


def screen(a, b):
    return 255 - (255 - a) * (255 - b) / 255


def tr_leak(A, B, t, p, d):
    al = smooth(p)
    out = view(A, t).astype(np.float32) * (1 - al) + view(B, t).astype(np.float32) * al
    return screen(out, leak_layer(t, math.sin(math.pi * p) * 0.9))


TR = {
    "zoom": tr_zoom, "spin": tr_spin, "drop": tr_drop, "ring": tr_ring, "glitch": tr_glitch,
    "white": tr_white, "leak": tr_leak,
    "whipL": lambda A, B, t, p, d: tr_whip(A, B, t, p, d, 1, -1),
    "whipR": lambda A, B, t, p, d: tr_whip(A, B, t, p, d, 1, 1),
    "whipU": lambda A, B, t, p, d: tr_whip(A, B, t, p, d, 0, -1),
}


def video_frame(t):
    for tc, kind, d in TRANSITIONS:
        if tc - d / 2 <= t < tc + d / 2:
            A = next(s for s in shots if abs(s.end - tc) < 1e-6)
            B = next(s for s in shots if abs(s.start - tc) < 1e-6)
            return TR[kind](A, B, t, (t - (tc - d / 2)) / d, d)
    sh = next((s for s in shots if s.start <= t < s.end), shots[-1])
    return view(sh, t)


# ======================================================================= post (video layer)
def fast_blur(img, radius):
    if radius < 0.5:
        return img
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    small = im.resize((W // 4, H // 4), Image.BILINEAR).filter(ImageFilter.GaussianBlur(radius / 4))
    return np.asarray(small.resize((W, H), Image.BILINEAR)).astype(np.float32)


VIG = (1 - 0.30 * np.clip(((XX - W / 2) ** 2 / (W * 0.62) ** 2 + (YY - H / 2) ** 2 / (H * 0.62) ** 2), 0, 1.6) ** 1.4)[..., None]
GRAD = np.clip((YY - H * 0.35) / (H * 0.65), 0, 1)[..., None]   # darker towards bottom (text area)
GRAIN = [np.random.default_rng(i).normal(0, 1.6, (H, W, 1)).astype(np.float32) for i in range(6)]


def post_video(img, t):
    img = img.astype(np.float32)
    # intro: blur-in, darken for title
    if t < 4.0:
        img = fast_blur(img, 26 * (1 - ease_out(t / 0.9)))
        dark = 0.42 if t < 3.55 else 0.42 * (1 - smooth((t - 3.55) / 0.45))
        img *= (1 - dark)
    # outro: blur + darken for end card
    if t >= 26.2:
        q = smooth((t - 26.2) / 0.5)
        img = fast_blur(img, 16 * q)
        img *= (1 - 0.48 * q)
    # chromatic aberration on hits
    ca = int(hit_env(t, 0.1) * 12)
    if ca:
        img[..., 0] = np.roll(img[..., 0], ca, axis=1)
        img[..., 2] = np.roll(img[..., 2], -ca, axis=1)
    # bottom gradient behind captions
    cap = caption_dark(t)
    if cap > 0:
        img *= (1 - cap * 0.55 * GRAD)
    img *= VIG
    return img


def caption_dark(t):
    for a, b in [(4.1, 6.9), (10.0, 11.7), (12.05, 13.45), (16.0, 18.0), (20.3, 25.9)]:
        if a <= t < b:
            return min(smooth((t - a) / 0.2), smooth((b - t) / 0.2))
    return 0.0


# ======================================================================= text sprites
def text_sprite(text, fnt, fill=C_WHITE, extrude=None, shadow=0.6, stroke=0, stroke_fill=None,
                outline_only=False, tracking=0):
    """Render text to RGBA sprite. extrude=(color, steps, dx, dy)."""
    pad = 60
    if tracking:
        widths = [fnt.getlength(c) for c in text]
        tw = sum(widths) + tracking * (len(text) - 1)
    else:
        tw = fnt.getlength(text)
    asc, desc = fnt.getmetrics()
    th = asc + desc
    ex = extrude[1] * max(abs(extrude[2]), abs(extrude[3])) if extrude else 0
    Wd, Hd = int(tw + 2 * pad + ex + stroke * 2), int(th + 2 * pad + ex + stroke * 2)
    layer = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0))

    def draw_txt(img, x, y, col, sw=0, sf=None, transparent_fill=False):
        d = ImageDraw.Draw(img)
        fill_ = (0, 0, 0, 0) if transparent_fill else col
        if tracking:
            cx = x
            for c, wv in zip(text, widths):
                d.text((cx, y), c, font=fnt, fill=fill_, stroke_width=sw, stroke_fill=sf)
                cx += wv + tracking
        else:
            d.text((x, y), text, font=fnt, fill=fill_, stroke_width=sw, stroke_fill=sf)

    x0 = y0 = pad + stroke
    body = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0))
    if extrude:
        col, steps, dx, dy = extrude
        for i in range(steps, 0, -1):
            shade = tuple(int(c * (0.75 + 0.25 * (1 - i / steps))) for c in col)
            draw_txt(body, x0 + dx * i, y0 + dy * i, shade + (255,))
    if outline_only:
        draw_txt(body, x0, y0, (0, 0, 0, 0), sw=stroke, sf=(fill + (255,)), transparent_fill=False)
        # punch the fill
        mask = Image.new("L", (Wd, Hd), 0)
        md = ImageDraw.Draw(mask)
        md.text((x0, y0), text, font=fnt, fill=255)
        a = np.asarray(body).copy()
        a[..., 3] = np.where(np.asarray(mask) > 128, 0, a[..., 3])
        body = Image.fromarray(a)
    else:
        draw_txt(body, x0, y0, fill + (255,), sw=stroke, sf=(stroke_fill + (255,)) if stroke_fill else None)
    if shadow:
        al = body.getchannel("A")
        sh = Image.new("RGBA", (Wd, Hd), (0, 0, 0, 0))
        sh.putalpha(al.point(lambda v: int(v * shadow)))
        sh = sh.filter(ImageFilter.GaussianBlur(14))
        layer.alpha_composite(sh, (0, 10))
    layer.alpha_composite(body)
    bbox = layer.getbbox()
    return layer.crop(bbox)


def fit_font(text, target_w, maker, lo=20, hi=600):
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if maker(mid).getlength(text) > target_w:
            hi = mid
        else:
            lo = mid
    return maker(lo)


def place(canvas, spr, cx, cy, scale=1.0, alpha=1.0, rot=0.0, reveal=1.0, anchor="c"):
    if alpha <= 0.003 or scale <= 0.01 or reveal <= 0:
        return
    s = spr
    if reveal < 1.0:
        w = max(1, int(s.width * reveal))
        cut = Image.new("RGBA", s.size, (0, 0, 0, 0))
        cut.paste(s.crop((0, 0, w, s.height)), (0, 0))
        s = cut
    if abs(scale - 1) > 1e-3:
        s = s.resize((max(1, int(s.width * scale)), max(1, int(s.height * scale))), Image.BICUBIC)
    if rot:
        s = s.rotate(rot, Image.BICUBIC, expand=True)
    if alpha < 0.999:
        a = s.getchannel("A").point(lambda v: int(v * alpha))
        s = s.copy()
        s.putalpha(a)
    if anchor == "c":
        x, y = int(cx - s.width / 2), int(cy - s.height / 2)
    else:  # left-middle
        x, y = int(cx), int(cy - s.height / 2)
    canvas.alpha_composite(s, (x, y)) if (0 <= x and 0 <= y and x + s.width <= W and y + s.height <= H) \
        else paste_clip(canvas, s, x, y)


def paste_clip(canvas, s, x, y):
    l, tp = max(0, -x), max(0, -y)
    r, b = min(s.width, W - x), min(s.height, H - y)
    if r <= l or b <= tp:
        return
    canvas.alpha_composite(s.crop((l, tp, r, b)), (x + l, y + tp))


# ----------------------------------------------------------------- doodles
def stroke_layer(points, frac, color, width, box=None, ss=2):
    """Anti-aliased progressive polyline. points in canvas coords."""
    pts = np.asarray(points, np.float32)
    n = max(2, int(len(pts) * clamp(frac)))
    if frac <= 0:
        return None
    pts = pts[:n]
    x0, y0 = pts.min(0) - width * 2
    x1, y1 = pts.max(0) + width * 2
    x0, y0 = max(0, int(x0)), max(0, int(y0))
    x1, y1 = min(W, int(x1) + 1), min(H, int(y1) + 1)
    if x1 - x0 < 2 or y1 - y0 < 2:
        return None
    img = Image.new("RGBA", ((x1 - x0) * ss, (y1 - y0) * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pp = [((x - x0) * ss, (y - y0) * ss) for x, y in pts]
    d.line(pp, fill=color + (255,), width=int(width * ss), joint="curve")
    r = width * ss / 2
    for (x, y) in (pp[0], pp[-1]):
        d.ellipse([x - r, y - r, x + r, y + r], fill=color + (255,))
    img = img.resize((x1 - x0, y1 - y0), Image.LANCZOS)
    return img, (x0, y0)


def loop_points(cx, cy, rx, ry, turns=1.25, rot=-6, wob=10, n=300, start=200):
    r = np.random.default_rng(5)
    th = np.linspace(0, 2 * np.pi * turns, n) + math.radians(start)
    noise = np.cumsum(r.normal(0, 1, n)) * 0.0
    w = 1 + 0.04 * np.sin(th * 3) + (th / th.max()) * 0.08
    x = rx * w * np.cos(th)
    y = ry * w * np.sin(th) + noise
    a = math.radians(rot)
    xr = x * math.cos(a) - y * math.sin(a)
    yr = x * math.sin(a) + y * math.cos(a)
    return np.stack([cx + xr, cy + yr], 1)


def heart_points(cx, cy, size, n=200):
    t = np.linspace(-0.5 * np.pi, 1.5 * np.pi, n)
    x = 16 * np.sin(t) ** 3
    y = -(13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t))
    return np.stack([cx + x * size / 32, cy + y * size / 32], 1)


def star(canvas, cx, cy, r, color, alpha=1.0, rot=0.0):
    if r < 1 or alpha <= 0:
        return
    ss = 3
    sz = int(r * 2.4)
    img = Image.new("RGBA", (sz * ss, sz * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = sz * ss / 2
    pts = []
    for i in range(8):
        ang = math.radians(rot + i * 45)
        rr = r * ss if i % 2 == 0 else r * ss * 0.28
        pts.append((c + rr * math.cos(ang), c + rr * math.sin(ang)))
    d.polygon(pts, fill=color + (int(255 * alpha),))
    img = img.resize((sz, sz), Image.LANCZOS)
    paste_clip(canvas, img, int(cx - sz / 2), int(cy - sz / 2))


# ======================================================================= scenes
print("yazilar hazirlaniyor...", flush=True)

# --- intro
INTRO_LABEL = text_sprite("ANASINIFI  •  ROBOTİK ATÖLYESİ", MONT(36, "Bold"), tracking=7, shadow=0.7)
f1 = fit_font("RESSAM", 900, MONT)
f2 = fit_font("ROBOTLAR", 900, MONT)
T_RESSAM = text_sprite("RESSAM", f1, extrude=(C_PINK, 9, 1.4, 1.4), shadow=0.55)
T_ROBOTLAR = text_sprite("ROBOTLAR", f2, extrude=(C_CYAN, 9, 1.4, 1.4), shadow=0.55)
T_SCRIPT = text_sprite("bilim sanatla buluşunca...", CAV(104), fill=C_YELLOW, shadow=0.75)
Y_RESSAM = 800
Y_ROBOTLAR = Y_RESSAM + T_RESSAM.height * 0.5 + T_ROBOTLAR.height * 0.5 - 18
Y_SCRIPT = Y_ROBOTLAR + T_ROBOTLAR.height * 0.5 + 70
LOOP = loop_points(540, (Y_RESSAM + Y_ROBOTLAR) / 2 + 10, 500, 255, turns=1.12, rot=-7, start=195)

# --- chapters
def chapter(num, word_lines, size=150):
    num_s = text_sprite(num, MONT(100), fill=C_YELLOW, stroke=4, outline_only=True, shadow=0.5)
    lines = []
    for ln in word_lines:
        f = MONT(size)
        if f.getlength(ln) > 920:
            f = fit_font(ln, 920, MONT)
        letters = []
        x = 0
        for i, ch in enumerate(ln):
            sp = text_sprite(ch, f, shadow=0.6) if ch != " " else None
            letters.append((sp, x))
            x += f.getlength(ln[:i + 1]) - f.getlength(ln[:i]) if i else f.getlength(ch)
            x = f.getlength(ln[:i + 1])
        lines.append((letters, f.getmetrics()[0] + f.getmetrics()[1], f))
    return num_s, lines


CH1 = chapter("01", ["İNŞA ET"])
CH2 = chapter("02", ["ÇALIŞTIR!"], 170)
CH3 = chapter("03", ["SANAT", "BAŞLASIN!"], 150)
COUNT = {n: text_sprite(n, MONT(560), extrude=(C_PINK, 12, 1.8, 1.8), shadow=0.6) for n in "321"}

SCI_HEAD = text_sprite("BİLİM KÖŞESİ", MONT(38, "Black"), fill=C_YELLOW, tracking=5, shadow=0)
SCI_TXT = text_sprite("Pervane döner → robot titrer → çizer!", fit_font("Pervane döner → robot titrer → çizer!", 900, lambda z: MONT(z, "Bold")), shadow=0)

JOY1 = text_sprite("en güzel eser:", CAV(112), fill=C_WHITE, shadow=0.85)
JOY2 = text_sprite("bu gülüşler", CAV(150), fill=C_YELLOW, shadow=0.85)

# --- outro
def highlight_sprite(text, f, box_col, txt_col=BLACK):
    tw = f.getlength(text)
    asc, desc = f.getmetrics()
    bb = f.getbbox(text)
    padx, pady = 26, 18
    img = Image.new("RGBA", (int(tw + 2 * padx), int(bb[3] - bb[1] + 2 * pady)), box_col + (255,))
    d = ImageDraw.Draw(img)
    d.text((padx, pady - bb[1]), text, font=f, fill=txt_col + (255,))
    return img


O1 = text_sprite("KÜÇÜK", fit_font("KÜÇÜK", 560, MONT), extrude=(C_PINK, 8, 1.3, 1.3), shadow=0.6)
O2 = highlight_sprite("MUCİTLER", fit_font("MUCİTLER", 860, MONT), C_PINK, C_WHITE)
O3 = text_sprite("BÜYÜK", fit_font("BÜYÜK", 560, MONT), extrude=(C_CYAN, 8, 1.3, 1.3), shadow=0.6)
O4 = highlight_sprite("SANATÇILAR", fit_font("SANATÇILAR", 860, MONT), C_YELLOW, BLACK)
O_FOOT = text_sprite("ANASINIFI  •  RESSAM ROBOT ATÖLYESİ", MONT(32, "Bold"), tracking=6, shadow=0.7)
gap = 26
_hs = [O1.height, O2.height, O3.height, O4.height]
_top = 960 - (sum(_hs) + gap * 3) / 2
O_Y = []
for hh in _hs:
    O_Y.append(_top + hh / 2)
    _top += hh + gap
O_FOOT_Y = O_Y[-1] + O4.height / 2 + 90

rng_conf = np.random.default_rng(42)
CONF = []
for i in range(90):
    side = -1 if i % 2 else 1                 # confetti cannons in the bottom corners
    ang = math.radians(rng_conf.uniform(62, 82))
    sp = rng_conf.uniform(1500, 2500)
    CONF.append(dict(x=540 - side * 560 + rng_conf.normal(0, 20), y=H * 0.80 + rng_conf.normal(0, 20),
                     vx=side * math.cos(ang) * sp, vy=-math.sin(ang) * sp,
                     col=[C_PINK, C_YELLOW, C_GREEN, C_CYAN, C_PURPLE][i % 5],
                     w=rng_conf.uniform(10, 18), h=rng_conf.uniform(18, 30),
                     rot=rng_conf.uniform(0, 360), vr=rng_conf.uniform(-700, 700)))


def window(t, a, b, fin=0.2, fout=0.2):
    if t < a or t >= b:
        return 0.0
    return min(ease_out((t - a) / fin), smooth((b - t) / fout))


def draw_chapter(cv, t, ch, t0, t1, x=80, y=1240):
    num_s, lines = ch
    if t < t0 or t >= t1:
        return
    out = smooth((t1 - t) / 0.18)
    dxo = -80 * (1 - out)
    place(cv, num_s, x + dxo - 60 * (1 - ease_out((t - t0) / 0.25)), y - 20, alpha=min(out, ease_out((t - t0) / 0.2)), anchor="l")
    yy = y + num_s.height / 2 + 10
    k = 0
    for letters, lh, f in lines:
        yy += lh * 0.5
        for sp, lx in letters:
            if sp is not None:
                tl = t - t0 - 0.08 - k * 0.035
                e = ease_out_back(tl / 0.32, 2.2) if tl > 0 else 0
                a = clamp(tl / 0.12)
                place(cv, sp, x + lx + dxo + sp.width / 2 - 20, yy + 90 * (1 - e), alpha=a * out, scale=0.6 + 0.4 * e)
            k += 1
        yy += lh * 0.62
    # underline bar
    bw = clamp((t - t0 - 0.35) / 0.3)
    if bw > 0:
        d = ImageDraw.Draw(cv)
        wbar = int(420 * ease_out(bw) * out)
        if wbar > 2:
            d.rounded_rectangle([x + dxo, yy + 8, x + dxo + wbar, yy + 26], radius=9, fill=C_YELLOW + (int(255 * out),))


def overlay(t):
    cv = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # ---------------- intro 0-4
    if t < 4.0:
        ex = 0.0 if t < 3.6 else ease_in((t - 3.6) / 0.4, 2)
        gs = 1 + 0.9 * ex
        ga = 1 - ex

        def gy(y):
            return 960 + (y - 960) * gs

        a = clamp((t - 0.2) / 0.45)
        trk = (1 - ease_out(a)) * 0.25
        place(cv, INTRO_LABEL, 540, gy(Y_RESSAM - T_RESSAM.height / 2 - 40), scale=gs * (1 + trk), alpha=a * ga)
        for spr, t0, y in [(T_RESSAM, 0.5, Y_RESSAM), (T_ROBOTLAR, 1.0, Y_ROBOTLAR)]:
            if t >= t0 - 0.12:
                q = clamp((t - (t0 - 0.12)) / 0.2)
                sc = 2.2 - 1.2 * ease_out(q, 4)
                place(cv, spr, 540, gy(y), scale=sc * gs, alpha=clamp(q * 3) * ga)
        if t >= 1.05:
            fr = ease_out((t - 1.05) / 1.1, 2)
            res = stroke_layer(LOOP, fr, C_GREEN, 9)
            if res and ga > 0:
                img, pos = res
                if ga < 1 or gs != 1:
                    img = img.resize((max(1, int(img.width * gs)), max(1, int(img.height * gs))))
                    img.putalpha(img.getchannel("A").point(lambda v: int(v * ga)))
                    pos = (int(540 + (pos[0] - 540) * gs), int(gy(pos[1])))
                paste_clip(cv, img, *pos)
        if t >= 1.5:
            rv = ease_out((t - 1.5) / 0.8, 2)
            place(cv, T_SCRIPT, 540, gy(Y_SCRIPT), reveal=rv, rot=4, scale=gs, alpha=ga)
        for (sx, sy, t0, col, r) in [(130, Y_RESSAM - 120, 2.0, C_YELLOW, 34), (960, Y_ROBOTLAR + 80, 2.2, C_PINK, 28),
                                     (900, Y_RESSAM - 150, 2.4, C_CYAN, 22), (170, Y_SCRIPT + 40, 2.6, C_GREEN, 24)]:
            if t >= t0:
                q = clamp((t - t0) / 0.35)
                star(cv, 540 + (sx - 540) * gs, gy(sy), r * ease_out_back(q) * (1 + 0.15 * math.sin(t * 8)) * gs, col, ga,
                     rot=(t - t0) * 90)

    # ---------------- chapter 01
    draw_chapter(cv, t, CH1, 4.15, 6.85)

    # ---------------- countdown
    for n, t0 in zip("321", (8.5, 9.0, 9.5)):
        if t0 <= t < t0 + 0.5:
            q = (t - t0) / 0.5
            sc = 1.5 - 0.5 * ease_out(clamp(q / 0.35), 4) + 0.12 * q
            al = clamp(q / 0.08) * (1 - ease_in(clamp((q - 0.7) / 0.3), 2))
            place(cv, COUNT[n], 540, 930, scale=sc * 0.9, alpha=al)
            ring = loop_points(540, 930, 300, 300, turns=1.0, rot=0, n=160, start=-90)
            res = stroke_layer(ring, ease_out(q / 0.45), [C_PINK, C_YELLOW, C_GREEN][int(n) - 1], 10)
            if res:
                img, pos = res
                if al < 1:
                    img.putalpha(img.getchannel("A").point(lambda v: int(v * al)))
                paste_clip(cv, img, *pos)

    # ---------------- chapter 02 / 03
    draw_chapter(cv, t, CH2, 10.0, 11.7, y=1280)
    draw_chapter(cv, t, CH3, 12.05, 13.45, y=1180)

    # ---------------- science pill
    if 16.05 <= t < 18.0:
        a = window(t, 16.05, 18.0, 0.25, 0.2)
        slide = (1 - ease_out((t - 16.05) / 0.35)) * -700
        pw = max(SCI_TXT.width, SCI_HEAD.width) + 70
        ph = SCI_HEAD.height + SCI_TXT.height + 70
        px, py = 540 - pw / 2 + slide, 1360
        pill = Image.new("RGBA", (int(pw), int(ph)), (0, 0, 0, 0))
        pd = ImageDraw.Draw(pill)
        pd.rounded_rectangle([0, 0, pw - 1, ph - 1], radius=34, fill=(15, 15, 25, int(200 * a)))
        pd.rounded_rectangle([0, 0, 14, ph - 1], radius=7, fill=C_GREEN + (int(255 * a),))
        paste_clip(cv, pill, int(px), int(py))
        place(cv, SCI_HEAD, px + 40, py + 25 + SCI_HEAD.height / 2, alpha=a, anchor="l")
        place(cv, SCI_TXT, px + 40, py + 45 + SCI_HEAD.height + SCI_TXT.height / 2, alpha=a, anchor="l")

    # ---------------- joy caption
    if 20.35 <= t < 25.9:
        out = smooth((25.9 - t) / 0.3)
        place(cv, JOY1, 470, 1300, reveal=ease_out((t - 20.35) / 0.7, 2), alpha=out, rot=3)
        place(cv, JOY2, 520, 1440, reveal=ease_out((t - 20.9) / 0.9, 2), alpha=out, rot=3)
        if t >= 21.8:
            hp = heart_points(870, 1395, 92)
            res = stroke_layer(hp, ease_out((t - 21.8) / 0.8, 2), C_PINK, 9)
            if res:
                img, pos = res
                if out < 1:
                    img.putalpha(img.getchannel("A").point(lambda v: int(v * out)))
                paste_clip(cv, img, *pos)

    # ---------------- outro
    if t >= 26.3:
        fin = 1 - smooth((t - 29.55) / 0.45)
        for spr, t0, y, kind in [(O1, 26.45, O_Y[0], "slam"), (O2, 26.75, O_Y[1], "wipe"),
                                 (O3, 27.0, O_Y[2], "slam"), (O4, 27.3, O_Y[3], "wipe")]:
            if t >= t0 - 0.1:
                q = clamp((t - (t0 - 0.1)) / 0.22)
                if kind == "slam":
                    place(cv, spr, 540, y, scale=2.0 - ease_out(q, 4), alpha=clamp(q * 3) * fin)
                else:
                    place(cv, spr, 540, y, reveal=ease_out(clamp((t - t0 + 0.05) / 0.3), 3), alpha=fin,
                          scale=1 + 0.02 * math.sin(clamp((t - t0) / 0.3) * math.pi))
        if t >= 28.0:
            place(cv, O_FOOT, 540, O_FOOT_Y, alpha=clamp((t - 28.0) / 0.4) * fin)
            # confetti
            d = ImageDraw.Draw(cv)
            dt = t - 28.0
            for c in CONF:
                x = c["x"] + c["vx"] * dt
                y = c["y"] + c["vy"] * dt + 0.5 * 1900 * dt * dt
                al = clamp(1 - (dt - 1.1) / 0.5) * fin
                if al <= 0 or y > H + 40:
                    continue
                ang = math.radians(c["rot"] + c["vr"] * dt)
                ww, hh = c["w"] / 2, c["h"] / 2 * abs(math.cos(dt * 9 + c["rot"]))
                pts = [(x + ww * math.cos(ang) * sx - hh * math.sin(ang) * sy,
                        y + ww * math.sin(ang) * sx + hh * math.cos(ang) * sy)
                       for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                d.polygon(pts, fill=c["col"] + (int(255 * al),))
        # sparkles around block
        for (sx, sy, t0, col, r) in [(110, O_Y[0] - 60, 27.6, C_YELLOW, 32), (975, O_Y[2] - 30, 27.8, C_GREEN, 28),
                                     (120, O_Y[3] + 70, 28.1, C_CYAN, 26), (960, O_Y[0] - 110, 28.3, C_PINK, 24)]:
            if t >= t0:
                q = clamp((t - t0) / 0.35)
                star(cv, sx, sy, r * ease_out_back(q) * (1 + 0.15 * math.sin(t * 8)), col, fin, rot=(t - t0) * 90)
    return cv


# ======================================================================= render
def render_frame(i):
    t = i / FPS
    v = post_video(video_frame(t), t)
    ov = overlay(t)
    base = Image.fromarray(np.clip(v, 0, 255).astype(np.uint8)).convert("RGBA")
    base.alpha_composite(ov)
    out = np.asarray(base.convert("RGB")).astype(np.float32)
    out += GRAIN[i % len(GRAIN)]
    if t > 29.55:                       # final fade to black
        out *= 1 - smooth((t - 29.55) / 0.45)
    return np.clip(out, 0, 255).astype(np.uint8)


def free_unused(t):
    for s in shots:
        if s.frames is not None and (t > s.end + 0.5 or t < s.start - 0.5):
            s.unload()


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "video":
        out = sys.argv[2]
        n = int(round(TOTAL * FPS))
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                              "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                              "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-maxrate", "16M", "-bufsize", "32M",
                              "-pix_fmt", "yuv420p",
                              "-profile:v", "high", "-level", "4.2", out], stdin=subprocess.PIPE)
        for i in range(n):
            free_unused(i / FPS)
            p.stdin.write(render_frame(i).tobytes())
            if i % 60 == 0:
                print(f"kare {i}/{n}", flush=True)
        p.stdin.close()
        p.wait()
        print("bitti", out)
    elif mode == "stills":
        ts = [float(x) for x in sys.argv[2].split(",")]
        cols = min(6, len(ts))
        rows = math.ceil(len(ts) / cols)
        tw, th = 300, 533
        sheet = Image.new("RGB", (cols * (tw + 6), rows * (th + 26)), "black")
        for k, t in enumerate(ts):
            fr = Image.fromarray(render_frame(int(round(t * FPS)))).resize((tw, th), Image.LANCZOS)
            x, y = (k % cols) * (tw + 6), (k // cols) * (th + 26)
            sheet.paste(fr, (x, y + 22))
            ImageDraw.Draw(sheet).text((x + 4, y + 4), f"{t:.2f}s", fill="yellow")
        sheet.save(sys.argv[3])
        print("kaydedildi", sys.argv[3])
    elif mode == "frame":
        t = float(sys.argv[2])
        Image.fromarray(render_frame(int(round(t * FPS)))).save(sys.argv[3])
