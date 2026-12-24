"""The people on the list, as figurines. Each is dressed and combed after their own portrait (public/people/):
hair, beard, glasses, what they wear. Stylised on purpose: a likeness to smile at, never a copy of a face.
Add someone: a line here, the portrait in site.ts, then run.sh. A name without a line here gets a passer-by's body."""
import math, numpy as np
from clay import Loft, ball
from people import Tailor, rig

def alum(slug, wear, hair='short', top='sweater', woman=False, tall=None, beard=0, glasses=0, pattern=0, left='free', right='free', shape=(1, 1), seed=1, vee=None, smile=1, shades=False):
    """wear: skin, hair, outer, inner, lower, shoes, bag, detail (sRGB hex)."""
    def make():
        H = tall or (1.66 if woman else 1.77); hem = .56 if top in ('shirt', 'tee') else .475 if top == 'blazer' else .52
        t = Tailor(rig(slug, H, woman, left=left, right=right, share=0), woman, *shape); k = t.k
        t.head(620, 60, plain=True)
        if hair != 'none': t.hair(hair, 520 if hair in ('long', 'bob', 'mop', 'curly') else 380, 60, seed=seed)
        w = (.058, .053, .046, .037) if woman else (.066, .061, .052, .043)
        over = .011 if top in ('shirt', 'tee') else .015
        if top == 'poncho':
            body = t.coat([t.torso(.026, .50, folds=.004), t.sleeve(1, (.082, .080, .072, .056), crease=.006), t.sleeve(-1, (.082, .080, .072, .056), crease=.006)], .50, 520, 90)
        elif top == 'vest':
            body = t.coat([t.torso(.024, .515)], .515, 420, 80); t.coat([t.sleeve(1, w), t.sleeve(-1, w)], .515, 260, 50, 'inner')
        elif top == 'tee':
            body = t.coat([t.torso(over, hem), t.sleeve(1, w, .42), t.sleeve(-1, w, .42)], hem, 460, 80)
        else:
            body = t.coat([t.torso(over, hem), t.sleeve(1, w), t.sleeve(-1, w)], hem, 520, 90)
        if top in ('blazer', 'shirt', 'vest', 'poncho', 'zip'): t.collar(.010 if top != 'poncho' else .020, 60, y1=.876 if top == 'blazer' else .888)
        if vee: t.vee(body, vee, .046 if not woman else .038)
        if top == 'bow':
            t.collar(.010, 60, y1=.876); t.vee(body, .70, .050)
            y, z = .842 * H, .098 * k
            for s in (1, -1): t.add('detail', [Loft([((s * .004, y, z), .010 * k, .009 * k, 3), ((s * .036 * k, y, z - .004), .024 * k, .010 * k, 3), ((s * .040 * k, y, z - .005), .020 * k, .008 * k, 3)], (0, 1, 0), {'chest': 1})], 30, 8, fine=.004, soften=1)
        if top == 'tee': t.hands(90, 14, start=.38)
        else: t.hands(70, 10)
        for s, hold in ((1, left), (-1, right)):
            if hold == 'cup': t.cup(s)
            if hold == 'phone': t.phone(s)
        t.trousers(300, 60, fit=.94 if woman else 1, under=.60 if top in ('shirt', 'tee') else .54, worn=.15); t.shoes(80, 14, slim=.86 if woman else 1, cuff=.034 if woman else .040)
        if shades:
            y = .872 * H + .97 * .228 * k
            t.add('detail', [ball((s * .034 * k, y, .050 * k), (.030 * k, .020 * k, .012 * k), {'head': 1}) for s in (1, -1)] + [Loft([((s * .064 * k, y, .040 * k), .004, .006, 2), ((s * .080 * k, y - .02, -.02 * k), .004, .006, 2)], (0, 1, 0), {'head': 1}) for s in (1, -1)], 90, 16, fine=.005, soften=1)
        t.who = dict(slug=slug, wear=wear.split(), beard=beard, glasses=glasses, pattern=pattern, smile=smile); return t
    make.__name__ = slug.replace('-', '_'); return make

STRIPES, CHECK, PRINT, QUILT = 1, 2, 3, 4
W = dict(woman=True)
ALUMNI = [
    alum('dmitry-shevelenko', 'd9a78a 4a382e 1d1e21 1d1e21 3a4456 1b1a19 222222 222222', 'thin', beard=.35, smile=.2),
    alum('satyen-sangani', 'b98058 3a322d 1f2f63 b9cce6 3a3d44 43332a 222222 222222', 'none', 'zip', vee=.76, beard=.12, right='cup'),
    alum('mohit-daswani', 'b47a56 77736f 1b2238 15161a 4b4d52 1b1a19 222222 222222', 'neat', 'shirt', seed=4),
    alum('sejal-patel-daswani', 'b5805f 1a1717 dfe6f2 dfe6f2 27304a 43332a 222222 222222', 'long', 'shirt', pattern=PRINT, seed=3, **W),
    alum('aditya-naganath', '8d5b3f 171515 1c2434 8db4e6 5b5d4b 43332a 222222 222222', 'short', 'vest', pattern=QUILT, vee=.74, seed=6),
    alum('isaac-silverman', 'd3a184 4b3224 ddd2c0 f1eee8 d2c7b4 77604a 222222 222222', 'mop', 'blazer', vee=.68, beard=.9, tall=1.82, seed=8),
    alum('ben-shen', 'd2a07e 171514 5a5651 5a5651 2f374a dedbd4 222222 222222', 'short', seed=9, left='pocket'),
    alum('nirav-chheda', 'b67d5a 1b1716 7fa9bf d9c4cb 2c3a52 77604a 222222 222222', 'mop', 'blazer', vee=.70, seed=12),
    alum('grace-kim', 'e3b698 191516 3f5fd0 3f5fd0 e2ddd2 dedbd4 222222 222222', 'long', 'shirt', seed=13, right='cup', **W),
    alum('mike-donohue', 'e2b79f 191a1d 2b5590 f4f2ee a89d88 54402f 222222 222222', 'mop', 'blazer', vee=.69, tall=1.83, seed=15, smile=.1),
    alum('eva-sasson', 'd9aa8c 4a3527 d8c07a 18181a 1f2024 1b1a19 222222 222222', 'bun', 'blazer', pattern=CHECK, vee=.70, seed=16, smile=.5, **W),
    alum('angela-mcneal', 'e0b394 4b2f22 f3f0ea f3f0ea 5f7694 dedbd4 222222 222222', 'bob', seed=17, **W),
    alum('brian-wu', 'ddb093 161515 17181b f4f2ee 17181b 121212 222222 111214', 'neat', 'bow', seed=18),
    alum('dan-schlosser', 'cf9878 5a3a28 20332a 20332a 45505f 6a5038 222222 222222', 'short', 'poncho', beard=.95, tall=1.84, seed=19, left='pocket', right='pocket', smile=.5),
    alum('harry-lee', 'cf9a78 181615 1a1f30 1a1f30 6f6a60 1b1a19 222222 222222', 'short', 'shirt', seed=20),
    alum('hyonjee-joo', 'e6bb9f 161314 f3f1ec f3f1ec 3b5478 dedbd4 222222 222222', 'long', 'tee', pattern=STRIPES, seed=21, **W),
    alum('ian-zapolsky', 'e0b299 2a2522 12403f 12403f 34373f 43332a 222222 222222', 'neat', beard=.10, seed=22, right='cup'),
    alum('jillian-ross', 'e6bda6 3a251d 18181b 18181b 4a4f5a 1b1a19 222222 222222', 'long', seed=23, smile=.5, **W),
    alum('justin-zhao', 'cf9871 141314 cfe0f2 cfe0f2 3a4660 dedbd4 222222 222222', 'quiff', 'tee', seed=24),
    alum('keren-baruch', 'e6bca6 4a362b 1e2c55 1e2c55 8a8f98 77604a 222222 222222', 'long', seed=25, left='cup', **W),
    alum('michael-retchin', 'dda788 4a3123 efd9d2 efd9d2 45526a 77604a 222222 222222', 'neat', 'shirt', seed=26),
    alum('yoon-ji-nam', 'e6b596 1a1516 b58a4a b58a4a efe9dc a89d88 222222 151517', 'bun', 'tee', pattern=PRINT, shades=True, seed=27, **W),
    alum('wayne-ting', 'cf9b78 171514 232f55 8fb2e2 232f55 3a2a22 222222 222222', 'neat', 'blazer', vee=.68, seed=28, right='phone'),
    alum('sean-duffy', 'd8a283 251e1b c3cbd6 c3cbd6 2f374a 6a5038 222222 222222', 'short', 'shirt', beard=.55, tall=1.84, seed=29),
    alum('jean-denis-greze', 'd9a286 8d7a68 17191d 17191d 4c5f7c dedbd4 222222 222222', 'quiff', beard=.5, seed=30, tall=1.81),
    alum('shensi-ding', 'e6bb9f 16161a 1f5068 1f5068 e6e1d6 1b1a19 222222 222222', 'long', 'shirt', seed=31, **W),
    alum('gil-feig', 'dba68a 5a4232 3a4038 3a4038 2e3a4e 6a5038 222222 222222', 'neat', beard=.6, seed=32),
    alum('sam-aarons', 'd6a184 251e1b e4e3df b8bcc0 5d6a7e 77604a 222222 222222', 'short', 'shirt', beard=.5, glasses=1, seed=33, left='cup'),
    alum('shruti-van-dyke-gandhi', '9c6748 1b1616 25262a 25262a 6a3a3a 1b1a19 222222 222222', 'bun', 'shirt', seed=34, smile=.6, **W),
]
