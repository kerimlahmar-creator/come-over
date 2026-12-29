// Does the page keep the promises of its start page once it is online? It is served in a folder, the way GitHub Pages does it.
// A friend comes in through the link. Then a stranger tries the same link. P is the page: P=/full/path/index.html node online.mjs
import http from 'node:http';
import fs from 'node:fs';
import { drive } from './drive.mjs';

const sleep = ms => new Promise(k => setTimeout(k, ms));
const site = http.createServer((q, r) => {
  if (q.url !== '/come-over/') { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/html; charset=utf-8');
  r.end(fs.readFileSync(process.env.P));
});
await new Promise(k => site.listen(0, '127.0.0.1', k));
const HOME = `http://localhost:${site.address().port}/come-over/`;

// Remembers every connection the page makes, so that the browser can say afterwards which way the pictures took.
const WATCH = `{ const Real = RTCPeerConnection; window.lines = []; window.RTCPeerConnection = class extends Real { constructor(...a) { super(...a); lines.push(this); } }; }`;
// Sends one of the friend's network addresses again, as if it had turned up late. The meeting server gives it back, because the host has already left it.
const LATE = `{ const Real = WebSocket; window.WebSocket = class extends Real { send(m) { super.send(m); if (/"type":"CANDIDATE"/.test(m)) window.late = () => super.send(m); } }; }`;
const REPORT = `(async () => {
  const films = [];
  for (const line of lines) {
    const all = [...(await line.getStats()).values()], by = id => all.find(s => s.id === id), way = all.find(s => s.type === 'transport'), pair = way && by(way.selectedCandidatePairId);
    const film = kind => all.find(s => s.type === kind && s.kind === 'video');
    if (film('outbound-rtp') || film('inbound-rtp')) films.push({ ends: pair && [by(pair.localCandidateId).candidateType, by(pair.remoteCandidateId).candidateType], encrypted: way.dtlsState === 'connected' && !!way.srtpCipher, got: film('inbound-rtp')?.framesDecoded || 0, servers: line.getConfiguration().iceServers.flatMap(s => s.urls) });
  }
  return films;
})()`;
const SAYS = `document.getElementById('panel').hidden ? '' : document.getElementById('panel').innerText`;
const THERE = `comeOver.side?.show >= 1`; // the other person stands in the room

const wrong = [], check = (what, ok, seen) => { console.log(ok ? 'yes' : 'NO ', what, ok ? '' : JSON.stringify(seen)); if (!ok) wrong.push(what); };
let give, arrive, leave, finish;
const invited = new Promise(k => give = k), together = new Promise(k => arrive = k), over = new Promise(k => leave = k), looked = new Promise(k => finish = k);

const visitor = (slot, name, film, run) => drive({
  slot, page: '/blank', limit: 300000,
  args: ['--disable-video-capture-use-gpu-memory-buffer', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--use-file-for-fake-video-capture=' + new URL(`./out/${film}.y4m`, import.meta.url).pathname],
  run: async p => {
    const until = async (what, seconds) => { // gives back whatever the page says once it is there
      for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) { const r = await p.eval(what).catch(() => 0); if (r) return r; }
      throw new Error(`waited ${seconds} s for ${what}, but the page says: ${await p.eval(SAYS)}`);
    };
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH + LATE });
    const enter = async (url, button) => {
      await p.send('Page.navigate', { url });
      await until(`document.getElementById('${button}') && document.getElementById('tall').options.length > 5`, 20);
      await p.eval(`document.getElementById('tall').value = '1.753'; document.getElementById('${button}').click()`);
    };
    return run({ enter, until, eval: p.eval });
  },
}).catch(e => { check(`the ${name} got to the end`, false, e.message); give(); arrive(); leave(); finish(); }); // nobody waits for someone who failed, so every browser gets closed

const host = visitor(1, 'host', 'cam-va', async p => {
  await p.enter(HOME, 'invite');
  give(await p.until(`document.querySelector('#panel .code')?.textContent`, 60));
  await p.until(THERE, 60);
  await sleep(5000); // time for the link to stop working
  arrive();
  await over;
  const films = await p.eval(REPORT), before = films[0].got;
  check('the host sends pictures to one person only', films.length === 1, films);
  check('the pictures go straight from browser to browser', films[0].ends.every(e => e !== 'relay'), films[0].ends);
  check('no relay server is even asked for', !films[0].servers.some(s => s.startsWith('turn')), films[0].servers);
  check('they are encrypted', films[0].encrypted, films);
  await sleep(2000);
  check('the call goes on', (await p.eval(REPORT))[0].got > before + 10, before);
  await looked;
});
const friend = visitor(2, 'friend', 'cam-vb', async p => {
  await p.enter(await invited, 'in');
  await p.until(THERE, 60);
  await together; // from here on, the host is no longer at the meeting server
  await p.eval(`window.read = new Set(); setInterval(() => { late(); read.add(${SAYS}); }, 500)`);
  await Promise.all([over.then(() => sleep(4000)), sleep(16000)]); // the host looks until 2 seconds after the stranger, and in 16 seconds their film goes round once, so they are out of the picture for a while
  const read = await p.eval(`[...read].filter(Boolean)`);
  check('an address that arrives late shows no error in a working call', !read.length, read);
  check('the friend still sees the host', await p.eval(`comeOver.side.friend.now && performance.now() - comeOver.side.friend.last < 2000`));
  finish();
});
const stranger = visitor(3, 'stranger', 'cam-vb', async p => {
  await together;
  await p.enter(await invited, 'in');
  const said = await p.until(`/Nobody is waiting/.test(${SAYS}) ? 'nobody' : ${THERE} ? 'came in' : ''`, 60).catch(e => e.message);
  check('a stranger with the same link is turned away', said === 'nobody', said);
  leave();
});
await Promise.all([host, friend, stranger]);
site.close();
process.exit(wrong.length ? 1 : 0);
