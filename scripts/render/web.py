"""The renders in out/, as the pictures and films the site serves. Needs Pillow, numpy, cwebp's codec in Pillow, and ffmpeg. Name one (roof cuts) to do only that."""
import os, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter

here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'out'); public = os.path.join(here, '../../public')
wanted = sys.argv[1:] or ['roof', 'cuts']


smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def frame(name, shape, i):
    return next(p for p in (f'{out}/film/{name}-{shape}-{i:04d}.{e}' for e in ('jpg', 'png')) if os.path.exists(p))


def save(im, to, width, quality, **how):
    to = os.path.join(public, to); os.makedirs(os.path.dirname(to), exist_ok=True)
    im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(to, quality=quality, method=6, **how)
    return os.path.getsize(to) // 1024


ROUND = 'flags=lanczos+accurate_rnd+full_chroma_int+full_chroma_inp'
VIDEO = f'scale=in_range=pc:out_range=pc:{ROUND},format=gbrp,scale=out_color_matrix=bt709:out_range=tv:{ROUND},format=yuv444p,setparams=range=tv:colorspace=bt709'  # said once and at the start: left to ffmpeg, the films came out 3 levels darker than the pictures under them


def settle(name, shape):
    """
    The loop's frames again, with whatever does not move held still. Each frame has its own faint grain, and the film
    pulsed wherever the encoder looked at it afresh.
    """
    to = f'{out}/film/{name}-still-{shape}'
    ims = np.stack([np.asarray(Image.open(frame(name, shape, i)).convert('RGB')) for i in range(0, 288, 2)]); rest = np.empty(ims.shape[1:], np.float32)
    for y in range(0, len(rest), 50): rest[y:y + 50] = np.median(ims[:, y:y + 50], 0)
    for i, im in enumerate(ims):
        d = np.abs(im - rest).max(2); near = np.asarray(Image.fromarray(np.clip(d, 0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.5)), np.float32)
        k = smooth(3, 9, near)[..., None]; Image.fromarray((rest + (im - rest) * k + .5).astype(np.uint8)).save(f'{to}-{2 * i:04d}.jpg', quality=96, subsampling=0)
    return f'{name}-still'


def loop(name, shape, to, crf):
    """A loop's frames as a film every browser plays, in the colours of the picture it lies on. Only each second frame was rendered: ffmpeg makes the ones between."""
    name = settle(name, shape); to = os.path.join(public, to)
    first = f"[0]loop=loop=1:size=288:start=0,trim=end_frame=146,setpts=N/(12*TB),{VIDEO},minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none,trim=end_frame=288,setpts=N/(24*TB)[a]"
    source = ['-framerate', '12', '-start_number', '0', '-pattern_type', 'glob', '-i', f'{out}/film/{name}-{shape}-????.jpg']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *source, '-filter_complex', f'{first};[a]scale=trunc(iw/2)*2:trunc(ih/2)*2:{ROUND},format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709[v]', '-map', '[v]', '-frames:v', '288', '-r', '24',
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-g', '288', '-keyint_min', '288', '-sc_threshold', '0', '-movflags', '+faststart', to], check=True)
    print(os.path.relpath(to, public), os.path.getsize(to) // 1024, 'KB')


if 'roof' in wanted:
    for shape, widths in (('wide', (1600, 2880)), ('tall', (800, 1200))):
        im = Image.open(f'{out}/roof-{shape}.png').convert('RGB')
        for w in widths: print('roof', shape, w, save(im, f'roof/{shape}-{w}.webp', w, 82), 'KB')
        loop('roof', shape, f'roof/{shape}.mp4', 25)
if 'cuts' in wanted:
    for name in ('dinner', 'reunion', 'hike', 'talk', 'come', 'planet'):
        im = Image.open(f'{out}/cut-{name}.png').convert('RGBA'); r, g, b, a = im.split()
        a = a.point(lambda q: max(0, round((q - 14) * 255 / 241))); im = Image.merge('RGBA', (r, g, b, a)); im = im.crop(a.getbbox())  # the faintest of the shadow would end in a line
        size = save(im, f'scenes/{name}.webp', 960, 82); print(f"{name}: width: 960, height: {round(im.height * 960 / im.width)}", size, 'KB')
