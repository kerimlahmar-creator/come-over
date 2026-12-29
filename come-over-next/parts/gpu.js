// ---------- the picture ----------
const HEAD = '#version 300 es\nprecision highp float;\n';
const px = `const vec2 px = 1. / vec2(${W}, ${H});\n`;
const WHOLE = HEAD + 'uniform float flip; out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(uv.x * 2. - 1., (1. - 2. * uv.y) * flip, 0, 1); }';
const EYE = `const vec2 K = vec2(${F / W}, ${F / H}); vec3 eye(vec3 p, vec3 c) { float d = c.x - p.y; return vec3(p.x, d * c.y + p.z * c.z, p.z * c.y - d * c.z); }\n`; // from a place in the room to a place in the picture; c: camera height, then the cosine and sine of its tilt
const SWAY = `uniform vec4 joint[15]; vec2 sway() { vec2 p = uv * vec2(${W}, ${H}), way = vec2(0); float n = 1e-4; for (int i = 0; i < 15; i++) { vec2 d = p - joint[i].xy; float k = exp(-dot(d, d) / 9000.); way += k * joint[i].zw; n += k; } return way / n; }`; // how far the body has moved here since the tracker saw it
const LAMP = 'uniform sampler2D gain; vec3 lamp(vec3 c, vec3 b, vec3 near) { vec3 q = b * (texture(gain, vec2(.5)).rgb - near); return near + (texture(gain, vec2(.5)).rgb - near) * clamp(dot(c - b * near, q) / max(dot(q, q), 1e-6), 0., 1.); }\n'; // how bright the light is on this spot: like the area around it, like the room as a whole, or in between, whatever fits. Right next to a shadow the two are far apart
const LOOKS = {
  fit: 'uniform sampler2D pic; uniform vec4 crop; void main() { o = vec4(texture(pic, 1. - abs(1. - abs(crop.xy + uv * crop.zw))).rgb, 1); }',

  // When the tracker cannot keep up with the camera, its last outline is moved along with the joints until the next one arrives.
  bring: `${SWAY} uniform sampler2D pic; void main() { o = vec4(texture(pic, uv - sway() * px).r); }`,

  // Where the tracker sees a person, grown by about 32 pixels, or more when it is late: nothing outside of this can be part of them.
  wide1: `uniform sampler2D mask; uniform float grow; void main() { float m = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) m = max(m, texture(mask, uv + vec2(x, y) * grow * px).r); o = vec4(m); }`,
  wide2: `uniform sampler2D mask; uniform float grow; void main() { float m = 0., s = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { float v = texture(mask, uv + vec2(x, y) * grow * px).r; m = max(m, v); s += v; } o = vec4(m, s / 25., 0, 1); }`,

  // The skeleton as thick lines. Red: surely body. Green: how far in front of or behind the hips that part is.
  bones: `uniform vec4 seg[16]; uniform vec3 fat[16]; void main() { vec2 p = uv * vec2(${W}, ${H}); float core = 0., z = 0., w = 1e-6; for (int i = 0; i < 16; i++) { if (fat[i].x <= 0.) continue; vec2 a = seg[i].xy, d = seg[i].zw - a; float t = clamp(dot(p - a, d) / max(dot(d, d), 1.), 0., 1.), q = length(p - a - d * t) / fat[i].x, e = mix(fat[i].y, fat[i].z, t); core = max(core, smoothstep(1., .6, q)); float k = exp(-5. * max(0., q - .7) - 7. * e); z += k * e; w += k; } o = vec4(core, z / w, 0, 1); }`,

  // The room is never exactly as bright as when it was learned: the camera adjusts itself. This is by how much, area by area.
  haze: `uniform sampler2D now, plate, wide, gain; void main() { vec3 g = texture(gain, vec2(.5)).rgb, cb = vec3(0), bb = vec3(0); float n = 0.; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 q = uv + (vec2(x, y) - 1.5) * 4. * px; vec4 b = texture(plate, q); vec3 c = texture(now, q).rgb, e = abs(c - b.rgb * g); float d = max(e.r, max(e.g, e.b)), w = b.a * step(texture(wide, q).r, .02) * exp(-d * d / .0018); cb += w * (c + .01) * (b.rgb + .01); bb += w * (b.rgb + .01) * (b.rgb + .01); n += w; } o = n < .1 ? vec4(0) : vec4(cb / bb, 1) * n / 16.; }`,
  gain: 'uniform sampler2D all, old; void main() { vec4 a = textureLod(all, vec2(.5), 9.), g = texture(old, vec2(.5)); o = vec4(a.a > .01 ? mix(g.rgb, clamp(a.rgb / a.a, .4, 2.5), .5) : g.rgb, 1); }',
  smear: 'uniform sampler2D pic; uniform vec2 way; uniform float wide; void main() { vec4 s = vec4(0); for (int i = -10; i <= 10; i++) s += texture(pic, uv + way * float(i)) * exp(-float(i * i) / (2. * wide * wide)); o = s; }',
  blur: 'uniform sampler2D pic; uniform vec2 way; uniform float wide; void main() { vec4 s = vec4(0); float n = 0.; for (int i = -10; i <= 10; i++) { float k = exp(-float(i * i) / (2. * wide * wide)); s += k * texture(pic, uv + way * float(i)); n += k; } o = s / n; }',
  even: 'uniform sampler2D pic, gain; void main() { vec4 a = texture(pic, uv); o = vec4((a.rgb + texture(gain, vec2(.5)).rgb * .4) / (a.a + .4), 1); }',

  // The empty room, learned a little more with every picture wherever nobody stands. Shadows are left out while somebody is there, and a spot that turns out brighter than it was learned is put right quickly. Alpha: how well it is known.
  learn: `${LAMP} uniform sampler2D now, plate, haze, wide; uniform float fresh, busy; void main() { vec4 b = texture(plate, uv); vec3 c = texture(now, uv).rgb; if (texture(wide, uv).r > .02 || busy > 1. && b.a > .9) { o = b; return; } vec3 g = lamp(c, b.rgb, texture(haze, uv).rgb), t = c / max(g, .3), e = abs(t - b.rgb); float d = max(e.r, max(e.g, e.b)), k = 1. / (1. + b.a * 40.); if (b.a > .5) { float s = dot(t, b.rgb) / max(dot(b.rgb, b.rgb), .001); vec3 r = t - s * b.rgb; k = d < .05 ? max(k, mix(.03, .006, busy)) : dot(r, r) < .012 && s > .2 ? (s > 1. ? .03 : mix(.002, 0., busy)) : mix(.012, .002, busy); } if (fresh > .5) { k = 1.; } o = vec4(mix(b.rgb, t, k), min(1., b.a + .04)); if (fresh > .5) o.a = .04; }`,

  // The person's own colours, spread out over the area around them.
  tint: `uniform sampler2D now, mask; void main() { vec4 s = vec4(0); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 q = uv + (vec2(x, y) - 1.5) * 4. * px; float w = smoothstep(.85, .99, texture(mask, q).r); s += vec4(texture(now, q).rgb, 1) * w; } o = s / 16.; }`,

  // First guess, at half size: is this pixel the person? Three opinions: the tracker, the skeleton, and whether it looks different from the empty room.
  guess: `${SWAY} ${LAMP} uniform sampler2D now, plate, haze, mask, wide, bones, tint; uniform vec4 how; float sure(float v) { v = clamp(v, .004, .996); return log(v / (1. - v)); } void main() { if (texture(wide, uv).r < .02) { o = vec4(0, 1, 0, 0); return; }
      vec3 c = vec3(0), b = vec3(0); float known = 1.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = uv + vec2(x, y) * 1.5 * px; c += texture(now, q).rgb; vec4 k = texture(plate, q); b += k.rgb; known = min(known, k.a); } c /= 9.; b /= 9.; b *= lamp(c, b, texture(haze, uv).rgb); known = smoothstep(.1, .5, known);
      float m = texture(mask, uv).r, core = texture(bones, uv).r, prior = sure(m), lo = m, hi = m;
      if (how.z > 0.) { float r = how.z + how.w * length(sway()); for (int i = 0; i < 8; i++) { float a = float(i) * .7854, v = texture(mask, uv + vec2(cos(a), sin(a)) * r * px).r; lo = min(lo, v); hi = max(hi, v); } prior = clamp(.35 * prior, sure(lo), sure(hi)); } // a late outline can be off by this much, mostly where you move
      prior += 5. * core * step(.3, m) * (how.z > 0. ? .35 : 1.);
      vec4 t = texture(tint, uv); vec3 f = t.a > .001 ? t.rgb / t.a : vec3(.5); float tell = smoothstep(.06, .2, length(f - b));
      float s = clamp(dot(c, b) / max(dot(b, b), .001), .5, 1.05), full = length(c - b), off = length(c - s * b), dark = smoothstep(how.x, how.x * 2., full) * (1. - smoothstep(how.y, how.y * 2., off));
      float same = 1. - smoothstep(how.x * .6, how.x * 1.6, full), other = smoothstep(how.y, how.y * 3., off);
      float p = prior + known * (other * mix(3., 7., smoothstep(.25, .6, texture(wide, uv).g)) - same * (1.5 + 5.5 * tell) - dark * 2.5 * (1. - core)); o = vec4(1. / (1. + exp(-p)), mix(1., s, known * (1. - other)), other * known, 1); }`,
  calm: `uniform sampler2D pic; void main() { float s = 0., n = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { float k = exp(-float(x * x + y * y) / 3.); s += k * texture(pic, uv + vec2(x, y) * 2. * px).r; n += k; } o = vec4(s / n); }`,

  // The outline itself, at full size. Near the edge every pixel is a mix of person and room. The room's part is known, so the person's share can be worked out, and the old room taken out of the colour.
  cut: `uniform sampler2D now, plate, haze, gain, guess, old, was; uniform float steady; void main() { vec3 c = texture(now, uv).rgb; float lo = 1., hi = 0.; for (int i = 0; i < 9; i++) { float g = texture(guess, uv + vec2(i % 3 - 1, i / 3 - 1) * 6. * px).r; lo = min(lo, g); hi = max(hi, g); }
      if (hi < .04) { o = vec4(.5, .5, .5, 0); return; } if (lo > .96) { o = vec4(c, 1); return; }
      vec4 pl = texture(plate, uv); vec3 sharp = c, lit = texture(haze, uv).rgb, b; c = c * 2.; b = pl.rgb * 2.; for (int i = 0; i < 9; i++) if (i != 4) { vec2 d = vec2(i % 3 - 1, i / 3 - 1); float k = dot(d, d) > 1.5 ? .5 : 1.; c += k * texture(now, uv + d * px).rgb; b += k * texture(plate, uv + d * px).rgb; } c /= 8.; b *= lit / 8.; float g = texture(guess, uv).r, soft = smoothstep(.25, .75, g), known = smoothstep(.3, .8, pl.a);
      // what is around: person here, room there, and how much of the room's light the person's shadow takes away
      vec3 fs[24]; float fk[24]; vec3 sf = vec3(0); float sn = 1e-5, shade = 0., ns = 0., most = max(1.15, 1.05 * dot(texture(gain, vec2(.5)).rgb, vec3(1)) / dot(lit, vec3(1))), mine = dot(c, b) / max(dot(b, b), .001);
      for (int i = 0; i < 24; i++) { float a = float(i) * 2.39996, r = 3. + 22. * float(i) / 24.; vec2 q = uv + vec2(cos(a), sin(a)) * r * px; vec3 f = texture(now, q).rgb; float t = texture(guess, q).r, near = exp(-r / 14.); fs[i] = f; fk[i] = smoothstep(.85, .97, t) * near; sf += f * fk[i]; sn += fk[i];
        if (t < .06) { vec3 e = texture(plate, q).rgb * lit; float s = clamp(dot(f, e) / max(dot(e, e), .001), .3, most), k = near * (exp(-(s - mine) * (s - mine) / .008) + .02); shade += k * s; ns += k; } }
      if (ns > 1e-4) b *= shade / ns;
      float sa = 0., sw = 1e-5; for (int i = 0; i < 24; i++) { if (fk[i] < .001) continue; vec3 d = fs[i] - b; float dd = dot(d, d), al = clamp(dot(c - b, d) / max(dd, 1e-4), 0., 1.); vec3 e = c - mix(b, fs[i], al); float w = fk[i] * exp(-dot(e, e) / .003) * smoothstep(.002, .03, dd); sa += w * al; sw += w; }
      float trust = known * smoothstep(.0005, .03, sw), a = mix(soft, clamp((sa / sw - .06) / .88, 0., 1.), trust); a = mix(a, soft, smoothstep(0., .02, max(g - .97, .03 - g)));
      vec3 before = texture(was, uv).rgb; float past = texture(old, uv).a, moved = smoothstep(.03, .1, length(c - before)); a = clamp(a, smoothstep(.6, .97, g), smoothstep(.02, .3, g)); a = mix(a, past, steady * (1. - moved));
      vec3 f = clamp((sharp - (1. - a) * b) / max(a, .05), 0., 1.), near = sf / sn; f = mix(sharp, f, known); if (sn > .001) f = mix(near, f, smoothstep(.1, .6, a)); o = vec4(f, a); }`,

  // Your shadow: how much darker each spot of the room is than when it was empty. Blue counts how much of the spot is not covered by you.
  shade: `uniform sampler2D now, plate, haze, guess, old; void main() { float cb = 0., bb = 0., rest = 0., n = 0.; vec3 g = texture(haze, uv).rgb; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 q = uv + (vec2(x, y) - 1.5) * px; vec4 b = texture(plate, q); vec3 c = texture(now, q).rgb, e = b.rgb * g; float w = smoothstep(.3, .8, b.a) * (1. - smoothstep(.02, .3, texture(guess, q).r)); cb += w * dot(c, e); bb += w * dot(e, e); rest += w * dot(c, c); n += w; }
      float s = cb / max(bb, 1e-4), odd = (rest - s * cb) / max(n, 1e-4), d = (1. - s) * smoothstep(.025, .07, 1. - s) * step(.25, s) * smoothstep(.006, .002, odd); vec4 now4 = vec4(d, 0, 1, 1) * n / 16.; o = mix(now4, texture(old, uv), .5); }`,
  shadeOut: 'uniform sampler2D pic; void main() { vec4 a = texture(pic, uv); o = vec4(vec3(a.r / max(a.b, .02) * smoothstep(.02, .2, a.b)), 1); }',

  // What goes onto the tape: you in colour, below that your outline, below that your shadow. The colour is stored as if the camera had never adjusted its brightness.
  tape: `uniform sampler2D me, shadow, gain; void main() { float y = uv.y * ${TALL}.; if (y < ${H}.) o = vec4(texture(me, vec2(uv.x, y / ${H}.)).rgb / texture(gain, vec2(.5)).rgb * .8, 1); else if (y < ${H * 2}.) o = vec4(vec3(texture(me, vec2(uv.x, y / ${H}. - 1.)).a), 1); else o = vec4(vec3(uv.x < .25 ? texture(shadow, vec2(uv.x * 4., (y - ${H * 2}.) / 180.)).r * 1.6 : 0.), 1); }`,
  tapeShade: `uniform sampler2D pic; void main() { o = vec4(vec3(max(0., texture(pic, vec2(clamp(uv.x, .004, .99) * .25, (${H * 2}. + clamp(uv.y, .01, .99) * 180.) / ${TALL}.)).r - .02) / 1.6), 1); }`,
  tapeMe: `uniform sampler2D pic, gain; uniform float show; void main() { vec2 p = vec2(uv.x, clamp(uv.y, .001, .999)); float a = clamp((texture(pic, vec2(p.x, (p.y + 1.) * ${H / TALL})).r - .05) / .9, 0., 1.), line = 1.1 - show * 1.2, beam = show < 1. ? exp(-pow((uv.y - line) / .012, 2.)) * smoothstep(.02, .5, a) : 0.;
      vec3 c = min(texture(pic, vec2(p.x, p.y * ${H / TALL})).rgb * texture(gain, vec2(.5)).rgb / .8, 1.); a *= show < 1. ? smoothstep(line - .01, line + .01, uv.y) : 1.; a = max(a, beam); o = vec4(mix(c, vec3(.75, .93, 1), beam) * a, a); }`,

  // Everything together: your room, the visitor's shadow, the visitor behind or in front of the furniture and of you. edge: how the visitor's outline is dressed (glow, white border, light from the room, softness).
  all: `uniform sampler2D now, me, them, aura, shadow, deep, mine, theirs; uniform vec4 edge; uniform float push, far, scale, here, sweep; void main() {
      vec3 c = texture(now, uv).rgb; vec4 m = texture(me, uv), f = texture(them, uv); vec4 room = texture(deep, uv);
      if (here > 0.) {
        float limb = texture(theirs, uv).g, k = m.a * smoothstep(-.05, .05, push + limb - texture(mine, uv).g), hide = room.g > .02 ? smoothstep(.25, .4, far + limb - scale / room.g) : 0., halo = texture(aura, uv).a, a = f.a;
        c *= 1. - here * texture(shadow, uv).r * (1. - m.a);
        if (edge.w > 0.) { float s = 0.; for (int i = 0; i < 12; i++) { float t = float(i) * 2.39996, r = 1. + 2.6 * float(i) / 12.; s += texture(them, uv + vec2(cos(t), sin(t)) * r * px).a; } a = mix(a, smoothstep(.12, 1., (s + a) / 13.), edge.w); }
        vec3 them3 = f.rgb / max(f.a, .004); if (edge.z > 0.) them3 = mix(them3, textureLod(now, uv, 4.5).rgb, edge.z * smoothstep(.2, .65, 1. - halo));
        float ring = 0.; if (edge.y > 0.) { for (int i = 0; i < 24; i++) { float t = float(i) * .2618; ring = max(ring, texture(them, uv + vec2(cos(t), sin(t)) * edge.y * px).a); } ring = smoothstep(.35, .65, ring); }
        a *= 1. - hide; float glow = edge.x * pow(clamp(halo * 1.6, 0., 1.), 1.5) * (1. - a) * (1. - hide) * (1. - k);
        c = mix(c, vec3(.97), ring * (1. - hide) * (1. - k)); c = 1. - (1. - c) * (1. - glow * vec3(.78, .92, 1.)); c = mix(c, mix(them3, m.rgb, k), a); }
      if (sweep > 0. && room.r > .03) { // a wall of light moves through your room and leaves the shape of things glowing behind it
        float z = 1. / room.r, s = sweep * 8., past = s - z, front = exp(-pow(past / (.05 + .035 * z), 2.)), wake = step(0., past) * exp(-past * 1.1), rings = room.b * smoothstep(.75, 1., sin(z * 40.)), rim = 0.;
        for (int i = 0; i < 4; i++) { vec2 d = vec2(i % 2 * 2 - 1, i / 2 * 2 - 1) * 1.5 * px; rim += abs(texture(deep, uv + d).r - room.r); } rim = smoothstep(.02, .09, rim / room.r);
        c = 1. - (1. - c) * (1. - vec3(.55, .84, 1.) * clamp(front * .55 + wake * (.07 + .5 * rim + .4 * rings), 0., 1.)); }
      o = vec4(c, 1); }`,
  // In a call: the picture goes out in colour, below that the outline, below that its number as 15 black or white squares.
  send: `uniform sampler2D pic; uniform float number, check; void main() { float y = uv.y * ${OUT}.; if (y < ${OH}.) o = vec4(texture(pic, vec2(uv.x, y / ${OH}.)).rgb, 1); else if (y < ${OH * 2}.) o = vec4(vec3(texture(pic, vec2(uv.x, y / ${OH}. - 1.)).a), 1); else { int i = int(uv.x * 15.); o = vec4(vec3(float(i < 12 ? int(number) >> i & 1 : int(check) >> (i - 12) & 1)), 1); } }`,
  // The visitor is a life-size cut-out standing upright on your floor. Every point of it goes from their camera's view to its real place in metres, and from there into your camera's view.
  guest: [HEAD + EYE + 'uniform float flip, lift; uniform vec3 mine; uniform vec4 box; uniform vec3 at; out vec2 p; void main() { p = mix(box.xy, box.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1)); vec3 m = eye(vec3(p.x + at.z, p.y, at.y), mine); gl_Position = vec4((m.xy * 2. * K + vec2(0, lift * m.z)) * vec2(1, -flip), 0, m.z); }',
    EYE + `uniform sampler2D pic; uniform vec3 light, theirs, at, legs; uniform float show; in vec2 p; void main() { float high = p.y, tall = p.y, knee = legs.x + .45; // legs that ended at the edge of their picture are stretched down to your floor; legs: where they end, where they should end, 1 if that is on the floor
      if (legs.y < legs.x && tall < knee) { float t = (knee - tall) / (knee - legs.y), b = (knee - legs.y) / .45; tall = knee - .45 * (b * t + (1. - b) * t * t); }
      vec3 from = eye(vec3(p.x, tall, at.x), theirs); vec2 p = .5 + from.xy / from.z * K; if (from.z < .05 || p != clamp(p, 0., 1.002)) { o = vec4(0); return; } float y = clamp(p.y, .003, .997) * ${OH / OUT}, a = clamp((texture(pic, vec2(p.x, y + ${OH / OUT})).r - .06) / .88, 0., 1.), line = show * 2.4 - .2, beam = show < 1. ? exp(-pow((tall - line) / .035, 2.)) * smoothstep(.02, .5, a) : 0.;
      a *= smoothstep(0., .03, p.x) * smoothstep(1., .97, p.x) * smoothstep(0., .04, p.y) * mix(1., smoothstep(legs.y - .004, legs.y + .025, high), legs.z) * (show < 1. ? smoothstep(line + .02, line - .02, tall) : 1.); a = max(a, beam); vec3 c = min(texture(pic, vec2(p.x, y)).rgb * light, 1.); o = vec4(mix(c, vec3(.75, .93, 1), beam) * a, a); }`],
  spots: [HEAD + EYE + 'uniform float flip; uniform float lift; uniform vec3 mine; uniform vec4 box; out vec2 p; void main() { p = mix(box.xy, box.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1)); vec3 m = eye(vec3(p.x, 0, p.y), mine); gl_Position = vec4((m.xy * 2. * K + vec2(0, lift * m.z)) * vec2(1, -flip), 0, m.z); }',
    'uniform vec4 feet; uniform vec2 mid; in vec2 p; float spot(vec2 d, float r) { return exp(-dot(d, d) / r / r); } void main() { o = vec4(vec3(min(.7, .5 * spot(p - feet.xy, .12) + .5 * spot(p - feet.zw, .12) + .32 * spot(p - mid, .3))), 1); }'],
  // Distances come in small and blurry. Neighbours of the same colour belong to the same thing, which pulls the borders of the furniture onto the real ones.
  sharp: `uniform sampler2D rough, plate; void main() { vec3 c = texture(plate, uv).rgb; vec3 s = vec3(0); float n = 0., top = 0.; for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { vec2 q = uv + vec2(x, y) * 2.4 * px; vec3 d = texture(plate, q).rgb - c, v = texture(rough, q).rgb; float w = exp(-dot(d, d) / .003 - float(x * x + y * y) / 10.); s += w * v; n += w; top = max(top, v.g); } s /= n; o = vec4(s.r, top * smoothstep(.35, .65, s.g / max(top, .001)), s.b, 1); }`,
  plain: 'uniform sampler2D pic; void main() { o = vec4(texture(pic, uv).rgb, 1); }',
  whole: 'uniform sampler2D pic; void main() { vec4 c = texture(pic, uv); o = vec4(c.rgb * c.a, c.a); }',
};
