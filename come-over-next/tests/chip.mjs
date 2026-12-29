// How long does the tracker take on the graphics chip and on the processor, right now?
import { drive } from './drive.mjs';
const job = async () => {
  const src = `onmessage = async ({ data: { model, chip, pics, n, read } }) => { try {
    const { FilesetResolver, PoseLandmarker } = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/vision_bundle.mjs'), files = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm');
    const small = new OffscreenCanvas(640, 360).getContext('2d', { willReadFrequently: read }), fine = new OffscreenCanvas(320, 180).getContext('2d', { willReadFrequently: true }); small.fillRect(0, 0, 640, 360);
    const p = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: model, delegate: chip }, runningMode: 'VIDEO', numPoses: 1, outputSegmentationMasks: true });
    const ms = [], a = [], b = [], c = []; let t = 1;
    for (let i = 0; i < n; i++) { const s = performance.now(); small.drawImage(pics[i % pics.length], 0, 0, 640, 360); fine.drawImage(small.canvas, 0, 0, 320, 180); fine.getImageData(0, 0, 320, 180); const s1 = performance.now(); const r = p.detectForVideo(small.canvas, t += 33); const s2 = performance.now(); const k = r.segmentationMasks?.[0]; let sum = 0; if (k) { const f = k.getAsFloat32Array(); sum = f.length; } r.segmentationMasks?.forEach(k => k.close()); const e = performance.now(); if (i > 5) { ms.push(e - s); a.push(s1 - s); b.push(s2 - s1); c.push(e - s2); } await new Promise(k => setTimeout(k, 5)); }
    const mid = v => { v.sort((x, y) => x - y); return [v[v.length >> 1], v[v.length * .9 | 0]].map(x => +x.toFixed(1)); }; postMessage({ all: mid(ms), draw: mid(a), track: mid(b), mask: mid(c) }); p.close(); } catch (e) { postMessage('failed ' + e.message); } };`;
  const pics = await Promise.all([600, 610, 620, 630, 640, 650, 660, 670].map(async n => createImageBitmap(await (await fetch(`/va-0${n}.jpg`)).blob()))), out = [];
  for (const [name, chip, read] of [['full', 'GPU', false], ['full', 'CPU', false], ['full', 'CPU', true], ['lite', 'GPU', false], ['lite', 'CPU', true], ['full', 'GPU', false]]) {
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    out.push([name, chip, read, await new Promise(k => { w.onmessage = e => k(e.data); w.postMessage({ model: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${name}/float16/latest/pose_landmarker_${name}.task`, chip, pics, n: 46, read }); })]); w.terminate();
  }
  return out;
};
await drive({ page: '/blank', out: 'seq', limit: 100000, run: async p => (await p.eval(`(${job})()`)).forEach(l => console.log(JSON.stringify(l))) }); process.exit(0);
