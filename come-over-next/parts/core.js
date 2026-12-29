// ---------- where someone stands ----------
// A single camera cannot see distance, but a person of known height gives it away three times over: by how big they look, by how high their eyes are in the picture, and, when they show, by where their feet touch the floor.
// Everything is in metres. The floor under the camera is the origin, z runs into the room, x to the right. The camera is h metres up and tilted up by a.
const POINTS = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], FEET = [[27, 29, 31], [28, 30, 32]], FACE = [2, 5, 7, 8], RISE = { 27: .13, 28: .13, 29: .085, 30: .085, 31: .038, 32: .038 }; // RISE: how far above the floor each foot point sits
const LEAN = .157, EYES = .926; // the tracker leans people 9 degrees toward the camera; eyes sit at 92.6% of someone's height
const ray = p => [(p.x - .5) * W / F, (p.y - .5) * H / F], shown = p => p.visibility > .5 && p.x > 0 && p.x < 1 && p.y > 0 && p.y < .985;
const ahead = (v, c) => v * sin(c.a) + cos(c.a), fall = (v, c) => v * cos(c.a) - sin(c.a); // following a line of sight for one metre: how far it goes into the room, and how far it drops
const reach = (v, up, c) => { const d = (c.h - up) / fall(v, c); return d > 0 && d < 15 ? d * ahead(v, c) : null; }; // how far away something is that sits `up` metres above the floor
const tip = (world, a) => world.map(p => ({ x: p.x, y: p.y * cos(a) - p.z * sin(a), z: p.y * sin(a) + p.z * cos(a) }));
function size(flat, real) { // how far away a life-size skeleton has to stand to line up with the picture
  let w = 0, su = 0, sv = 0, q = 0, a = 0, b = 0, c = 0;
  flat.forEach((p, i) => {
    const k = p.visibility ** 2, r = real[i];
    if (k < .2 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > .985) return;
    const [u, v] = ray(p), e = u * r.z - r.x, f = v * r.z - r.y;
    w += k; su += k * u; sv += k * v; q += k * (u * u + v * v); a += k * e; b += k * f; c -= k * (u * e + v * f);
  });
  const z = (c + (su * a + sv * b) / w) / (q - (su * su + sv * sv) / w);
  return w > 1.2 && z > .25 && z < 12 ? z : null;
}
class Glide { // follows a number that wobbles: rock steady while it stands still, quick once it really moves
  constructor(noise) { Object.assign(this, { noise, x: null, v: 0, p: 1, pv: 0, q: 1, stir: 0 }); }
  to(z, dt, noise = this.noise) {
    if (this.x === null || dt > .6) { Object.assign(this, { x: z, v: 0, p: noise * noise, pv: 0, q: 1, stir: 1 }); return z; }
    const push = lerp(.05, 6, smooth(this.stir - .5)) ** 1, a = push * push;
    this.x += this.v * dt; this.p += dt * (2 * this.pv + dt * this.q) + a * dt ** 4 / 4; this.pv += dt * this.q + a * dt ** 3 / 2; this.q += a * dt * dt;
    const s = this.p + noise * noise, off = z - this.x, k = this.p / s, kv = this.pv / s;
    this.stir = lerp(this.stir, min(3, abs(off) / noise), min(1, dt * 6)); this.x += k * off; this.v += kv * off; this.q -= kv * this.pv; this.pv *= 1 - k; this.p *= 1 - k;
    if (this.stir < .6) this.v *= exp(-dt * 4);
    return this.x;
  }
}
class Body {
  constructor(tall) { Object.assign(this, { tall, cam: { h: .95, a: .06 }, goal: null, grip: tall / 1.7, bins: new Map(), scan: null, x: 0, z: 2, feet: [[0, 2], [0, 2]], cut: true, seen: -1e9, tried: 0, sure: false, far: new Glide(.08), way: new Glide(.006) }); }
  scanned({ floor, tilt, sure }) { this.scan = { a: tilt, da: sure ? .02 : .05, h: floor ? floor.h : .95, dh: floor ? .13 * floor.h : .25 }; this.fit(); this.cam = { ...this.goal }; }
  learn(m, t) { // remember what this person looks like from a few different distances
    if (m.standing === false || m.z < 1.1) return;
    const k = round(Math.log(m.size) * 10), b = this.bins.get(k) || this.bins.set(k, []).get(k);
    b.push(m); if (b.length > 9) b.splice(Math.random() * 9 | 0, 1);
    if (t - this.tried > 700) { this.tried = t; this.fit(); }
  }
  fit() { // the camera height and tilt, and this person's build, that explain everything seen so far
    const s = this.scan || { a: .06, h: .95, da: .1, dh: .25 }, g0 = this.tall / 1.7, E = EYES * this.tall, rows = [];
    for (const b of this.bins.values()) if (b.length > 3) { const mid = f => middle(b.map(f)), feet = b.filter(m => m.feet); rows.push({ size: mid(m => m.size), hip: mid(m => m.hip), eye: mid(m => m.eye), n: min(1, b.length / 6), foot: feet.length > 3 && { v: middle(feet.map(m => m.feet.v)), up: middle(feet.map(m => m.feet.up)), off: middle(feet.map(m => m.feet.off)) } }); }
    let best = null; const test = a => {
      const c = { a }, eq = [[1, 0, s.h, 1 / s.dh], [0, 1, g0, 1 / (.07 * g0)]]; // each row says: p * height + q * build = r, and how sure that is
      for (const r of rows) { const z = r.size * ahead(r.hip, c); eq.push([1, -z * fall(r.eye, c) / ahead(r.eye, c), E, r.n / .035]); if (r.foot) { const k = ahead(r.foot.v, c) / fall(r.foot.v, c); if (k > 0 && k < 12) eq.push([k, -z, r.foot.up * k + r.foot.off, r.n / (.04 + .02 * z)]); } }
      let h = s.h, g = g0, cost = 0;
      for (let pass = 0; pass < 3; pass++) { let A = 0, B = 0, C = 0, P = 0, Q = 0; cost = 0; for (const [p, q, r, k] of eq) { const e = (p * h + q * g - r) * k, soft = pass ? 1 / max(1, abs(e) / 2) : 1, w = k * k * soft; A += w * p * p; B += w * p * q; C += w * q * q; P += w * p * r; Q += w * q * r; cost += min(e * e, 4 * abs(e) + 1); } const D = A * C - B * B; h = (P * C - Q * B) / D; g = (A * Q - B * P) / D; }
      cost += ((a - s.a) / s.da) ** 2; if (h > .2 && h < 2.2 && (!best || cost < best.cost)) best = { cost, a, h, g };
    };
    for (let i = -20; i <= 20; i++) test(s.a + i * s.da / 5); for (let d = s.da / 10; d > .0005; d /= 2) { const { a } = best; test(a - d); test(a + d); }
    this.goal = best && { a: best.a, h: best.h, g: best.g }; this.sure = !!this.scan || rows.length > 2;
  }
  see(flat, world, t) {
    const c = this.cam, dt = clamp((t - this.seen) / 1000, .001, 9); this.seen = t;
    if (this.goal) { const k = min(1, dt * 1.5); c.a = lerp(c.a, this.goal.a, k); c.h = lerp(c.h, this.goal.h, k); this.grip = lerp(this.grip, this.goal.g, k); }
    const mid = (i, j, k) => (ray(flat[i])[k] + ray(flat[j])[k]) / 2, hip = [mid(23, 24, 0), mid(23, 24, 1)], up = tip(world, c.a - LEAN), big = size(flat, tip(world, -LEAN)), eye = mean(FACE.map(i => ray(flat[i])[1]));
    this.cut = max(...FEET.flat().map(i => flat[i].y)) > .985; this.head = eye - .11 * this.tall / this.z > -H / 2 / F; this.face = eye - .03 * this.tall / this.z > -H / 2 / F; // are the feet cut off, is the head all there, and at least the face
    this.points = POINTS.map(i => [round(flat[i].x * W), round(flat[i].y * H), round(world[i].z * 100)]);
    if (!big) return;
    // standing up, or sitting, or impossible to tell
    const tall = (i, j) => { const y = up[j].y - up[i].y, l = hypot(up[j].x - up[i].x, y, up[j].z - up[i].z); return y / l; }, back = tall(11, 23) + tall(12, 24), knees = [[23, 25], [24, 26]].filter(([, k]) => shown(flat[k])).map(([h, k]) => tall(h, k)), standing = back < 1.75 || knees.some(k => k < .8) ? false : knees.length ? true : null;
    const z1 = big * this.grip * ahead(hip[1], c), votes = [[z1, .05 * z1]], ground = FEET.map(f => { const on = f.filter(i => shown(flat[i])); if (on.length < 3 || max(...on.map(i => flat[i].y)) > .955) return null; const z = mean(on.map(i => reach(ray(flat[i])[1], RISE[i], c) ?? NaN)); return z > .3 && z < 9 ? { z, u: mean(on.map(i => ray(flat[i])[0])), v: mean(on.map(i => ray(flat[i])[1])), up: mean(on.map(i => RISE[i])), off: mean(on.map(i => up[i].z)) * this.grip } : null; });
    const z2 = flat[0].y > .01 && standing !== false && abs(c.h - EYES * this.tall) > .25 ? reach(eye, EYES * this.tall, c) : null; if (z2 && abs(z2 / z1 - 1) < .2) votes.push([z2, .028 * z2 / abs(c.h - EYES * this.tall)]);
    const down = ground.filter(Boolean).sort((a, b) => a.z - a.off - (b.z - b.off)); if (down.length) { const z3 = down[0].z - down[0].off + (down[1] ? min(.06, (down[1].z - down[1].off - down[0].z + down[0].off) / 2) : 0); if (abs(z3 / z1 - 1) < .3) { const doubt = hypot(.04, .012 * z3 * z3 / c.h); votes.push([z3, down[1] ? doubt : 1.6 * doubt]); } }
    let sum = 0, w = 0; for (const [z, s] of votes) { sum += z / s / s; w += 1 / s / s; }
    this.z = this.far.to(sum / w, dt, 1 / Math.sqrt(w)); this.x = this.way.to(hip[0] / ahead(hip[1], c), dt) * this.z; this.standing = standing; this.votes = votes;
    this.feet = ground.map((f, i) => f ? [f.u / ahead(f.v, c) * f.z, clamp(f.z, this.z - .5, this.z + .5)] : [ray(flat[FEET[i][0]])[0] * this.z, this.z]);
    const both = ground[0] && ground[1]; this.learn({ size: big, hip: hip[1], eye, z: z1, standing, feet: both && { v: (ground[0].v + ground[1].v) / 2, up: (ground[0].up + ground[1].up) / 2, off: (ground[0].off + ground[1].off) / 2 / this.grip * (this.tall / 1.7) } }, t);
  }
}
class Trail { // the tracker's last two answers, a and then b. Together they tell where the body was between them, and where it probably is shortly after
  add(mask, points, t, spot) { this.a = this.b; this.b = { mask, points, t, spot }; }
  at(t) { // the outline at that moment; ways: how far each joint has moved since the answer it is taken from, late: how long ago that was
    const { a, b } = this, near = a && t - a.t < b.t - t ? a : b, gap = b.t - a?.t, after = t > b.t, step = after ? min(t - b.t, 150) : t - near.t;
    if (abs(t - near.t) < 5) return { ...near, late: 0 };
    const moving = gap < (after ? 400 : 1000), ways = b.points.map((p, i) => [0, 1].map(k => moving ? clamp((p[k] - a.points[i][k]) * step / gap, -90, 90) : 0));
    return { mask: near.mask, points: near.points.map(([x, y, z], i) => [round(x + ways[i][0]), round(y + ways[i][1]), z]), ways, late: after ? t - b.t : abs(step) / 2, spot: moving && !after ? b.spot.map((v, i) => lerp(a.spot[i], v, (t - a.t) / gap)) : near.spot }; // between two answers the guess is only about half as far off
  }
}
