// What do you read when your friend leaves the call, or when a network blocks it? One real call for each. P is the page: P=/full/path/index.html node leave.mjs
// The page is served in a folder, the way GitHub Pages does it, because Chrome treats a page from disk differently when somebody leaves it.
import http from 'node:http';
import fs from 'node:fs';
import { drive } from './drive.mjs';

const LEFT = 'They left.', BLOCKED = 'The call can’t connect.';
const WAYS = [
  { way: 'reloads the page', command: 'Page.reload', reads: LEFT, within: 10 },
  { way: 'closes the tab', command: 'Page.close', reads: LEFT, within: 10 },
  { way: 'opens another page', command: 'Page.navigate', params: { url: 'about:blank' }, reads: LEFT, within: 10 },
  { way: 'quits the browser', command: 'Browser.close', reads: LEFT, within: 40 }, // nobody says goodbye, so Chrome has to notice the silence
  { way: 'is behind a network that blocks the call', blocked: true, reads: BLOCKED, within: 60 },
].filter(w => !process.env.WAY || w.way.includes(process.env.WAY));
// Each browser sends to an address where nobody ever answers, as if a firewall swallowed everything.
const BLOCK = `{ const real = RTCPeerConnection.prototype.addIceCandidate; RTCPeerConnection.prototype.addIceCandidate = function (c) { return real.call(this, c && { ...(c.toJSON ? c.toJSON() : c), candidate: c.candidate.replace(/ \\S+ (\\d+) typ /, ' 192.0.2.1 $1 typ ') }); }; }`;

const sleep = ms => new Promise(k => setTimeout(k, ms));
const site = http.createServer((q, r) => {
  if (q.url !== '/come-over/') { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/html; charset=utf-8');
  r.end(fs.readFileSync(process.env.P));
});
await new Promise(k => site.listen(0, '127.0.0.1', k));
const HOME = `http://localhost:${site.address().port}/come-over/`, FIRST = +process.env.SLOT || 1;
const READS = `(document.getElementById('panel').hidden ? '' : document.getElementById('panel').innerText) + ' ' + document.getElementById('hint').textContent`;
const wrong = [], check = (what, ok, seen) => { console.log(ok ? 'yes' : 'NO ', what, ok ? '' : seen); if (!ok) wrong.push(what); };

const visitor = (slot, film, blocked, run) => drive({
  slot, page: '/blank', limit: 240000,
  args: ['--disable-video-capture-use-gpu-memory-buffer', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--use-file-for-fake-video-capture=' + new URL(`./out/${film}.y4m`, import.meta.url).pathname],
  run: async p => {
    if (blocked) await p.send('Page.addScriptToEvaluateOnNewDocument', { source: BLOCK });
    const comes = async (what, seconds) => { // gives back whatever the page says once it is there, or false if it never comes
      for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) { const r = await p.eval(what).catch(() => 0); if (r) return r; }
      return false;
    };
    const until = async (what, seconds) => { const r = await comes(what, seconds); if (!r) throw new Error(`waited ${seconds} s for ${what}, but the page says: ${await p.eval(READS).catch(e => e.message)}`); return r; };
    const enter = async (url, button) => {
      await p.send('Page.navigate', { url });
      await until(`document.getElementById('${button}') && document.getElementById('tall').options.length > 5`, 20);
      await p.eval(`document.getElementById('tall').value = '1.753'; document.getElementById('${button}').click()`);
    };
    return run({ send: p.send, eval: p.eval, comes, until, enter });
  },
});

for (const { way, command, params, blocked, reads, within } of WAYS) {
  let give, arrive, go;
  const invited = new Promise(k => give = k), arrived = new Promise(k => arrive = k), left = new Promise(k => go = k);
  const failed = e => { check(`the call with a friend who ${way} worked`, false, e.message); give(); arrive(); go(); }; // nobody waits for someone who failed, so every browser gets closed
  const read = async (p, who) => {
    const from = Date.now(), seen = await p.comes(`(${READS}).includes(${JSON.stringify(reads)})`, within);
    check(`${who}: ${reads} (${((Date.now() - from) / 1000).toFixed(0)} s)`, seen, `but you read: ${await p.eval(READS)}`);
  };

  const you = visitor(FIRST, 'cam-va', blocked, async p => {
    await p.enter(HOME, 'invite');
    give(await p.until(`document.querySelector('#panel .code')?.textContent`, 60));
    if (blocked) { await arrived; return read(p, `when your friend ${way}, you read`); }
    await p.until(`comeOver.side?.show >= 1`, 60); // your friend stands in your room
    arrive();
    await left;
    await read(p, `when your friend ${way}, you read`);
    check('and they are gone from your room', await p.comes(`comeOver.side.show === 0`, 10), 'but they still stand there');
  }).catch(failed);
  const friend = visitor(FIRST + 1, 'cam-vb', blocked, async p => {
    await p.enter(await invited, 'in');
    if (blocked) { await p.until(`comeOver.side?.friend`, 60); arrive(); await read(p, 'and your friend reads'); return you; }
    await arrived;
    p.send(command, params).catch(() => {}); // a closed tab does not answer any more
    go();
    await you;
  }).catch(failed);
  await Promise.all([you, friend]);
  await sleep(2000); // the next call uses the same two browser profiles, so let these browsers close first
}
site.close();
process.exit(wrong.length ? 1 : 0);
