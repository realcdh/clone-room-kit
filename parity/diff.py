"""Pixel and structure parity between reference and build screenshots.

For each state/viewport pair it reports:
  pixel_match  share of pixels whose YIQ colour distance is under the threshold
               (same idea as pixelmatch's default 0.1 threshold)
  edge_match   share of reference edge pixels that also have an edge within 1 px
               in the build (catches layout/typography drift that a
               flat colour metric hides)
and writes a red heatmap of mismatching pixels.

    python3 parity/diff.py parity/out --ref ref --build build --json parity/out/report.json
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

MAX_YIQ = 35215.0


def load(p):
    return np.asarray(Image.open(p).convert("RGB"), dtype=np.float64)


def yiq_delta(a, b):
    r, g, b_ = (a - b).transpose(2, 0, 1)
    y = r * 0.29889531 + g * 0.58662247 + b_ * 0.11448223
    i = r * 0.59597799 - g * 0.27417610 - b_ * 0.32180189
    q = r * 0.21147017 - g * 0.52261711 + b_ * 0.31114694
    return (0.5053 * y * y + 0.299 * i * i + 0.1957 * q * q) / MAX_YIQ


def edges_arr(rgb):
    g = Image.fromarray(rgb.astype(np.uint8)).convert("L").filter(ImageFilter.FIND_EDGES)
    return np.asarray(g) > 40


def compare(ref, build, heat_path, threshold=0.1, ignore=None):
    a, b = load(ref), load(build)
    for x0, y0, x1, y1 in ignore or []:
        a[y0:y1, x0:x1] = 245
        b[y0:y1, x0:x1] = 245
    h = min(a.shape[0], b.shape[0])
    w = min(a.shape[1], b.shape[1])
    a, b = a[:h, :w], b[:h, :w]
    bad = yiq_delta(a, b) > threshold * threshold
    pixel_match = 1 - bad.mean()
    ea = edges_arr(a)
    eb = Image.fromarray((edges_arr(b) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))
    eb = np.asarray(eb) > 0
    edge_match = float((ea & eb).sum() / max(ea.sum(), 1))
    heat = (a * 0.35).astype(np.uint8)
    heat[bad] = [230, 30, 30]
    Image.fromarray(heat).save(heat_path)
    return {"pixel_match": round(float(pixel_match), 4), "edge_match": round(edge_match, 4),
            "mismatch_px": int(bad.sum()), "size": [w, h]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dir")
    ap.add_argument("--ref", default="ref")
    ap.add_argument("--build", default="build")
    ap.add_argument("--json")
    ap.add_argument("--ignore", action="append", default=[],
                    help="viewport:x0,y0,x1,y1 region excluded in both images (site chrome, not the app)")
    a = ap.parse_args()
    ignore = {}
    for spec in a.ignore:
        vp, box = spec.split(":")
        ignore.setdefault(vp, []).append(tuple(int(v) for v in box.split(",")))
    d = Path(a.dir)
    rows = {}
    for r in sorted(d.glob(f"{a.ref}_*.png")):
        key = r.name[len(a.ref) + 1:-4]
        b = d / f"{a.build}_{key}.png"
        if not b.exists():
            continue
        vp = key.rsplit("_", 1)[-1]
        rows[key] = compare(r, b, d / f"heat_{a.build}_{key}.png", ignore=ignore.get(vp))
        print(f"{key:28s} pixel {rows[key]['pixel_match']:.2%}  edge {rows[key]['edge_match']:.2%}")
    if rows:
        pm = sum(v["pixel_match"] for v in rows.values()) / len(rows)
        em = sum(v["edge_match"] for v in rows.values()) / len(rows)
        rows["_mean"] = {"pixel_match": round(pm, 4), "edge_match": round(em, 4)}
        print(f"{'MEAN':28s} pixel {pm:.2%}  edge {em:.2%}")
    if a.json:
        Path(a.json).write_text(json.dumps(rows, indent=2))


if __name__ == "__main__":
    main()
