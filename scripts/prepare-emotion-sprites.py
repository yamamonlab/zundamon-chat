#!/usr/bin/env python3
"""Extract four blue-keyed poses per emotion, then normalize fixed RGBA cells.

Input JSON maps emotion names to source PNGs. Sources and QA intermediates belong
outside Git. Compose the output frames with game-sprite-atlas-pipeline's composer.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

MOTIONS = ('normal', 'happy', 'angry', 'sad', 'fun')
CELL = (512, 768)


def remove_blue(image):
    rgb = np.asarray(image.convert('RGB'), dtype=np.float32)
    delta = rgb[:, :, 2] - np.maximum(rgb[:, :, 0], rgb[:, :, 1])
    alpha = np.where(delta > 30, np.clip(1 - delta / 255, 0, 1), 1)
    alpha[alpha < 0.12] = 0
    safe = np.maximum(alpha, 0.01)
    clean = rgb.copy()
    clean[:, :, 2] -= (1 - alpha) * 255
    clean /= safe[:, :, None]
    rgba = np.dstack((np.clip(clean, 0, 255), alpha * 255)).astype('uint8')
    rgba[alpha == 0, :3] = 0
    return Image.fromarray(rgba)


def visible_frame(cell):
    pixels = np.asarray(cell).copy()
    labels, count = ndimage.label(pixels[:, :, 3] > 30)
    areas = np.bincount(labels.ravel())
    keep = areas >= 16
    keep[0] = False
    if not count or areas[1:].max() < 5000:
        raise ValueError('Missing substantial character component')
    pixels[~keep[labels]] = 0
    result = Image.fromarray(pixels)
    bbox = result.getbbox()
    if not bbox or bbox[0] == 0 or bbox[2] == cell.width:
        raise ValueError('Character crosses cell boundary; inspect source')
    # Hair-to-foot span excludes raised hands when stabilizing character scale.
    green = (pixels[:, :, 1] > pixels[:, :, 0] * 1.07) & (pixels[:, :, 1] > pixels[:, :, 2] * 1.07)
    green &= pixels[:, :, 3] > 128
    rows = np.flatnonzero(green[:cell.height // 2].sum(axis=1) > 8)
    hair_top = int(rows[0]) if len(rows) else bbox[1]
    return result.crop(bbox), bbox[3] - hair_top, bbox


def extract(path):
    with Image.open(path) as source:
        image = remove_blue(source)
    # Generated grids can be slightly off-center. Split at the quietest gap,
    # rather than cutting a hair tip that extends above the mathematical half.
    alpha = np.asarray(image)[:, :, 3]
    middle = image.height // 2
    gap = middle - 20 + int(np.argmin((alpha > 30).sum(axis=1)[middle - 20:middle + 20]))
    boundaries = (0, gap, image.height)
    frames = []
    for row in range(2):
        for column in range(2):
            box = (column * image.width // 2, boundaries[row],
                   (column + 1) * image.width // 2, boundaries[row + 1])
            frames.append(visible_frame(image.crop(box)))
    return frames


def normalize(frames):
    scale = min(640 / max(span for _, span, _ in frames),
                min(480 / image.width for image, _, _ in frames),
                min(728 / image.height for image, _, _ in frames))
    output = []
    for frame, _, _ in frames:
        resized = frame.resize((round(frame.width * scale), round(frame.height * scale)), Image.Resampling.LANCZOS)
        cell = Image.new('RGBA', CELL)
        cell.alpha_composite(resized, ((CELL[0] - resized.width) // 2, CELL[1] - 24 - resized.height))
        output.append(cell)
    return output, scale


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources', type=Path, required=True)
    parser.add_argument('--frames-dir', type=Path, required=True)
    parser.add_argument('--report', type=Path, required=True)
    args = parser.parse_args()
    sources = json.loads(args.sources.read_text())
    report = {}
    for motion in MOTIONS:
        path = Path(sources[motion])
        frames = extract(path)
        normalized, scale = normalize(frames)
        target = args.frames_dir / motion
        target.mkdir(parents=True, exist_ok=True)
        for index, frame in enumerate(normalized):
            frame.save(target / f'{index:02d}.png')
        report[motion] = {'sourceSha256': hashlib.sha256(path.read_bytes()).hexdigest(),
                          'scale': scale, 'sourceBoxes': [list(box) for _, _, box in frames]}
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
