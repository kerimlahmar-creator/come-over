import fs from 'node:fs'; const W = 1280, H = 720, F = .87 * W, L = [...JSON.parse(fs.readFileSync('out/rec-0,1.json')), ...JSON.parse(fs.readFileSync('out/rec-2,3,4,5.json'))];
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], RISE = { 27: .13, 28: .13, 29: .085, 30: .085, 31: .038, 32: .038 }, FEET = [[27, 29, 31], [28, 30, 32]], ray = p => [(p[0] - .5) * W / F, (p[1] - .5) * H / F], deg = r => (r * 57.2958).toFixed(1);
for (const o of L) { const t = o.tape.filter(q => q.flat), rows = [];
  const mid = (a, i, j, k) => (a[i][k] + a[j][k]) / 2;
  for (const q of t) { const w = q.world, f = q.flat; const inside = [27, 28, 29, 30, 31, 32].every(i => f[i][1] < .985 && f[i][3] > .5); if (!inside) continue; const lean = Math.atan2(mid(w, 11, 12, 2) - mid(w, 27, 28, 2), mid(w, 27, 28, 1) - mid(w, 11, 12, 1)), vc = ray([0, (mid(f, 11, 12, 1) + mid(f, 27, 28, 1)) / 2])[1]; rows.push([lean, vc, (q.real[23][2] + q.real[24][2]) / 2]); }
  // what the tracker thinks 'upright' is, compared with the real camera tilt
  const a = o.cam.pitch; console.log(o.id.padEnd(26), 'tilt', deg(a), 'h', o.cam.height, 'lens', o.cam.lens || .87, '| usable', rows.length, 'of', t.length, '| lean seen', deg(med(rows.map(r => r[0]))), 'spread', deg(med(rows.map(r => Math.abs(r[0] - med(rows.map(r => r[0])))))), '| ray to body', deg(Math.atan(med(rows.map(r => r[1])))), '| lean - tilt', deg(med(rows.map(r => r[0])) - a));
}
