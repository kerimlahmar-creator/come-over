// Keeps the graphics chip busy like a game would, for SECS seconds, so the page can be tested next to one.
import { drive } from './drive.mjs';
const SECS = +process.env.SECS || 40, HEAVY = +process.env.HEAVY || 60;
await drive({ slot: 3, page: '/blank', limit: (SECS + 15) * 1000, args: [], run: async p => {
  await p.eval(`(() => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; document.body.append(c); const g = c.getContext('webgl2'), s = (t, x) => { const o = g.createShader(t); g.shaderSource(o, x); g.compileShader(o); return o; }, q = g.createProgram();
    g.attachShader(q, s(g.VERTEX_SHADER, '#version 300 es\\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0, 1); }')); g.attachShader(q, s(g.FRAGMENT_SHADER, '#version 300 es\\nprecision highp float; uniform float t; out vec4 o; void main() { vec3 v = vec3(gl_FragCoord.xy / 700., t); for (int i = 0; i < ${HEAVY}; i++) v = abs(v) / dot(v, v) - vec3(.8, .7, .6 + .01 * sin(t)); o = vec4(v, 1); }')); g.linkProgram(q); g.useProgram(q);
    window.n = 0; const at = g.getUniformLocation(q, 't'); (function f(t) { g.uniform1f(at, t / 1000); g.drawArrays(g.TRIANGLES, 0, 3); n++; requestAnimationFrame(f); })(0); })()`);
  await new Promise(k => setTimeout(k, SECS * 1000)); console.log('load drew', (await p.eval('n') / SECS).toFixed(1), 'pictures a second');
} }); process.exit(0);
