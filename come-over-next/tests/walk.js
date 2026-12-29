// Moves the 3D person: feet are placed step by step, and the legs, back and arms follow.
import { THREE } from '/rig.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), sm = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class Walker {
  constructor(P, tall, scene, hall) {
    const box = new THREE.Box3().setFromObject(P.root), k = tall / (box.max.y - box.min.y); P.root.scale.multiplyScalar(k); P.root.position.set(0, -box.min.y * k, 0); this.g = new THREE.Group(); this.g.add(P.root); scene.add(this.g); this.g.updateMatrixWorld(true);
    Object.assign(this, { B: P.bones, P, tall, hall }); this.bind = Object.values(P.bones).map(b => [b, b.quaternion.clone(), b.position.clone()]); const at = n => P.bones[n].getWorldPosition(V()); this.ankle = at('L_Foot').y; this.hip = at('L_Thigh').y; this.leg = at('L_Thigh').distanceTo(at('L_Calf')) + at('L_Calf').distanceTo(at('L_Foot')); this.shoulder = at('L_UpperArm').y; this.footQ = ['L_Foot', 'R_Foot'].map(n => P.bones[n].getWorldQuaternion(Q()));
    this.s = { feet: [{ x: .1, z: 0, yaw: 0 }, { x: -.1, z: 0, yaw: 0 }], x: 0, drop: 0, lean: 0, yaw: 0, roll: 0, wall: 0, tuck: 0 }; this.steps = [];
  }
  world(b, w) { b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(w)); b.updateMatrixWorld(true); }
  spin(b, q) { this.world(b, b.getWorldQuaternion(Q()).premultiply(q)); }
  aim(b, c, to) { const p = b.getWorldPosition(V()); this.spin(b, Q().setFromUnitVectors(c.getWorldPosition(V()).sub(p).normalize(), to.clone().sub(p).normalize())); }
  reach(a, b, c, target, pole) { const A = a.getWorldPosition(V()), E = b.getWorldPosition(V()), l1 = A.distanceTo(E), l2 = E.distanceTo(c.getWorldPosition(V())), to = target.clone().sub(A), d = Math.min(to.length(), (l1 + l2) * .9995); to.normalize(); const p = pole.clone().addScaledVector(to, -pole.dot(to)).normalize(), cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1); this.aim(a, b, A.clone().addScaledVector(to, l1 * cos).addScaledVector(p, l1 * Math.sqrt(1 - cos * cos))); this.aim(b, c, A.clone().addScaledVector(to, d)); }
  pose(s) {
    const { B } = this; for (const [b, q, p] of this.bind) { b.quaternion.copy(q); b.position.copy(p); }
    const side = V(Math.cos(s.yaw), 0, -Math.sin(s.yaw)), fwd = V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), up = V(0, 1, 0), turn = (n, ax, a) => this.spin(B[n], Q().setFromAxisAngle(ax, a)), back = -.16 * s.lean;
    // never let the hips sit higher than the legs can reach
    let low = 0; for (const f of s.feet) { const flat = Math.hypot(f.x - s.x - side.x * (f === s.feet[0] ? .09 : -.09), f.z - s.z - fwd.z * back), h = Math.sqrt(Math.max(.01, (this.leg * .992) ** 2 - flat * flat)); low = Math.max(low, this.hip - (h + this.ankle + (f.y || 0) * .9)); }
    this.g.position.set(s.x + fwd.x * back, -Math.max(s.drop, low), s.z + fwd.z * back); this.g.rotation.y = s.yaw; this.g.updateMatrixWorld(true);
    turn('Pelvis', side, s.lean * .42); turn('Spine', side, s.lean * .2); turn('Spine1', side, s.lean * .2); turn('Spine2', side, s.lean * .18); turn('Neck', side, -s.lean * .3); turn('Head', side, -s.lean * .4); if (s.roll) { turn('Spine', fwd, -s.roll * .5); turn('Spine2', fwd, -s.roll * .5); }
    ['L', 'R'].forEach((n, i) => {
      const f = s.feet[i], o = i ? -1 : 1, fy = f.yaw, pole = V(Math.sin(fy), .1, Math.cos(fy)).addScaledVector(side, o * .18); this.reach(B[n + '_Thigh'], B[n + '_Calf'], B[n + '_Foot'], V(f.x, this.ankle + (f.y || 0), f.z), pole);
      this.world(B[n + '_Foot'], Q().setFromAxisAngle(V(Math.cos(fy), 0, -Math.sin(fy)), f.pitch || 0).multiply(Q().setFromAxisAngle(up, fy)).multiply(this.footQ[i]));
      const S = B[n + '_UpperArm'].getWorldPosition(V()), other = s.feet[1 - i], ahead = ((other.x - f.x) * fwd.x + (other.z - f.z) * fwd.z) * .42, hang = S.clone().addScaledVector(side, o * .1).addScaledVector(up, -.5 * this.tall / 1.76).addScaledVector(fwd, .06 + ahead), tuck = S.clone().addScaledVector(side, -o * .06).addScaledVector(up, -.3).addScaledVector(fwd, .2), wall = V(Math.sign(side.x * o) * (this.hall.width / 2 - .09), S.y - .04, S.z + fwd.z * .06);
      const hi = s.hand && s.hand[0] === i ? s.hi || 0 : 0, to = hang.lerp(tuck, s.tuck).lerp(wall, s.wall); if (hi) { const t = V(...s.hand.slice(1)), a = to.clone().lerp(t, hi); a.addScaledVector(fwd, .16 * Math.sin(Math.PI * hi)); to.copy(a); } this.reach(B[n + '_UpperArm'], B[n + '_Forearm'], B[n + '_Hand'], to, fwd.clone().multiplyScalar(-1 + hi).addScaledVector(up, -.35 - s.wall * 1.5 - hi).addScaledVector(side, o * (.25 + hi * .5)));
    });
    this.g.updateMatrixWorld(true);
  }
  // step: which foot moves (0 left, 1 right, none if missing), where to, and the stance to end in
  add(st) { this.steps.push(st); return this; }
  at(dt) { // moves on by dt seconds; true while there is something left to do
    const s = this.s; let st = this.steps[0]; if (!st) { this.pose({ ...s, z: (s.feet[0].z + s.feet[1].z) / 2 }); return false; }
    if (!st.from) { st.from = JSON.parse(JSON.stringify(s)); st.t = this.carry || 0; this.carry = 0; } st.t += dt; const u = Math.min(1, st.t / st.dur), e = st.walk ? u : sm(u), n = JSON.parse(JSON.stringify(st.from)); for (const k of ['x', 'drop', 'lean', 'yaw', 'roll', 'wall', 'tuck', 'hi']) if (st[k] !== undefined) n[k] = mix(st.from[k] || 0, st[k], e); if (st.hand) n.hand = st.from.hand && st.from.hi > .5 ? st.hand.map((v, i) => i ? mix(st.from.hand[i], v, e) : v) : st.hand;
    const z0 = (st.from.feet[0].z + st.from.feet[1].z) / 2; let z1 = z0;
    if (st.foot !== undefined) { const f = n.feet[st.foot], a = st.from.feet[st.foot], w = sm(clamp((u - .06) / .88, 0, 1)), arc = Math.sin(Math.PI * clamp((u - .06) / .88, 0, 1)); f.x = mix(a.x, st.fx ?? a.x, w); f.z = mix(a.z, st.fz ?? a.z, w); f.yaw = mix(a.yaw, st.fyaw ?? a.yaw, w); f.y = (st.lift ?? .07) * Math.pow(Math.max(0, arc), (st.lift ?? 0) > .2 ? .45 : 1); f.pitch = (st.lift ?? 0) > .2 ? .25 * arc : .55 * arc * (1 - u); z1 = (n.feet[0].z + n.feet[1].z) / 2; z1 = (st.from.feet[1 - st.foot].z + (st.fz ?? a.z)) / 2; }
    n.z = mix(z0, z1, e); this.pose(n); if (u >= 1) { this.carry = st.t - st.dur; for (const f of n.feet) { f.y = 0; f.pitch = 0; } this.s = n; this.steps.shift(); } return true;
  }
  top() { let m = -9; const v = V(); for (const h of this.P.meshes) for (let i = 0; i < h.geometry.attributes.position.count; i += 7) m = Math.max(m, h.localToWorld(h.getVertexPosition(i, v)).y); return m; }
}
