// ---------- the tape ----------
async function warmUp(w, h) { // the video chip needs 2 or 3 seconds to get going, and the camera stands still meanwhile, so that happens while the page loads
  const bits = [], plan = { codec: 'avc1.640033', width: w, height: h, avc: { format: 'annexb' } }, c = new OffscreenCanvas(w, h), out = new VideoEncoder({ output: b => bits.push(b), error() {} }), back = new VideoDecoder({ output: f => f.close(), error() {} });
  try { c.getContext('2d').fillRect(0, 0, w, h); out.configure(plan); const f = new VideoFrame(c, { timestamp: 0 }); out.encode(f); f.close(); await out.flush(); back.configure({ codec: plan.codec, optimizeForLatency: true }); bits.forEach(b => back.decode(b)); await back.flush(); } catch {} // without the chip it still works, only slower
  for (const x of [out, back]) if (x.state !== 'closed') x.close();
}
// Trying it alone: your own cut-out is recorded as real video, so it plays back exactly as smoothly as it was filmed.
class Tape {
  constructor(w, h) { Object.assign(this, { w, h, bits: [], notes: [], start: null, ready: [], fed: 0, loops: 0, now: null, broke: null }); }
  async open() { // the first video format this computer can write
    for (const codec of ['avc1.640033', 'avc1.4d0033', 'vp09.00.51.08', 'vp8']) {
      const plan = { codec, width: this.w, height: this.h, bitrate: 24e6, framerate: 30, latencyMode: 'quality', ...(codec.startsWith('avc1') && { avc: { format: 'annexb' } }) };
      if (!(await VideoEncoder.isConfigSupported(plan).catch(() => null))?.supported) continue;
      this.codec = codec;
      this.writer = new VideoEncoder({ output: c => { const data = new Uint8Array(c.byteLength); c.copyTo(data); this.bits.push({ type: c.type, at: c.timestamp, data }); }, error: e => { this.broke = e; } });
      this.writer.configure(plan);
      return this;
    }
    throw new Error('this browser cannot record video');
  }
  add(canvas, t, note) { // one more picture, filmed at time t
    this.start ??= t;
    const at = round((t - this.start) * 1000), last = this.notes.at(-1);
    if (last && at <= last.at) return;
    const f = new VideoFrame(canvas, { timestamp: at });
    this.writer.encode(f, { keyFrame: !last }); f.close();
    this.notes.push({ at, note });
  }
  async done() { await this.writer.flush(); this.writer.close(); this.end = this.notes.at(-1).at + 33333; this.byTime = new Map(this.notes.map(n => [n.at, n.note])); }
  play(t) {
    this.from = t;
    this.reader = new VideoDecoder({ output: f => this.ready.push(f), error: e => { this.broke = e; } });
    this.reader.configure({ codec: this.codec, codedWidth: this.w, codedHeight: this.h, optimizeForLatency: true });
  }
  at(t) { // the picture that belongs to time t; the tape starts over when it ends
    const due = (t - this.from) * 1000;
    while (this.reader.state === 'configured' && this.ready.length + this.reader.decodeQueueSize < 8) {
      const b = this.bits[this.fed];
      this.reader.decode(new EncodedVideoChunk({ type: b.type, timestamp: b.at + this.loops * this.end, data: b.data }));
      if (++this.fed === this.bits.length) { this.fed = 0; this.loops++; }
    }
    let fresh = false;
    while (this.ready.length && this.ready[0].timestamp <= due) { this.now?.pic.close(); const pic = this.ready.shift(), at = pic.timestamp % this.end; this.now = { pic, note: this.byTime.get(at), left: (this.end - at) / 1000, since: at / 1000 }; fresh = true; }
    return fresh;
  }
  stop() { this.now?.pic.close(); this.now = null; this.ready.splice(0).forEach(f => f.close()); if (this.reader?.state === 'configured') this.reader.close(); }
}
