// ---------- the page ----------
const $ = id => document.getElementById(id), panel = $('panel'), say = html => { panel.innerHTML = html; panel.hidden = !html; }, write = (id, s) => { if ($(id).textContent !== s) $(id).textContent = s; }, hint = s => write('hint', s);
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b, i) => (i === 4 ? '-' : '') + LETTERS[b % 31]).join(''), CODED = /^[a-z0-9]{4}-?[a-z0-9]{4}$/i;
let side, me, peer, stage = '', since = 0, shot = 0, edgeShown = -1e9, speeds = false, dim = 0;
const go = s => { stage = s; since = performance.now(); side.clear ||= s !== 'empty'; }; // clear: nobody stands in the way, so the room can be measured
const bell = (() => { // the sound of someone arriving, made here so nothing has to load
  const rate = 22050, n = round(rate * 1.4), d = new DataView(new ArrayBuffer(44 + n * 2)), put = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); put(36, 'data'); d.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, 32767 * [392, 587, 880].reduce((v, f, k) => { const t = i / rate - k * .13; return t > 0 ? v + .09 * sin(2 * Math.PI * f * t) * min(t / .03, exp(-6 * (t - .03))) : v; }, 0), true);
  return new Audio(URL.createObjectURL(new Blob([d], { type: 'audio/wav' })));
})(), chime = () => { bell.currentTime = 0; bell.play().catch(() => {}); };

async function begin(place, talk) { // camera, microphone, body tracker
  if (!window.VideoEncoder || !window.MediaStreamTrackGenerator || !window.MediaStreamTrackProcessor) throw new Error('this browser is too old. Use a new version of Chrome.');
  const video = { width: { ideal: W }, height: { ideal: H }, frameRate: { ideal: 30 }, facingMode: 'user' }, ask = audio => navigator.mediaDevices.getUserMedia({ video, audio }), tall = +$('tall').value;
  try { localStorage.tall = tall; } catch {}
  say(`<p>Asking for the camera${talk ? ' and microphone' : ''}.</p>`);
  me = await ask(talk && { echoCancellation: true, noiseSuppression: true }).catch(e => { if (talk && e.name === 'NotFoundError') return ask(false); throw e; });
  say('<p>Loading the body tracker. About 10 seconds the first time.</p>');
  side = new Side(tall, place); $('c').replaceWith(side.view.canvas); side.view.canvas.id = 'c'; await Promise.all([side.open(), talk ? warmUp(OW, OUT) : warmUp(W, TALL)]); say(''); go('empty');
  let seen = performance.now(), beat = seen, waking = false, eye = me;
  const watch = () => { let start; pictures(eye.getVideoTracks()[0], pic => { const at = pic.timestamp / 1000; seen = performance.now(); start ??= seen - at; side.look(pic, start + at); }); };
  const wake = async () => { // the camera went quiet: open it again without ending the call
    waking = true;
    try { eye.getVideoTracks().forEach(t => t.stop()); eye = await navigator.mediaDevices.getUserMedia({ video }); watch(); } catch (e) { console.warn(e); }
    seen = performance.now(); waking = false;
  };
  watch();
  let broke = 0;
  (function loop() {
    requestAnimationFrame(loop); const t = performance.now(); if (t - beat > 1000) seen = t; beat = t; // coming back from another tab is not a frozen camera
    try { side.draw(t); broke = 0; } catch (e) { if (!broke++) console.error(e); if (broke === 30) say('<p>The picture stopped working. Reload the page to start again.</p>'); }
    if (waking || t - seen > 4500) { hint('The camera stopped. Opening it again.'); if (!waking) wake(); } else guide(t);
    side.tape?.broke && console.error(side.tape.broke);
  })();
}

const due = {}, told = {}; let saying, until = 0;
function remind(now, wishes) { // one at a time, each said once and then not again for a while
  for (const [s, on] of wishes) due[s] = on ? due[s] || now : 0;
  if (!due[saying]) until = 0;
  const [s] = now > until && wishes.find(([s]) => due[s] && now - due[s] > 1500 && now - (told[s] ?? -1e9) > 20000) || [];
  if (s) { saying = s; told[s] = now; until = now + 4000; }
  return now < until ? saying : '';
}
function guide(now) { // one short instruction at a time, big enough to read from across the room
  const t = (now - since) / 1000, left = n => max(1, Math.ceil(n - t)), fps = side.camera.now;
  dim = fps && fps < 21 ? dim + 1 : 0;
  write('note', speeds ? `camera ${fps.toFixed(0)} a second · tracking ${side.wait.toFixed(0)} ms · screen ${side.screen.now.toFixed(0)} a second${side.deep ? ' · room measured' : ''}` : now - edgeShown < 1800 ? EDGES[side.edge][0] : dim > 240 ? 'Your camera is slow. Turning on more lights usually fixes that.' : '');
  if (shot) { const s = (now - shot) / 1000; hint(s < 3 ? String(3 - Math.floor(s)) : ''); if (s > 3) { shot = 0; side.view.canvas.toBlob(p => { const a = document.createElement('a'); a.href = URL.createObjectURL(p); a.download = 'come-over.jpg'; a.click(); }, 'image/jpeg', .94); } return; }
  const alone = !side.place;
  if (stage === 'empty') { // the app learns your room while nobody is in it
    const gone = !side.found && t > (side.met ? 2.5 : 9); // you just pressed a button, so you are still somewhere near the laptop
    if (gone && side.still > 300 && !side.fromEmpty) side.startOver();
    if (gone && side.known > .97 && (side.still > 1300 || t > 14)) go('back');
    else hint(gone && side.still > 300 ? 'Hold on. Learning your room.' : t < 9 ? 'Step out of the picture.' : 'No way out? Press space.');
  } else if (stage === 'back') { if (!side.found) hint('Got it. Come back in.'); else go(alone ? 'ready' : 'call'); }
  else if (stage === 'ready') { if (!side.found) { since = now; hint('Step into the picture.'); } else if (t < 3) hint(`Recording you in ${left(3)}.`); else roll(); }
  else if (stage === 'tape') { hint(`Walk around. ${left(12)}`); if (t > 12) replay(); }
  else if (stage === 'together' && side.bumped > since) hint('The laptop moved. Press R to record again.');
  else if (stage === 'together') hint(t < 1.5 ? '' : t < 7 ? 'Now go stand next to yourself.' : t < 11 ? 'P takes a photo.' : t < 15 ? 'R records again.' : t < 19 ? 'H changes the edge.' : '');
  else if (stage === 'call' && side.bumped > since && !side.deep && now - side.bumped < 20000) hint('The laptop moved. Step out of the picture for a moment.');
  else if (stage === 'call' && !side.friend?.now) hint(t < 4 ? 'Good. Your friend can come in now.' : '');
  else if (stage === 'call') hint(remind(now, [['Step back. Your friend can’t see your head.', side.found && !side.body.face], ['Tilt your screen back to see their head.', side.tooHigh]]) || (t < 5 ? 'Walk around each other.' : ''));
}

async function roll() { // trying it alone: record yourself
  go('opening'); hint(''); side.friend?.stop(); side.friend = null; side.show = 0;
  side.tape = await new Tape(W, TALL).open(); go('tape');
}
async function replay() { // then let that recording step out of you, over and over
  const tape = side.endTape(); go('opening'); hint('');
  if (tape.notes.length < 60) return go('ready');
  await tape.done(); tape.play(performance.now() + 150); side.friend = tape; side.show = 0; chime(); go('together');
}

// PeerJS lets the two browsers find each other through its own server, 0.peerjs.com. The server here only tells a browser its own address. PeerJS would add two relay servers, but its makers switched those off in December 2023, and the start page promises that a call goes straight from one browser to the other.
const ROUTE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
async function online(id) { const { Peer } = await import('https://cdn.jsdelivr.net/npm/peerjs@1.5.4/+esm'), p = new Peer(id, { config: ROUTE }); await new Promise((ok, no) => { p.once('open', ok); p.once('error', no); }); p.on('error', e => side.friend?.met || say(`<p>${why(e)}</p>`)); peer = p; } // once you are connected, the meeting server no longer matters
function meet(data, call) { // measurements travel on one line, picture and voice on the other
  const friend = side.friend ||= new Line(), gone = () => { if (side.friend !== friend || friend.over) return; friend.over = true; if (!friend.met) return say(`<p>${BLOCKED}</p>`); hint('They left.'); go('over'); };
  if (data) {
    data.on('open', () => { side.sendNote = n => data.open && data.send(n); });
    data.on('data', n => { if (n?.cam && n.feet && n.light && n.points) friend.hear(n); });
    data.on('close', gone);
  }
  if (call) {
    call.on('stream', s => { const [track] = s.getVideoTracks(); if (!track || friend.voice) return; friend.watch(track); const v = friend.voice = new Audio(); v.srcObject = new MediaStream(s.getAudioTracks()); v.play().catch(() => {}); say(''); chime(); if (stage === 'call') go('call'); });
    call.on('close', gone);
    const line = call.peerConnection; line.addEventListener('connectionstatechange', () => { if (line.connectionState === 'connected') friend.met = true; if (line.connectionState === 'failed') gone(); }); // PeerJS waits for iceConnectionState to say so, and in Chrome that one never does
    setTimeout(() => call.peerConnection?.getSenders().filter(s => s.track?.kind === 'video').forEach(s => { const p = s.getParameters(); if (p.encodings?.[0]) { p.encodings[0].maxBitrate = 8e6; p.degradationPreference = 'maintain-resolution'; s.setParameters(p).catch(() => {}); } }), 1500);
  }
}
const sharp = { sdpTransform: sdp => { // H.264 first: laptops have a chip for it, so sending your picture costs almost nothing. And start sharp instead of warming up.
  const chip = [...sdp.matchAll(/a=rtpmap:(\d+) H264\/90000/g)].map(m => m[1]).filter(n => new RegExp(`a=fmtp:${n} .*packetization-mode=1`).test(sdp));
  return sdp.replace(/(m=video \d+ \S+) (.*)/, (_, head, list) => `${head} ${[...chip, ...list.split(' ').filter(n => !chip.includes(n))].join(' ')}`).replace(/a=fmtp:(\d+) (.*packetization-mode=1.*)/g, '$&;x-google-start-bitrate=4000;x-google-max-bitrate=8000').replace(/a=rtpmap:(\d+) VP8\/90000\r\n/g, '$&a=fmtp:$1 x-google-start-bitrate=3000;x-google-max-bitrate=6000\r\n');
} };
const outgoing = () => { const track = new MediaStreamTrackGenerator({ kind: 'video' }); side.out = track.writable.getWriter(); return new MediaStream([track, ...me.getAudioTracks()]); };
async function invite() {
  await begin(1, true);
  const code = newCode(), web = location.protocol.startsWith('http'); await online('come-over-' + code);
  say(web ? `<p>Send your friend this link. It works once.</p><p class="code link">${location.href.split('#')[0]}#${code}</p>` : `<p>Ask your friend to open this same page and type in this code. It works once.</p><p class="code">${code}</p>`);
  // One friend per link. A second visitor would see and hear you without showing up in your room, so only the first one is answered, and the link stops working once they are here.
  peer.once('connection', d => meet(d)); peer.once('call', c => { c.answer(outgoing(), sharp); meet(null, c); });
  const door = setInterval(() => { if (side.friend?.now) { clearInterval(door); peer.disconnect(); } }, 500);
}
async function join(code) {
  code = code.trim().toLowerCase().replace(/^(.{4})-?/, '$1-'); await begin(-1, true);
  await online(); const to = 'come-over-' + code; meet(peer.connect(to, { serialization: 'json' }), peer.call(to, outgoing(), sharp));
}

const NOBODY = 'The server that connects you two doesn’t answer. Check your internet, or try again later.';
const BLOCKED = 'The call can’t connect. Your network or your friend’s blocks it. Try another network, then start again with a new link.';
const why = e => ({ NotAllowedError: 'The camera is blocked. Allow it in the address bar, then reload the page.', NotFoundError: 'No camera found on this computer.', 'peer-unavailable': 'Nobody is waiting with that code. Check it, then reload the page.', network: 'The line dropped. Check your internet, then reload the page.', 'server-error': NOBODY, 'socket-error': NOBODY })[e.type || e.name] || 'It could not start: ' + e.message;
const press = (id, f) => { $(id).onclick = () => { const t = $('tall'); if (!t.value) { t.focus(); t.setCustomValidity('Pick your height first. It sets your real size.'); t.reportValidity(); return; } f().catch(e => say(`<p>${why(e)}</p>`)); }; };
if (!window.__test) {
  let last; try { last = localStorage.tall; } catch {}
  $('tall').innerHTML = '<option value="">Pick one</option>' + Array.from({ length: 31 }, (_, i) => { const n = 50 + i, m = (n * .0254).toFixed(3); return `<option value="${m}"${m === (+last || 0).toFixed(3) ? ' selected' : ''}>${n / 12 | 0}′${n % 12}″ (${round(n * 2.54)} cm)</option>`; }).join('');
  $('tall').onchange = () => $('tall').setCustomValidity('');
  press('invite', invite); press('solo', () => begin(0, false));
  press('join', async () => {
    $('ways').innerHTML = '<input id="code" aria-label="Code from your friend" placeholder="abcd-2345" autocomplete="off" spellcheck="false"><button id="in">Come in</button>'; $('code').focus();
    press('in', async () => { const c = $('code'); if (CODED.test(c.value.trim())) return join(c.value); c.setCustomValidity('A code looks like abcd-2345.'); c.reportValidity(); });
    $('code').oninput = () => $('code').setCustomValidity(''); $('code').onkeydown = e => { if (e.key === 'Enter') $('in').click(); };
  });
  const code = location.hash.slice(1); if (CODED.test(code)) { $('ways').innerHTML = '<button id="in">Come in</button>'; press('in', () => join(code)); }
  addEventListener('pagehide', () => peer?.destroy()); // closing the tab says goodbye
  addEventListener('keydown', e => {
    if (!side || e.metaKey || e.ctrlKey || e.target.matches?.('input, select')) return;
    const k = e.key.toLowerCase();
    if (k === 'p') shot = performance.now();
    if (k === 'r' && stage === 'together') go('ready');
    if (k === 'h') { side.edge = (side.edge + 1) % EDGES.length; side.fresh = true; edgeShown = performance.now(); }
    if (k === 'f') speeds = !speeds;
    if (k === ' ' && (stage === 'empty' || stage === 'back')) { e.preventDefault(); go(side.place ? 'call' : 'ready'); }
  });
}
window.comeOver = { Side, Tape, Body, LOOKS, get side() { return side; }, get stage() { return stage; } };
