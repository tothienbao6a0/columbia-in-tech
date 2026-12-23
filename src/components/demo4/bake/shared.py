"""The sun and the glass, for everything that needs to agree on them. Centimetres; x right, y away from the reader, z up."""
import math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '..', 'art')

AZ, EL = math.radians(37), math.radians(33)  # the same sun as ../light.ts
SUN = (math.cos(AZ) * math.cos(EL), math.sin(AZ) * math.cos(EL), math.sin(EL))
SUN_ANGLE = math.radians(1.6)
# A place card is so low that its shadow would be a hard little wedge: there the sun is let through thin curtain.
VEILED = {'card': math.radians(15), 'end': math.radians(4.5)}
SUN_POWER, SUN_COLOR = 5.2, (1, .885, .72)
TILT = math.radians(14)  # the camera, from straight above

# What each picture covers: left, near edge, width, depth.
BOX = {'open': (-45, -21, 61, 37), 'cup': (-26, -19, 38, 33), 'glass': (-19, -14, 27, 22), 'end': (-22, -19, 45, 37), 'card': (-7.5, -3, 13, 28)}
# Where the glass stands.
GLASS = {'open': (-24.3, 4.6), 'glass': (0, 0), 'end': (14.2, 10.6)}
# Which part of the table its light is worked out for.
SPILL = {'open': (-44.5, -11, 27, 22), 'glass': (-20.2, -15.6, 27, 22), 'end': (-9, -6, 30, 24)}


def smooth(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def spline(points, n=10):
    p = np.array([points[0]] * 2 + list(points) + [points[-1]] * 2, float)
    out = []
    for i in range(len(p) - 3):
        a, b, c, d = p[i:i + 4]
        for k in range(n):
            t = k / n
            out.append(((1 - t) ** 3 * a + (3 * t ** 3 - 6 * t * t + 4) * b + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * c + t ** 3 * d) / 6)
    out.append(p[-1])
    kept = [out[0]]
    for q in out[1:]:
        if np.hypot(*(q - kept[-1])) > 1e-3:
            kept.append(q)
    return np.array(kept)


TUMBLER = [(0, .28), (1.6, .24), (2.6, .05), (3.0, .03), (3.28, .25), (3.40, .8), (3.5, 2), (3.58, 4), (3.65, 6), (3.7, 8), (3.71, 8.5),
           (3.67, 8.63), (3.56, 8.68), (3.46, 8.6), (3.44, 8.4), (3.40, 6), (3.33, 4), (3.24, 2.5), (3.05, 1.72), (2.4, 1.38), (1.2, 1.26), (0, 1.24)]
TINT, DENSITY, IOR = (.46, .80, .965), .55, 1.5
ABSORB = [DENSITY * (1 - c) for c in TINT]
WOBBLE = .03  # blown by hand
FLUTES, FLUTE = 13, .055


def flute(angle, z):
    """The ribs inside the wall, which throw the fan of light."""
    return FLUTE * np.cos(FLUTES * angle) * smooth(1.9, 3.4, z) * (1 - smooth(5.6, 8.0, z))


def midwall(z):
    return np.interp(z, [0, 2, 4, 6, 8, 8.6], [3.2, 3.35, 3.455, 3.525, 3.57, 3.57])
