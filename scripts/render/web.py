"""The renders in out/, as the pictures the site serves. Needs Pillow."""
import os
import shutil
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'out'); public = os.path.join(here, '../../public'); src = os.path.join(here, '../../src')


def save(im, to, width, quality):
    to = os.path.join(public, to); os.makedirs(os.path.dirname(to), exist_ok=True)
    im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(to, quality=quality, method=6)
    print(os.path.relpath(to, public), os.path.getsize(to) // 1024, 'KB')


for shape, widths in (('wide', (1600, 2880)), ('tall', (800, 1200))):
    im = Image.open(f'{out}/event-{shape}.png').convert('RGB')
    for w in widths: save(im, f'gathering/{shape}-{w}.webp', w, 82)
    shutil.copy(f'{out}/event-{shape}.json', f'{src}/components/gathering/{shape}.json')
    for name in ('campus', 'rotunda'):
        save(Image.open(f'{out}/{name}-{shape}.png').convert('RGB'), f'journey/{name}-{shape}.webp', 2560 if shape == 'wide' else 1200, 80)
