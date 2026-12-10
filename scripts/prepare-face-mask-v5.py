"""Restore visible feature patches without confusing PNG alpha with empty pixels."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/images/zundamon/vtuber/expressions-v5'


def main():
    source = Image.open(ROOT / 'public/images/zundamon/vtuber/expressions-v3/faces.png').convert('RGBA')
    body = Image.open(ROOT / 'public/images/zundamon/vtuber/portrait-sheet-v1.png').convert('RGBA').crop((104, 0, 744, 724))
    original = np.asarray(body.crop((180, 235, 460, 425))).astype(float)
    red, green, blue = (original[:, :, i] for i in range(3))
    # Canvas round-trips translucent RGB with 1-unit rounding. A colour
    # tolerance protects those hair pixels, not every translucent skin pixel.
    hair = (green + 1 > (red - 1) * 1.03) & (green + 1 > (blue - 1) * 1.15)
    regions = Image.new('L', (280, 190))
    draw = ImageDraw.Draw(regions)
    draw.rounded_rectangle((16, 0, 126, 117), radius=12, fill=255)
    draw.rounded_rectangle((151, 0, 266, 117), radius=12, fill=255)
    draw.ellipse((94, 115, 191, 181), fill=255)
    soft = np.asarray(regions.filter(ImageFilter.GaussianBlur(2))).copy()
    soft[hair | (original[:, :, 3] == 0)] = 0
    soft[:6, :] = soft[-6:, :] = 0
    soft[:, :10] = soft[:, -10:] = 0
    atlas = Image.new('RGBA', source.size)
    contact = Image.new('RGB', (1280, 2000), '#f5f3eb')
    for row, name in enumerate(['normal', 'happy', 'angry', 'sad', 'fun']):
        for column in range(4):
            pixels = np.asarray(source.crop((column*280, row*190, (column+1)*280, (row+1)*190))).copy()
            pixels[:, :, 3] = np.minimum(pixels[:, :, 3], soft)
            pixels[pixels[:, :, 3] == 0, :3] = 0
            assert np.count_nonzero(pixels[:, :, 3] >= 128) > 1000, 'Empty expression'
            patch = Image.fromarray(pixels)
            atlas.alpha_composite(patch, (column*280, row*190))
            preview = body.copy()
            preview.alpha_composite(patch, (180, 235))
            small = preview.resize((320, 362))
            contact.paste(small, (column*320, row*400), small)
            ImageDraw.Draw(contact).text((column*320+10, row*400+368), f'{name} / {column}', fill='#203d31')
    OUT.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT / 'faces.png')
    Image.fromarray(soft).save(OUT / 'feature-mask.png')
    contact.save('/tmp/face-mask-v5-contact.png')


if __name__ == '__main__':
    main()
