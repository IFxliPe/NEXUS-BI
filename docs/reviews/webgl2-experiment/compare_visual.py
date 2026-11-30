"""Pixel comparison between the Canvas 2D and WebGL2 renderings of the sphere.
Both PNGs come from the real canvases (RGBA), composited here over #0B0D12.
Usage: python -I compare_visual.py <shots-dir> <out-dir>"""
import json
import os
import sys

import cv2
import numpy as np

shots, out_dir = sys.argv[1], sys.argv[2]
os.makedirs(out_dir, exist_ok=True)
PAGE = np.array([0x12, 0x0D, 0x0B], dtype=np.float32)  # BGR


def load(path):
    img = cv2.imread(path, cv2.IMREAD_UNCHANGED).astype(np.float32)
    if img.shape[2] == 4:
        a = img[..., 3:4] / 255.0
        img = img[..., :3] + PAGE * (1 - a) if False else img[..., :3] * a + PAGE * (1 - a)
    return img


def luminance(img):
    return 0.114 * img[..., 0] + 0.587 * img[..., 1] + 0.299 * img[..., 2]


report = []
for count, size in ((16000, 736), (8000, 480), (3500, 320)):
    for label in ("static", "motion"):
        a = load(os.path.join(shots, f"canvas2d_{count}_{label}.png"))
        b = load(os.path.join(shots, f"webgl2_{count}_{label}.png"))
        if a.shape != b.shape:
            report.append({"count": count, "mode": label, "error": f"size mismatch {a.shape} vs {b.shape}"})
            continue
        diff = np.abs(a - b)
        mean_abs = float(diff.mean())
        mse = float(((a - b) ** 2).mean())
        psnr = float(10 * np.log10(255.0**2 / mse)) if mse > 0 else float("inf")
        la, lb = luminance(a), luminance(b)
        # Ignore the (identical) background when judging how much of the picture differs.
        lit = (la > 24) | (lb > 24)
        pct_diff = float((diff.max(axis=2)[lit] > 40).mean() * 100) if lit.any() else 0.0
        corr = float(np.corrcoef(la.ravel(), lb.ravel())[0, 1])
        report.append(
            {
                "count": count,
                "size": size,
                "mode": label,
                "meanAbsDiff_0_255": round(mean_abs, 3),
                "psnr_dB": round(psnr, 1),
                "luminanceCorrelation": round(corr, 4),
                "litPixelsDifferingMoreThan40": round(pct_diff, 1),
                "totalBrightnessRatio_webgl_over_canvas": round(float(lb.sum() / la.sum()), 3),
            }
        )
        amplified = np.clip(diff * 4, 0, 255)
        tile = np.hstack([a, np.full((a.shape[0], 6, 3), 60, np.float32), b, np.full((a.shape[0], 6, 3), 60, np.float32), amplified])
        cv2.imwrite(os.path.join(out_dir, f"compare_{count}_{label}.png"), tile.astype(np.uint8))

print(json.dumps(report, indent=2))
with open(os.path.join(out_dir, "visual-report.json"), "w") as handle:
    json.dump(report, handle, indent=2)
