// Lets the 3D person walk anywhere in a room.
export function to(w, tx, tz, yaw, { stride = .5, dur = .46, face, pass } = {}) { // queue steps to a spot, ending with both feet side by side and facing yaw (0 = toward the camera)
  const s = w.last || { x: w.s.x, z: (w.s.feet[0].z + w.s.feet[1].z) / 2, yaw: w.s.yaw, foot: 0 }; let { x, z, foot } = s, y = s.yaw; const f = w.feet || w.s.feet.map(f => ({ x: f.x, z: f.z })); const turn = (a, b, m) => { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + Math.max(-m, Math.min(m, d)); };
  const dist = () => Math.hypot(tx - x, tz - z); let n = 0; while (dist() > .06 && n++ < 60) { const go = Math.atan2(tx - x, tz - z), aim = face ?? (dist() > .5 ? go : yaw); y = turn(y, aim, 1.1); const d = Math.min(dist(), stride * .62), nx = x + Math.sin(go) * d, nz = z + Math.cos(go) * d, o = foot ? -1 : 1, lead = Math.min(d, .2); f[foot] = { x: nx + Math.cos(y) * .1 * o + Math.sin(go) * lead, z: nz - Math.sin(y) * .1 * o + Math.cos(go) * lead }; const mx = (f[0].x + f[1].x) / 2; w.add({ foot, fx: f[foot].x, fz: f[foot].z, fyaw: y, x: mx, yaw: y, dur, walk: 1 }); x = nx; z = nz; foot = 1 - foot; }
  if (pass) { w.last = { x, z, yaw: y, foot }; w.feet = f; return w; } for (let i = 0; i < 6; i++) { const left = Math.abs(turn(y, yaw, 9) - y); y = turn(y, yaw, 1); const o = foot ? -1 : 1; f[foot] = { x: tx + Math.cos(y) * .1 * o, z: tz - Math.sin(y) * .1 * o }; w.add({ foot, fx: f[foot].x, fz: f[foot].z, fyaw: y, x: (f[0].x + f[1].x) / 2, yaw: y, dur: dur * .9 }); foot = 1 - foot; if (left < .02 && i) break; }
  w.last = { x: tx, z: tz, yaw, foot }; w.feet = f; return w;
}
export const wait = (w, s) => w.add({ dur: s });

export const long = w => w.steps.reduce((s, q) => s + q.dur, 0); // seconds queued
export const until = (w, t) => { const d = t - long(w); if (d < -.02) console.log('late by', (-d).toFixed(2), 'at', t); return d > .02 ? w.add({ dur: d }) : w; };
export const turn = (w, yaw, dur = .8) => { // turn on the spot, feet first
  const { x, z } = w.last, f = w.feet; [0, 1].forEach((k, i) => { const y = w.last.yaw + (yaw - w.last.yaw) * (i ? 1 : .6), foot = yaw > w.last.yaw ? k : 1 - k, o = foot ? -1 : 1; f[foot] = { x: x + Math.cos(y) * .1 * o, z: z - Math.sin(y) * .1 * o }; w.add({ foot, fx: f[foot].x, fz: f[foot].z, fyaw: y, x: (f[0].x + f[1].x) / 2, yaw: y, dur: dur / 2 }); }); w.last = { ...w.last, yaw }; return w; };
