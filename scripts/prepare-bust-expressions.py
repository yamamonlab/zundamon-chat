"""Deterministic, registered face-only patches; never rewrite the original body."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--sources', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--contact', type=Path, required=True)
    args = parser.parse_args()
    sources = json.loads(args.sources.read_text())
    width, height = 280, 190
    atlas = Image.new('RGBA', (width * 4, height * 5))
    contact = Image.new('RGB', (640 * 4, 760 * 5), '#f5f3eb')
    base = Image.open(sources['normal']).convert('RGBA').crop((104, 0, 744, 724))
    yy, xx = np.mgrid[:height, :width]
    mask = Image.fromarray((np.minimum.reduce([xx, yy, width-1-xx, height-1-yy]).clip(0, 6) / 6 * 255).astype('uint8'))
    for row, name in enumerate(['normal', 'happy', 'angry', 'sad', 'fun']):
        image = Image.open(sources[name]).convert('RGBA').resize((2172, 724))
        for column in range(4):
            offset = 671 if column % 2 else 0
            patch = image.crop((284 + offset, 235, 564 + offset, 425))
            if column >= 2:
                patch.paste(image.crop((1622, 235, 1902, 352)), (0, 0))
            patch.putalpha(mask)
            atlas.alpha_composite(patch, (column * width, row * height))
            preview = base.copy()
            preview.alpha_composite(patch, (180, 235))
            contact.paste(preview, (column * 640, row * 760), preview)
            ImageDraw.Draw(contact).text((column * 640 + 12, row * 760 + 730),
                f'{name} / mouth {"open" if column % 2 else "closed"} / eyes {"closed" if column >= 2 else "open"}', fill='#203d31')
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.contact.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(args.out)
    contact.save(args.contact)

if __name__ == '__main__':
    main()
