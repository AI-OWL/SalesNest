#!/usr/bin/env python3
"""Generate SalesNest PNG/JPG brand kit from the nest mark + Inter wordmark.

Canonical identity matches the product UI:
  mark color  #4F8CFF
  wordmark    Inter SemiBold, tracking -0.02em
  Sales       #0F1728 (light) / #F5F5F7 (dark)
  Nest        #4F8CFF
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "frontend" / "public" / "brand"
KIT_PNG = BRAND / "kit" / "png"
KIT_JPG = BRAND / "kit" / "jpg"
SOURCE = BRAND / "source"
WORK = Path("/tmp/salesnest-brand")

BLUE = (79, 140, 255, 255)  # #4F8CFF
BLUE_HEX = "#4F8CFF"
INK = (15, 23, 40, 255)  # #0F1728
INK_DARK = (245, 245, 247, 255)  # #F5F5F7
WHITE = (255, 255, 255, 255)
BLACK = (0, 0, 0, 255)
CANVAS = (232, 237, 244, 255)  # #E8EDF4
DARK = (15, 15, 17, 255)  # #0F0F11
MUTED = (102, 112, 133, 255)  # #667085

FONT_CANDIDATES = [
    Path("/tmp/inter-4.1/extras/ttf/Inter-SemiBold.ttf"),
    Path("/tmp/salesnest-fonts/Inter-latin-600-normal.ttf"),
]


def find_font() -> Path:
    for path in FONT_CANDIDATES:
        if path.exists():
            return path
    woff = ROOT / "frontend" / "src" / "app" / "fonts" / "Inter-latin-600-normal.woff2"
    dest = Path("/tmp/salesnest-fonts/Inter-latin-600-normal.ttf")
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        from fontTools.ttLib import TTFont

        font = TTFont(woff)
        font.flavor = None
        font.save(dest)
        return dest
    except Exception as exc:  # pragma: no cover
        raise SystemExit(f"Inter SemiBold font not found ({exc})") from exc


def recolor(im: Image.Image, rgba: tuple[int, int, int, int]) -> Image.Image:
    im = im.convert("RGBA")
    solid = Image.new("RGBA", im.size, rgba[:3] + (0,))
    solid.putalpha(im.split()[-1])
    return solid


def crop_alpha(im: Image.Image, pad: int = 0) -> Image.Image:
    alpha = im.split()[-1]
    bbox = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
    if not bbox:
        return im
    l, t, r, b = bbox
    l = max(0, l - pad)
    t = max(0, t - pad)
    r = min(im.width, r + pad)
    b = min(im.height, b + pad)
    return im.crop((l, t, r, b))


def pad_canvas(im: Image.Image, pad: int, fill=(0, 0, 0, 0)) -> Image.Image:
    out = Image.new("RGBA", (im.width + pad * 2, im.height + pad * 2), fill)
    out.alpha_composite(im, (pad, pad))
    return out


def fit_in_square(im: Image.Image, size: int, inset_ratio: float = 0.18, bg=(0, 0, 0, 0)) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), bg)
    inner = int(size * (1 - 2 * inset_ratio))
    scale = min(inner / im.width, inner / im.height)
    w, h = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    fitted = im.resize((w, h), Image.Resampling.LANCZOS)
    canvas.alpha_composite(fitted, ((size - w) // 2, (size - h) // 2))
    return canvas


def on_bg(im: Image.Image, bg: tuple[int, int, int, int], pad_ratio: float = 0.16) -> Image.Image:
    pad_x = max(24, int(im.width * pad_ratio))
    pad_y = max(24, int(im.height * pad_ratio))
    canvas = Image.new("RGBA", (im.width + pad_x * 2, im.height + pad_y * 2), bg)
    canvas.alpha_composite(im.convert("RGBA"), (pad_x, pad_y))
    return canvas


def save_png(im: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "PNG", optimize=True)


def save_jpg(im: Image.Image, path: Path, quality: int = 92) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    rgb = Image.new("RGB", im.size, (255, 255, 255))
    rgb.paste(im.convert("RGB"))
    rgb.save(path, "JPEG", quality=quality, optimize=True, subsampling=1)


def draw_tracked(draw: ImageDraw.ImageDraw, xy, text: str, font: ImageFont.FreeTypeFont, fill, tracking: float) -> float:
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += font.getlength(ch) + tracking
    return x


def tracked_width(font: ImageFont.FreeTypeFont, text: str, tracking: float) -> float:
    if not text:
        return 0
    return sum(font.getlength(ch) for ch in text) + tracking * (len(text) - 1)


def render_wordmark(font: ImageFont.FreeTypeFont, sales_fill, nest_fill, tracking: float) -> Image.Image:
    sales_w = tracked_width(font, "Sales", tracking)
    nest_w = tracked_width(font, "Nest", tracking)
    # Extra gap between Sales and Nest is just tracking after 's'
    width = int(sales_w + tracking + nest_w) + 8
    ascent, descent = font.getmetrics()
    height = ascent + descent + 8
    im = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    y = 4
    x = 4
    x = draw_tracked(draw, (x, y), "Sales", font, sales_fill, tracking)
    draw_tracked(draw, (x + tracking, y), "Nest", font, nest_fill, tracking)
    return crop_alpha(im, pad=2)


def compose_horizontal(mark: Image.Image, word: Image.Image, gap: int) -> Image.Image:
    h = max(mark.height, word.height)
    w = mark.width + gap + word.width
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    canvas.alpha_composite(mark, (0, (h - mark.height) // 2))
    canvas.alpha_composite(word, (mark.width + gap, (h - word.height) // 2))
    return canvas


def compose_stacked(mark: Image.Image, word: Image.Image, gap: int) -> Image.Image:
    w = max(mark.width, word.width)
    h = mark.height + gap + word.height
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    canvas.alpha_composite(mark, ((w - mark.width) // 2, 0))
    canvas.alpha_composite(word, ((w - word.width) // 2, mark.height + gap))
    return canvas


def scale_to_width(im: Image.Image, width: int) -> Image.Image:
    height = max(1, round(im.height * (width / im.width)))
    return im.resize((width, height), Image.Resampling.LANCZOS)


def scale_to_height(im: Image.Image, height: int) -> Image.Image:
    width = max(1, round(im.width * (height / im.height)))
    return im.resize((width, height), Image.Resampling.LANCZOS)


def thicken(im: Image.Image, radius: int = 1) -> Image.Image:
    alpha = im.split()[-1]
    alpha = alpha.filter(ImageFilter.MaxFilter(radius * 2 + 1))
    out = im.copy()
    out.putalpha(alpha)
    return out


def render_master_mark() -> Image.Image:
    WORK.mkdir(parents=True, exist_ok=True)
    SOURCE.mkdir(parents=True, exist_ok=True)
    svg_path = SOURCE / "logo-mark.svg"
    if svg_path.exists():
        png_hi = WORK / "logo-mark-hi.png"
        subprocess.check_call(["rsvg-convert", "-w", "4096", str(svg_path), "-o", str(png_hi)])
        mark = Image.open(png_hi).convert("RGBA")
        return crop_alpha(recolor(mark, BLUE), pad=12)

    src_png = BRAND / "logo-mark.png"
    if not src_png.exists():
        raise SystemExit("Missing frontend/public/brand/logo-mark.png")

    # Trace the existing nest at high resolution so exports stay sharp.
    im = Image.open(src_png).convert("RGBA")
    alpha = im.split()[-1]
    up = alpha.resize((alpha.width * 8, alpha.height * 8), Image.Resampling.LANCZOS)
    up = up.filter(ImageFilter.GaussianBlur(radius=1.2))
    bw = up.point(lambda a: 0 if a >= 90 else 255)
    pad = 64
    mask = Image.new("L", (bw.width + pad * 2, bw.height + pad * 2), 255)
    mask.paste(bw, (pad, pad))
    pbm = WORK / "mark-trace.pbm"
    mask.convert("1").save(pbm)

    svg_raw = WORK / "logo-mark-traced.svg"
    subprocess.check_call(
        [
            "potrace",
            str(pbm),
            "-s",
            "-o",
            str(svg_raw),
            "--turdsize",
            "8",
            "--alphamax",
            "1.0",
            "--opttolerance",
            "0.4",
        ]
    )
    svg_text = svg_raw.read_text().replace('fill="#000000"', f'fill="{BLUE_HEX}"')
    svg_path.write_text(svg_text)

    png_hi = WORK / "logo-mark-hi.png"
    subprocess.check_call(["rsvg-convert", "-w", "4096", str(svg_path), "-o", str(png_hi)])
    mark = Image.open(png_hi).convert("RGBA")
    mark = recolor(mark, BLUE)
    mark = crop_alpha(mark, pad=12)
    return mark


def make_lockups(mark: Image.Image, font_path: Path):
    # Match SalesNestLogo: mark ~1.22em, gap ~0.56em, Inter 600, tracking -0.02em
    font_size = 280
    font = ImageFont.truetype(str(font_path), font_size)
    tracking = -0.02 * font_size
    mark_h = int(font_size * 1.22)
    mark_lockup = scale_to_height(mark, mark_h)
    gap = int(font_size * 0.56)

    word_light = render_wordmark(font, INK, BLUE, tracking)
    word_dark = render_wordmark(font, INK_DARK, BLUE, tracking)
    word_white = render_wordmark(font, WHITE, WHITE, tracking)
    word_black = render_wordmark(font, BLACK, BLACK, tracking)
    word_blue = render_wordmark(font, BLUE, BLUE, tracking)

    return {
        "word_light": word_light,
        "word_dark": word_dark,
        "word_white": word_white,
        "word_black": word_black,
        "word_blue": word_blue,
        "h_light": compose_horizontal(mark_lockup, word_light, gap),
        "h_dark": compose_horizontal(mark_lockup, word_dark, gap),
        "h_white": compose_horizontal(recolor(mark_lockup, WHITE), word_white, gap),
        "h_black": compose_horizontal(recolor(mark_lockup, BLACK), word_black, gap),
        "s_light": compose_stacked(scale_to_width(mark, int(word_light.width * 0.78)), word_light, int(font_size * 0.48)),
        "s_dark": compose_stacked(scale_to_width(mark, int(word_dark.width * 0.78)), word_dark, int(font_size * 0.48)),
        "s_white": compose_stacked(recolor(scale_to_width(mark, int(word_white.width * 0.78)), WHITE), word_white, int(font_size * 0.48)),
        "s_black": compose_stacked(recolor(scale_to_width(mark, int(word_black.width * 0.78)), BLACK), word_black, int(font_size * 0.48)),
    }


def brand_sheet(lockups: dict, mark: Image.Image, font_path: Path) -> Image.Image:
    W, H = 2400, 1280
    sheet = Image.new("RGB", (W, H), (255, 255, 255))
    draw = ImageDraw.Draw(sheet)
    title_font = ImageFont.truetype(str(font_path), 54)
    label_font = ImageFont.truetype(str(font_path), 22)
    small_font = ImageFont.truetype(str(font_path), 18)
    draw.text((80, 64), "SalesNest", font=title_font, fill=INK[:3])
    draw.text((80, 132), "Brand kit  ·  logo, wordmark, color", font=small_font, fill=MUTED[:3])

    light_lockup = scale_to_width(lockups["h_light"], 920)
    tmp = Image.new("RGBA", (1100, 280), (248, 250, 252, 255))
    tmp.alpha_composite(light_lockup, ((1100 - light_lockup.width) // 2, (280 - light_lockup.height) // 2))
    sheet.paste(tmp.convert("RGB"), (80, 200))
    draw.text((80, 492), "Horizontal lockup  ·  light", font=label_font, fill=INK[:3])

    dark_lockup = scale_to_width(lockups["h_dark"], 920)
    tmp = Image.new("RGBA", (1100, 280), DARK)
    tmp.alpha_composite(dark_lockup, ((1100 - dark_lockup.width) // 2, (280 - dark_lockup.height) // 2))
    sheet.paste(tmp.convert("RGB"), (1220, 200))
    draw.text((1220, 492), "Horizontal lockup  ·  dark", font=label_font, fill=INK[:3])

    stacked = scale_to_width(lockups["s_light"], 420)
    tmp = Image.new("RGBA", (700, 500), (248, 250, 252, 255))
    tmp.alpha_composite(stacked, ((700 - stacked.width) // 2, (500 - stacked.height) // 2))
    sheet.paste(tmp.convert("RGB"), (80, 560))
    draw.text((80, 1076), "Stacked lockup", font=label_font, fill=INK[:3])

    mark_tile = scale_to_width(mark, 300)
    tmp = Image.new("RGBA", (700, 500), (248, 250, 252, 255))
    tmp.alpha_composite(mark_tile, ((700 - mark_tile.width) // 2, (500 - mark_tile.height) // 2))
    sheet.paste(tmp.convert("RGB"), (820, 560))
    draw.text((820, 1076), "Mark", font=label_font, fill=INK[:3])

    chips = [
        ("Brand blue", "#4F8CFF", BLUE[:3]),
        ("Ink", "#0F1728", INK[:3]),
        ("Canvas", "#E8EDF4", CANVAS[:3]),
        ("Dark", "#0F0F11", DARK[:3]),
        ("White", "#FFFFFF", (255, 255, 255)),
    ]
    x = 1560
    y = 560
    draw.text((x, 1076), "Color", font=label_font, fill=INK[:3])
    for name, hexv, rgb in chips:
        outline = (15, 23, 42) if name == "White" else rgb
        draw.rounded_rectangle((x, y, x + 760, y + 80), radius=12, fill=rgb, outline=outline)
        label_fill = WHITE[:3] if name in {"Brand blue", "Ink", "Dark"} else INK[:3]
        draw.text((x + 24, y + 26), f"{name}   {hexv}", font=label_font, fill=label_fill)
        y += 92

    draw.text((80, 1208), "Use transparent PNG on product UI. Use JPG lockups for decks, email, and social.", font=small_font, fill=MUTED[:3])
    return sheet


def social_og(lockup: Image.Image) -> Image.Image:
    W, H = 1200, 630
    canvas = Image.new("RGBA", (W, H), CANVAS)
    art = scale_to_width(lockup, 780)
    canvas.alpha_composite(art, ((W - art.width) // 2, (H - art.height) // 2))
    return canvas


def social_square(lockup: Image.Image) -> Image.Image:
    S = 1080
    canvas = Image.new("RGBA", (S, S), CANVAS)
    art = scale_to_width(lockup, 760)
    canvas.alpha_composite(art, ((S - art.width) // 2, (S - art.height) // 2))
    return canvas


def app_icon(mark: Image.Image, size: int, bg, mark_color) -> Image.Image:
    colored = recolor(mark, mark_color)
    # Small tabs need a tighter crop; extra dilation blobs the nest strokes together.
    inset = 0.08 if size <= 32 else 0.12 if size <= 48 else 0.16
    return fit_in_square(colored, size, inset_ratio=inset, bg=bg)


def main() -> None:
    if shutil.which("potrace") is None or shutil.which("rsvg-convert") is None:
        raise SystemExit("Need potrace and rsvg-convert on PATH")

    font_path = find_font()
    mark = render_master_mark()
    mark_hi = scale_to_width(mark, 2400)
    lockups = make_lockups(mark, font_path)

    # Clean previous kit outputs
    if KIT_PNG.exists():
        shutil.rmtree(KIT_PNG)
    if KIT_JPG.exists():
        shutil.rmtree(KIT_JPG)

    mark_blue = mark_hi
    mark_white = recolor(mark_hi, WHITE)
    mark_black = recolor(mark_hi, BLACK)

    # --- PNG marks ---
    save_png(pad_canvas(mark_blue, 80), KIT_PNG / "salesnest-mark-blue.png")
    save_png(pad_canvas(mark_white, 80), KIT_PNG / "salesnest-mark-white.png")
    save_png(pad_canvas(mark_black, 80), KIT_PNG / "salesnest-mark-black.png")

    # --- PNG wordmarks ---
    for key, name in [
        ("word_light", "salesnest-wordmark-light.png"),
        ("word_dark", "salesnest-wordmark-dark.png"),
        ("word_white", "salesnest-wordmark-white.png"),
        ("word_black", "salesnest-wordmark-black.png"),
        ("word_blue", "salesnest-wordmark-blue.png"),
    ]:
        save_png(pad_canvas(scale_to_width(lockups[key], 1600), 48), KIT_PNG / name)

    # --- PNG lockups ---
    png_lockups = [
        ("h_light", "salesnest-lockup-horizontal-light.png", 2800),
        ("h_dark", "salesnest-lockup-horizontal-dark.png", 2800),
        ("h_white", "salesnest-lockup-horizontal-white.png", 2800),
        ("h_black", "salesnest-lockup-horizontal-black.png", 2800),
        ("s_light", "salesnest-lockup-stacked-light.png", 1600),
        ("s_dark", "salesnest-lockup-stacked-dark.png", 1600),
        ("s_white", "salesnest-lockup-stacked-white.png", 1600),
        ("s_black", "salesnest-lockup-stacked-black.png", 1600),
    ]
    for key, name, width in png_lockups:
        save_png(pad_canvas(scale_to_width(lockups[key], width), 64), KIT_PNG / name)

    # --- App icons / favicons ---
    # 16–48px use a brand tile so the nest stays readable in a browser tab.
    for size in (16, 32, 48):
        save_png(app_icon(mark, size, BLUE, WHITE), KIT_PNG / f"salesnest-favicon-{size}.png")
    for size in (180, 192, 512):
        save_png(fit_in_square(mark, size, inset_ratio=0.16), KIT_PNG / f"salesnest-favicon-{size}.png")

    apple = app_icon(mark, 180, BLUE, WHITE)
    save_png(apple, KIT_PNG / "salesnest-apple-touch-180.png")
    save_png(app_icon(mark, 512, BLUE, WHITE), KIT_PNG / "salesnest-app-icon-512.png")
    save_png(app_icon(mark, 1024, BLUE, WHITE), KIT_PNG / "salesnest-app-icon-1024.png")
    save_png(app_icon(mark, 1024, WHITE, BLUE), KIT_PNG / "salesnest-app-icon-1024-light.png")

    # --- JPG lockups on solid fields ---
    jpg_pairs = [
        (on_bg(scale_to_width(mark_blue, 1600), WHITE), "salesnest-mark-on-white.jpg"),
        (on_bg(scale_to_width(mark_blue, 1600), DARK), "salesnest-mark-on-dark.jpg"),
        (on_bg(scale_to_width(mark_blue, 1600), CANVAS), "salesnest-mark-on-canvas.jpg"),
        (on_bg(scale_to_width(mark_white, 1600), BLUE), "salesnest-mark-on-brand.jpg"),
        (on_bg(scale_to_width(lockups["h_light"], 2400), WHITE), "salesnest-lockup-horizontal-on-white.jpg"),
        (on_bg(scale_to_width(lockups["h_dark"], 2400), DARK), "salesnest-lockup-horizontal-on-dark.jpg"),
        (on_bg(scale_to_width(lockups["h_light"], 2400), CANVAS), "salesnest-lockup-horizontal-on-canvas.jpg"),
        (on_bg(scale_to_width(lockups["h_white"], 2400), BLUE), "salesnest-lockup-horizontal-on-brand.jpg"),
        (on_bg(scale_to_width(lockups["s_light"], 1400), WHITE, 0.18), "salesnest-lockup-stacked-on-white.jpg"),
        (on_bg(scale_to_width(lockups["s_dark"], 1400), DARK, 0.18), "salesnest-lockup-stacked-on-dark.jpg"),
        (on_bg(scale_to_width(lockups["word_light"], 1600), WHITE, 0.2), "salesnest-wordmark-on-white.jpg"),
        (on_bg(scale_to_width(lockups["word_dark"], 1600), DARK, 0.2), "salesnest-wordmark-on-dark.jpg"),
        (on_bg(scale_to_width(lockups["word_white"], 1600), BLUE, 0.2), "salesnest-wordmark-on-brand.jpg"),
    ]
    for im, name in jpg_pairs:
        save_jpg(im, KIT_JPG / name)

    og = social_og(lockups["h_light"])
    square = social_square(lockups["s_light"])
    save_png(og, KIT_PNG / "salesnest-og-1200x630.png")
    save_jpg(og, KIT_JPG / "salesnest-og-1200x630.jpg")
    save_png(square, KIT_PNG / "salesnest-social-1080.png")
    save_jpg(square, KIT_JPG / "salesnest-social-1080.jpg")
    save_jpg(app_icon(mark, 1024, BLUE, WHITE), KIT_JPG / "salesnest-app-icon-1024.jpg")

    sheet = brand_sheet(lockups, mark, font_path)
    save_png(sheet.convert("RGBA"), KIT_PNG / "salesnest-brand-sheet.png")
    save_jpg(sheet.convert("RGBA"), KIT_JPG / "salesnest-brand-sheet.jpg")

    # Canonical app files
    app_mark = pad_canvas(scale_to_width(mark_blue, 1600), 24)
    save_png(app_mark, BRAND / "logo-mark.png")
    save_png(pad_canvas(scale_to_width(lockups["h_light"], 2000), 32), BRAND / "logo-full.png")
    save_png(app_icon(mark, 32, BLUE, WHITE), BRAND / "favicon-32.png")
    save_png(fit_in_square(mark, 512, inset_ratio=0.16), BRAND / "favicon-512.png")
    save_png(apple, BRAND / "apple-touch-icon.png")

    print(f"Wrote brand kit to {BRAND}")
    print(f"App mark size: {Image.open(BRAND / 'logo-mark.png').size}")


if __name__ == "__main__":
    sys.exit(main())
