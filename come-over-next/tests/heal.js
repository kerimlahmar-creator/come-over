// Something in the room changes while somebody is walking around: does the page learn it again, and when?
const W = 1280, H = 720, pad = n => String(n).padStart(4, '0');
export async function heal({ name, from, to, at, box, lamp }) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }), side = await window.comeOver.testSide(c, {}), log = [], p = side.paint, look = pts => { const o = []; for (const s of [side.cutter.plate[0]]) { const cv = side.peek(s), t = document.createElement('canvas'); t.width = W; t.height = H; const q = t.getContext('2d'); q.drawImage(cv, 0, 0, W, H, 0, 0, W, H); for (const [x, y] of pts) o.push([...q.getImageData(x, y, 1, 1).data].slice(0, 3).join(',')); } return o.join(' | '); };
  const spots = [[box[0] + box[2] / 2 | 0, box[1] + box[3] / 2 | 0], [300, 60]];
  for (let n = from; n < to; n++) {
    g.drawImage(await createImageBitmap(await (await fetch(`/${name}-${pad(n)}.jpg`)).blob()), 0, 0, W, H);
    if (n >= at && box) { g.fillStyle = '#3a6ea5'; g.fillRect(...box); }
    if (n >= at && lamp) { g.globalCompositeOperation = 'lighter'; const r = g.createRadialGradient(lamp[0], lamp[1], 10, lamp[0], lamp[1], 420); r.addColorStop(0, 'rgba(150,120,60,1)'); r.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = r; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
    const before = side.healed || 0; await side.feed(c, 1000 + n * 33.333); if ((side.healed || 0) > before) log.push([n, side.healed - before]); if (side.last.moved) log.push([n, 'moved']);
    if ([at - 1, at + 100, at + 200, at + 300, to - 1].includes(n)) log.push([n, look(spots), 'now ' + spots.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3)).join(' | ')]);
  }
  return log;
}
