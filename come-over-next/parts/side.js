// ---------- one side of the visit ----------
const PATIENCE = 120; // milliseconds a picture may wait for the tracker when the computer is busy
const EDGES = [['Edge: soft light', [0, 0, .5, 1]], ['Edge: halo', [.5, 0, 0, 1]], ['Edge: plain cut', [0, 0, 0, 0]]]; // how the visitor's outline is dressed: glow, border, light from your room, softness
class Rate { // how many times a second something happens
  constructor() { this.times = []; }
  tick(t) { this.times.push(t); while (t - this.times[0] > 2000) this.times.shift(); }
  get now() { const a = this.times; return a.length > 1 ? (a.length - 1) * 1000 / (a.at(-1) - a[0]) : 0; }
}
class Side {
  constructor(tall, place = 0) { // place: 0 when you try it alone, otherwise the side your friend stands on
    const paint = this.paint = new Painter(W, TALL), sheet = (...a) => paint.sheet(...a), flat = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
    Object.assign(this, {
      place, body: new Body(tall), cutter: new Scissors(paint), view: flat(W, H), out: null,
      film: sheet(4, 4), them: sheet(W, H), aura: [sheet(320, 180), sheet(320, 180)], shadow: sheet(320, 180), limbs: sheet(160, 90, 'RGBA16F'), nothing: sheet(4, 4), deep: null,
      live: sheet(W, H), reel: [], spare: [], owed: [], waits: [], marks: [], trail: new Trail(), light: [.5, .5, .5], found: false, clear: false, known: 0, still: 0, show: 0, gap: .85, near: 0, stretch: 0, lift: 0, edge: 0, sweep: 0, behind: true, friend: null, tape: null, sendNote: null, n: 0, drawn: 0, fresh: false,
      camera: new Rate(), screen: new Rate(), wait: 0, counted: 0, delay: 0, last: -1e9, missed: -1e9, answered: -1e9, drift: [0, 0],
    });
  }

  // --- finding you ---
  async open() {
    const eyes = this.eyes = thread(watcher);
    await new Promise((ok, no) => { eyes.onmessage = ({ data }) => data.ready ? ok() : no(new Error(data.error)); eyes.postMessage({ tools: TOOLS, model: MODEL, w: SW, h: SH }); });
    eyes.onmessage = ({ data }) => this.seen(data);
    for (const name in LOOKS) this.paint.look(name); // build every drawing program now, not in the middle of a picture
    const ruler = this.ruler = thread(surveyor); // the room model is big, so it loads while you get ready
    ruler.onmessage = ({ data }) => { if (data.ready) this.canMeasure = true; else if (data.deep) this.measured(data); else if (data.error) console.warn('room:', data.error); };
    ruler.postMessage(DEPTHS);
    return this;
  }
  look(pic, t) { // the camera has a new picture
    const w = pic.displayWidth, h = pic.displayHeight, k = min(w / W, h / H), cw = W * k / w, ch = H * k / h, crop = [(1 - cw) / 2, (1 - ch) / 2, cw, ch], sheet = this.spare.pop() || this.paint.sheet(4, 4);
    this.camera.tick(t);
    this.paint.load(sheet, pic); this.reel.push({ sheet, crop, t, came: performance.now() }); this.owed.push(this.reel.at(-1));
    this.next?.pic.close(); this.next = { t, pic, crop };
    this.ask(); this.develop(); this.fresh ||= !!this.tape;
  }
  ask() {
    if (this.busy || !this.next) return;
    this.busy = this.next; this.busy.sent = performance.now(); this.next = null;
    this.eyes.postMessage(this.busy, [this.busy.pic]);
  }
  seen(r) { // the tracker is done with a picture
    const { t, sent } = this.busy, { body, trail } = this, now = performance.now();
    this.busy = null; this.ask();
    this.wait = lerp(this.wait || 16, now - sent, .05);
    if (++this.counted === 90 && this.wait > 70) this.eyes.postMessage({ model: LIGHTER }); // a slower computer gets the smaller tracker
    if (r.error) { console.warn('tracker:', r.error); return; }
    if (r.flat) { body.see(r.flat, r.world, t); trail.add(r.mask, body.points, t, [body.x, body.z, ...body.feet.flat()]); this.last = t; } else this.missed = t;
    this.found = t - this.last < 250; this.met ||= this.found; // it blinks now and then
    this.answered = t; this.waits.push(now - this.owed[0].came); if (this.waits.length > 45) this.waits.shift(); // how long the oldest picture without an answer had to wait for it
    this.owed = this.owed.filter(p => p.t > t); this.delay = min(PATIENCE, [...this.waits].sort((a, b) => a - b)[this.waits.length * .9 | 0]);
    if (r.moved) this.moved(); else if (r.anew?.length) this.cutter.redo(r.anew);
    this.drift = r.drift; this.light = r.light || this.light; this.known = r.known; this.still = r.still;
    this.develop();
    if (this.canMeasure && this.clear && this.known > .97 && !this.measuring && !this.deep) this.measure();
  }

  // --- cutting you out ---
  // Every picture waits a moment, until the tracker has also seen what comes after it. Then its outline is known instead of guessed, even when the tracker cannot keep up with the camera. A recording waits as long as it takes, everything else at most PATIENCE.
  develop() {
    const now = performance.now(), { reel } = this, room = this.backlog < 3 || !!this.tape;
    while (reel.length) {
      const p = reel[0], ready = p.t <= (this.found ? this.last : this.answered), turn = this.tape ? ready || reel.length > 40 : ready && this.delay < 40 || now - p.came >= this.delay;
      if (!turn) return;
      reel.shift(); this.spare.push(p.sheet);
      if (room) this.cutOut(p);
    }
  }
  here(t) { // were you in the picture at that moment?
    const { a, b } = this.trail; if (!b) return false;
    return t > b.t ? t - b.t < 250 || t > this.answered && this.found : b.t - t < 125 || !!a && (t - a.t < 125 || b.t - a.t < 250 || this.missed < a.t);
  }
  cutOut({ sheet, crop, t }) {
    const here = this.here(t), { mask, points, ways, late, spot } = here ? this.trail.at(t) : {}, { gl } = this.paint;
    this.cutter.take(sheet, this.steady(crop)); this.cutter.cut(mask, points, ways, late);
    this.share(t, here, points || this.body.points, spot || [this.body.x, this.body.z, ...this.body.feet.flat()]); this.fresh = true;
    this.marks.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); gl.flush();
  }
  steady([x, y, w, h]) { return [x + this.drift[0] * w, y + this.drift[1] * h, w, h]; } // put back in place if the laptop wobbled
  get backlog() { // how many pictures the graphics chip still has to finish: when other programs keep it busy, a queue would only make you late
    const { gl } = this.paint, { marks } = this;
    while (marks[0] && gl.clientWaitSync(marks[0], 0, 0) !== gl.TIMEOUT_EXPIRED) gl.deleteSync(marks.shift());
    return marks.length;
  }
  endTape() { const { tape } = this; this.tape = null; this.spare.push(...this.reel.splice(0).map(p => p.sheet)); this.spare.splice(6).forEach(s => this.paint.drop(s)); return tape; }

  // --- knowing the room ---
  startOver() { this.fromEmpty = true; this.cutter.forget(); this.eyes.postMessage({ forget: true }); } // nobody is in the picture now, so learn the room from here on
  moved() { this.cutter.forget(); this.deep = null; this.measuring = false; this.bumped = performance.now(); } // somebody moved the laptop
  measure() { // the empty room goes to the ruler
    const { paint } = this;
    this.measuring = true;
    paint.to(null, [0, 0, W, H]); paint.draw('plain', { pic: this.cutter.plate[0] });
    createImageBitmap(paint.c, 0, 0, W, H).then(pic => this.ruler.postMessage({ pic, size: [518, 294], kx: W / F, ky: H / F }, [pic]));
  }
  measured(r) { // distances come back; their blurry borders are pulled onto the edges in the picture
    if (!this.measuring) return;
    const { paint } = this, n = r.w * r.h, a = new Float32Array(n * 4), rough = paint.sheet(r.w, r.h, 'NUMBERS');
    for (let i = 0; i < n; i++) { a[i * 4] = 1 / r.deep[i]; a[i * 4 + 1] = 1 / r.block[i]; a[i * 4 + 2] = r.ground[i]; }
    paint.load(rough, a);
    this.deep = paint.run('sharp', this.deepSheet ||= paint.sheet(W, H, 'RGBA16F'), { rough, plate: this.cutter.plate[0] }); paint.drop(rough);
    this.walls = r.wall; this.floor = r.floor; this.body.scanned(r); this.sweep = .001; this.measuring = false;
  }
  get scale() { return this.floor ? clamp(this.body.cam.h / this.floor.h, .7, 1.45) : 1; } // the ruler is often a tenth off; your height corrects it

  // --- passing it on ---
  share(t, on, points, [x, z, ...feet]) {
    const { paint, body: b, cutter } = this;
    if (this.tape) {
      const shadow = cutter.cast();
      paint.to(null); paint.draw('tape', { me: cutter.me[0], shadow, gain: cutter.gain[0] });
      this.tape.add(paint.c, t, { on, x, z, points });
    } else if (this.sendNote && this.out?.desiredSize > 0) { // the picture gets a number, so your friend can find the measurements that belong to it
      const n = this.n = (this.n + 1) % 4096; let ones = 0; for (let i = 0; i < 12; i++) ones += n >> i & 1;
      paint.to(null, [0, 0, OW, OUT]); paint.draw('send', { pic: cutter.me[0], number: n, check: ones & 7 }); const f = new VideoFrame(paint.c, { timestamp: round(t * 1000), visibleRect: { x: 0, y: 0, width: OW, height: OUT } }); this.out.write(f).catch(() => f.close());
      this.sendNote({ n, on, x, z, cut: b.cut, head: b.head, feet: [feet.slice(0, 2), feet.slice(2)], cam: { h: b.cam.h, a: b.cam.a }, light: this.light, points });
    }
  }

  // --- putting you together ---
  stand(note, dt) { // where your friend goes in your room
    const { body: b } = this, mine = b.cam, both = this.found && max(note.z, b.z), step = dt / 1000;
    this.near = clamp(this.near + (both && both < 1.2 ? step : both > 1.5 || !both ? -step : 0), 0, 2); this.tight = this.near >= 2 || (this.tight && this.near > 0);
    const want = this.tight ? .42 : .85; this.gap += clamp(want - this.gap, -.4 * step, .4 * step); // always the same step to the side, a smaller one when you both sit at your laptops
    let z = note.z, x = note.x + this.place * this.gap;
    if (this.walls) { const u = x / z * cos(mine.a) * F / W + .5, wall = this.walls[clamp(round(u * 64 - .5), 0, 63)] * this.scale - .2; if (z > wall && wall > .8) { x *= wall / z; z = wall; } } // nobody stands inside a wall
    // their picture ends somewhere, and in yours that edge can show: legs that stop in mid-air, or half a head
    const v = H / 2 / F, edge = (v, c, z) => c.h - z / ahead(v, c) * fall(v, c), end = edge(v, note.cam, note.z), seen = max(0, edge(v, mine, z)), px = F / z, k = min(1, step * 4);
    const short = note.cut ? max(0, end - seen) : 0, top = note.head ? 0 : edge(-v, note.cam, note.z) - edge(-v, mine, z); // how much is missing at the bottom and at the top, in metres
    this.stretch = lerp(this.stretch, min(short, .45), k); // up to 45 cm of leg can be stretched without anyone noticing
    this.lift = lerp(this.lift, (top < 0 ? -min(-top, max(0, seen - max(0, end))) : max(0, short - .45)) * px, k); // anything beyond that is pushed out of your picture, but never so far that somebody floats
    return { x, z, shift: x - note.x, mine: [mine.h, cos(mine.a), sin(mine.a)], theirs: [note.cam.h, cos(note.cam.a), sin(note.cam.a)], lift: this.lift, legs: [end, end - this.stretch, note.cut && seen === 0 ? 1 : 0] };
  }
  carry(points, note, s) { // your friend's joints, moved from their picture to yours
    return points.map(([x, y, z]) => {
      const u = (x - W / 2) / F, v = (y - H / 2) / F, d = note.z / ahead(v, note.cam), low = s.mine[0] - (note.cam.h - d * fall(v, note.cam)), far = s.z * s.mine[1] - low * s.mine[2];
      return [W / 2 + F * (u * d + s.shift) / far, H / 2 + F * (low * s.mine[1] + s.z * s.mine[2]) / far + s.lift, z];
    });
  }
  draw(t) {
    const { paint: p, cutter, body: b, friend } = this, { gl } = p, dt = min(100, t - this.drawn), alone = !this.place;
    this.develop(); if (friend?.at(t)) { p.load(this.film, friend.now.pic); this.fresh = true; }
    const note = friend?.now?.note, here = !!note?.on && (alone ? friend.now.left > .7 : t - friend.last < 2000), show = clamp(this.show + (here ? dt / 1100 : -dt / 500), 0, 1);
    if (!this.fresh && show === this.show && !this.sweep) return;
    this.drawn = t; this.fresh = false; this.show = show; this.screen.tick(t); gl.disable(gl.BLEND);
    if (this.sweep) this.sweep = this.sweep < 1 ? this.sweep + dt / 2200 : 0;
    const newest = this.tape && this.reel.at(-1); if (newest) p.run('fit', this.live, { pic: newest.sheet, crop: this.steady(newest.crop) }); // while you record yourself, you see yourself at once
    const set = { now: newest ? this.live : cutter.now[0], me: cutter.me[0], mine: cutter.bones, them: this.nothing, aura: this.nothing, shadow: this.nothing, theirs: this.nothing, deep: this.deep || this.nothing, sweep: this.sweep && smooth(this.sweep), edge: EDGES[this.edge][1], here: 0, push: 0, far: 0, scale: this.scale };
    if (note && show > 0) {
      let far = note.z, points = note.points;
      if (alone) { p.run('tapeMe', this.them, { pic: this.film, gain: cutter.gain[0], show }); p.run('tapeShade', this.shadow, { pic: this.film }); }
      else {
        const s = this.spot = this.stand(note, dt), w = note.z * .75, fz = s.z - note.z; far = s.z; points = this.carry(points, note, s);
        this.tooHigh = here && note.head && far > 1.4 && b.cam.a < .15 && points[0][1] < .15 * F / far; // their head is there, but your camera looks too low to show it
        p.wipe(this.them); p.to(this.them); p.draw('guest', { pic: this.film, mine: s.mine, theirs: s.theirs, box: [note.x - w, -.6, note.x + w, 3.2], at: [note.z, s.z, s.shift], light: this.light.map((c, i) => clamp((c / note.light[i]) ** .3, .8, 1.2)), show, lift: s.lift * 2 / H, legs: s.legs });
        p.wipe(this.shadow); p.to(this.shadow); p.draw('spots', { mine: s.mine, lift: s.lift * 2 / H, box: [s.x - .9, s.z - .8, s.x + .9, s.z + .8], feet: note.feet.flatMap(([x, z]) => [x + s.shift, z + fz]), mid: [s.x, s.z] });
      }
      const wide = clamp(5.5 / far, 1.1, 2.6); // the farther away, the finer the edge
      p.run('blur', this.aura[1], { pic: this.them, way: [1 / 320, 0], wide });  p.run('blur', this.aura[0], { pic: this.aura[1], way: [0, 1 / 180], wide }); p.run('bones', this.limbs, limbs(points));
      const d = far - b.z; if (abs(d) > .1) this.behind = d > 0; // two people this close keep the order they had
      Object.assign(set, { them: this.them, aura: this.aura[0], shadow: this.shadow, theirs: this.limbs, here: smooth(show * 1.5), push: this.found ? this.behind ? max(d, .12) : min(d, -.12) : -9, far: alone ? 0 : far });
    }
    p.to(null, [0, 0, W, H]); p.draw('all', set);
    this.view.setTransform(-1, 0, 0, 1, W, 0); this.view.drawImage(p.c, 0, 0, W, H, 0, 0, W, H); // like a mirror
  }
}
async function pictures(track, use) { // every picture of a camera or a call, even when the screen is too busy to show them all
  const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 5 }).readable.getReader();
  for (;;) { const { value, done } = await reader.read(); if (done) return; try { use(value); } catch (e) { value.close(); console.error(e); } }
}
class Line { // your friend's pictures and measurements arrive separately; the number on each picture brings them back together
  constructor() { this.notes = new Map(); this.last = -1e9; this.reader = thread(counter); this.reader.onmessage = ({ data }) => { this.reading = false; if (this.over || data.n < 0) data.pic.close(); else { this.got?.pic.close(); this.got = data; } this.read(); }; }
  watch(track) { pictures(track, pic => { this.next?.close(); this.next = pic; this.read(); }); }
  read() { // one picture at a time, and always the newest one
    const pic = this.next; if (this.reading || !pic) return;
    this.next = null; if (this.over) return pic.close();
    this.reading = true; this.reader.postMessage({ pic, part: CODE / OUT }, [pic]);
  }
  hear(note) { this.notes.set(note.n, note); if (this.notes.size > 400) this.notes.delete(this.notes.keys().next().value); }
  at(t) { const g = this.got, note = g && this.notes.get(g.n); if (!note) return false; this.now?.pic.close(); this.now = { ...g, note }; this.got = null; this.last = t; return true; }
  stop() { this.over = true; this.now?.pic.close(); this.got?.pic.close(); this.now = this.got = null; this.reader.terminate(); }
}
