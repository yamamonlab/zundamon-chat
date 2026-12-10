"""Extract the approved generated happy sheet; no original portrait is reused."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public/images/zundamon/vtuber/expressions-v5"
SIZE = (640, 724)


def keyed_source():
    rgb = np.array(Image.open(ASSETS / "happy-source.png").convert("RGB"))
    values = rgb.astype(float)
    excess = np.minimum(values[:, :, 0], values[:, :, 2]) - values[:, :, 1]
    alpha = np.clip((90 - excess) / 50, 0, 1)
    # Despill only chroma-contaminated boundary pixels, never green hair.
    edge = (alpha > 0) & (excess > 30)
    for channel in (0, 2):
        values[:, :, channel][edge] -= excess[edge] - 15
    rgba = np.dstack((np.clip(values, 0, 255).astype("uint8"),
                      (alpha * 255).astype("uint8")))
    rgba[rgba[:, :, 3] == 0] = 0
    return Image.fromarray(rgba)


def extract_frames(source):
    # Visible-component valleys, NOT equal-width grid slicing. The touching
    # first two shoulders are discarded later in favour of independent frame 2.
    bounds = (47, 563, 1084, 1610, 2128)
    frames = []
    for left, right in zip(bounds, bounds[1:]):
        crop = source.crop((left, 0, right, source.height))
        bbox = crop.getbbox()
        assert bbox is not None
        crop = crop.crop(bbox)
        scale = 708 / crop.height
        crop = crop.resize((round(crop.width * scale), 708), Image.Resampling.LANCZOS)
        frame = Image.new("RGBA", SIZE)
        frame.alpha_composite(crop, ((640 - crop.width) // 2, 16))
        frames.append(frame)
    return frames


def stabilize(frames):
    base = frames[2]
    mask = Image.new("L", SIZE)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((206, 266, 300, 349), fill=255)
    draw.ellipse((340, 266, 435, 349), fill=255)
    draw.ellipse((285, 352, 355, 410), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(2))
    result = []
    for frame in frames:
        rgba = np.array(Image.composite(frame, base, mask)).astype(int)
        excess = np.minimum(rgba[:, :, 0], rgba[:, :, 2]) - rgba[:, :, 1]
        spill = np.maximum(excess - 30, 0)
        rgba[:, :, 0] -= spill
        rgba[:, :, 2] -= spill
        rgba[rgba[:, :, 3] == 0] = 0
        result.append(Image.fromarray(np.clip(rgba, 0, 255).astype("uint8")))
    return result


def finish_frame(frame):
    # Match the original runtime body silhouette width/height, after stabilizing.
    crop = frame.crop(frame.getbbox()).resize((560, 708), Image.Resampling.LANCZOS)
    normalized = Image.new("RGBA", SIZE)
    normalized.paste(crop, (39, 16))
    rgba = np.array(normalized)
    solid = Image.fromarray((rgba[:, :, 3] >= 240).astype("uint8") * 255)
    interior = np.array(solid.filter(ImageFilter.MinFilter(7))) > 0
    rgb = rgba[:, :, :3].astype(int)
    # Limit correction to a three-pixel boundary ring. Cyan shading deeper in
    # the generated hair is artwork, not a removable background matte.
    chroma = (rgb[:, :, 2] > rgb[:, :, 0] + 12) | (
        np.minimum(rgb[:, :, 0], rgb[:, :, 2]) > rgb[:, :, 1] + 8)
    pending = (rgba[:, :, 3] > 0) & ~interior & chroma
    offsets = sorted(((dx, dy) for dx in range(-8, 9) for dy in range(-8, 9)),
                     key=lambda p: p[0] ** 2 + p[1] ** 2)
    for dx, dy in offsets:
        valid = np.roll(interior, (dy, dx), axis=(0, 1)) & pending
        rgba[:, :, :3][valid] = np.roll(rgb, (dy, dx), axis=(0, 1))[valid]
        pending[valid] = False
    # Resampling and nearest-interior copying can reintroduce a few chroma
    # pixels. Enforce the same output cap after all colour operations.
    output = rgba[:, :, :3].astype(int)
    spill = np.maximum(np.minimum(output[:, :, 0], output[:, :, 2])
                       - output[:, :, 1] - 30, 0)
    output[:, :, 0] -= spill
    output[:, :, 2] -= spill
    rgba[:, :, :3] = np.clip(output, 0, 255).astype("uint8")
    rgba[rgba[:, :, 3] == 0] = 0
    return Image.fromarray(rgba)


def main():
    frames = [finish_frame(frame) for frame in stabilize(extract_frames(keyed_source()))]
    atlas = Image.new("RGBA", (2560, 724))
    contact = Image.new("RGB", (2560, 754), "#e8e4db")
    dark_contact = Image.new("RGB", (2560, 754), "#172326")
    labels = ("eyes open / mouth closed", "eyes open / mouth open",
              "eyes closed / mouth closed", "eyes closed / mouth open")
    for index, frame in enumerate(frames):
        atlas.paste(frame, (index * 640, 0))
        contact.paste(frame, (index * 640, 30), frame)
        dark_contact.paste(frame, (index * 640, 30), frame)
        ImageDraw.Draw(contact).text((index * 640 + 20, 10), labels[index], fill="black")
        ImageDraw.Draw(dark_contact).text((index * 640 + 20, 10), labels[index], fill="white")
    atlas.save(ASSETS / "happy-bust.png")
    contact.save("/tmp/happy-bust-v5-contact.png")
    dark_contact.save("/tmp/happy-bust-v5-contact-dark.png")
    previews = []
    for frame in frames:
        preview = Image.new("RGB", SIZE, "#e8e4db")
        preview.paste(frame, (0, 0), frame)
        previews.append(preview)
    previews[0].save("/tmp/happy-bust-v5.gif", save_all=True,
                     append_images=previews[1:], duration=500, loop=0)
    print("Created 2560x724 atlas; shared generated body; 4 face states")


if __name__ == "__main__":
    main()
