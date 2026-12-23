/*
 * The wall, one ray per pixel. The camera stands in front of the middle of
 * the screen and the plane of the wall is the page, so the face of the
 * building scrolls exactly with the words, and everything behind it (reveals,
 * glass, rooms) or in front of it (mullions, the pavement) moves as it really
 * would. The lamplight in the reveals and on the pavement was baked in Cycles
 * (bake/), and the rooms bring their own (rooms/).
 */
import { MAX_ROOMS } from './rooms/map';

export const MAX_BANDS = 12;

export const VERT = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0; gl_Position = vec4(p, 0.0, 1.0); }`;

/** What the shader calls each kind of storey. */
export const KIND = { solid: 0, crown: 1, people: 1, quiet: 1, glass: 2, wide: 3, lobby: 4 } as const;

export const frag = (rooms: string) => `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
uniform vec2 uSize;        // of the canvas, in device pixels
uniform float uScale;      // device pixels in a page pixel
uniform float uTop;        // where the canvas starts on the page
uniform vec3 uEye;         // page x, page y, distance from the wall
uniform vec4 uWall;        // mullion width, roof, pavement, page width
uniform float uTime, uFoot; // seconds; where the page ends
uniform int uBands;
uniform vec4 uBand[${MAX_BANDS}];     // y, height, height of the windows, how many
uniform vec4 uMore[${MAX_BANDS}];     // left of the first window, width of each, row in uWindows, kind
uniform vec4 uRoomIs[${MAX_ROOMS}];  // the light that leaves each room's window, and the shape (w/h) of its opening
uniform vec4 uCrown;       // the top storey: left, width of a window, how many, y
uniform vec4 uDoor;        // the lobby's window: left, top, width, height
uniform vec2 uLobby;       // its room and lamp
uniform sampler2D uReveal, uGrain, uPool, uWindows; // uWindows: room, lamp, warmth, mirrored + where in the room; a row for each storey
out vec4 color;

${rooms}

const vec2 DOOR = vec2(1.10, 2.42); // metres: half its width, and its height
const float LAMPS = 2.15;   // the exposure is for the rooms
const vec3 BRONZE = vec3(0.0070, 0.0061, 0.0051);

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/* Every household has its own bulbs: some paler and cooler, some warmer. */
vec3 bulb(vec3 c, float w) {
  c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(0.99, 1.0, 0.92), 0.16 * smoothstep(0.1, -0.6, w));
  return c * mix(vec3(0.96, 1.0, 1.06), vec3(1.10, 1.0, 0.82), w * 0.5 + 0.5);
}

/* The night sky over a city, y up from the parapet: dark, and a breath of light along the roof. */
vec3 sky(vec2 d) {
  float up = max(d.y, 0.0), side = 0.62 + 0.5 * smoothstep(-0.5, 0.6, d.x);
  return vec3(0.0032, 0.0031, 0.0031) + vec3(0.0190, 0.0168, 0.0146) * side * exp(-up * 11.0);
}

/* Satin metal gives back a wide soft picture of the street: one long pale band at eye level. Each sheet hangs a hair off true. */
vec3 satin(vec2 d, vec2 sheet) {
  float y = d.y + (hash(sheet) - 0.5) * 0.09, x = d.x + (hash(sheet.yx + 3.0) - 0.5) * 0.3;
  float g = exp(-pow((y - 0.03) / 0.15, 2.0)) * (0.45 + 0.75 * smoothstep(-0.7, 0.6, x));
  return BRONZE + vec3(0.0120, 0.0102, 0.0080) * g;
}

/* One pixel-wide line at x = 0, whatever the zoom. */
float hair(float x, float px, float wide) { return clamp((wide - abs(x)) / px + 0.5, 0.0, 1.0); }

/* A room through a window of any shape. at: page pixels from its middle and up from its foot. */
vec3 behind(int id, vec2 at, vec2 size, vec2 look, float lamp, float flip, float blur) {
  float stand = fract(flip) - 0.5; // see lights.ts: where the window stands, to frame what is in the room
  float shape = uRoomIs[id].w, wide = max(size.x, size.y * shape), tall = wide / shape;
  vec2 p = vec2(at.x / wide + 0.5 + stand, (at.y + (tall - size.y) * 0.22) / tall);
  vec3 d = vec3(look, 1.0);
  if (flip >= 1.0) { p.x = 1.0 - p.x; d.x = -d.x; }
  return room(id, p, d, lamp, uTime, wide * uScale * blur);
}

/* The lobby through its posts and its open door. P is on the plane of the wall. */
vec3 lobby(vec2 P, vec2 ray, float blur, float px) {
  vec2 q = P - uDoor.xy;
  float m = uDoor.w / 3.0, x = (q.x - uDoor.z * 0.5) / m, y = (uDoor.w - q.y) / m; // metres from the middle of the door
  vec3 tint = uRoomIs[int(uLobby.x)].rgb * uLobby.y;
  float post = 0.040, soft = max(px / m, (1.0 - blur) * 0.05), wide = uDoor.z * 0.5 / m, a = abs(x);
  float near = min(min(abs(a - DOOR.x), abs(a - 2.56)), wide - a);
  float steel = 1.0 - smoothstep(post - soft, post + soft, near);
  steel = max(steel, 1.0 - smoothstep(post - soft, post + soft, abs(y - DOOR.y)));
  steel = max(steel, 1.0 - smoothstep(post - soft, post + soft, 3.0 - y));
  /* Seen from beside, the hall is set over, so that its far end is what stands in the door. */
  float over = (uDoor.x + uDoor.z * 0.5 - uWall.w * 0.5) / uEye.z * 6.5 * m;
  vec3 c = behind(int(uLobby.x), vec2(q.x - uDoor.z * 0.5 - over, uDoor.w - q.y), uDoor.zw, vec2(ray.x, -ray.y), uLobby.y, 0.5, blur) * LAMPS;
  c *= vec3(1.10, 1.0, 0.84) * mix(1.0, 0.42, smoothstep(1.9, 2.9, y + ray.y * -4.0)); // warm, and low on the ceiling
  if (a > DOOR.x || y > DOOR.y) c = c * 0.90 + vec3(0.004, 0.0036, 0.003); // glass, everywhere but in the doorway
  return mix(c, BRONZE * 1.3 + tint * 0.22 * smoothstep(post * 0.3, post, near), steel);
}

/* The two leaves of the door, swung out over the pavement: glass in steel, with a long pull. Colour, and how much of what is behind it hides. */
vec4 leaves(vec2 P, vec2 ray, float px) {
  float m = uDoor.w / 3.0, x = (P.x - uDoor.x - uDoor.z * 0.5) / m, y = (uDoor.y + uDoor.w - P.y) / m, e = px / m;
  vec3 tint = uRoomIs[int(uLobby.x)].rgb * uLobby.y;
  vec4 c = vec4(0.0);
  if (abs(ray.x) < 1e-4) return c;
  for (int i = 0; i < 2; i++) {
    float hinge = i == 0 ? -DOOR.x : DOOR.x, z = (x - hinge) / ray.x, up = y + ray.y * z; // z metres out from the wall
    if (z < 0.0 || z > 1.06 || up < 0.0 || up > DOOR.y - 0.04) continue;
    float ez = min(e / abs(ray.x), 0.2), rim = min(min(z, 1.06 - z), min(up - 0.02, DOOR.y - 0.04 - up));
    float steel = 1.0 - smoothstep(0.055, 0.055 + max(ez * 0.5, 0.004), rim);
    float pull = hair(z - 0.88, ez, 0.018) * step(0.75, up) * step(up, 1.75);
    bool inner = (hinge < 0.0) == (ray.x > 0.0); // the side that faces the doorway has the light on it
    vec3 metal = BRONZE * 1.5 + tint * (inner ? 0.55 : 0.10) * smoothstep(1.3, 0.0, z);
    float glass = 0.10 + 0.20 * smoothstep(0.35, 0.0, abs(ray.x));
    vec3 body = mix(tint * (inner ? 0.30 : 0.12), metal, max(steel, pull) );
    body += (tint * 0.9 + 0.03) * hair(1.06 - z, ez, 0.010);
    c = vec4(body, max(max(steel, pull), glass));
  }
  return c;
}

vec4 cell(float row, float col) { return texelFetch(uWindows, ivec2(int(col), int(row)), 0); }

void main() {
  vec2 page = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uScale + vec2(0.0, uTop);
  float bar = uWall.x, roof = uWall.y, ground = uWall.z, px = 1.0 / uScale;
  vec2 ray = (page - uEye.xy) / uEye.z; // page pixels across per pixel in
  vec2 look = vec2(ray.x, -ray.y);
  vec3 c;

  if (page.y > ground) {
    /* The pavement comes towards us: where this ray lands on it, across and out from the wall, in metres. */
    float m = uDoor.w / 3.0, eye = max(ground - uEye.y, 1.0), s = eye / (page.y - uEye.y);
    vec2 at = vec2(uEye.x + (page.x - uEye.x) * s - uDoor.x - uDoor.z * 0.5, uEye.z * (1.0 - s)) / m;
    float dz = uEye.z * s / (page.y - uEye.y) * px / m, dx = s * px / m;
    vec3 tint = uRoomIs[int(uLobby.x)].rgb * uLobby.y;
    float fine = textureLod(uGrain, at * 0.55, clamp(log2(dz * 200.0), 0.0, 6.0)).r - 0.5, cloud = textureLod(uGrain, at * 0.11 + 0.4, 0.0).g;
    /* Big square slabs of granite, then the kerb, then the road. */
    const float KERB = 3.05;
    vec2 slab = at / vec2(1.8, 1.02);
    slab.x += 0.5 * mod(floor(slab.y), 2.0);
    vec2 cut = (0.5 - abs(fract(slab) - 0.5)) * vec2(1.8, 1.02);
    bool road = at.y > KERB + 0.30, kerb = at.y > KERB && !road;
    float tone = hash(floor(slab)), joint = max((1.0 - smoothstep(0.005, 0.005 + dz, cut.y)) * min(1.0, 0.012 / dz), 1.0 - smoothstep(0.004, 0.004 + dx, cut.x));
    if (kerb || road) { tone = 0.5; joint = 0.0; }
    if (kerb) joint = 1.0 - smoothstep(0.004, 0.004 + dx, (0.5 - abs(fract(at.x / 2.4) - 0.5)) * 2.4);
    vec3 stone = road ? vec3(0.052, 0.052, 0.054) * (1.0 + 2.2 * fine) : vec3(0.128, 0.126, 0.124) * (0.78 + 0.44 * tone + 0.9 * fine);
    if (kerb) stone *= 1.35;
    stone *= (0.65 + 0.7 * cloud) * (1.0 - 0.6 * joint);
    float pool = textureLod(uPool, vec2(at.x / 14.0 + 0.5, at.y / 6.0), 0.0).r;
    pool = pow(pool, 4.5) * smoothstep(9.0, 4.0, at.y); // deeper than it was baked: wet stone takes the faint light
    vec3 spill = mix(tint, vec3(dot(tint, vec3(0.3, 0.6, 0.1))), 0.15);
    c = stone * (pool * spill * 78.0 + vec3(0.017, 0.016, 0.015));
    /* It has rained: the door again, upside down, drawn out and broken by the stone. */
    float down = page.y - ground, wet = road ? 0.75 : 0.35 + 0.65 * smoothstep(0.38, 0.62, cloud);
    float shiver = fine * 0.16 + (road ? 0.0 : (tone - 0.5) * 0.05);
    /* Standing water and uneven flags: nothing in it keeps a straight side. */
    vec2 ripple = textureLod(uGrain, at * vec2(0.30, 0.9), 3.0).rg + 0.35 * textureLod(uGrain, at * vec2(0.9, 2.4) + 0.3, 2.5).gr - 0.675;
    float sway = m * (ripple.x * (0.35 + 0.22 * at.y) + (road ? 0.0 : (tone - 0.5) * 0.22));
    vec3 image = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < 7; i++) {
      float k = (float(i) - 3.0 + 0.6 * (hash(gl_FragCoord.xy + float(i)) - 0.5)) * (road ? 0.15 : 0.11) + shiver, w = exp(-k * k * 6.0);
      vec2 P = vec2(page.x + sway + m * (0.05 * (mod(float(i) * 3.0, 7.0) - 3.0) + 0.06 * (hash(gl_FragCoord.yx + float(i)) - 0.5)), ground - down * (1.0 + k + ripple.y * 0.35) - 1.0);
      bool inside = P.x > uDoor.x && P.x < uDoor.x + uDoor.z && P.y > uDoor.y;
      vec3 v = inside ? lobby(P, vec2(ray.x, -ray.y), 0.10, 3.0 * px) : BRONZE;
      v *= min(1.0, 1.1 / max(v.r, max(v.g, v.b))); // a lamp seen in stone keeps its colour
      vec4 l = leaves(P, vec2(ray.x, -ray.y), 3.0 * px);
      image += w * mix(v, l.rgb, l.a);
      total += w;
    }
    c += image / total * (0.04 + 0.46 * pow(1.0 - clamp(ray.y, 0.0, 1.0), 5.0)) * wet * (0.65 + 0.7 * smoothstep(-0.25, 0.25, ripple.y)) * (1.0 - 0.6 * joint);
    if (kerb) c += (tint * 0.10 * pool + 0.004) * (1.0 - smoothstep(0.0, 0.03 + dz, at.y - KERB));
    if (road) c *= 0.35 + 0.65 * smoothstep(0.0, 0.10, at.y - KERB - 0.30); // the drop to the gutter
    c *= 1.0 - 0.94 * (uWall.w < 900.0 ? smoothstep(0.18, 0.46, down / (uFoot - ground)) : smoothstep(0.38, 0.74, down / (uFoot - ground))); // out of the light, and under the small print
    c *= 1.0 - 0.70 * exp(-at.y * 8.0) * step(uDoor.z * 0.5 / m, abs(at.x)); // the wall's own foot
  } else {
    int b = -1;
    for (int i = 0; i < uBands; i++) if (page.y >= uBand[i].x) b = i;
    vec4 band = b < 0 ? vec4(0.0) : uBand[b], more = b < 0 ? vec4(0.0) : uMore[b];
    float win = more.y, high = band.z, pitch = win + bar;
    int kind = int(more.w);
    /* The mullions of the crown run on, over the parapet and a little past it. */
    float crest = roof - bar * 2.6;
    bool crowned = page.y < uCrown.w && page.y > crest;
    if (crowned) { more.xy = uCrown.xy; band = vec4(roof, uCrown.w - roof, 0.0, uCrown.z); win = more.y; high = 0.0; pitch = win + bar; }

    /* The mullions stand proud of the wall: we may meet one first. */
    float proud = bar * 0.8;
    bool barred = kind == 1 || kind == 2 || crowned;
    float nx = page.x - ray.x * proud - more.x + bar, k = floor(nx / pitch), fx = nx - k * pitch;
    float bx = page.x - more.x + bar, kb = floor(bx / pitch), gx = bx - kb * pitch;
    bool front = barred && fx < bar && k >= 0.0 && k <= band.w;
    bool flank = barred && !front && gx < bar && kb >= 0.0 && kb <= band.w;

    if (page.y < roof && !front) {
      c = sky(vec2(look.x, (roof - page.y) / uEye.z));
    } else if (front) {
      /* Black steel: a flange with a soft roll of light down it, its corners polished by hands and weather. */
      float f = fx / bar, v = clamp((page.y - band.x) / max(high, 1.0), 0.0, 1.0);
      float beside = high > 0.0 && page.y < band.x + high ? smoothstep(0.0, 0.1, v) * smoothstep(1.0, 0.92, v) : 0.0;
      vec4 l = k > 0.5 ? cell(more.z, k - 1.0) : vec4(0.0), o = k < band.w - 0.5 ? cell(more.z, k) : vec4(0.0);
      if (crowned) l = o = vec4(0.0);
      c = satin(look, vec2(k, floor(band.x))) * (0.72 + 1.15 * exp(-pow((f - 0.66) / 0.20, 2.0)));
      float dusk = exp(-max(page.y - roof, 0.0) / (uEye.z * 0.16)); // the last of the light is on the metal nearest the sky
      c += vec3(0.020, 0.0178, 0.0152) * dusk * exp(-pow((f - 0.66) / 0.24, 2.0));
      c += (1.0 + 0.7 * dusk) * (vec3(0.150, 0.132, 0.108) * (0.45 + 0.55 * smoothstep(-0.6, 0.5, look.x)) + uRoomIs[int(o.x)].rgb * o.y * beside * 0.55) * hair(fx - bar + px * 0.7, px, px * 0.5);
      c += (vec3(0.050, 0.044, 0.036) + uRoomIs[int(l.x)].rgb * l.y * beside * 0.55) * hair(fx - px * 0.7, px, px * 0.5);
    } else if (flank) {
      /* Its side, lit by the window it stands beside. */
      float col = ray.x < 0.0 ? kb : kb - 1.0;
      c = BRONZE * 0.7;
      if (col >= 0.0 && col < band.w && page.y < band.x + high) {
        vec4 w = cell(more.z, col);
        float v = (page.y - band.x) / high;
        c += bulb(uRoomIs[int(w.x)].rgb, w.z) * w.y * 0.42 * smoothstep(0.0, 0.12, v) * smoothstep(1.0, 0.9, v);
      }
    } else {
      float col = kind == 0 ? 0.0 : floor((page.x - more.x) / pitch);
      vec2 q = page - vec2(more.x + col * pitch, band.x); // from the top left of the window
      bool hole = high > 0.0 && col >= 0.0 && col < band.w && q.x > 0.0 && q.x < win && q.y < high;
      if (hole && kind == 4) {
        c = lobby(page, ray, 1.0, px);
      } else if (hole) {
        vec4 w = cell(more.z, col);
        int id = int(w.x);
        vec3 tint = bulb(uRoomIs[id].rgb, w.z) * w.y;
        float R = kind == 3 ? high * 0.075 : kind == 2 ? bar * 0.8 : win * 0.15;
        float tx = ray.x > 0.0 ? (win - q.x) / ray.x : q.x / max(-ray.x, 1e-6);
        float ty = ray.y > 0.0 ? (high - q.y) / ray.y : q.y / max(-ray.y, 1e-6);
        float t = min(tx, ty);
        vec2 g = q + ray * R; // where the ray would cross the glass
        if (t < R) {
          /* The reveal: polished metal. It takes the lamplight, and gives back the room beside it. */
          vec2 hit = q + ray * t;
          bool side = tx < ty;
          float along = side ? 1.0 - hit.y / high : 1.0 - hit.x / win, deep = t / R;
          float slot = side ? (ray.x > 0.0 ? 2.0 : 3.0) : (ray.y > 0.0 ? 0.0 : 1.0);
          float lamp = textureLod(uReveal, vec2((slot + mix(0.008, 0.992, deep)) / 4.0, along), 0.0).r;
          vec2 d = look;
          if (side) { g.x = ray.x > 0.0 ? 2.0 * win - g.x : -g.x; d.x = -d.x; }
          else { g.y = ray.y > 0.0 ? 2.0 * high - g.y : -g.y; d.y = -d.y; }
          vec3 seen = min(behind(id, vec2(g.x - win * 0.5, high - g.y), vec2(win, high), d, w.y, w.w, 0.16), vec3(0.8));
          c = BRONZE * 0.8 + tint * lamp * lamp * 1.15 + bulb(seen, w.z) * (kind == 2 ? 0.038 : 0.34);
          c += (tint * 0.9 + 0.006) * hair(t * length(ray) - px * 0.5, px, px * 0.5);
        } else {
          float f = max(1.4, bar * 0.14);
          vec2 e = min(g, vec2(win, high) - g);
          float rim = min(e.x, e.y) - f;
          if (kind == 3) { // three panes
            float third = abs(abs(g.x - win * 0.5) - win * (win > high * 1.6 ? 0.335 : 9.0)) - bar * 0.28;
            rim = min(rim, third);
          }
          vec3 room_ = bulb(behind(id, vec2(g.x - win * 0.5, high - g.y), vec2(win, high), look, w.y, w.w, 1.0), w.z) * LAMPS;
          room_ *= 0.70 + 0.55 * smoothstep(0.02, 0.55, dot(room_, vec3(0.3, 0.6, 0.1))); // the lamp's own pool, against the corners
          vec2 tilt = (vec2(hash(vec2(col * 2.0, band.x)), hash(vec2(band.x, col * 3.0))) - 0.5) * vec2(0.30, 0.12);
          float gloss = exp(-pow((look.y + tilt.y - 0.10 + 0.10 * (look.x + tilt.x)) / 0.13, 2.0));
          vec3 night = vec3(0.0016, 0.0015, 0.0014) + vec3(0.0085, 0.0075, 0.0064) * gloss;
          room_ *= kind == 2 ? 0.22 : mix(0.55, 1.0, smoothstep(0.0, 0.3, w.y)); // a dark room is a shape and no more
          c = room_ * 0.95 + night * (kind == 2 ? 1.0 : 0.6);
          c = mix(BRONZE * 0.55 + tint * 0.16 * smoothstep(-px * 1.5, 0.0, rim), c, smoothstep(-px, 0.0, rim));
        }
      } else {
        /* Solid metal: long sheets, close joints, and the light of the window above on the ledge. */
        float down = page.y - band.x - high;
        vec2 sheet = vec2(kind == 0 || kind > 2 ? floor((page.x - uWall.w * 0.5) / (uWall.w / 5.0) + 0.5) : col, floor(band.x));
        float grain = textureLod(uGrain, page / vec2(900.0, 160.0), 0.0).r - 0.5;
        c = satin(look, sheet) * (1.0 + grain * 0.22);
        if (kind == 0 || kind > 2) {
          float jx = fract((page.x - uWall.w * 0.5) / (uWall.w / 5.0) + 0.5) * uWall.w / 5.0;
          c *= 1.0 - 0.5 * hair(jx - px, px, px * 0.5);
          c += vec3(0.007, 0.006, 0.005) * hair(jx - px * 2.0, px, px * 0.5);
        }
        if (barred && col >= 0.0 && col < band.w) {
          vec4 w = cell(more.z, col);
          vec3 tint = bulb(uRoomIs[int(w.x)].rgb, w.z) * w.y;
          float in_ = smoothstep(0.0, win * 0.10, min(q.x, win - q.x));
          c += (tint * 1.2 * in_ + vec3(0.016, 0.014, 0.012)) * hair(down - px, px, px);
          c += tint * 0.050 * in_ * exp(-down / (win * 0.045));
        }
        /* The head and foot of every storey catch a thread of light. */
        c += vec3(0.013, 0.0112, 0.0092) * hair(page.y - band.x - px * 0.5, px, px * 0.5) * (kind == 0 ? 1.0 : 0.0);
        if (page.y < uCrown.w) { // the parapet: a bright coping, and a shadow under its lip
          float t = page.y - roof, lip = (uCrown.w - roof) * 0.30;
          c *= t < lip ? 1.9 : 1.0 - 0.65 * exp(-(t - lip) / lip);
          c += vec3(0.130, 0.114, 0.094) * (0.45 + 0.6 * smoothstep(-0.6, 0.6, look.x)) * hair(t - px * 0.7, px, px * 0.7);
        }
      }
    }
  }

  vec4 leaf = page.y > uDoor.y - uDoor.w ? leaves(page, ray, px) : vec4(0.0);
  c = mix(c, leaf.rgb, leaf.a);

  /* The photograph: exposure, a soft shoulder, a little grain. */
  c *= 1.25;
  c = c * (1.0 + c * 0.16) / (1.0 + c * 0.92);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = hash(gl_FragCoord.xy + fract(uTop) * 31.0) + hash(gl_FragCoord.yx + 17.0) - 1.0;
  color = vec4(c + n * 0.011, 1.0);
}`;
