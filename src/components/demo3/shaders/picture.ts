import { SHARED } from './atmosphere';
import { BRIDGE } from './bridge';

/** Blocks of words the picture makes room for at one time. */
export const MOST_WORDS = 6;

/** Sky, sun, what stands in the cloud, and the cloud, as one photograph. */
export const PICTURE = /* glsl */ `
in vec2 v;
${SHARED}
uniform sampler2D uCloud, uFront, uStood;
uniform vec2 uPixels, uCss;
uniform float uThingShown, uSaturation, uFilter;
uniform int uThing;
uniform float uFoot; // where the footer begins, in CSS pixels down
uniform float uWords[${MOST_WORDS}]; // where each ends, in CSS pixels down
uniform float uWordsShown[${MOST_WORDS}];
out vec4 o;
${BRIDGE}

/* Catmull-Rom, so the cloud's edges stay crisp when it is drawn larger. */
vec4 sharp(sampler2D s, vec2 uv) {
  vec2 r = vec2(textureSize(s, 0)), p = uv * r - 0.5, f = fract(p), i = p - f;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  vec2 t0 = (i - 0.5) / r, t3 = (i + 2.5) / r, t12 = (i + 0.5 + w2 / w12) / r;
  vec4 c = texture(s, vec2(t12.x, t0.y)) * w12.x * w0.y + texture(s, vec2(t0.x, t12.y)) * w0.x * w12.y + texture(s, t12) * w12.x * w12.y
    + texture(s, vec2(t3.x, t12.y)) * w3.x * w12.y + texture(s, vec2(t12.x, t3.y)) * w12.x * w3.y;
  c = max(c / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
  c.a = min(c.a, 1.0);
  return c;
}
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

/* How firmly the sky is held dark at a height on the screen, in CSS pixels down. */
float heldAt(float y) {
  float hold = 0.0;
  for (int i = 0; i < ${MOST_WORDS}; i++) {
    float q = max(y - uWords[i], 0.0) / max(60.0, uCss.y * 0.16);
    hold = max(hold, exp(-q * q * 1.6) * uWordsShown[i]);
  }
  return hold;
}

/* Whether a height on the screen has words at it, or just above it. */
float wordsAt(float y) {
  float most = 0.0;
  for (int i = 0; i < ${MOST_WORDS}; i++) most = max(most, (1.0 - smoothstep(0.02, 0.07, (y - uWords[i]) / uCss.y)) * uWordsShown[i]);
  return most;
}

void main() {
  vec3 dir = normalize(uView * vec3((v * 2.0 - 1.0) * uFov, 1.0));
  vec4 cloud = sharp(uCloud, v), front = sharp(uFront, v);
  float down = 1.0 - v.y, off = acos(clamp(dot(dir, uSun), -1.0, 1.0));
  vec3 sky = skyAt(vec3(dir.x, max(dir.y, -0.02), dir.z));
  vec3 sun = uSunlight * (smoothstep(0.0125, 0.004, off) * 1.6 + 0.00011 / (off * off + 0.00035) + exp(-off * 9.0) * 0.022);
  vec3 glow = uSunlight * exp(-off * 6.0) * 0.012;
  // The sun is all there or not there: held dark behind words its disc would be a grey spot, so it waits until they have gone.
  vec3 at = transpose(uView) * uSun;
  float y = down * uCss.y, clear_ = 1.0 - smoothstep(0.0, 0.06, wordsAt((0.5 - at.y / max(at.z, 0.05) / uFov.y * 0.5) * uCss.y));
  sun *= clear_;
  glow *= mix(0.35, 1.0, clear_);
  // A graduated filter over the lens, as a photographer would use against this sky.
  float grad = mix(uFilter, 1.0, smoothstep(0.18, 0.56, down));
  sky *= grad;
  glow *= grad * grad;
  sun = mix(sun * grad, sun, smoothstep(0.06, 0.02, off));

  vec3 light = cloud.rgb + cloud.a * (sky + sun);
  float open = cloud.a; // how much of this is sky
  if (uThing > 0) {
    vec4 thing;
    if (uThing == 1) {
      float far;
      thing = bridge(dir, uPixels.y, far);
      thing.rgb = mix(thing.rgb, hazeAt(dir) * thing.a, 1.0 - exp(-pow(far / 34.0, 1.35) * 1.5));
    } else thing = texture(uStood, v);
    thing *= uThingShown;
    open *= 1.0 - thing.a;
    vec3 behind = max(light - front.rgb, 0.0);
    if (thing.a > 0.0) light = front.rgb + behind * (1.0 - thing.a) + front.a * thing.rgb;
  }
  vec3 c = film(light + glow);
  c = clamp(mix(vec3(dot(c, vec3(0.25, 0.65, 0.1))), c, uSaturation), 0.0, 1.0);

  // Beside and above words the sky is held just dark enough to read them on: the
  // whole width of it, so it looks like the evening and not like a shadow.
  float hold = heldAt(y);
  hold *= mix(1.0, smoothstep(0.012, 0.13, off), clear_ * smoothstep(0.0, 0.7, 1.0 - hold)); // under the words the sun keeps its glow
  if (hold > 0.0) {
    float k = dot(pow(c, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)) / 0.158;
    // Towards blue as it darkens, as a sky does; cloud only goes into shade, and keeps its shape.
    float held = 1.0 / sqrt(sqrt(1.0 + k * k * k * k));
    vec3 sky_ = mix(c * pow(vec3(held), vec3(1.15, 1.0, 0.7) / 2.2), pow(0.158 * k * held, 1.0 / 2.2) * vec3(0.94, 0.95, 1.24), (1.0 - held) * 0.8);
    float dim = min(1.0, 1.24 / (k + 1.07));
    vec3 shaded = mix(c * pow(dim, 1.0 / 2.2), pow(0.158 * k * dim, 1.0 / 2.2) * vec3(1.03, 0.94, 1.16), (1.0 - dim) * 0.85);
    c = mix(c, mix(shaded, sky_, open), hold);
  }
  // The last of the light leaves the cloud at our feet, where the page's own small print is.
  c *= mix(vec3(1.0), vec3(0.42, 0.355, 0.48), smoothstep(uFoot - uCss.y * 0.2, uFoot + 12.0, y));
  o = vec4(c + (dither(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
