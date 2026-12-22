import { SHARED } from './atmosphere';
import { BRIDGE } from './bridge';

/** Blocks of words the picture makes room for at one time. */
export const MOST_WORDS = 4;

/** Sky, sun, what stands in the cloud, and the cloud, as one photograph. */
export const PICTURE = /* glsl */ `
precision highp sampler3D;
in vec2 v;
${SHARED}
uniform sampler2D uCloud, uFront, uCityPicture;
uniform sampler3D uVolume;
uniform vec2 uPixels, uCss;
uniform float uThingShown, uSaturation, uFilter, uVeil;
uniform vec3 uVeilColour;
uniform int uThing;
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

void main() {
  vec3 dir = normalize(uView * vec3((v * 2.0 - 1.0) * uFov, 1.0));
  vec4 cloud = sharp(uCloud, v), front = sharp(uFront, v);
  float down = 1.0 - v.y, off = acos(clamp(dot(dir, uSun), -1.0, 1.0));
  vec3 sky = skyAt(vec3(dir.x, max(dir.y, -0.02), dir.z));
  vec3 sun = uSunlight * (smoothstep(0.0125, 0.004, off) * 1.6 + 0.00011 / (off * off + 0.00035) + exp(-off * 9.0) * 0.022);
  vec3 glow = uSunlight * exp(-off * 6.0) * 0.012;
  // A graduated filter over the lens, as a photographer would use against this sky.
  float grad = mix(uFilter, 1.0, smoothstep(0.18, 0.56, down));
  sky *= grad;
  glow *= grad * grad;
  sun = mix(sun * grad, sun, smoothstep(0.06, 0.02, off));

  vec3 light = cloud.rgb + cloud.a * (sky + sun);
  if (uThing > 0) {
    vec4 thing;
    if (uThing == 1) {
      float far;
      thing = bridge(dir, uPixels.y, far);
      thing.rgb = mix(thing.rgb, hazeAt(dir) * thing.a, 1.0 - exp(-pow(far / 34.0, 1.35) * 1.5));
    } else thing = texture(uCityPicture, v);
    thing *= uThingShown;
    vec3 behind = max(light - front.rgb, 0.0);
    if (thing.a > 0.0) light = front.rgb + behind * (1.0 - thing.a) + front.a * thing.rgb;
  }
  vec3 c = film(light + glow);
  c = clamp(mix(vec3(dot(c, vec3(0.25, 0.65, 0.1))), c, uSaturation), 0.0, 1.0);

  // In thick cloud the light still moves: large, slow and faint.
  if (uVeil > 0.0) {
    float drift = textureLod(uVolume, vec3(v * vec2(uCss.x / uCss.y, 1.0) * 0.22, uTime * 0.006), 2.0).b;
    float fine = textureLod(uVolume, vec3(v * vec2(uCss.x / uCss.y, 1.0) * 0.5 + 0.3, uTime * 0.011), 1.5).b;
    float thick = clamp(0.42 + (0.5 - drift) * 1.5 + (0.5 - fine) * 0.5 + 0.35 * (down - 0.5), 0.0, 1.0);
    c = mix(c, uVeilColour * mix(vec3(1.0), vec3(0.915, 0.835, 0.815), thick), uVeil);
  }

  // Beside and above words the sky is held just dark enough to read them on: the
  // whole width of it, so it looks like the evening and not like a shadow.
  float y = down * uCss.y;
  float hold = 0.0;
  for (int i = 0; i < ${MOST_WORDS}; i++) {
    if (uWordsShown[i] <= 0.0) continue;
    float q = max(y - uWords[i], 0.0) / max(60.0, uCss.y * 0.16);
    // Under the words the sun keeps its glow.
    float glowing = mix(1.0, smoothstep(0.012, 0.15, off), smoothstep(0.0, 0.9, q));
    hold = max(hold, exp(-q * q * 1.6) * glowing * uWordsShown[i]);
  }
  if (hold > 0.0) {
    float k = dot(pow(c, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)) / 0.158;
    k *= k; k *= k;
    // Towards blue as it darkens, as a sky does.
    c *= pow(vec3(mix(1.0, 1.0 / sqrt(sqrt(1.0 + k)), hold)), vec3(1.15, 1.0, 0.7) / 2.2);
  }
  o = vec4(c + (dither(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
