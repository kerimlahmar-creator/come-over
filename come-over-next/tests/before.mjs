// The first version with the same film, for a picture of before and after.
import { drive } from './drive.mjs'; const sleep = ms => new Promise(k => setTimeout(k, ms)), PAGE = 'file://' + encodeURI(process.cwd() + '/out/come-over-v1.html'), CAM = process.env.CAM || 'cam-va', TALL = process.env.TALL || '1.753', TAG = process.env.TAG || 'b4';
await drive({ slot: 1, page: '/blank', limit: 75000, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + new URL(`./out/${CAM}.mjpeg`, import.meta.url).pathname], run: async p => {
  await p.send('Page.navigate', { url: PAGE }); await sleep(1500); await p.eval(`document.getElementById('tall').value = '${TALL}'; document.getElementById('solo').click()`);
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1); let last = '', film = 0, met = 0, i = 0, skipped = 0;
  while (Date.now() - t0 < 62000) {
    await sleep(100); const s = await p.eval(`(comeOver.stage || '') + ' ~ ' + document.body.innerText.replace(/\\n+/g, ' | ').slice(0, 160)`); if (s !== last) { console.log(at(), s); last = s; }
    if (!film && s.includes('Step into')) film = Date.now();
    if (film && !skipped && Date.now() - film > 19300) { skipped = 1; for (const type of ['keyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }); }
    if (!met && s.includes('stand next to yourself')) met = Date.now();
    if (met && i < 14 && Date.now() - met > 300 + i * 600) await p.shot(`${TAG}-${String(++i).padStart(2, 0)}.png`);
    if (i === 14) break;
  }
} }).catch(e => console.log(e.message)); process.exit(0);
