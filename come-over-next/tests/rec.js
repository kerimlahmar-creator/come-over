import * as R from '/rig.js'; import { living, other } from '/rooms.js'; import { Walker } from '/walk.js'; import { to, wait } from '/stroll.js'; const { THREE, W, H } = R, V = () => new THREE.Vector3();
const J = { 7: 'Head', 11: 'L_UpperArm', 12: 'R_UpperArm', 23: 'L_Thigh', 24: 'R_Thigh', 27: 'L_Foot', 28: 'R_Foot' };
export async function rec(list, fps = 12) {
  const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14', { FilesetResolver, PoseLandmarker } = await import(base + '/vision_bundle.mjs'), fs = await FilesetResolver.forVisionTasks(base + '/wasm'), out = [];
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); r.toneMapping = THREE.ACESFilmicToneMapping; const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'), dots = R.noise(256); let T = 1000;
  for (const o of list) { const pose = await PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task', delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1 });
    const s = new THREE.Scene(), room = (o.room === 'other' ? other : living)(s, { shadows: false }), w = new Walker(await R.person(o.id), o.tall, s, room), eye = R.eye(o.cam); w.s = { ...w.s, x: .1, yaw: Math.PI, feet: [{ x: 0, z: -1.5, yaw: Math.PI }, { x: .2, z: -1.5, yaw: Math.PI }] };
    to(w, .1, -3.7, Math.PI); to(w, .1, -3.75, 0); wait(w, .5); to(w, -.7, -3.2, 0); wait(w, .3); to(w, .7, -2.9, .5); wait(w, .3); to(w, 0, -2.5, 0); wait(w, .6); const tape = [];
    while (w.steps.length) { w.at(1 / fps); T += 1000 / fps; r.render(s, eye); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(r.domElement, 0, 0, 640, 360); g.globalCompositeOperation = 'overlay'; g.globalAlpha = .1; for (let x = -Math.random() * 256; x < 640; x += 256) for (let y = -Math.random() * 256; y < 360; y += 256) g.drawImage(dots, x, y); const q = pose.detectForVideo(c, T), round = a => a?.map(p => [p.x, p.y, p.z, p.visibility].map(v => +v.toFixed(4)));
      tape.push({ flat: round(q.landmarks?.[0]), world: round(q.worldLandmarks?.[0]), real: Object.fromEntries(Object.entries(J).map(([i, b]) => { const p = w.B[b].getWorldPosition(V()); return [i, [p.x, p.y, -p.z].map(v => +v.toFixed(3))]; })) }); if (tape.length % 30 === 0) await new Promise(k => setTimeout(k)); }
    out.push({ ...o, tape }); pose.close(); }
  return out;
}
