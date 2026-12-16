"""
The site's one font file, public/fonts/allo-cit.woff2, cut from the full Allo
variable font (node_modules/allo-font, 932 KB): weight pinned at Regular 400
and roundness at ROND 55 (the only ones the site uses, see docs/design.md),
optical size kept so display type stays display type, every OpenType feature
kept (kerning, tabular figures), and only Latin characters. OFL 1.1, no
Reserved Font Name; the licence travels with the font in the package.

  python3 -m venv /tmp/og && /tmp/og/bin/pip install fonttools brotli
  /tmp/og/bin/python scripts/fonts/subset.py \\
    node_modules/allo-font/fonts/webfonts/AlloVariable.woff2 public/fonts/allo-cit.woff2
"""
import io, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

src, out = sys.argv[1], sys.argv[2]
font = TTFont(src)
instancer.instantiateVariableFont(font, {'wght': 400, 'ROND': 55}, inplace=True)
# Round-trip before subsetting: subsetting the lazily loaded instance trips on missing glyph data.
buf = io.BytesIO()
font.flavor = None
font.save(buf)
buf.seek(0)
font = TTFont(buf)

LATIN = [
    *range(0x20, 0x7F),      # Basic Latin
    *range(0xA0, 0x180),     # Latin-1 and Latin Extended-A (names with accents)
    0x131, 0x152, 0x153, 0x2C6, 0x2DA, 0x2DC,
    *range(0x2000, 0x2070),  # punctuation: ’ “ ” – — … · and spaces
    0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2197, 0x2208, 0x2212, 0x00D7,
]
opts = subset.Options()
opts.layout_features = ['*']
opts.flavor = 'woff2'
opts.name_IDs = ['*']
opts.notdef_outline = True
sub = subset.Subsetter(opts)
sub.populate(unicodes=LATIN)
sub.subset(font)
font.flavor = 'woff2'
font.save(out)
print(out)
