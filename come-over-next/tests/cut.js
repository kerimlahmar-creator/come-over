// Turns the tracker's rough outline into a clean cut-out: a colour guided filter (He, Sun, Tang) that snaps the outline to the edges in the picture.
export class Cutter {
  constructor(w = 256, h = 144, r = 5, eps = 2e-3) { Object.assign(this, { w, h, r, eps, n: w * h }); const f = () => new Float32Array(this.n); this.t = f(); this.b = Array.from({ length: 28 }, f); this.out = new Float32Array(this.n * 4); }
  box(s, d) { const { w, h, r, t } = this; for (let y = 0; y < h; y++) { const o = y * w; let a = 0; for (let x = 0; x <= r; x++) a += s[o + x]; for (let x = 0; x < w; x++) { t[o + x] = a / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1); if (x + r + 1 < w) a += s[o + x + r + 1]; if (x - r >= 0) a -= s[o + x - r]; } }
    for (let x = 0; x < w; x++) { let a = 0; for (let y = 0; y <= r; y++) a += t[y * w + x]; for (let y = 0; y < h; y++) { d[y * w + x] = a / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1); if (y + r + 1 < h) a += t[(y + r + 1) * w + x]; if (y - r >= 0) a -= t[(y - r) * w + x]; } } return d; }
  run(rgba, p) { // small picture (bytes) and rough outline (0 to 1), both w by h; returns a, b so that outline = a . colour + b
    const { n, b: B, eps, out } = this, [R, G, L, mr, mg, mb, mp, rr, rg, rb, gg, gb, bb, rp, gp, bp, t, ar, ag, ab, ac] = B;
    for (let i = 0; i < n; i++) { R[i] = rgba[i * 4] / 255; G[i] = rgba[i * 4 + 1] / 255; L[i] = rgba[i * 4 + 2] / 255; } const m = (x, y, d) => { for (let i = 0; i < n; i++) t[i] = x[i] * y[i]; return this.box(t, d); };
    this.box(R, mr); this.box(G, mg); this.box(L, mb); this.box(p, mp); m(R, R, rr); m(R, G, rg); m(R, L, rb); m(G, G, gg); m(G, L, gb); m(L, L, bb); m(R, p, rp); m(G, p, gp); m(L, p, bp);
    for (let i = 0; i < n; i++) { const r = mr[i], g = mg[i], l = mb[i], q = mp[i], a = rr[i] - r * r + eps, b = rg[i] - r * g, c = rb[i] - r * l, d = gg[i] - g * g + eps, e = gb[i] - g * l, f = bb[i] - l * l + eps, x = rp[i] - r * q, y = gp[i] - g * q, z = bp[i] - l * q, A = d * f - e * e, Bc = c * e - b * f, C = b * e - c * d, D = a * f - c * c, E = b * c - a * e, F = a * d - b * b, k = 1 / (a * A + b * Bc + c * C); ar[i] = (A * x + Bc * y + C * z) * k; ag[i] = (Bc * x + D * y + E * z) * k; ab[i] = (C * x + E * y + F * z) * k; ac[i] = q - ar[i] * r - ag[i] * g - ab[i] * l; }
    this.box(ar, mr); this.box(ag, mg); this.box(ab, mb); this.box(ac, mp); for (let i = 0; i < n; i++) { out[i * 4] = mr[i]; out[i * 4 + 1] = mg[i]; out[i * 4 + 2] = mb[i]; out[i * 4 + 3] = mp[i]; } return out;
  }
}
