#!/usr/bin/env python3
"""앱 로고 생성 (600×600, 라이트/다크)
- 앱인토스 콘솔 업로드용 로고: assets/app-logo-600.png, assets/app-logo-600-dark.png
- 4배 크기로 그린 뒤 LANCZOS 로 줄여 가장자리를 부드럽게 만듭니다.
실행: python3 scripts/make_logos.py  (npm run logos)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
OUT = 600
S = 4  # 슈퍼샘플링 배율


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def rounded_mask(size, radius, scale):
    mask = Image.new("L", (size * scale, size * scale), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle(
        (0, 0, size * scale - 1, size * scale - 1),
        radius=radius * scale,
        fill=255,
    )
    return mask


def draw_logo(top, bottom, coin_outer, coin_inner, mark, label, ring, label_color=None):
    size = OUT * S
    img = Image.new("RGB", (size, size), top)
    d = ImageDraw.Draw(img)

    # 세로 그라데이션 배경
    for y in range(size):
        d.line([(0, y), (size, y)], fill=lerp(top, bottom, y / (size - 1)))

    # 은은한 하이라이트
    glow = Image.new("L", (size, size), 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse(
        (int(size * 0.08), int(size * -0.28), int(size * 0.92), int(size * 0.46)),
        fill=64,
    )
    white = Image.new("RGB", (size, size), (255, 255, 255))
    img = Image.composite(white, img, glow.point(lambda v: int(v * 0.55)))
    d = ImageDraw.Draw(img)

    cx, cy = size // 2, int(size * 0.425)
    r = int(size * 0.215)

    # 동전 그림자
    shadow = Image.new("L", (size, size), 0)
    sd = ImageDraw.Draw(shadow)
    sd.ellipse((cx - r, cy - r + int(size * 0.018), cx + r, cy + r + int(size * 0.018)), fill=70)
    img = Image.composite(Image.new("RGB", (size, size), (120, 90, 40)), img, shadow.point(lambda v: int(v * 0.45)))
    d = ImageDraw.Draw(img)

    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=coin_outer)
    d.ellipse(
        (cx - r + int(size * 0.016), cy - r + int(size * 0.016), cx + r - int(size * 0.016), cy + r - int(size * 0.016)),
        outline=ring,
        width=max(2, int(size * 0.006)),
    )
    ir = int(r * 0.82)
    d.ellipse((cx - ir, cy - ir, cx + ir, cy + ir), fill=coin_inner)

    # ₩ 마크
    font_mark = ImageFont.truetype(FONT, int(size * 0.215))
    bbox = d.textbbox((0, 0), "₩", font=font_mark, stroke_width=int(size * 0.008))
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text(
        (cx - tw / 2 - bbox[0], cy - th / 2 - bbox[1]),
        "₩",
        font=font_mark,
        fill=mark,
        stroke_width=int(size * 0.008),
        stroke_fill=mark,
    )

    # 라벨
    font_label = ImageFont.truetype(FONT, int(size * 0.085))
    bbox = d.textbbox((0, 0), label, font=font_label, stroke_width=int(size * 0.003))
    tw = bbox[2] - bbox[0]
    ty = int(size * 0.745)
    d.text(
        (cx - tw / 2 - bbox[0], ty),
        label,
        font=font_label,
        fill=label_color or mark,
        stroke_width=int(size * 0.003),
        stroke_fill=label_color or mark,
    )

    # 배경 모서리 둥글게 처리하지 않습니다(콘솔 반려 사유 반영).
    # 앱 로고는 4면 끝까지 채운 불투명 정사각형이어야 하며, 라운딩은 토스 앱이 표시할 때 적용합니다.
    return img.convert("RGB").resize((OUT, OUT), Image.LANCZOS)


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)

    light = draw_logo(
        top=(255, 253, 247),
        bottom=(247, 227, 184),
        coin_outer=(217, 155, 43),
        coin_inner=(244, 194, 96),
        mark=(59, 42, 11),
        label="연말정산·연금",
        ring=(255, 236, 196),
    )
    light.save(ASSETS / "app-logo-600.png", format="PNG")

    dark = draw_logo(
        top=(26, 23, 18),
        bottom=(48, 38, 24),
        coin_outer=(226, 168, 74),
        coin_inner=(255, 214, 150),
        mark=(32, 22, 6),
        label="연말정산·연금",
        ring=(255, 226, 172),
        label_color=(243, 213, 166),
    )
    dark.save(ASSETS / "app-logo-600-dark.png", format="PNG")

    for name in ("app-logo-600.png", "app-logo-600-dark.png"):
        with Image.open(ASSETS / name) as im:
            print(f"{name}: {im.size[0]}×{im.size[1]} {im.mode}")


if __name__ == "__main__":
    main()
