# Draws the letters for the video of a day: mobile/assets/letters.png and mobile/src/lib/letters.ts.
# Each pixel holds the distance to the edge of the letter, so one small picture stays sharp at any size.
# Needs Python with Pillow and numpy. Run it from the root of the repository, only when the font or the letters change.
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont

EM, UP, REACH, WIDE = 48, 6, 6, 768
chars = [chr(c) for c in [*range(32, 127), 0xA9, *range(0xC0, 0x180)] if c not in (0xD7, 0xF7)] + list('’–')
font = ImageFont.truetype('mobile/assets/fonts/SofiaSansExtraCondensed-ExtraBold.ttf', EM * UP)
missing = font.getmask('\uffff').getbbox(), bytes(font.getmask('\uffff'))
sheet, table, x, y, row = np.zeros((2048, WIDE), np.uint8), {}, 0, 0, 0
for c in chars:
    if c != ' ' and bytes(font.getmask(c)) == missing[1]:
        continue
    step = round(font.getlength(c) / UP / EM, 4)
    l, t, r, b = font.getbbox(c, anchor='ls')
    if r <= l or c == ' ':
        table[c] = [step]
        continue
    # A border as wide as the distances reach.
    left, top = l // UP - REACH, t // UP - REACH
    w, h = -(-r // UP) + REACH - left, -(-b // UP) + REACH - top
    big = Image.new('L', (w * UP, h * UP))
    ImageDraw.Draw(big).text((-left * UP, -top * UP), c, 255, font, anchor='ls')
    ink = np.asarray(big) > 127
    pad = REACH * UP
    near = np.full(ink.shape, float(pad))
    wide = np.pad(ink, pad)
    for dy in range(-pad, pad + 1, 2):
        for dx in range(-pad, pad + 1, 2):
            d = (dx * dx + dy * dy) ** 0.5
            if 0 < d < pad:
                other = wide[pad + dy:pad + dy + ink.shape[0], pad + dx:pad + dx + ink.shape[1]] != ink
                near = np.where(other & (d < near), d, near)
    field = np.where(ink, near, -near).reshape(h, UP, w, UP).mean((1, 3)) / pad
    if x + w > WIDE:
        x, y, row = 0, y + row, 0
    sheet[y:y + h, x:x + w] = np.clip(field * 127 + 128, 0, 255)
    table[c] = [step, x, y, w, h, left, top]
    x, row = x + w, max(row, h)
tall = y + row
Image.fromarray(sheet[:tall]).save('mobile/assets/letters.png', optimize=True)
open('mobile/src/lib/letters.ts', 'w').write(f'''// Made by scripts/letters.py from Sofia Sans Extra Condensed.
export const EM = {EM}, SHEET = [{WIDE}, {tall}] as const
/** How far each letter moves the pen, and where it is on the sheet: x, y, width, height, and its corner from the pen. */
export const LETTERS: Record<string, number[]> = {json.dumps(table, ensure_ascii=False, separators=(',', ':'))}
''')
print(len(table), tall)
