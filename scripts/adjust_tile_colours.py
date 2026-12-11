"""Deepen the 667 map tile colours to match the OSRS wiki map.

Void's renderer (ColourPalette.kt) uses the client brightness curve 0.715, the
game's brighter setting, which lifts and greys every colour. This script:
  1. re-applies the curve as the darkest game setting, 0.9 (exact: pixel ** (0.9 / 0.715)),
  2. boosts colour strength 1.5x, which brings the average saturation and brightness
     to the OSRS wiki map's (measured around Lumbridge at 100%: 159/108 vs OSRS 161/108).

Run once on a fresh export:  python scripts/adjust_tile_colours.py tiles/legacy667
It writes tiles/legacy667/.colours-adjusted and refuses to run again on the same tiles.
"""
import os
import sys
from PIL import Image, ImageEnhance

GAMMA_FROM, GAMMA_TO, SATURATION = 0.715, 0.9, 1.5


def main(root):
    marker = os.path.join(root, '.colours-adjusted')
    if os.path.exists(marker):
        sys.exit(f'{root} was already adjusted ({marker}); re-export the tiles first.')
    exponent = GAMMA_TO / GAMMA_FROM
    lut = [min(255, round(255 * ((v / 255) ** exponent))) for v in range(256)]
    count = 0
    for folder, _, files in os.walk(root):
        for name in files:
            if not name.endswith('.png'):
                continue
            path = os.path.join(folder, name)
            image = Image.open(path).convert('RGBA')
            alpha = image.getchannel('A')
            rgb = image.convert('RGB').point(lut * 3)
            rgb = ImageEnhance.Color(rgb).enhance(SATURATION)
            rgb.putalpha(alpha)
            rgb.save(path, optimize=True)
            count += 1
    with open(marker, 'w') as f:
        f.write(f'gamma {GAMMA_FROM}->{GAMMA_TO}, saturation x{SATURATION}\n')
    print(f'Adjusted {count} tiles.')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'tiles/legacy667')
