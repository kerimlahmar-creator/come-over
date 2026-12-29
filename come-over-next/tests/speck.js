// Finds tiny dark specks near the visitor and says which layer they come from. Plays a recording by hand through the page's own Side and Tape.
import { open, save } from '/lab.js'; const W = 1280, H = 720;
export async function speck({ from = 960, to = 1060, name = 'va', at = [], live = 1240 }) {
  const { Tape } = window.comeOver, lab = await open({ name, tall: 1.76 }), S = lab.side, p = S.paint, { gl } = p; for (let i = 0; i < 45; i++) await lab.feed(400 + i % 28); // the empty room
  for (let n = from - 12; n < from; n++) await lab.feed(n); S.tape = await new Tape(W, 1620).open(); for (let n = from; n < to; n++) await lab.feed(n); const tape = S.tape; S.tape = null; await tape.done(); tape.play(0); S.friend = tape; S.show = 1; S.found = false;
  const read = s => { const a = new Uint8Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; }, out = [];
  for (const k of at) { let t = (k - from) * 1000 / 30 + 5; tape.at(t); await new Promise(r => setTimeout(r, 400)); for (let i = 0; i < 40; i++) { tape.at(t); await new Promise(r => setTimeout(r, 10)); } await lab.feed(420); S.show = 1; S.fresh = true; S.draw(t); await new Promise(r => setTimeout(r, 30)); S.show = 1; S.fresh = true; S.draw(t + 1);
    const them = read(S.them), now = read(S.cutter.now[0]), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.setTransform(-1, 0, 0, 1, W, 0); g.drawImage(S.view.canvas, 0, 0); const fin = g.getImageData(0, 0, W, H).data, L = (a, i) => a[i] + a[i + 1] + a[i + 2], hits = [];
    for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) { const i = (y * W + x) * 4, v = L(fin, i); let around = 0; for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) around += L(fin, i + (dy * W + dx) * 4); around /= 4; if (around - v > 110 && L(now, i) - v > 110) hits.push([x, y, v, Math.round(around), 'now ' + L(now, i), 'them ' + [...them.slice(i, i + 4)].join()]); }
    out.push({ k, note: !!tape.now, hits: hits.length, some: hits.filter((_, i) => i % Math.max(1, hits.length / 8 | 0) === 0).slice(0, 8) }); await lab.shot(`speck-${k}.jpg`); }
  return out;
}
