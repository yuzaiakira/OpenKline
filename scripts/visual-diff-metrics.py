#!/usr/bin/env python3
"""Create a local before/after image comparison for OpenKline captures."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps


def load_pair(first_path: Path, second_path: Path) -> tuple[Image.Image, Image.Image]:
    first = Image.open(first_path).convert("RGB")
    second = Image.open(second_path).convert("RGB")
    if first.size != second.size:
        size = (min(first.width, second.width), min(first.height, second.height))
        first = ImageOps.fit(first, size, method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
        second = ImageOps.fit(second, size, method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
    return first, second


def image_metrics(first: Image.Image, second: Image.Image) -> dict[str, float | int]:
    left = np.asarray(first, dtype=np.float64)
    right = np.asarray(second, dtype=np.float64)
    delta = np.abs(left - right)
    gray_left = np.asarray(first.convert("L"), dtype=np.float64)
    gray_right = np.asarray(second.convert("L"), dtype=np.float64)
    mean_left = gray_left.mean()
    mean_right = gray_right.mean()
    variance_left = gray_left.var()
    variance_right = gray_right.var()
    covariance = ((gray_left - mean_left) * (gray_right - mean_right)).mean()
    c1 = 6.5025
    c2 = 58.5225
    ssim = ((2 * mean_left * mean_right + c1) * (2 * covariance + c2)) / ((mean_left**2 + mean_right**2 + c1) * (variance_left + variance_right + c2))
    return {
        "width": first.width,
        "height": first.height,
        "ssim_global": round(float(ssim), 6),
        "mean_absolute_channel_error": round(float(delta.mean()), 4),
        "normalized_rgb_distance": round(float(np.sqrt((delta**2).mean()) / 255), 6),
        "changed_pixel_fraction_over_12": round(float((delta.max(axis=2) > 12).mean()), 6),
    }


def side_by_side(first: Image.Image, second: Image.Image) -> Image.Image:
    bar = 30
    canvas = Image.new("RGB", (first.width + second.width, max(first.height, second.height) + bar), "#17211c")
    canvas.paste(first, (0, bar))
    canvas.paste(second, (first.width, bar))
    draw = ImageDraw.Draw(canvas)
    draw.text((10, 8), "Before", fill="#e8f1eb")
    draw.text((first.width + 10, 8), "After", fill="#e8f1eb")
    return canvas


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path, help="first local screenshot")
    parser.add_argument("after", type=Path, help="second local screenshot")
    parser.add_argument("--output", type=Path, default=Path("artifacts/visual-diff"), help="directory for the comparison and metrics")
    args = parser.parse_args()
    first_path = args.before.resolve()
    second_path = args.after.resolve()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    first, second = load_pair(first_path, second_path)
    comparison_path = output / "before-after.png"
    metrics_path = output / "metrics.json"
    side_by_side(first, second).save(comparison_path)
    report = {
        "before": str(first_path),
        "after": str(second_path),
        "comparison": str(comparison_path),
        "metrics": image_metrics(first, second),
    }
    metrics_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"comparison": str(comparison_path), "metrics": str(metrics_path), "result": report["metrics"]}, indent=2))


if __name__ == "__main__":
    main()
