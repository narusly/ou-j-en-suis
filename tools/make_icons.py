"""Génère les icônes de l'appli (marque-page blanc avec un bouton lecture, sur fond violet).

Usage : python tools/make_icons.py   (nécessite Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
S = 1024  # dessin en grand, puis réduction (bords lisses)
TOP, BOTTOM = (122, 104, 232), (72, 54, 178)  # dégradé violet


def background(size: int) -> Image.Image:
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        c = tuple(round(a + (b - a) * t) for a, b in zip(TOP, BOTTOM))
        for x in range(size):
            px[x, y] = c
    return img


def draw_mark(img: Image.Image, scale: float) -> None:
    """Marque-page centré ; scale < 1 laisse de la marge (icône « maskable »)."""
    d = ImageDraw.Draw(img)
    c = S / 2

    def p(x: float, y: float) -> tuple[float, float]:
        return (c + (x - c) * scale, c + (y - c) * scale)

    left, right, top, bottom, notch = 312, 712, 196, 836, 690
    r = 56 * scale
    # Corps du marque-page : rectangle aux coins hauts arrondis + encoche en V.
    d.rounded_rectangle([p(left, top), p(right, top + 240)], radius=r, fill="white")
    d.polygon([p(left, top + 120), p(right, top + 120), p(right, bottom), p(c, notch), p(left, bottom)], fill="white")
    # Bouton lecture découpé dans la couleur du fond.
    play = [p(448, 352), p(448, 600), p(632, 476)]
    d.polygon(play, fill=(96, 78, 206))


def make(size: int, name: str, scale: float = 1.0) -> None:
    img = background(S)
    draw_mark(img, scale)
    img.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    make(180, "icon-180.png")
    make(192, "icon-192.png")
    make(512, "icon-512.png")
    make(512, "icon-maskable-512.png", scale=0.78)
    print("Icônes écrites dans", OUT)
