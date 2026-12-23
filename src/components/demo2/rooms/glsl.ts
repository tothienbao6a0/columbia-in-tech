/**
 * The rooms' share of the wall's fragment shader. A room is a photographed box (five walls, met exactly) with
 * photographed cards standing in it: thin things are flat, deep things carry a front and a back surface and are
 * walked through. All in metres inside.
 */
export const ROOM_GLSL = /* glsl */ `
uniform highp sampler2DArray uRoomLit;   // lamp light, encoded; alpha = coverage
uniform highp sampler2DArray uRoomSky;   // dusk light, grey, half size
uniform highp sampler2DArray uRoomDepth; // red: where a thing begins, green: where it ends
uniform highp sampler2D uRoomMap;        // one row for each room, see mapData()
uniform float uRoomReady[20];

vec4 roomAt(int id, int i) { return texelFetch(uRoomMap, ivec2(i, id), 0); }

/* What light a texel sends, for this much lamp. The dusk takes its hue from the thing it falls on. */
vec3 roomLight(vec3 at, float lod, float lamp, vec2 range) {
  vec3 lit = textureLod(uRoomLit, at, lod).rgb;
  lit = pow(max(mix(vec3(dot(lit, vec3(0.25, 0.6, 0.15))), lit, 1.0 / 1.7), 0.0), vec3(2.2)) * range.x; // stored too vivid, see pack.py
  float sky = pow(textureLod(uRoomSky, at, max(lod - 1.0, 0.0)).r, 2.2) * range.y;
  vec3 hue = lit / vec3(1.0, 0.80, 0.60);
  hue /= max(dot(hue, vec3(0.25, 0.6, 0.15)), 1e-4);
  return lit * lamp + sky * mix(vec3(0.97, 1.0, 1.03), clamp(hue, 0.4, 1.8), 0.55);
}

/* Where a card is solid at a point of it: x where that begins, y where it ends (0..1 of its depth). */
vec2 roomSolid(vec4 M, vec2 c, vec2 size, int layer) {
  return texelFetch(uRoomDepth, ivec3((M.xy + M.zw * c) * size, layer), 0).rg * (255.0 / 250.0);
}

/* One card. Returns colour and coverage, and how far along the ray it stands. o, d in metres; s = pixels of screen for a metre at the glass. */
vec4 roomCard(int id, int at, vec3 o, vec3 d, float layer, float s, float lamp, float time, vec2 range, out float far) {
  vec4 R = roomAt(id, at), M = roomAt(id, at + 1), W = roomAt(id, at + 2), K = roomAt(id, at + 3);
  vec3 q = vec3(o.x, o.z * W.w + o.y * W.z, o.z * W.z - o.y * W.w); // across, up, away in the card's own frame
  vec3 v = vec3(d.x, d.z * W.w + d.y * W.z, d.z * W.z - d.y * W.w);
  float lod = max(log2(K.x / s), 0.0);
  far = max((K.w - q.z) / v.z, 0.0);
  if (K.y < 0.5) {
    vec2 c = q.xy + v.xy * far;
    if (c.x < R.x || c.x > R.z || c.y < R.y || c.y > R.w) return vec4(0.0);
    vec4 L = roomAt(id, at + 4);
    if (L.y == 1.0) { // hung cloth: still at the rail, a slow swell travelling down and across it
      float down = 1.0 - (c.y - R.y) / (R.w - R.y);
      c.x += L.x * down * down * (sin(time * 0.55 + c.x * 2.3 + down * 2.0) + 0.5 * sin(time * 0.83 + c.x * 5.1)) * smoothstep(R.x, R.x + 0.12, c.x) * smoothstep(R.z, R.z - 0.12, c.x);
    } else if (L.y == 2.0) { // a person: weight moving from foot to foot, and breath
      float up = (c.y - R.y) / (R.w - R.y);
      c.x += L.x * up * up * (sin(time * 0.31 + float(at)) + 0.4 * sin(time * 0.73 + float(at) * 2.0));
    }
    vec3 uv = vec3(M.xy + M.zw * c, layer);
    return vec4(roomLight(uv, lod, lamp, range), textureLod(uRoomLit, uv, lod).a);
  }
  // only the stretch of the ray that is over the picture
  float t0 = max((W.x - q.z) / v.z, 0.0), t1 = (W.y - q.z) / v.z;
  vec2 iv = 1.0 / (abs(v.xy) + 1e-5) * (step(0.0, v.xy) * 2.0 - 1.0), a = (R.xy - q.xy) * iv, b = (R.zw - q.xy) * iv;
  t0 = max(t0, max(min(a.x, b.x), min(a.y, b.y)));
  t1 = min(t1, min(max(a.x, b.x), max(a.y, b.y)));
  if (t1 <= t0) return vec4(0.0);
  float span = W.y - W.x, wv = v.z / span, w0 = (q.z - W.x) / span;
  vec2 size = vec2(textureSize(uRoomDepth, 0).xy), e;
  int ly = int(layer);
  float back = K.z, slide = length(v.xy) * min(s, K.x); // pixels it slides sideways for a metre inwards
  float n = clamp(ceil(slide * (t1 - t0) / 1.6), 3.0, 64.0), dt = (t1 - t0) / n, t = t0, prev = t0;
  bool hit = false, before = true, wasBefore = true, behind = false;
  vec4 edge = vec4(0.0); // the soft rim of something the ray grazed on its way
  float edgeAt = 0.0, was = 1.0;
  float under = 9.0, lean = 0.0, left = 0.0; // the surface last seen before going behind something: its depth, its slope, and where that was
  for (float i = 0.0; i <= n; i += 1.0) {
    t = t0 + dt * i;
    e = roomSolid(M, q.xy + v.xy * t, size, ly);
    float w = w0 + wv * t;
    bool in2 = e.y > e.x;
    // straight through its front (not from beyond the rim of something nearer), or into its side
    bool through = wasBefore && w <= e.x + (wv + max(-lean, 0.0)) * dt * 1.6 + 0.015;
    if (in2 && w >= e.x && !through && wasBefore) {
      // a long step down: a steep slope if the surface is also met part of the way, a break if not
      float drop = was - e.x;
      vec2 m1 = roomSolid(M, q.xy + v.xy * (t - dt * 0.3), size, ly), m2 = roomSolid(M, q.xy + v.xy * (t - dt * 0.65), size, ly);
      through = max(abs(m1.x - e.x), max(abs(m2.x - m1.x), abs(was - m2.x))) < 0.75 * drop;
    }
    if (in2 && w >= e.x && (through || w <= min(e.y, e.x + back))) { hit = true; before = through; break; }
    if (in2 && w > e.y && under + lean * (t - left) <= w) {
      // behind an arm, say, and now down on the seat that the arm hid: give it the seat's colour from beside the arm
      vec2 n1 = M.zw * normalize(v.xy + 1e-5) / K.x, u0 = M.xy + M.zw * (q.xy + v.xy * left);
      vec3 uv = vec3(u0 - n1 * 5.0, layer);
      if (min(textureLod(uRoomLit, uv, lod).a, textureLod(uRoomLit, vec3(u0 - n1 * 9.0, layer), lod).a) > 0.95) { // a surface, not a rung
        far = t;
        return vec4(roomLight(uv, max(lod, 1.6), lamp, range), 1.0);
      }
    }
    if (e.y == e.x && w >= e.x && w < e.x + wv * dt + 0.004 && edge.a == 0.0) {
      vec3 uv = vec3(M.xy + M.zw * (q.xy + v.xy * t), layer);
      edge = vec4(roomLight(uv, lod, lamp, range), textureLod(uRoomLit, uv, lod).a);
      edgeAt = t;
    }
    wasBefore = e.y >= e.x && w < e.x;
    was = e.x;
    if (in2 && w < e.x) {
      float g = (e.x - under) / (t - left + 1e-5);
      lean = abs(e.x - under) < 0.07 ? mix(lean, g, 0.5) : 0.0;
      under = e.x;
      left = t;
    } else if (e.y < e.x) under = 9.0;
    behind = in2 && w > e.y;
    prev = t;
  }
  far = edgeAt;
  if (!hit) return edge;
  far = t;
  for (int i = 0; i < 5; i++) {
    float mid = 0.5 * (prev + far), w = w0 + wv * mid;
    e = roomSolid(M, q.xy + v.xy * mid, size, ly);
    if (e.y > e.x && w >= e.x && (before || w <= min(e.y, e.x + back))) far = mid; else prev = mid;
  }
  vec2 c = q.xy + v.xy * far;
  vec3 uv = vec3(M.xy + M.zw * c, layer);
  float cover = textureLod(uRoomLit, uv, lod).a;
  if (!before) {
    // struck on its side, which was never photographed: carry its edge colour round. How long the ray stays inside
    // says how much of the pixel it covers, so a rounded edge ends softly.
    float side = 0.0, px = 0.5 / max(slide, 1.0);
    for (float i = 1.0; i < 4.5; i += 1.0) {
      float w = w0 + wv * (far + px * i);
      e = roomSolid(M, q.xy + v.xy * (far + px * i), size, ly);
      side += e.y > e.x && w >= e.x - 0.01 && w <= min(e.y, e.x + back) + 0.002 ? 0.25 : 0.0;
    }
    vec2 in1 = M.zw * normalize(v.xy + 1e-5) / K.x;
    // well inside a cushion, only just inside a chair leg
    vec2 deep = uv.xy + in1 * (behind ? 12.0 : 7.0);
    bool thick = min(textureLod(uRoomLit, vec3(deep, layer), lod).a, textureLod(uRoomLit, vec3(uv.xy + in1 * 4.0, layer), lod).a) > 0.95;
    cover = max(cover * step(slide * (t1 - t0), 2.0), thick ? 0.5 + 0.5 * side : side);
    uv.xy = thick ? deep : uv.xy + in1 * 2.0;
    lod = thick ? max(lod, behind ? 2.8 : 1.6) : lod;
  }
  else if (cover < 0.95) {
    // met on its half-covered rim, but going on into the thing itself: that is what is seen, not the room behind
    float t2 = far + 3.0 / (K.x * length(v.xy) + 1e-4), w = w0 + wv * t2;
    vec2 c2 = q.xy + v.xy * t2;
    e = roomSolid(M, c2, size, ly);
    if (t2 < t1 && e.y > e.x && w >= e.x - 0.01 && w <= e.y) {
      vec3 u2 = vec3(M.xy + M.zw * c2, layer);
      float a2 = textureLod(uRoomLit, u2, lod).a;
      if (a2 > cover) { uv = u2; cover = a2; }
    }
  }
  vec4 body = vec4(roomLight(uv, lod, lamp, range), cover);
  if (edge.a == 0.0) return body;
  far = min(far, edgeAt);
  float a2 = edge.a + body.a * (1.0 - edge.a);
  return vec4((edge.rgb * edge.a + body.rgb * body.a * (1.0 - edge.a)) / max(a2, 1e-4), a2);
}

/* Everything standing in the room, over its wall. Cards reach through one another (a cushion in a chair), so what the
   ray met is put in order by where it met it. */
vec3 roomCards(int id, vec3 o, vec3 d, vec4 info, float s, float lamp, float time, float t, vec3 wall) {
  vec4 seen[6];
  float at[6];
  int met = 0, n = int(info.x);
  for (int i = 0; i < n; i++) {
    float far;
    vec4 q = roomCard(id, 10 + i * 5, o, d, info.y, s, lamp, time, info.zw, far);
    if (q.a < 0.004 || far > t + 0.4) continue;
    int j = min(met, 5);
    for (; j > 0 && at[j - 1] > far; j--) { at[j] = at[j - 1]; seen[j] = seen[j - 1]; }
    at[j] = far;
    seen[j] = q;
    met = min(met + 1, 6);
  }
  vec3 col = vec3(0.0);
  float left = 1.0;
  for (int i = 0; i < met; i++) {
    col += seen[i].rgb * seen[i].a * left;
    left *= 1.0 - seen[i].a;
  }
  return col + left * wall;
}

/**
 * Linear light from room id. p: 0..1 across the opening, y up. dir: into the room, z inward, in opening widths.
 * lamp: 0 dusk only, 1 as lived in. px: how many device pixels wide the opening is on screen.
 */
vec3 room(int id, vec2 p, vec3 dir, float lamp, float time, float px) {
  vec4 box = roomAt(id, 0), info = roomAt(id, 1);
  vec3 d = dir / max(dir.z, 1e-3);
  vec4 open = roomAt(id, 8); // a stray wall scale, then the opening: width, height, sill
  vec3 o = vec3((p.x - 0.5) * open.y, open.w + p.y * open.z, 0.0);
  vec3 g = roomAt(id, 9).rgb;
  float s = px / open.y;
  // the walls: whichever the ray meets first
  float tx = (d.x < 0.0 ? box.x - o.x : box.y - o.x) / (abs(d.x) < 1e-5 ? 1e-5 : d.x);
  float ty = (d.y < 0.0 ? -o.y : box.w - o.y) / (abs(d.y) < 1e-5 ? 1e-5 : d.y);
  tx = abs(tx); ty = abs(ty);
  float t = min(box.z, min(tx, ty));
  vec3 h = o + d * t;
  if (uRoomReady[id] < 0.5) return g * (0.10 + 0.5 * lamp) * mix(0.6, 1.0, h.y / box.w);
  int f = t == box.z ? 0 : t == ty ? (d.y < 0.0 ? 1 : 2) : (d.x < 0.0 ? 3 : 4);
  vec3 r = vec3(clamp(h.x, box.x + 0.03, box.y - 0.03), h.y, min(h.z, box.z - 0.03)); // short of the skirting, whose back edge is black
  vec2 c = f == 0 ? r.xy : f < 3 ? r.xz : r.zy;
  vec4 m = roomAt(id, 2 + f);
  float k = f < 4 ? roomAt(id, 7)[f] : open.x;
  vec3 wall = roomLight(vec3(m.xy + m.zw * c, info.y), max(log2(k / s), 0.0), lamp, info.zw);
  // two rays a pixel through the furniture; where they disagree there is an edge, and four more settle it. They spread
  // over a pixel or a texel of depth, whichever is larger, so an enlarged edge is a ramp and not a stair.
  if (px < 260.0) return roomCards(id, o, d, info, s, lamp, time, t, wall);
  float wide = max(0.5 / s, 0.62 / roomAt(id, 7).x);
  vec2 q = wide * vec2(0.62, 0.38);
  vec3 a = roomCards(id, o + vec3(q, 0.0), d, info, s, lamp, time, t, wall), b = roomCards(id, o - vec3(q, 0.0), d, info, s, lamp, time, t, wall);
  vec3 e = abs(a - b) / (a + b + 0.02);
  if (max(e.r, max(e.g, e.b)) < 0.12) return 0.5 * (a + b);
  vec3 c4 = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 k = (i < 2 ? vec2(-0.38, 0.86) : vec2(0.14, 0.62)) * (i == 0 || i == 2 ? 1.0 : -1.0) * (i < 2 ? 1.0 : -1.0);
    c4 += min(roomCards(id, o + vec3(k * wide, 0.0), d, info, s, lamp, time, t, wall), 1.0);
  }
  return (min(a, 1.0) + min(b, 1.0) + c4) / 6.0; // held to white first, or one bright ray wins the pixel
}
`;
