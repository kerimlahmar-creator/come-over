import { drive } from './drive.mjs'; import fs from 'node:fs';
const b = f => 'data:image/png;base64,' + fs.readFileSync('out/' + f).toString('base64'), P = { a: b('b4-10.png'), b: b('af-10.png'), c: b('b4-12.png'), d: b('af-11.png') };
await drive({ slot: 1, page: '/blank', limit: 20000, args: [], run: async p => {
  await p.eval(`(async () => { const P = ${JSON.stringify(P)}, c = document.createElement('canvas'); c.width = 1600; c.height = 1300; c.id = 'z'; document.body.innerHTML = ''; document.body.append(c); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1600, 1300); x.imageSmoothingQuality = 'high';
    const load = s => new Promise(k => { const i = new Image(); i.onload = () => k(i); i.src = s; }), [a, b, d, e] = await Promise.all([P.a, P.b, P.c, P.d].map(load));
    x.fillStyle = '#111'; x.font = '600 34px Helvetica Neue, Helvetica, sans-serif'; x.textBaseline = 'middle'; x.fillText('Before', 0, 30); x.fillText('Now', 808, 30);
    x.drawImage(a, 0, 0, 1280, 720, 0, 64, 792, 446); x.drawImage(b, 0, 0, 1280, 720, 808, 64, 792, 446);
    const w = 270, h = 264; x.drawImage(d, 536 - w / 2, 150, w, h, 0, 526, 792, 774); x.drawImage(e, 846 - w / 2, 140, w, h, 808, 526, 792, 774); return 1; })()`);
  fs.writeFileSync('out/before-now.jpg', Buffer.from((await p.eval(`document.getElementById('z').toDataURL('image/jpeg', .9)`)).split(',')[1], 'base64'));
} }); process.exit(0);
