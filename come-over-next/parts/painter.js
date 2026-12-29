class Painter {
  constructor(w, h) {
    const c = this.c = document.createElement('canvas');
    c.width = w; c.height = h;
    const gl = this.gl = c.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('this browser is missing WebGL 2');
    this.looks = {};
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  look(name) { // drawing programs are built the first time they are needed
    if (this.looks[name]) return this.looks[name];
    const { gl } = this, p = gl.createProgram(), [v, f] = Array.isArray(LOOKS[name]) ? LOOKS[name] : [WHOLE, LOOKS[name]];
    for (const [type, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, HEAD + px + 'in vec2 uv; out vec4 o;\n' + f]]) {
      const h = gl.createShader(type);
      gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(h));
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
    return this.looks[name] = { p, at: {} };
  }
  sheet(w, h, kind = 'RGBA8') { // a picture that lives on the graphics chip
    const { gl } = this, t = gl.createTexture(), [format, type] = { RGBA8: [gl.RGBA, gl.UNSIGNED_BYTE], R8: [gl.RED, gl.UNSIGNED_BYTE], RGBA16F: [gl.RGBA, gl.HALF_FLOAT], NUMBERS: [gl.RGBA, gl.FLOAT] }[kind], inside = kind === 'NUMBERS' ? gl.RGBA16F : gl[kind];
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, null);
    for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, f, w, h, kind, format, type };
  }
  load(s, pic) { // a picture or a list of numbers goes in
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, s.t);
    if (ArrayBuffer.isView(pic)) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.w, s.h, s.format, s.type, pic);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pic);
  }
  to(s, box) { // where the next drawing goes: a sheet, or a part of the canvas counted from its top left
    const { gl } = this, [x, y, w, h] = box || [0, 0, s?.w ?? this.c.width, s?.h ?? this.c.height];
    gl.bindFramebuffer(gl.FRAMEBUFFER, s?.f || null);
    gl.viewport(x, s ? y : this.c.height - y - h, w, h);
    this.flip = s ? -1 : 1;
  }
  draw(name, set = {}) {
    const { gl } = this, look = this.look(name);
    let unit = 0;
    gl.useProgram(look.p);
    for (const [k, v] of Object.entries({ flip: this.flip, ...set })) {
      const at = look.at[k] === undefined ? look.at[k] = gl.getUniformLocation(look.p, k) : look.at[k];
      if (at === null) continue;
      if (v?.t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(at, unit++); }
      else if (v instanceof Float32Array) gl[v.size === 4 ? 'uniform4fv' : 'uniform3fv'](at, v);
      else if (Array.isArray(v)) gl[`uniform${v.length}fv`](at, v);
      else gl.uniform1f(at, v);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  wipe(s) { const { gl } = this; this.to(s); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  drop(s) { this.gl.deleteTexture(s.t); this.gl.deleteFramebuffer(s.f); }
  run(name, s, set) { this.to(s); this.draw(name, set); return s; }
}

function limbs(points) { // thick lines along the arms, legs, body and head, in picture pixels
  const seg = new Float32Array(64), fat = new Float32Array(48); seg.size = 4;
  if (!points) return { seg, fat };
  const at = i => { const [x, y, z] = points[POINTS.indexOf(i)]; return [x, y, z / 100]; }, mid = (a, b, t = .5) => a.map((v, k) => lerp(v, b[k], t));
  const S = [at(11), at(12)], P = [at(23), at(24)], neck = mid(...S), hips = mid(...P), ears = mid(at(7), at(8)), size = max(hypot(neck[0] - hips[0], neck[1] - hips[1]), 1.1 * hypot(S[0][0] - S[1][0], S[0][1] - S[1][1]), 20);
  let n = 0; const line = (a, b, r) => { seg.set([a[0], a[1], b[0], b[1]], n * 4); fat.set([r * size, a[2], b[2]], n * 3); n++; };
  line(ears, mid(ears, at(0)), .2); line(neck, mid(neck, ears, .6), .12); line(mid(neck, hips, .12), hips, .26); line(...S, .1); line(...P, .16);
  for (const k of [0, 1]) {
    line(mid(S[k], neck, .3), mid(P[k], hips, .2), .17);
    line(at(11 + k), at(13 + k), .11); line(at(13 + k), at(15 + k), .085); // arms
    line(P[k], at(25 + k), .16); line(at(25 + k), at(27 + k), .1); // legs
  }
  return { seg, fat }; // hands and feet are left to the other two opinions
}

// Cuts one person out of their room.
class Scissors {
  constructor(p) {
    this.p = p;
    const s = (w, h, k) => p.sheet(w, h, k), two = (w, h, k) => [s(w, h, k), s(w, h, k)];
    Object.assign(this, {
      raw: s(W, H), now: two(W, H), plate: two(W, H, 'RGBA16F'), me: two(W, H), mask: s(SW, SH, 'R8'), late: s(SW, SH, 'R8'), wide: two(160, 90), bones: s(160, 90, 'RGBA16F'),
      haze: two(80, 45, 'RGBA16F'), gain: two(1, 1, 'RGBA16F'), even: s(80, 45, 'RGBA16F'), tint: two(80, 45, 'RGBA16F'), guess: two(SW, SH), dark: two(320, 180), soft: two(320, 180), learned: 0, how: [.055, .035], spread: .05, loose: .04, swing: 1, steady: .55,
    });
    for (const g of this.gain) { p.to(g); p.gl.clearColor(1, 1, 1, 1); p.gl.clear(p.gl.COLOR_BUFFER_BIT); }
  }
  take(pic, crop) { // the newest camera picture
    if (!pic.f) { this.p.load(this.raw, pic); pic = this.raw; }
    this.now.reverse(); this.p.run('fit', this.now[0], { pic, crop });
  }
  forget() { for (const s of this.plate) this.p.wipe(s); this.learned = 0; }
  redo(cells) { // these parts of the room have changed for good
    const { p, plate } = this, { gl } = p, s = W / 32; gl.enable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0);
    for (const pic of plate) { p.to(pic); for (const c of cells) { gl.scissor(c % 32 * s, (c / 32 | 0) * s, s, s); gl.clear(gl.COLOR_BUFFER_BIT); } }
    gl.disable(gl.SCISSOR_TEST);
  }
  cast() { // the shadow you throw into the room
    const { p, dark, soft } = this; dark.reverse();
    p.run('shade', dark[0], { now: this.now[0], plate: this.plate[0], haze: this.even, guess: this.guess[0], old: dark[1] });
    p.run('blur', soft[0], { pic: dark[0], way: [1 / 320, 0], wide: 1.2 }); p.run('blur', soft[1], { pic: soft[0], way: [0, 1 / 180], wide: 1.2 });
    return p.run('shadeOut', soft[0], { pic: soft[1] });
  }
  cut(mask, points, ways, late = 0) { // the person of the newest picture, on their own; ways: how far each joint has moved since that outline was made, late: how many milliseconds ago that was
    const { p } = this, now = this.now[0], fresh = this.learned === 0 ? 1 : 0;
    p.gl.disable(p.gl.BLEND);
    const joint = new Float32Array(ways ? points.flatMap(([x, y], i) => [x, y, ...ways[i]]) : 60); joint.size = 4;
    if (mask && ways) { p.load(this.late, mask); p.run('bring', this.mask, { pic: this.late, joint }); }
    else if (mask) p.load(this.mask, mask); else p.wipe(this.mask);
    const grow = 8 + min(late, 150) * this.spread; p.run('wide1', this.wide[1], { mask: this.mask, grow }); p.run('wide2', this.wide[0], { mask: this.wide[1], grow });
    const wide = this.wide[0];
    p.run('bones', this.bones, limbs(mask && points));
    p.run('haze', this.haze[0], { now, plate: this.plate[0], wide, gain: this.gain[0] });
    const { gl } = p; gl.bindTexture(gl.TEXTURE_2D, this.haze[0].t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    p.run('gain', this.gain[1], { all: this.haze[0], old: this.gain[0] }); this.gain.reverse();
    p.run('smear', this.haze[1], { pic: this.haze[0], way: [1 / 80, 0], wide: 6 }); p.run('smear', this.tint[1], { pic: this.haze[1], way: [0, 1 / 45], wide: 6 }); p.run('even', this.even, { pic: this.tint[1], gain: this.gain[0] });
    p.run('tint', this.tint[0], { now, mask: this.mask }); p.run('smear', this.tint[1], { pic: this.tint[0], way: [1 / 80, 0], wide: 2.2 }); p.run('smear', this.tint[0], { pic: this.tint[1], way: [0, 1 / 45], wide: 2.2 });
    p.run('guess', this.guess[1], { now, plate: this.plate[0], haze: this.even, gain: this.gain[0], mask: this.mask, wide, bones: this.bones, tint: this.tint[0], joint, how: [...this.how, ways ? 2 + min(late, 150) * this.loose : 0, this.swing] }); p.run('calm', this.guess[0], { pic: this.guess[1] });
    this.me.reverse(); p.run('cut', this.me[0], { now, plate: this.plate[0], haze: this.even, gain: this.gain[0], guess: this.guess[0], bones: this.bones, old: this.me[1], was: this.now[1], steady: this.learned ? this.steady : 0 });
    p.run('learn', this.plate[1], { now, plate: this.plate[0], haze: this.even, gain: this.gain[0], wide, fresh, busy: mask ? ways ? 2 : 1 : 0 }); this.plate.reverse(); this.learned++;
  }
}
