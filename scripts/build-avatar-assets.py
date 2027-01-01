"""Build ZenNat live-avatar assets from the existing Pexels footage.

Outputs:
  public/avatar/poses/<id>.jpg   - cleaned gesture poses (mouth area inpainted)
  public/avatar/mouth/<id>.png   - transparent lip/viseme sprites
  public/avatar/manifest.json    - pose mouth anchors used by the renderer

Run from the project root:
  python scripts/build-avatar-assets.py

Requires: pillow, numpy, imageio-ffmpeg (extracts frames from the source clip).
"""
from __future__ import annotations

import json
import math
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
SOURCE_VIDEO = ROOT / "public" / "interviewer-zennat-speaking.mp4"
OUT_POSES = ROOT / "public" / "avatar" / "poses"
OUT_MOUTH = ROOT / "public" / "avatar" / "mouth"
OUT_DIR = ROOT / "public" / "avatar"

# Source frames are cropped identically to the old square avatar (560x560 from
# 1280x720, centred on ZenNat) then resized to 640x640 for crisp retina output.
CROP_BOX = (360, 50, 920, 610)
WORK_SIZE = 640

# Poses chosen for their distinct, purposeful hand gestures. Mouth centres are
# in the 640x640 coordinate space (measured from the lip mask on each frame).
POSES = [
    {
        "id": "greet",
        "time": 0.25,
        "label": "Warm greeting",
        "mouth": {"cx": 323.5, "cy": 155.5, "width": 47.0},
    },
    {
        "id": "explain",
        "time": 1.4,
        "label": "Open-hand explanation",
        "mouth": {"cx": 321.2, "cy": 177.5, "width": 43.5},
    },
    {
        "id": "ask",
        "time": 3.8,
        "label": "Asking a question",
        "mouth": {"cx": 313.9, "cy": 150.5, "width": 47.8},
    },
    {
        "id": "emphasis",
        "time": 4.4,
        "label": "Making a key point",
        "mouth": {"cx": 320.0, "cy": 147.0, "width": 46.0},
    },
    {
        "id": "settle",
        "time": 9.2,
        "label": "Calm wrap-up",
        "mouth": {"cx": 320.5, "cy": 169.0, "width": 47.0},
    },
]


def extract_frame(time_s: float) -> Image.Image:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    raw = subprocess.run(
        [
            ffmpeg,
            "-ss",
            f"{time_s:.3f}",
            "-i",
            str(SOURCE_VIDEO),
            "-frames:v",
            "1",
            "-f",
            "image2pipe",
            "-vcodec",
            "png",
            "-",
        ],
        capture_output=True,
        check=True,
    ).stdout
    import io

    frame = Image.open(io.BytesIO(raw)).convert("RGB")
    crop = frame.crop(CROP_BOX).resize((WORK_SIZE, WORK_SIZE), Image.Resampling.LANCZOS)
    return crop


def _ellipse_mask(w: int, h: int, cx: float, cy: float, rx: float, ry: float) -> np.ndarray:
    yy, xx = np.mgrid[0:h, 0:w]
    d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
    return np.clip((1.0 - d) * 2.2, 0.0, 1.0)


def inpaint_mouth(image: Image.Image, mouth: dict) -> Image.Image:
    """Remove the original moving mouth and diffuse surrounding skin over it."""
    arr = np.asarray(image).astype(np.float32)
    h, w, _ = arr.shape
    cx = mouth["cx"]
    cy = mouth["cy"]
    mw = mouth["width"]
    rx = mw * 0.68
    ry = max(mw * 0.56, 24.0)

    mask = _ellipse_mask(w, h, cx, cy, rx, ry) > 0.02
    # Only work on a padded patch for speed.
    pad = 14
    x0 = max(1, int(cx - rx - pad))
    x1 = min(w - 1, int(cx + rx + pad))
    y0 = max(1, int(cy - ry - pad))
    y1 = min(h - 1, int(cy + ry + pad))
    patch = arr[y0:y1, x0:x1].copy()
    local_mask = mask[y0:y1, x0:x1]
    ph, pw, _ = patch.shape
    yy, xx = np.mgrid[0:ph, 0:pw]
    lcx = cx - x0
    lcy = cy - y0

    # Initial fill: smooth interpolation of the skin above and below the mouth.
    top = patch[1, :, :]
    bottom = patch[-2, :, :]
    ty = np.clip((yy - 1) / max(1, ph - 2), 0, 1)[..., None]
    vertical = top[None, :, :] * (1 - ty) + bottom[None, :, :] * ty
    left = patch[:, 1, :]
    right = patch[:, -2, :]
    tx = np.clip((xx - 1) / max(1, pw - 2), 0, 1)[..., None]
    horizontal = left[:, None, :] * (1 - tx) + right[:, None, :] * tx
    patch[local_mask] = (0.55 * vertical + 0.45 * horizontal)[local_mask]

    # Diffuse the fill so it blends seamlessly with real skin texture at the rim.
    for _ in range(420):
        padded = np.pad(patch, ((1, 1), (1, 1), (0, 0)), mode="edge")
        avg = (
            padded[:-2, 1:-1]
            + padded[2:, 1:-1]
            + padded[1:-1, :-2]
            + padded[1:-1, 2:]
        ) * 0.25
        patch[local_mask] = avg[local_mask]

    # Restore a little natural skin grain so the patch is not plastic-smooth.
    rng = np.random.default_rng(7 + int(cx))
    grain = rng.normal(0.0, 1.35, size=(ph, pw, 1)).astype(np.float32)
    patch = np.clip(patch + grain * local_mask[..., None], 0, 255)

    # Feather the patch edge over the source image.
    feather = _ellipse_mask(w, h, cx, cy, rx + 3.0, ry + 3.0)[y0:y1, x0:x1]
    region = arr[y0:y1, x0:x1]
    arr[y0:y1, x0:x1] = region * (1 - feather[..., None]) + patch * feather[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


# --- Mouth sprite renderer -------------------------------------------------

SS = 4  # supersampling factor
SPRITE_W, SPRITE_H = 256, 192
CX, CY = SPRITE_W * SS / 2, SPRITE_H * SS / 2
BASE_W = 128 * SS  # mouth width at rest in supersampled pixels

# Lip palette sampled from ZenNat's actual footage.
UPPER_DARK = (146, 63, 79)
UPPER_LIGHT = (185, 103, 119)
LOWER_DARK = (166, 77, 96)
LOWER_LIGHT = (202, 122, 138)
LIP_OUTLINE = (106, 38, 57)
CAVITY_DARK = (36, 8, 16)
CAVITY_MID = (73, 17, 31)
TEETH_LIGHT = (245, 239, 232)
TEETH_SHADE = (204, 193, 184)
TONGUE = (158, 72, 90)


def bezier_y(points: list[tuple[float, float]], x: float) -> float:
    """Simple smooth interpolation over sampled points (sorted by x)."""
    if x <= points[0][0]:
        return points[0][1]
    if x >= points[-1][0]:
        return points[-1][1]
    for i in range(len(points) - 1):
        x0, y0 = points[i]
        x1, y1 = points[i + 1]
        if x0 <= x <= x1:
            t = (x - x0) / (x1 - x0) if x1 != x0 else 0.0
            return y0 + (y1 - y0) * t
    return points[-1][1]


def make_mouth_sprite(name: str, params: dict) -> Image.Image:
    open_amt = float(params.get("open", 0.0))
    wide = float(params.get("wide", 1.0))
    round_amt = float(params.get("round", 0.0))
    smile = float(params.get("smile", 0.1))
    press = float(params.get("press", 0.0))
    teeth = float(params.get("teeth", 0.0))
    tongue = float(params.get("tongue", 0.0))

    img = Image.new("RGBA", (SPRITE_W * SS, SPRITE_H * SS), (0, 0, 0, 0))

    W = BASE_W * wide * (1.0 - 0.3 * round_amt)
    hw = W / 2
    open_h = BASE_W * 0.34 * open_amt * (1.0 - 0.18 * round_amt)
    up_base = BASE_W * (0.115 - 0.03 * press) * (1.0 - 0.15 * round_amt)
    low_base = BASE_W * (0.16 - 0.04 * press) * (1.0 - 0.18 * round_amt)
    corner_lift = BASE_W * 0.06 * smile

    n = 120
    xs = np.linspace(-1.0, 1.0, n)
    ux = xs

    def corner_y(u):
        return CY - corner_lift * (u * u)

    # Vertical shape helpers per x (work on scalars and numpy arrays).
    def inner_top(u):
        arch = np.sqrt(np.maximum(0.0, 1.0 - u * u))
        # Rounded vowels release more at the centre, wide vowels stay flatter.
        arch = arch ** (1.0 - 0.45 * round_amt)
        return corner_y(u) - (open_h * 0.5) * arch

    def inner_bottom(u):
        arch = np.sqrt(np.maximum(0.0, 1.0 - u * u))
        arch = arch ** (1.0 - 0.5 * round_amt)
        return corner_y(u) + (open_h * 0.52) * arch

    def upper_thickness(u):
        bow = np.exp(-(((np.abs(u) - 0.28) / 0.24) ** 2))
        centre_dip = 1.0 - 0.25 * np.exp(-((u / 0.1) ** 2))
        taper = np.maximum(0.0, 1.0 - u * u * 0.55)
        return up_base * (0.42 + 0.72 * bow) * centre_dip * taper

    def lower_thickness(u):
        taper = np.maximum(0.0, 1.0 - u * u * 0.5)
        fullness = 0.65 + 0.45 * np.exp(-((u / 0.62) ** 2))
        return low_base * fullness * taper

    def outer_top(u):
        return inner_top(u) - upper_thickness(u)

    def outer_bottom(u):
        return inner_bottom(u) + lower_thickness(u)

    xs_px = CX + ux * hw

    # Soft lip shadow under the lower lip.
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    ys_shadow = outer_bottom(ux) + BASE_W * 0.03
    poly = list(zip(xs_px, ys_shadow)) + list(zip(xs_px[::-1], ys_shadow[::-1] + BASE_W * 0.06))
    sd.polygon(poly, fill=(74, 34, 38, 70))
    shadow = shadow.filter(ImageFilter.GaussianBlur(BASE_W * 0.025))
    img = Image.alpha_composite(img, shadow)

    draw = ImageDraw.Draw(img)

    # Inner mouth cavity.
    if open_amt > 0.015:
        top_pts = [(float(xs_px[i]), float(inner_top(ux[i]))) for i in range(n)]
        bot_pts = [(float(xs_px[i]), float(inner_bottom(ux[i]))) for i in range(n)]
        cavity_poly = top_pts + bot_pts[::-1]
        cavity_mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(cavity_mask).polygon(cavity_poly, fill=255)

        cavity = Image.new("RGBA", img.size, CAVITY_DARK + (255,))
        cd = ImageDraw.Draw(cavity)
        # Warmer throat tone in the centre.
        throat_w = W * 0.52
        throat_h = max(open_h, 1) * 0.62
        cd.ellipse(
            [CX - throat_w / 2, CY - open_h * 0.05, CX + throat_w / 2, CY + throat_h * 0.72],
            fill=CAVITY_MID + (255,),
        )

        # Upper teeth band, clipped to the mouth opening.
        teeth_layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        td = ImageDraw.Draw(teeth_layer)
        if open_h > BASE_W * 0.028 and teeth > 0.05:
            tw = W * 0.56
            th = min(open_h * 0.44, BASE_W * 0.085) * (0.65 + 0.35 * teeth)
            ty0 = CY - open_h * 0.5 - BASE_W * 0.012
            td.rounded_rectangle(
                [CX - tw / 2, ty0, CX + tw / 2, ty0 + th],
                radius=BASE_W * 0.02,
                fill=TEETH_LIGHT + (245,),
            )
            # Tooth separations and shadow at the top.
            td.rectangle(
                [CX - tw / 2, ty0, CX + tw / 2, ty0 + th * 0.2],
                fill=TEETH_SHADE + (190,),
            )
            for k in range(-2, 3):
                gx = CX + k * tw / 5.2
                td.line(
                    [(gx, ty0 + th * 0.12), (gx, ty0 + th * 0.9)],
                    fill=(170, 157, 148, 90),
                    width=max(1, SS),
                )

        # Tongue at the bottom of large openings.
        tongue_layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        if open_h > BASE_W * 0.09 and tongue > 0.05:
            tgd = ImageDraw.Draw(tongue_layer)
            tw = W * 0.46
            tht = open_h * 0.34 * tongue
            tgd.ellipse(
                [CX - tw / 2, CY + open_h * 0.16, CX + tw / 2, CY + open_h * 0.16 + tht],
                fill=TONGUE + (235,),
            )

        for layer in (teeth_layer, tongue_layer):
            layer.putalpha(Image.composite(layer.getchannel("A"), Image.new("L", img.size, 0), cavity_mask))
            cavity = Image.alpha_composite(cavity, layer)

        # Darken the inner rim for depth.
        rim = Image.new("RGBA", img.size, (0, 0, 0, 0))
        rd = ImageDraw.Draw(rim)
        rd.line(top_pts, fill=(20, 3, 8, 140), width=max(2, int(BASE_W * 0.02)))
        rd.line(bot_pts[::-1], fill=(20, 3, 8, 95), width=max(2, int(BASE_W * 0.015)))
        rim = rim.filter(ImageFilter.GaussianBlur(BASE_W * 0.004))
        cavity = Image.alpha_composite(cavity, rim)
        cavity.putalpha(Image.composite(cavity.getchannel("A"), Image.new("L", img.size, 0), cavity_mask))
        img = Image.alpha_composite(img, cavity)
        draw = ImageDraw.Draw(img)

    # Upper lip.
    outer_upper_pts = [(float(xs_px[i]), float(outer_top(ux[i]))) for i in range(n)]
    # Inner edge = closed seam when mouth is shut, otherwise the cavity top edge.
    if open_amt > 0.015:
        inner_upper_pts = [(float(xs_px[i]), float(inner_top(ux[i]))) for i in range(n)]
    else:
        seam = [(float(xs_px[i]), float(corner_y(ux[i]) - open_h * 0.2)) for i in range(n)]
        inner_upper_pts = seam
    upper_poly = outer_upper_pts + inner_upper_pts[::-1]
    draw.polygon(upper_poly, fill=UPPER_LIGHT + (255,))

    # Upper lip highlight along the cupid's bow.
    hl = Image.new("RGBA", img.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    for i in range(2, n - 2):
        u = ux[i]
        if abs(u) < 0.55:
            yy = outer_top(u) + upper_thickness(u) * 0.42
            alpha = int(60 * (1 - (abs(u) / 0.55) ** 2))
            hd.ellipse(
                [xs_px[i] - 3 * SS, yy - 1.5 * SS, xs_px[i] + 3 * SS, yy + 1.5 * SS],
                fill=UPPER_DARK + (alpha,),
            )
    hl = hl.filter(ImageFilter.GaussianBlur(3 * SS))
    upper_mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(upper_mask).polygon(upper_poly, fill=255)
    hl.putalpha(Image.composite(hl.getchannel("A"), Image.new("L", img.size, 0), upper_mask))
    img = Image.alpha_composite(img, hl)

    # Lower lip.
    outer_lower_pts = [(float(xs_px[i]), float(outer_bottom(ux[i]))) for i in range(n)]
    if open_amt > 0.015:
        inner_lower_pts = [(float(xs_px[i]), float(inner_bottom(ux[i]))) for i in range(n)]
    else:
        inner_lower_pts = seam
    lower_poly = inner_lower_pts + outer_lower_pts[::-1]
    draw = ImageDraw.Draw(img)
    draw.polygon(lower_poly, fill=LOWER_DARK + (255,))

    # Lower lip sheen.
    sheen = Image.new("RGBA", img.size, (0, 0, 0, 0))
    shd = ImageDraw.Draw(sheen)
    if open_amt <= 0.015:
        sy = CY + BASE_W * 0.055
    else:
        sy = inner_bottom(0) + low_base * 0.3
    shd.ellipse(
        [CX - W * 0.22, sy - BASE_W * 0.024, CX + W * 0.22, sy + BASE_W * 0.024],
        fill=LOWER_LIGHT + (160,),
    )
    sheen = sheen.filter(ImageFilter.GaussianBlur(BASE_W * 0.012))
    lower_mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(lower_mask).polygon(lower_poly, fill=255)
    sheen.putalpha(Image.composite(sheen.getchannel("A"), Image.new("L", img.size, 0), lower_mask))
    img = Image.alpha_composite(img, sheen)

    # Crisp lip contour and centre seam.
    line = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(line)
    ld.line(outer_upper_pts, fill=LIP_OUTLINE + (165,), width=max(2, int(BASE_W * 0.012)))
    ld.line(outer_lower_pts, fill=LIP_OUTLINE + (120,), width=max(2, int(BASE_W * 0.01)))
    if open_amt <= 0.015:
        ld.line(seam, fill=(95, 27, 45, 200), width=max(2, int(BASE_W * 0.014)))
    else:
        ld.line(inner_upper_pts, fill=(58, 12, 24, 150), width=max(1, int(BASE_W * 0.008)))
        ld.line(inner_lower_pts, fill=(66, 16, 28, 110), width=max(1, int(BASE_W * 0.007)))
    img = Image.alpha_composite(img, line)

    # Corner dimples.
    draw = ImageDraw.Draw(img)
    for sign in (-1, 1):
        px = CX + sign * hw
        py = corner_y(1.0)
        r = BASE_W * 0.025
        draw.ellipse([px - r, py - r, px + r, py + r], fill=LIP_OUTLINE + (135,))
    img = img.filter(ImageFilter.GaussianBlur(SS * 0.45))

    return img.resize((SPRITE_W, SPRITE_H), Image.Resampling.LANCZOS)


VISEMES = {
    "rest": {"open": 0.02, "wide": 1.0, "round": 0.0, "smile": 0.18, "press": 0.05},
    "M": {"open": 0.0, "wide": 1.03, "round": 0.0, "smile": 0.04, "press": 0.85},
    "AA": {"open": 1.0, "wide": 1.06, "round": 0.0, "smile": 0.06, "teeth": 0.85, "tongue": 0.2},
    "EH": {"open": 0.64, "wide": 1.1, "round": 0.0, "smile": 0.1, "teeth": 0.7, "tongue": 0.08},
    "IH": {"open": 0.36, "wide": 1.15, "round": 0.0, "smile": 0.16, "teeth": 0.55},
    "OH": {"open": 0.78, "wide": 0.84, "round": 0.78, "smile": 0.0, "teeth": 0.22, "tongue": 0.4},
    "UW": {"open": 0.36, "wide": 0.68, "round": 1.0, "smile": 0.0, "teeth": 0.05, "tongue": 0.1},
    "FV": {"open": 0.17, "wide": 1.02, "round": 0.0, "smile": 0.03, "teeth": 0.5, "press": 0.15},
    "TH": {"open": 0.29, "wide": 1.02, "round": 0.0, "smile": 0.04, "teeth": 0.38, "tongue": 0.55},
    "S": {"open": 0.14, "wide": 1.12, "round": 0.0, "smile": 0.14, "teeth": 0.68},
    "D": {"open": 0.22, "wide": 1.0, "round": 0.0, "smile": 0.06, "press": 0.2},
}


def composite_preview(pose: Image.Image, mouth: dict, sprite: Image.Image, target_w: int) -> Image.Image:
    base = pose.copy()
    draw_w = int(round((mouth["width"] / 128.0) * SPRITE_W))
    draw_h = int(round(draw_w * SPRITE_H / SPRITE_W))
    sp = sprite.resize((draw_w, draw_h), Image.Resampling.LANCZOS)
    x = int(round(mouth["cx"] - draw_w / 2))
    y = int(round(mouth["cy"] - draw_h / 2))
    base.paste(sp, (x, y), sp)
    if target_w != base.width:
        base = base.resize((target_w, int(target_w * base.height / base.width)), Image.Resampling.LANCZOS)
    return base


def main() -> None:
    OUT_POSES.mkdir(parents=True, exist_ok=True)
    OUT_MOUTH.mkdir(parents=True, exist_ok=True)

    manifest = {"size": WORK_SIZE, "poses": {}}
    cleaned: dict[str, Image.Image] = {}

    for pose in POSES:
        frame = extract_frame(pose["time"])
        clean = inpaint_mouth(frame, pose["mouth"])
        clean.save(OUT_POSES / f"{pose['id']}.jpg", quality=90, optimize=True)
        cleaned[pose["id"]] = clean
        manifest["poses"][pose["id"]] = {
            "label": pose["label"],
            "mouth": pose["mouth"],
        }
        print(f"pose {pose['id']} <- {pose['time']}s")

    for name, params in VISEMES.items():
        sprite = make_mouth_sprite(name, params)
        sprite.save(OUT_MOUTH / f"{name}.png", optimize=True)
        print(f"mouth {name}")

    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Preview sheet for visual verification (written to temp, not shipped).
    try:
        preview_dir = Path.home() / "AppData" / "Local" / "Temp" / "opencode" / "avatar-preview"
    except Exception:  # pragma: no cover
        preview_dir = Path("/tmp/opencode/avatar-preview")
    preview_dir.mkdir(parents=True, exist_ok=True)
    rows = []
    for pose_id in ("greet", "explain", "ask", "emphasis", "settle"):
        row = []
        for vis in ("rest", "M", "AA", "EH", "OH", "UW", "D"):
            sp = Image.open(OUT_MOUTH / f"{vis}.png")
            row.append(
                composite_preview(cleaned[pose_id], manifest["poses"][pose_id]["mouth"], sp, 220)
            )
        rows.append(row)
    sheet = Image.new("RGB", (220 * len(rows[0]), 220 * len(rows)), (18, 18, 22))
    for r, row in enumerate(rows):
        for c, img in enumerate(row):
            sheet.paste(img, (c * 220, r * 220))
    sheet.save(preview_dir / "avatar_preview_sheet.jpg", quality=90)
    print("preview:", preview_dir / "avatar_preview_sheet.jpg")


if __name__ == "__main__":
    main()
