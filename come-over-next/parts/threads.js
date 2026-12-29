// ---------- helpers with their own threads, so the picture never waits for them ----------
const thread = job => new Worker(URL.createObjectURL(new Blob([`(${job})()`], { type: 'text/javascript' })));
const TOOLS = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35', MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task', LIGHTER = MODEL.replaceAll('_full', '_lite');
function watcher() { // finds the person in a picture: 33 points on the body and a rough outline
  const CELLS = 576; // the room is also watched as 32 x 18 cells, to know its light, which parts have been seen empty, and whether the laptop was moved
  let make, tracker, small, tiny, light, n = 0, seen = new Uint8Array(CELLS), room = new Float32Array(CELLS * 3), before = null, still = 0;
  const { max, min, abs, hypot } = Math, AW = 320, AH = 180, CW = 64, CH = 36; let fine, base = new Float32Array(AW * AH), rough = new Float32Array(CW * CH), times = new Uint8Array(CELLS), usual = new Float32Array(CELLS), empty = [], view, mean, drift = [0, 0], u, v;
  let since = new Float64Array(CELLS), held = new Float32Array(CELLS), who = new Float32Array(CELLS), near = 0; const clear = () => { const at = performance.now(); seen.fill(0); times.fill(0); since.fill(at); near = at; drift = [0, 0]; };
  onmessage = async ({ data: m }) => {
    try {
      if (m.tools) {
        const { FilesetResolver, PoseLandmarker } = await import(m.tools + '/vision_bundle.mjs'), files = await FilesetResolver.forVisionTasks(m.tools + '/wasm');
        small = new OffscreenCanvas(m.w, m.h).getContext('2d'); small.fillRect(0, 0, m.w, m.h);
        tiny = new OffscreenCanvas(32, 18).getContext('2d', { willReadFrequently: true }); fine = new OffscreenCanvas(AW, AH).getContext('2d', { willReadFrequently: true });
        make = async model => {
          const next = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: model, delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: true });
          next.detectForVideo(small.canvas, 1).segmentationMasks?.forEach(k => k.close()); // the first one is slow, so get it over with
          tracker?.close(); tracker = next;
        };
      }
      if (m.model) { await make(m.model); return m.tools && postMessage({ ready: true }); }
      if (m.forget) return clear();
      const { width: w, height: h } = small.canvas, [x, y, cw, ch] = m.crop, pw = m.pic.displayWidth || m.pic.width, ph = m.pic.displayHeight || m.pic.height;
      const place = () => small.drawImage(m.pic, (x + drift[0] / AW * cw) * pw, (y + drift[1] / AH * ch) * ph, cw * pw, ch * ph, 0, 0, w, h);
      place(); const slid = hold(); if (slid > .08) place(); m.pic.close();
      const r = tracker.detectForVideo(small.canvas, m.t), found = r.landmarks.length > 0, k = r.segmentationMasks?.[0];
      let mask = null, news = {};
      if (found && k) { const a = k.getAsFloat32Array(); mask = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) mask[i] = a[i] * 255; }
      r.segmentationMasks?.forEach(k => k.close());
      empty = []; for (let i = 0; i < CELLS; i++) { const x = i % 32 * 20, y = (i / 32 | 0) * 20; if (!mask || [[10, 10], [2, 2], [18, 2], [2, 18], [18, 18]].every(([a, b]) => mask[(y + b) * w + x + a] < 40)) empty.push(i); } // cells the person does not touch
      if (n++ % 5 === 0) news = watch();
      if (news.moved) clear();
      postMessage({ flat: r.landmarks[0], world: r.worldLandmarks[0], mask, light, ...news, drift: [drift[0] / AW, drift[1] / AH], still: performance.now() - still, known: seen.reduce((s, v) => s + (v > 5), 0) / CELLS }, mask ? [mask.buffer] : []);
    } catch (e) { postMessage({ error: e.message }); }
  };
  function hold() { // A laptop wobbles when somebody walks past it. The parts of the room that nobody covers tell how far this picture is off, so it can be put back in place.
    fine.drawImage(small.canvas, 0, 0, AW, AH); const d = fine.getImageData(0, 0, AW, AH).data, now = view = new Float32Array(AW * AH), coarse = new Float32Array(CW * CH); u = v = 0; mean = new Float32Array(CELLS);
    for (let y = 0, i = 0; y < AH; y++) for (let x = 0; x < AW; x++, i++) { now[i] = (d[i * 4] + 2 * d[i * 4 + 1] + d[i * 4 + 2]) / 4; coarse[(y / 5 | 0) * CW + (x / 5 | 0)] += now[i] / 25; mean[(y / 10 | 0) * 32 + (x / 10 | 0)] += now[i] / 100; }
    const seen = empty.filter(i => times[i] > 4), light = c => (mean[c] + 4) / (usual[c] + 4), gain = seen.map(light).sort((a, b) => a - b)[seen.length >> 1];
    const same = seen.filter(c => abs(mean[c] - usual[c] * gain) < 14); // where it suddenly looks different, there may be somebody the tracker missed
    if (same.length > 60) {
      let good = 0, bad = 0;
      const step = (pic, ref, w, h, cell, skip) => {
        for (let turn = 0; turn < 3; turn++) {
          let xx = 20, xy = 0, yy = 20, ex = 0, ey = 0; good = bad = 0; const su = u * w / AW, sv = v * w / AW;
          for (const c of same) {
            const x0 = c % 32 * cell, y0 = (c / 32 | 0) * cell, lit = skip > 1 ? light(c) : gain; let a = 0, b = 0, d = 0, p = 0, q = 0, all = 0, odd = 0;
            for (let y = max(3, y0); y < min(h - 4, y0 + cell); y++) for (let x = max(3, x0) + (skip - 1) * (y & 1); x < min(w - 4, x0 + cell); x += skip) {
              const i = y * w + x, gx = (ref[i + 1] - ref[i - 1]) / 2, gy = (ref[i + w] - ref[i - w]) / 2; if (gx * gx + gy * gy < 6) continue;
              const px = min(w - 2, max(0, x + su)), py = min(h - 2, max(0, y + sv)), qx = px | 0, qy = py | 0, fx = px - qx, fy = py - qy, j = qy * w + qx;
              const e = ((pic[j] * (1 - fx) + pic[j + 1] * fx) * (1 - fy) + (pic[j + w] * (1 - fx) + pic[j + w + 1] * fx) * fy) / lit - ref[i], k = 1 / (1 + e * e / 150); all++; if (abs(e) > 14) odd++;
              a += k * gx * gx; b += k * gx * gy; d += k * gy * gy; p += k * gx * e; q += k * gy * e;
            }
            if (skip > 1 && odd > all / 2) { bad++; continue; } if (all > 2) good++; xx += a; xy += b; yy += d; ex += p; ey += q;
          }
          const det = xx * yy - xy * xy, du = (yy * ex - xy * ey) / det * AW / w, dv = (xx * ey - xy * ex) / det * AW / w; u -= du; v -= dv; if (hypot(du, dv) < .04) break;
        }
      };
      step(coarse, rough, CW, CH, 2, 1); step(now, base, AW, AH, 10, 2);
      if (good < 12 || good < bad || !(hypot(u, v) < 12) || hypot(u, v) < .06) u = v = 0;
      drift[0] += u; drift[1] += v;
    }
    if (u || v) for (let c = 0; c < CELLS; c++) { const x0 = c % 32 * 10, y0 = (c / 32 | 0) * 10, x1 = min(AW - 1, x0 + 10), y1 = min(AH - 1, y0 + 10); let s = 0; for (let k = 0; k < 10; k++) s += u * (now[(y0 + k) * AW + x1] - now[(y0 + k) * AW + x0]) + v * (now[y1 * AW + x0 + k] - now[y0 * AW + x0 + k]); mean[c] += s / 100; } // the averages as they would be without the wobble
    for (const i of empty) if (times[i] < 30 && (!times[i] || hypot(u, v) < .3)) { times[i]++; usual[i] += (mean[i] - usual[i]) / times[i]; const x0 = i % 32 * 10, y0 = (i / 32 | 0) * 10; for (let y = y0; y < y0 + 10; y++) for (let x = x0; x < x0 + 10; x++) base[y * AW + x] += (now[y * AW + x] - base[y * AW + x]) / times[i]; for (let y = y0 / 5; y < y0 / 5 + 2; y++) for (let x = x0 / 5; x < x0 / 5 + 2; x++) rough[y * CW + x] += (coarse[y * CW + x] - rough[y * CW + x]) / times[i]; }
    return hypot(u, v);
  }
  function fits(c) { // do the lines in this part of the picture run the way they did in the empty room? 1: exactly, 0: not at all, null: there are none
    const x0 = c % 32 * 10, y0 = (c / 32 | 0) * 10; let s = 0, a = 0, b = 1;
    for (let y = max(4, y0); y < min(AH - 5, y0 + 10); y++) for (let x = max(4, x0) + (y & 1); x < min(AW - 5, x0 + 10); x += 2) {
      const i = y * AW + x, j = min(AH - 2, max(1, Math.round(y + v))) * AW + min(AW - 2, max(1, Math.round(x + u))), gx = base[i + 1] - base[i - 1], gy = base[i + AW] - base[i - AW], hx = view[j + 1] - view[j - 1], hy = view[j + AW] - view[j - AW];
      s += gx * hx + gy * hy; a += gx * gx + gy * gy; b += hx * hx + hy * hy;
    }
    return a < 2000 ? null : s / Math.sqrt(a * b);
  }
  function watch() { // every fifth picture
    tiny.drawImage(small.canvas, 0, 0, 32, 18);
    const d = tiny.getImageData(0, 0, 32, 18).data, free = empty, c = [1, 1, 1], at = performance.now();
    // has anything moved lately? Someone too close for the tracker still gives themselves away by swaying
    let now = 1, then = 1, changed = 0;
    if (before) for (let i = 0; i < CELLS; i++) { now += mean[i]; then += before[i]; }
    if (before) for (let i = 33; i < CELLS - 33; i++) if (i % 32 % 31 && abs(mean[i] - before[i] * now / then) > 7) changed++; // not at the border, where a wobble shows new things
    if (!before || changed > 6) { before = mean; still = performance.now(); }
    for (const i of free) for (let j = 0; j < 3; j++) c[j] += d[i * 4 + j] / 255;
    light = c.map((v, j) => light ? light[j] + (v / (free.length + 3) - light[j]) * .15 : v / (free.length + 3));
    // which parts look different for good? A pushed chair and a new lamp are learned again after four seconds, once whoever stands there has moved, because it could be their shadow. When nearly every line is somewhere else, the laptop itself was moved
    let a = 1e-6, b = 1e-6, lines = 0, gone = 0; const open = new Uint8Array(CELLS), anew = [], body = []; let me = -99;
    for (const i of free) { open[i] = 1; if (seen[i] > 5) for (let j = 0; j < 3; j++) { a += d[i * 4 + j] * room[i * 3 + j]; b += room[i * 3 + j] ** 2; } }
    for (let i = 0; i < CELLS; i++) if (!open[i]) body.push(i); if (body.length) me = body.reduce((s, i) => s + i % 32, 0) / body.length;
    for (let i = 0; i < CELLS; i++) {
      const fit = open[i] && times[i] > 4 ? fits(i) : null, off = fit !== null && fit < .5, tinted = open[i] && seen[i] > 5 && [0, 1, 2].some(j => abs(d[i * 4 + j] - room[i * 3 + j] * a / b) > 28);
      if (!off && !tinted || abs(mean[i] - held[i]) > 7) { since[i] = at; held[i] = mean[i]; who[i] = me; } // it looks right, or something is moving there
      if (fit !== null) { lines++; if (off && at - since[i] > 2500) gone++; }
      if (at - since[i] > 4000 && (!body.length || abs(me - who[i]) > 4) && body.every(b => abs(b % 32 - i % 32) > 2 || abs((b >> 5) - (i >> 5)) > 2)) { anew.push(i); seen[i] = times[i] = 0; since[i] = at; }
      if (open[i] && (!tinted || !seen[i])) { const k = seen[i] ? .1 : 1; for (let j = 0; j < 3; j++) room[i * 3 + j] += (d[i * 4 + j] - room[i * 3 + j]) * k; if (seen[i] < 200) seen[i]++; }
    }
    if (hypot(...drift) < 5) near = at;
    return { anew, moved: at - near > 2500 || lines > 12 && gone > .75 * lines };
  }
}
function counter() { // reads the number off a picture that came in
  const g = new OffscreenCanvas(60, 4).getContext('2d', { willReadFrequently: true });
  onmessage = ({ data: { pic, part } }) => {
    const w = pic.displayWidth, h = pic.displayHeight; g.drawImage(pic, 0, h * (1 - part), w, h * part, 0, 0, 60, 4);
    const d = g.getImageData(0, 0, 60, 4).data; let n = 0, ones = 0, check = 0;
    for (let i = 0; i < 15; i++) { const bit = d[(120 + i * 4 + 2) * 4] > 127 ? 1 : 0; if (i < 12) { n |= bit << i; ones += bit; } else check |= bit << (i - 12); }
    postMessage({ n: (ones & 7) === check ? n : -1, pic }, [pic]);
  };
}
const DEPTHS = { ort: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/', net: 'https://huggingface.co/Rishabh12j/depth-anything-v2-metric-indoor-small-ONNX/resolve/main/onnx/model_quantized.onnx' };
function surveyor() { // looks at the empty room once: how far away everything is, where the floor is, how high the camera sits and how it is tilted
  const { cos, sin, min, max, abs, hypot, exp, atan2 } = Math; let ort, net;
  onmessage = async ({ data: m }) => {
    try {
      if (m.net) {
        ort = await import(m.ort + 'ort.wasm.min.mjs'); ort.env.wasm.wasmPaths = m.ort; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
        const r = await fetch(m.net), all = +r.headers.get('content-length') || 27e6, parts = []; let got = 0;
        for (const read = r.body.getReader(); ;) { const { done, value } = await read.read(); if (done) break; parts.push(value); got += value.length; postMessage({ got: min(1, got / all) }); }
        net = await ort.InferenceSession.create(await new Blob(parts).arrayBuffer(), { executionProviders: ['wasm'] });
        return postMessage({ ready: true });
      }
      const [w, h] = m.size, n = w * h, paper = (w, h) => { const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); g.drawImage(m.pic, 0, 0, w, h); return g; }, g = paper(w, h), line = uprights(paper(m.pic.width, m.pic.height), m.kx); m.pic.close();
      const d = g.getImageData(0, 0, w, h).data, x = new Float32Array(3 * n); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) x[k * n + i] = (d[i * 4 + k] / 255 - [.485, .456, .406][k]) / [.229, .224, .225][k];
      const t = performance.now(), out = await net.run({ [net.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, h, w]) }), deep = Float32Array.from(out[net.outputNames[0]].data), ms = performance.now() - t;
      postMessage({ ...survey(deep, w, h, m.kx, m.ky, line), ms, w, h, id: m.id });
    } catch (e) { postMessage({ error: e.message }); }
  };
  function uprights(g, kx) { // Door frames, windows and shelves stand upright. The way they lean apart in the picture gives away the camera's tilt, far better than the distances do.
    const { width: w, height: h } = g.canvas, d = g.getImageData(0, 0, w, h).data, b = new Float32Array(w * h), found = [], f = w / kx, near = [1, 4, 6, 4, 1];
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { let s = 0; for (let j = -2; j <= 2; j++) { const k = ((y + j) * w + x) * 4 + 1; s += (d[k - 4] + 2 * d[k] + d[k + 4]) * near[j + 2]; } b[y * w + x] = s / 64; }
    const slope = k => b[k + 1] - b[k - 1];
    for (let y = 12; y < h - 12; y += 2) for (let x = 6; x < w - 6; x++) {
      const i = y * w + x, s = Math.sign(slope(i)), g = s * slope(i); if (g < 6 || g < s * slope(i + 1) || g < s * slope(i - 1)) continue; // the middle of an edge
      const at = (row, x0) => { let top = .5 * g, best = null; for (let e = -2; e <= 2; e++) { const k = row * w + x0 + e, v = s * slope(k); if (v > top) { const l = s * slope(k - 1), r = s * slope(k + 1), bend = l - 2 * v + r; top = v; best = x0 + e + (bend ? max(-1, min(1, (l - r) / 2 / bend)) : 0); } } return best; };
      let up = at(y, x), down = up; for (let n = 1; n <= 10 && up !== null && down !== null; n++) { up = at(y - n, max(4, min(w - 5, Math.round(up)))); down = at(y + n, max(4, min(w - 5, Math.round(down)))); } // follow it 10 pixels up and down
      if (up !== null && down !== null && abs(down - up) < 7) found.push([(x - w / 2) / f, (y - h / 2) / f, (down - up) / 20, min(40, g)]);
    }
    const score = (a, r) => { let s = 0; for (const [u, v, m, k] of found) { const e = (r + u * sin(a)) / (cos(a) + v * sin(a)) - m; s += k * exp(-e * e / .00025); } return s * (1 - .3 * a * a - 3 * r * r); };
    let best = { s: -1, a: 0, r: 0 }; const test = (a, r) => { const s = score(a, r); if (s > best.s) best = { s, a, r }; };
    for (let a = -.35; a < .45; a += .01) for (let r = -.06; r < .065; r += .01) test(a, r); for (let e = .005; e > .001; e /= 2) for (let n = 0; n < 3; n++) { const { a, r } = best; test(a + e, r); test(a - e, r); test(a, r + e); test(a, r - e); }
    return { a: best.a, sure: found.length > 300 && best.s > .15 * found.reduce((s, v) => s + v[3], 0) };
  }
  function survey(deep, w, h, kx, ky, line) { // kx, ky: picture width and height divided by the focal length
    const n = w * h, X = new Float32Array(n), Y = new Float32Array(n); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; X[k] = ((i + .5) / w - .5) * kx * deep[k]; Y[k] = ((j + .5) / h - .5) * ky * deep[k]; }
    // Which way is up? Walls stand upright and floors lie flat, so nearly every surface says something about the tilt.
    const S = 4, N = []; for (let j = S; j < h - S; j += 3) for (let i = S; i < w - S; i += 3) { const k = j * w + i, a = k + S, b = k - S, c = k + S * w, e = k - S * w, z = deep[k]; if (abs(deep[a] + deep[b] - 2 * z) > .03 * z || abs(deep[c] + deep[e] - 2 * z) > .03 * z) continue; const ux = X[a] - X[b], uy = Y[a] - Y[b], uz = deep[a] - deep[b], vx = X[c] - X[e], vy = Y[c] - Y[e], vz = deep[c] - deep[e]; let p = uy * vz - uz * vy, q = uz * vx - ux * vz, r = ux * vy - uy * vx; const l = hypot(p, q, r); if (l > 0) N.push(p / l, q / l, r / l); }
    let tilt = 0, best = -1; for (let a = -.5; a <= .5; a += .005) { let s = 0; const c = cos(a), e = sin(a); for (let i = 0; i < N.length; i += 3) { const v = N[i + 1] * c - N[i + 2] * e; s += exp(-v * v / .003) + 1.5 * exp(-(1 - abs(v)) / .003); } s *= 1 - abs(a) * .3; if (s > best) { best = s; tilt = a; } }
    if (line.sure) tilt = line.a;
    // The floor: the lowest big flat surface at about that tilt.
    const pick = []; for (let j = h * .35 | 0; j < h; j += 2) for (let i = 0; i < w; i += 2) pick.push(j * w + i); let floor = null, top = 0, seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const drop = (k, a, r) => X[k] * r + Y[k] * cos(a) - deep[k] * sin(a), score = (a, r, H) => { let s = 0; for (let i = 0; i < pick.length; i += 7) { const k = pick[i], e = drop(k, a, r) - H, tol = .015 + .012 * deep[k]; s += abs(e) < tol ? 1 : e > tol * 2 ? -.6 : 0; } return s; };
    for (let i = 0; i < 700; i++) { const a = tilt + (rnd() - .5) * .16, r = (rnd() - .5) * .08, H = drop(pick[rnd() * pick.length | 0], a, r); if (H < .45 || H > 2) continue; const s = score(a, r, H); if (s > top) { top = s; floor = { a, r, h: H }; } }
    const share = top * 7 / pick.length; if (floor && share > .06) for (let pass = 0; pass < 4; pass++) { // fit it properly to everything that lies on it: Y cos a - Z sin a + X r = h
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [0, 0, 0]; let c = 0; for (const k of pick) { if (abs(drop(k, floor.a, floor.r) - floor.h) > .02 + .015 * deep[k]) continue; const q = [X[k], deep[k], 1], y = Y[k], wt = 1 / (.2 + deep[k]); for (let i = 0; i < 3; i++) { V[i] += wt * q[i] * y; for (let j = 0; j < 3; j++) M[i][j] += wt * q[i] * q[j]; } c++; }
      const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]), D = det(M), sol = [0, 1, 2].map(i => det(M.map((row, r) => row.map((v, j) => j === i ? V[r] : v))) / D); // Y = p X + q Z + s
      const a = Math.atan(sol[1]); floor = { a, r: -sol[0] * cos(a), h: sol[2] * cos(a), share: c / pick.length }; } else floor = null;
    if (floor?.share < .125) floor = null; // too little of it to be sure it is the floor and not a tabletop
    const a = floor ? floor.a : tilt, r = floor ? floor.r : 0, high = floor ? floor.h : null;
    // How far the back wall is, in 64 strips from left to right, and what stands in front of it.
    const far = new Float32Array(n), up = new Float32Array(n), wall = []; for (let k = 0; k < n; k++) { far[k] = Y[k] * sin(a) + deep[k] * cos(a); up[k] = (high ?? 1) - drop(k, a, r); }
    for (let s = 0; s < 64; s++) { const v = []; for (let i = s * w / 64 | 0; i < (s + 1) * w / 64; i += 2) for (let j = 0; j < h; j += 3) { const k = j * w + i; if (up[k] > .9 && up[k] < 2.3) v.push(far[k]); } v.sort((p, q) => p - q); wall.push(v.length > 5 ? v[v.length * .85 | 0] : 1e3); }
    const block = new Float32Array(n); for (let k = 0; k < n; k++) { const s = min(63, (k % w) * 64 / w | 0); block[k] = (floor && up[k] < .09) || far[k] > wall[s] - .3 || up[k] > 2.2 ? 1e3 : far[k]; }
    const true3 = floor && (floor.h + 3 * sin(floor.a)) * cos(line.a) / cos(floor.a) - 3 * sin(line.a); // the measured floor is often a bit crooked, so its height is taken 3 metres away, where people stand
    return { deep, block, wall, floor: floor && { h: line.sure ? true3 : floor.h }, tilt: line.sure ? line.a : a, sure: line.sure, ground: up.map(v => floor && abs(v) < .09 ? 1 : 0) };
  }
}
