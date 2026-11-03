#!/usr/bin/env python3
"""Render the Greek frass-benefits bubble-pop Reel.

The original infographic supplies the five callout panels. A clean generated
plate supplies the scene before they appear. Each panel is masked, scaled from
its own center, and eased into place on a deterministic 30 fps timeline.
"""

from __future__ import annotations

import math
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "public/images/social/frass-benefits-post-el.png"
CLEAN = ROOT / "public/images/social/frass-benefits-clean-el.png"
OUTPUT = ROOT / "public/videos/frass-benefits-reel-el.mp4"

WIDTH, HEIGHT = 1080, 1920
FPS = 30
DURATION = 9.5
ART_Y = 420
ART_SIZE = 1080

# Name, source-space rounded rectangle, reveal time. Coordinates are based on
# the immutable 1254 px square source.
PANELS = [
    ("natural_nutrition", (0, 236, 478, 500, 105), 1.00),
    ("healthier_soil", (0, 500, 455, 768, 92), 2.35),
    ("gradual_release", (0, 776, 455, 992, 86), 3.70),
    ("microbe_friendly", (872, 378, 1254, 700, 92), 5.05),
    ("closes_loop", (800, 698, 1254, 990, 92), 6.40),
]


def clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


def pop_scale(t: float, start: float, length: float = 0.42) -> tuple[float, float]:
    """Return (scale, opacity) for a quick overshooting pop."""
    p = clamp((t - start) / length)
    if p <= 0:
        return 0.0, 0.0
    # Ease-out-back: quick arrival, small friendly overshoot, then settle.
    c1 = 1.70158
    c3 = c1 + 1.0
    scale = 1.0 + c3 * (p - 1.0) ** 3 + c1 * (p - 1.0) ** 2
    return max(0.0, scale), clamp(p / 0.42)


def cover_blur(image: Image.Image) -> Image.Image:
    scale = max(WIDTH / image.width, HEIGHT / image.height)
    size = (math.ceil(image.width * scale), math.ceil(image.height * scale))
    layer = image.resize(size, Image.Resampling.LANCZOS)
    x = (layer.width - WIDTH) // 2
    y = (layer.height - HEIGHT) // 2
    layer = layer.crop((x, y, x + WIDTH, y + HEIGHT))
    layer = layer.filter(ImageFilter.GaussianBlur(38))
    shade = Image.new("RGBA", (WIDTH, HEIGHT), (24, 53, 23, 62))
    return Image.alpha_composite(layer.convert("RGBA"), shade)


def art_layer(image: Image.Image) -> Image.Image:
    square = image.resize((ART_SIZE, ART_SIZE), Image.Resampling.LANCZOS).convert("RGBA")
    # Feather the top and bottom edges into the full-canvas backdrop.
    alpha = Image.new("L", square.size, 255)
    px = alpha.load()
    feather = 22
    for y in range(feather):
        a = round(255 * (y / feather))
        for x in range(ART_SIZE):
            px[x, y] = a
            px[x, ART_SIZE - 1 - y] = a
    square.putalpha(alpha)
    return square


def build_panel_assets(source: Image.Image) -> list[dict]:
    assets = []
    for name, (x0, y0, x1, y1, radius), start in PANELS:
        pad = 16
        crop_box = (max(0, x0 - pad), max(0, y0 - pad), min(source.width, x1 + pad), min(source.height, y1 + pad))
        crop = source.crop(crop_box).convert("RGBA")
        mask = Image.new("L", crop.size, 0)
        draw = ImageDraw.Draw(mask)
        local_box = (x0 - crop_box[0], y0 - crop_box[1], x1 - crop_box[0], y1 - crop_box[1])
        draw.rounded_rectangle(local_box, radius=radius, fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(2.2))
        crop.putalpha(mask)
        assets.append({"name": name, "image": crop, "box": crop_box, "start": start})
    return assets


def composite_panel(frame: Image.Image, asset: dict, t: float) -> None:
    scale, opacity = pop_scale(t, asset["start"])
    if opacity <= 0.0:
        return

    panel = asset["image"]
    source_to_art = ART_SIZE / 1254.0
    settled_w = max(1, round(panel.width * source_to_art))
    settled_h = max(1, round(panel.height * source_to_art))
    settled = panel.resize((settled_w, settled_h), Image.Resampling.LANCZOS)

    w = max(1, round(settled_w * scale))
    h = max(1, round(settled_h * scale))
    animated = settled.resize((w, h), Image.Resampling.LANCZOS)
    if opacity < 1.0:
        alpha = animated.getchannel("A").point(lambda a: round(a * opacity))
        animated.putalpha(alpha)

    x0, y0, x1, y1 = asset["box"]
    center_x = ((x0 + x1) / 2) * source_to_art
    center_y = ART_Y + ((y0 + y1) / 2) * source_to_art
    x = round(center_x - w / 2)
    y = round(center_y - h / 2)

    # A restrained shadow reinforces the pop without changing the artwork.
    shadow_alpha = animated.getchannel("A").filter(ImageFilter.GaussianBlur(10))
    shadow = Image.new("RGBA", animated.size, (20, 42, 18, 0))
    shadow.putalpha(shadow_alpha.point(lambda a: round(a * 0.24)))
    frame.alpha_composite(shadow, (x + 4, y + 8))
    frame.alpha_composite(animated, (x, y))


def synthesize_pop_track(path: Path) -> None:
    sample_rate = 48_000
    total = int(DURATION * sample_rate)
    audio = np.zeros(total, dtype=np.float64)
    rng = np.random.default_rng(20261102)
    for _, _, start in PANELS:
        length = int(0.13 * sample_rate)
        n = np.arange(length)
        seconds = n / sample_rate
        envelope = np.exp(-seconds * 32.0) * np.sin(np.pi * np.minimum(seconds / 0.012, 1.0) / 2)
        tone = np.sin(2 * np.pi * (220.0 * seconds + 520.0 * seconds * seconds))
        noise = rng.normal(0, 1, length) * np.exp(-seconds * 55.0)
        pop = 0.21 * envelope * tone + 0.035 * envelope * noise
        offset = int(start * sample_rate)
        audio[offset : offset + length] += pop
    peak = max(1e-9, float(np.max(np.abs(audio))))
    audio = np.clip(audio / peak * 0.5, -1.0, 1.0)
    pcm = (audio * 32767).astype("<i2")
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(2)
        handle.setsampwidth(2)
        handle.setframerate(sample_rate)
        stereo = np.column_stack([pcm, pcm]).ravel().tobytes()
        handle.writeframes(stereo)


def render() -> None:
    for path in (SOURCE, CLEAN):
        if not path.exists():
            raise FileNotFoundError(path)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    source = Image.open(SOURCE).convert("RGB")
    clean = Image.open(CLEAN).convert("RGB")
    background = cover_blur(clean)
    clean_art = art_layer(clean)
    panels = build_panel_assets(source)

    frame_count = round(DURATION * FPS)
    with tempfile.TemporaryDirectory(prefix="frass-reel-") as tmp_name:
        tmp = Path(tmp_name)
        silent_video = tmp / "picture.mp4"
        pop_audio = tmp / "pops.wav"
        command = [
            "ffmpeg", "-nostdin", "-v", "error", "-y",
            "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
            "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(silent_video),
        ]
        encoder = subprocess.Popen(command, stdin=subprocess.PIPE)
        assert encoder.stdin is not None
        try:
            for index in range(frame_count):
                t = index / FPS
                frame = background.copy()
                frame.alpha_composite(clean_art, (0, ART_Y))
                for asset in panels:
                    composite_panel(frame, asset, t)
                encoder.stdin.write(frame.convert("RGB").tobytes())
        finally:
            encoder.stdin.close()
        if encoder.wait() != 0:
            raise RuntimeError("ffmpeg picture encode failed")

        synthesize_pop_track(pop_audio)
        subprocess.run(
            [
                "ffmpeg", "-nostdin", "-v", "error", "-y",
                "-i", str(silent_video), "-i", str(pop_audio),
                "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                "-movflags", "+faststart", str(OUTPUT),
            ],
            check=True,
        )

    print(OUTPUT)


if __name__ == "__main__":
    render()
