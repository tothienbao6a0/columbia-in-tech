"""
The share card (src/app/opengraph-image.jpg and twitter-image.jpg): the hero
line in Allo (Regular, ROND 55, as on the site) over the planet, New York on
the left of its crest and San Francisco on the right (scripts/og/base.jpg).
The base is __walk.capture() on the home page in development, 1200 x 630 at
2x, on (206, 232, 224), with the fog off and this pose:
  __walk.pose({pos: [70.4, -424.21, -88.73], look: [79.51, -4.47, -100.21], up: [0.62, -0.03, -0.78], fov: 34, sky: 0})
 Re-run it when the hero line (site.tagline) changes, and
update the two *.alt.txt files; src/data/site.test.ts fails until you do.

  python3 -m venv /tmp/og && /tmp/og/bin/pip install fonttools brotli pillow
  /tmp/og/bin/python scripts/og/card.py /tmp/og \
    node_modules/allo-font/fonts/webfonts/AlloVariable.woff2 \
    src/app/opengraph-image.jpg src/app/twitter-image.jpg

The first argument is a scratch folder for the cut fonts. The line is written
out below (two lines, accent last); keep it in step with site.tagline.
"""
import os, sys, math
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image, ImageDraw, ImageFont

S = sys.argv[1]; FONT = sys.argv[2]; OUT = sys.argv[3:]

def oklch(L, C, h):
    a, b = C*math.cos(math.radians(h)), C*math.sin(math.radians(h))
    l_, m_, s_ = L+0.3963377774*a+0.2158037573*b, L-0.1055613458*a-0.0638541728*b, L-0.0894841775*a-1.2914855480*b
    l, m, s = l_**3, m_**3, s_**3
    r = 4.0767416621*l-3.3077115913*m+0.2309699292*s
    g = -1.2684380046*l+2.6097574011*m-0.3413193965*s
    bb = -0.0041960863*l-0.7034186147*m+1.7076147010*s
    f = lambda x: round(255*max(0,min(1,(1.055*x**(1/2.4)-0.055) if x>0.0031308 else 12.92*x)))
    return (f(r), f(g), f(bb))

INK = oklch(0.26, 0.06, 255)       # --columbia-ink, the hero line
ACCENT = (0x4f, 0x6a, 0x86)        # the hero's accent
MUTED = oklch(0.22, 0.04, 260) + (150,)

def cut(opsz, path):
    f = TTFont(FONT)
    instancer.instantiateVariableFont(f, {'wght': 400, 'ROND': 55, 'opsz': opsz}, inplace=True)
    f.flavor = None; f.save(path); return path

display = cut(32, f'{S}/allo-display.ttf')
text = cut(14, f'{S}/allo-text.ttf')

K = 2  # draw at 2x, then scale down
base = Image.open(os.path.join(os.path.dirname(__file__), 'base.jpg')).convert('RGB')
W, H = base.size
layer = Image.new('RGBA', (W*K, H*K), (0, 0, 0, 0))
d = ImageDraw.Draw(layer)

def tracked(runs, size, fontpath, track, y):
    """Runs of (text, colour) on one centred line, with tracking in em (kerning kept)."""
    font = ImageFont.truetype(fontpath, size*K)
    def adv(s):
        out = []
        for i in range(len(s)):
            out.append(font.getlength(s[:i+1]) - font.getlength(s[:i]) + track*size*K)
        return out
    total = sum(sum(adv(t)) for t, _ in runs) - track*size*K
    x = (W*K - total) / 2
    for t, colour in runs:
        for ch, a in zip(t, adv(t)):
            d.text((x, y*K), ch, font=font, fill=colour, anchor='ls')
            x += a

tracked([('Columbia in Tech', MUTED)], 22, text, 0, 58)
tracked([('Columbia alumni in tech,', INK)], 58, display, -0.028, 128)
tracked([('from New York to San Francisco.', ACCENT)], 58, display, -0.028, 185)

layer = layer.resize((W, H), Image.LANCZOS)
card = base.convert('RGBA'); card.alpha_composite(layer)
for o in OUT:
    card.convert('RGB').save(o, quality=90)
print('wrote', OUT, INK)
