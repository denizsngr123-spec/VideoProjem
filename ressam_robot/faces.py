"""Planlardaki (shot) yuzleri bulur, kareler arasi takip eder ve estetik bulaniklik uygular.

  python3 faces.py detect            -> her plan icin yuz tespiti (onbellege yazar)
  python3 faces.py review <png>      -> takip edilen yuzlerin kucuk resim tablosu (kontrol icin)
  python3 faces.py blur              -> bulaniklastirilmis plan dosyalarini yazar (WORK/blur/)
"""
import json
import os
import subprocess
import sys

import cv2
import numpy as np
import onnxruntime as ort

from config import SHOTS, WORK, W, H, FPS

MODEL = os.environ.get("FACE_MODEL", "/tmp/claude-0/s/171201640631/scratchpad/models/buffalo_l/det_10g.onnx")
DET_W = int(os.environ.get("DET_W", 1088))      # full width: catches small background faces
DET_SCALE = DET_W / W
DET_H = int(np.ceil(H * DET_SCALE / 32) * 32)
CACHE = os.environ.get("FACE_CACHE", os.path.join(WORK, "faces"))
CACHES = [os.path.join(WORK, "faces"), os.path.join(WORK, "faces768")]   # multi-scale union
LABELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "face_labels.json")


# ------------------------------------------------------------------ detector (SCRFD)
class SCRFD:
    def __init__(self, path):
        so = ort.SessionOptions()
        so.intra_op_num_threads = 4
        so.log_severity_level = 3
        self.s = ort.InferenceSession(path, so, providers=["CPUExecutionProvider"])
        self.inp = self.s.get_inputs()[0].name
        self.strides = [8, 16, 32]
        self.centers = {}

    def detect(self, rgb, thresh=0.30):
        img = cv2.resize(rgb, (DET_W, int(round(H * DET_SCALE))))
        pad = np.zeros((DET_H, DET_W, 3), np.uint8)
        pad[:img.shape[0]] = img
        blob = cv2.dnn.blobFromImage(pad, 1 / 128.0, (DET_W, DET_H), (127.5, 127.5, 127.5), swapRB=False)
        outs = self.s.run(None, {self.inp: blob})
        boxes, scores, kpss = [], [], []
        for i, st in enumerate(self.strides):
            sc = outs[i][:, 0]
            bb = outs[i + 3] * st
            kp = outs[i + 6] * st
            hh, ww = DET_H // st, DET_W // st
            key = (hh, ww, st)
            if key not in self.centers:
                c = np.stack(np.mgrid[:hh, :ww][::-1], axis=-1).astype(np.float32)
                c = (c * st).reshape(-1, 2)
                self.centers[key] = np.repeat(c, 2, axis=0)
            c = self.centers[key]
            m = sc >= thresh
            if not m.any():
                continue
            cc, b = c[m], bb[m]
            boxes.append(np.stack([cc[:, 0] - b[:, 0], cc[:, 1] - b[:, 1], cc[:, 0] + b[:, 2], cc[:, 1] + b[:, 3]], 1))
            scores.append(sc[m])
            k = kp[m].reshape(-1, 5, 2) + cc[:, None, :]
            kpss.append(k)
        if not boxes:
            return []
        boxes = np.concatenate(boxes) / DET_SCALE
        scores = np.concatenate(scores)
        kpss = np.concatenate(kpss) / DET_SCALE
        keep = nms(boxes, scores, 0.4)
        return [dict(box=boxes[i].tolist(), score=float(scores[i]), kps=kpss[i].tolist()) for i in keep]


def nms(b, s, th):
    order = s.argsort()[::-1]
    keep = []
    while order.size:
        i = order[0]
        keep.append(i)
        xx1 = np.maximum(b[i, 0], b[order[1:], 0])
        yy1 = np.maximum(b[i, 1], b[order[1:], 1])
        xx2 = np.minimum(b[i, 2], b[order[1:], 2])
        yy2 = np.minimum(b[i, 3], b[order[1:], 3])
        inter = np.maximum(0, xx2 - xx1) * np.maximum(0, yy2 - yy1)
        a = (b[i, 2] - b[i, 0]) * (b[i, 3] - b[i, 1])
        ao = (b[order[1:], 2] - b[order[1:], 0]) * (b[order[1:], 3] - b[order[1:], 1])
        iou = inter / (a + ao - inter + 1e-9)
        order = order[1:][iou <= th]
    return keep


def read_frames(path):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
    n = len(raw) // (W * H * 3)
    return np.frombuffer(raw, np.uint8)[:n * W * H * 3].reshape(n, H, W, 3)


def shot_file(name):
    return json.load(open(os.path.join(WORK, "meta.json")))[name]["file"]


# ------------------------------------------------------------------ tracking
def iou(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / (ua + 1e-9)


def center_dist(a, b):
    ca = ((a[0] + a[2]) / 2, (a[1] + a[3]) / 2)
    cb = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
    s = max(a[2] - a[0], b[2] - b[0])
    return np.hypot(ca[0] - cb[0], ca[1] - cb[1]) / (s + 1e-9)


def build_tracks(dets, max_gap=10):
    tracks = []   # each: dict(frames={fi: box}, scores=[])
    for fi, ds in enumerate(dets):
        used = set()
        cands = []
        for ti, tr in enumerate(tracks):
            last_f = max(tr["frames"])
            if fi - last_f > max_gap:
                continue
            lb = tr["frames"][last_f]
            for di, d in enumerate(ds):
                o = iou(lb, d["box"])
                cd = center_dist(lb, d["box"])
                if o > 0.1 or cd < 0.9:
                    cands.append((o - 0.3 * cd, ti, di))
        cands.sort(reverse=True)
        assigned_t = set()
        for _, ti, di in cands:
            if ti in assigned_t or di in used:
                continue
            tracks[ti]["frames"][fi] = ds[di]["box"]
            tracks[ti]["scores"].append(ds[di]["score"])
            assigned_t.add(ti)
            used.add(di)
        for di, d in enumerate(ds):
            if di not in used:
                tracks.append(dict(frames={fi: d["box"]}, scores=[d["score"]]))
    return tracks


def dense_track(tr, n, pad_frames=6):
    """Interpolate gaps, smooth, extend a few frames at both ends. -> {fi: box}"""
    fs = sorted(tr["frames"])
    arr = np.array([tr["frames"][f] for f in fs], np.float32)
    full = np.arange(max(0, fs[0] - pad_frames), min(n, fs[-1] + pad_frames + 1))
    out = np.stack([np.interp(full, fs, arr[:, k]) for k in range(4)], 1)
    # temporal smoothing (centered moving average) to avoid jitter
    k = 5
    if len(out) >= k:
        kern = np.ones(k) / k
        sm = np.stack([np.convolve(np.pad(out[:, j], (k // 2, k // 2), mode="edge"), kern, "valid") for j in range(4)], 1)
        out = sm
    return {int(f): out[i].tolist() for i, f in enumerate(full)}


# ------------------------------------------------------------------ blur
def blur_face(img, box, strength=1.0):
    x1, y1, x2, y2 = box
    fw, fh = x2 - x1, y2 - y1
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2 - fh * 0.06
    rx, ry = fw * 0.78, fh * 0.82          # generous ellipse: forehead/hair/chin
    m = int(max(rx, ry) * 0.6) + 8
    X1, Y1 = int(max(0, cx - rx - m)), int(max(0, cy - ry - m))
    X2, Y2 = int(min(W, cx + rx + m)), int(min(H, cy + ry + m))
    if X2 - X1 < 4 or Y2 - Y1 < 4:
        return
    roi = img[Y1:Y2, X1:X2].astype(np.float32)
    sigma = max(4.0, max(fw, fh) * 0.16) * strength
    # downscale-blur-upscale for a smooth, creamy blur (no blocky pixels)
    sm = cv2.resize(roi, (max(2, (X2 - X1) // 4), max(2, (Y2 - Y1) // 4)), interpolation=cv2.INTER_AREA)
    sm = cv2.GaussianBlur(sm, (0, 0), sigma / 4)
    bl = cv2.resize(sm, (X2 - X1, Y2 - Y1), interpolation=cv2.INTER_CUBIC)
    bl = cv2.GaussianBlur(bl, (0, 0), 2)
    yy, xx = np.mgrid[Y1:Y2, X1:X2].astype(np.float32)
    d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
    mask = np.clip((1.25 - d) / 0.5, 0, 1)            # feathered edge
    mask = mask * mask * (3 - 2 * mask)
    img[Y1:Y2, X1:X2] = (roi * (1 - mask[..., None]) + bl * mask[..., None]).astype(np.uint8)


def track_hits_point(tr, f, x, y, slack=-0.25):
    """Point within the box (negative slack = inner region only, so neighbours are not matched)."""
    for ff in (f - 1, f, f + 1):
        b = tr["frames"].get(ff)
        if b:
            mw, mh = (b[2] - b[0]) * slack, (b[3] - b[1]) * slack
            if b[0] - mw <= x <= b[2] + mw and b[1] - mh <= y <= b[3] + mh:
                return True
    return False


def skipped_tracks(tracks, pts):
    return {ti for ti, tr in enumerate(tracks) if any(track_hits_point(tr, f, x, y) for f, x, y in pts)}


def known_track(tr, old):
    """True if this track overlaps any previously reviewed track."""
    return any(track_hits_point(tr, f, x, y, 0.3) for t in old for f, x, y in t["pts"])


# ------------------------------------------------------------------ commands
def cmd_detect(names):
    os.makedirs(CACHE, exist_ok=True)
    det = SCRFD(MODEL)
    for s in SHOTS:
        if names and s["n"] not in names:
            continue
        frames = read_frames(shot_file(s["n"]))
        res = [det.detect(np.ascontiguousarray(f)) for f in frames]
        json.dump(res, open(os.path.join(CACHE, s["n"] + ".json"), "w"))
        print(s["n"], len(frames), "kare,", sum(len(r) for r in res), "tespit", flush=True)


def merged_dets(name):
    runs = [json.load(open(os.path.join(c, name + ".json"))) for c in CACHES if os.path.exists(os.path.join(c, name + ".json"))]
    out = []
    for fi in range(len(runs[0])):
        ds = [d for r in runs for d in r[fi]]
        if len(ds) > 1:
            b = np.array([d["box"] for d in ds], np.float32)
            sc = np.array([d["score"] for d in ds], np.float32)
            ds = [ds[i] for i in nms(b, sc, 0.4)]
        out.append(ds)
    return out


def load_tracks(name, min_len=3):
    dets = merged_dets(name)
    tracks = build_tracks(dets)
    out = []
    for tr in tracks:
        if len(tr["frames"]) < min_len and max(tr["scores"]) < 0.6:
            continue
        out.append(tr)
    return dets, out


NEW_ONLY = os.environ.get("NEW_ONLY") == "1"


def cmd_review(png):
    from PIL import Image, ImageDraw
    tiles = []
    for s in SHOTS:
        dets, tracks = load_tracks(s["n"])
        if not tracks:
            continue
        frames = read_frames(shot_file(s["n"]))
        old = json.load(open(os.path.join(WORK, "old_tracks.json"))).get(s["n"], []) if NEW_ONLY else []
        labels = json.load(open(LABELS)) if os.path.exists(LABELS) else {}
        skip = skipped_tracks(tracks, labels.get(s["n"], {}).get("skip_pts", []))
        for ti, tr in enumerate(tracks):
            if NEW_ONLY and (known_track(tr, old) or ti in skip):
                continue
            fs = sorted(tr["frames"])
            best = max(fs, key=lambda f: (tr["frames"][f][2] - tr["frames"][f][0]))
            x1, y1, x2, y2 = tr["frames"][best]
            m = (x2 - x1) * 0.6
            crop = Image.fromarray(frames[best]).crop((int(max(0, x1 - m)), int(max(0, y1 - m)),
                                                       int(min(W, x2 + m)), int(min(H, y2 + m)))).resize((150, 150))
            d = ImageDraw.Draw(crop)
            d.rectangle([0, 0, 150, 14], fill="black")
            d.text((2, 2), f"{s['n'][:3]}#{ti} n{len(fs)} {max(tr['scores']):.2f} w{int(x2 - x1)}", fill="yellow")
            tiles.append(crop)
    cols = 12
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 152, rows * 152), "black")
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % cols) * 152, (i // cols) * 152))
    sheet.save(png)
    print(len(tiles), "iz")


def cmd_blur():
    labels = json.load(open(LABELS)) if os.path.exists(LABELS) else {}
    outdir = os.path.join(WORK, "blur")
    os.makedirs(outdir, exist_ok=True)
    meta = json.load(open(os.path.join(WORK, "meta.json")))
    for s in SHOTS:
        name = s["n"]
        frames = read_frames(shot_file(name)).copy()
        n = len(frames)
        dets, tracks = load_tracks(name)
        skip = skipped_tracks(tracks, labels.get(name, {}).get("skip_pts", []))   # adults / false positives
        extra = labels.get(name, {}).get("extra", [])           # manual boxes [f0, f1, x1, y1, x2, y2]
        plan = {}
        for ti, tr in enumerate(tracks):
            if ti in skip:
                continue
            for f, b in dense_track(tr, n).items():
                plan.setdefault(f, []).append(b)
        for kfs in labels.get(name, {}).get("track_kf", []):    # manual keyframed boxes [[f, x1, y1, x2, y2], ...]
            kfs = sorted(kfs)
            fk = [k[0] for k in kfs]
            for f in range(max(0, fk[0]), min(n, fk[-1] + 1)):
                plan.setdefault(f, []).append([float(np.interp(f, fk, [k[j] for k in kfs])) for j in range(1, 5)])
        for f0, f1, x1, y1, x2, y2 in extra:
            for f in range(max(0, f0), min(n, f1 + 1)):
                plan.setdefault(f, []).append([x1, y1, x2, y2])
        for f, boxes in plan.items():
            for b in boxes:
                blur_face(frames[f], b)
        out = os.path.join(outdir, name + ".mp4")
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                              "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "fast", "-crf", "12",
                              "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
        p.stdin.write(frames.tobytes())
        p.stdin.close()
        p.wait()
        meta[name]["blur_file"] = out
        print(name, "bulaniklastirildi:", len(tracks) - len(skip), "iz +", len(extra), "elle", flush=True)
    json.dump(meta, open(os.path.join(WORK, "meta.json"), "w"), indent=1)


if __name__ == "__main__":
    c = sys.argv[1]
    if c == "detect":
        cmd_detect(set(sys.argv[2:]))
    elif c == "review":
        cmd_review(sys.argv[2])
    elif c == "blur":
        cmd_blur()
