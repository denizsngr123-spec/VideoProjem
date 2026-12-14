"""Her plani (shot) kesip hizini, kadrajini ve rengini ayarlayarak ara dosyaya yazar."""
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from config import SHOTS, SRC_DIR, WORK, MARGIN, W, H, FPS

GRADE = ("eq=contrast=1.07:saturation=1.32:gamma=0.97,"
         "curves=master='0/0 0.25/0.21 0.5/0.5 0.78/0.83 1/1',"
         "unsharp=5:5:0.45:5:5:0.0")


def probe(path):
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=r_frame_rate:format=duration", "-of", "json", path])
    j = json.loads(out)
    num, den = j["streams"][0]["r_frame_rate"].split("/")
    return float(j["format"]["duration"]), float(num) / float(den)


def render(s):
    src = os.path.join(SRC_DIR, s["src"] + ".mp4")
    dur_src, fps_src = probe(src)
    sp = s["speed"]
    pre = min(MARGIN, s["tin"] / sp)                       # output seconds available before
    a = s["tin"] - pre * sp
    want_end = s["tin"] + (s["dur"] + MARGIN) * sp
    b = min(want_end, dur_src - 0.05)
    nframes = int(round((b - a) / sp * FPS))

    z, cx, cy = s["zoom"], s["cx"], s["cy"]
    cw, ch = W / z, H / z
    x = (W - cw) * cx
    y = (H - ch) * cy
    vf = [f"scale={W}:{H}:flags=lanczos", f"setpts=(PTS-STARTPTS)/{sp}"]
    if fps_src * sp < FPS - 1:      # need new frames -> motion interpolation
        vf.append(f"minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1")
    else:
        vf.append(f"fps={FPS}")
    vf.append(f"crop={cw:.2f}:{ch:.2f}:{x:.2f}:{y:.2f}")
    vf.append(f"scale={W}:{H}:flags=lanczos")
    vf.append(GRADE)
    out = os.path.join(WORK, s["n"] + ".mp4")
    cmd = ["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-t", f"{b - a + 0.1:.3f}", "-i", src,
           "-vf", ",".join(vf), "-an", "-frames:v", str(nframes),
           "-c:v", "libx264", "-preset", "fast", "-crf", "12", "-pix_fmt", "yuv420p", out]
    subprocess.run(cmd, check=True)
    meta = dict(name=s["n"], file=out, pre=pre, frames=nframes)
    print(f"{s['n']}: src {a:.2f}-{b:.2f} speed {sp} pre {pre:.2f}s frames {nframes}", flush=True)
    return meta


if __name__ == "__main__":
    os.makedirs(WORK, exist_ok=True)
    only = set(sys.argv[1:])
    todo = [s for s in SHOTS if not only or s["n"] in only]
    with ThreadPoolExecutor(4) as ex:
        metas = list(ex.map(render, todo))
    mpath = os.path.join(WORK, "meta.json")
    allm = json.load(open(mpath)) if os.path.exists(mpath) else {}
    for m in metas:
        allm[m["name"]] = m
    json.dump(allm, open(mpath, "w"), indent=1)
