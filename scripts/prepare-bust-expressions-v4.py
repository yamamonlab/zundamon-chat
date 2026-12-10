"""Restrict registered v3 patches to facial features; protect original hair."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/images/zundamon/vtuber/expressions-v4'

def main():
    source = Image.open(ROOT / 'public/images/zundamon/vtuber/expressions-v3/faces.png').convert('RGBA')
    body = Image.open(ROOT / 'public/images/zundamon/vtuber/portrait-sheet-v1.png').convert('RGBA').crop((104, 0, 744, 724))
    original = np.asarray(body.crop((180, 235, 460, 425))).astype(float)
    hair = (original[:, :, 1] > original[:, :, 0] * 1.03) & (original[:, :, 1] > original[:, :, 2] * 1.15)
    # Preserve translucent source edges too: Canvas unpremultiplication can
    # round their RGB across the hair threshold used by browser validation.
    protected = Image.fromarray(((hair | (original[:, :, 3] < 255)) * 255).astype('uint8'))
    regions = Image.new('L', (280, 190))
    draw = ImageDraw.Draw(regions)
    draw.rounded_rectangle((16, 0, 126, 117), radius=12, fill=255)
    draw.rounded_rectangle((151, 0, 266, 117), radius=12, fill=255)
    draw.ellipse((94, 115, 191, 181), fill=255)
    soft = np.asarray(regions.filter(ImageFilter.GaussianBlur(2))).copy()
    soft[np.asarray(protected) > 0] = 0
    # Hard guard around the entire patch: never feather generated hair into v1.
    soft[:6, :] = 0
    soft[-6:, :] = 0
    soft[:, :10] = 0
    soft[:, -10:] = 0
    mask = Image.fromarray(soft)
    atlas = Image.new('RGBA', source.size)
    contact = Image.new('RGB', (1280, 2000), '#f5f3eb')
    for row, name in enumerate(['normal', 'happy', 'angry', 'sad', 'fun']):
        for column in range(4):
            patch = source.crop((column*280, row*190, (column+1)*280, (row+1)*190))
            pixels = np.asarray(patch).copy()
            pixels[:, :, 3] = np.minimum(pixels[:, :, 3], soft)
            pixels[pixels[:, :, 3] == 0, :3] = 0
            patch = Image.fromarray(pixels)
            atlas.alpha_composite(patch, (column*280, row*190))
            preview = body.copy()
            preview.alpha_composite(patch, (180, 235))
            small = preview.resize((320, 362))
            contact.paste(small, (column*320, row*400), small)
            ImageDraw.Draw(contact).text((column*320+10, row*400+368), f'{name} / {column}', fill='#203d31')
    OUT.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT / 'faces.png')
    mask.save(OUT / 'feature-mask.png')
    contact.save('/tmp/bust-expressions-v4-contact.png')

if __name__ == '__main__':
    main()
