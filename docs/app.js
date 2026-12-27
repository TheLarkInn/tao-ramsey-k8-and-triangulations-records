/*
 * Figures for the paper on constants [89e] and [111a].
 * Data tables are copied from the released certificates; everything else is computed in the page.
 * Proof-relevant arithmetic uses BigInt only. Floating point is used for drawing.
 */
(() => {
'use strict';

/* ---------- palette, helpers ---------- */

const C = {
  slate: '#0E131B', board: '#151C28', ivory: '#F3EFE6', prose: '#A4B0C2',
  crimson: '#EE5D5D', cerulean: '#4EA8DE', gold: '#E6B84C', viridian: '#34D399',
};
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const RED = rgb(C.crimson), BLUE = rgb(C.cerulean);
const TAU = Math.PI * 2;
const MONO = '"JetBrains Mono", Consolas, monospace';
const SERIF = '"Source Serif 4", Georgia, serif';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
const blend = w => `rgb(${RED.map((r, i) => Math.round(lerp(BLUE[i], r, w))).join(',')})`;
const group = n => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 1081px)');

/* Move a value toward its target; jumps when motion is reduced. */
const approach = (cur, target, dt, rate = 9) => {
  if (still.matches) return target;
  const next = target + (cur - target) * Math.exp(-rate * dt);
  return Math.abs(next - target) < 1e-3 ? target : next;
};

/* Update a live region only when its words change. */
const say = (el, html) => { if (el.dataset.said !== html) { el.dataset.said = html; el.innerHTML = html; } };

/* ---------- chalk ---------- */

const grain = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 192;
  const g = c.getContext('2d'), im = g.createImageData(192, 192);
  let seed = 89111;
  for (let i = 3; i < im.data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const r = seed / 2147483648;
    im.data[i] = r < .07 ? 150 : 208 + r * 47;
  }
  g.putImageData(im, 0, 0);
  return c;
})();
const chalkCache = new Map();
/* A grainy fill in the given color, usable as strokeStyle or fillStyle. */
function chalk(color) {
  if (!chalkCache.has(color)) {
    const c = document.createElement('canvas'); c.width = c.height = 192;
    const g = c.getContext('2d');
    g.drawImage(grain, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color; g.fillRect(0, 0, 192, 192);
    chalkCache.set(color, g.createPattern(c, 'repeat'));
  }
  return chalkCache.get(color);
}
function line(g, x1, y1, x2, y2, color, width = 2, alpha = 1) {
  g.globalAlpha = alpha; g.strokeStyle = chalk(color); g.lineWidth = width; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  g.globalAlpha = 1;
}
function text(g, str, x, y, { size = 14, color = C.prose, face = SERIF, align = 'left', base = 'alphabetic', weight = 400, italic = false } = {}) {
  g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${face}`;
  g.fillStyle = color; g.textAlign = align; g.textBaseline = base;
  g.fillText(str, x, y);
}
function disc(g, x, y, r, color, alpha = 1) {
  g.globalAlpha = alpha; g.fillStyle = color;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalAlpha = 1;
}

/* Faint eraser smears for the boards. */
(() => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 420;
  const g = c.getContext('2d');
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const x = r() * 640, y = r() * 420, w = 120 + r() * 220, h = 14 + r() * 26;
    const spin = -.32 + r() * .22, tone = .006 + r() * .012;
    const f = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    f.addColorStop(0, 'rgba(243,239,230,0)'); f.addColorStop(.5, `rgba(243,239,230,${tone})`); f.addColorStop(1, 'rgba(243,239,230,0)');
    g.fillStyle = f;
    for (const dx of [-640, 0, 640]) for (const dy of [-420, 0, 420]) { g.save(); g.translate(x + dx, y + dy); g.rotate(spin); g.fillRect(-w / 2, -h / 2, w, h); g.restore(); }
  }
  document.documentElement.style.setProperty('--dust', `url(${c.toDataURL()})`);
})();

/* ---------- drawing surfaces ---------- */

const surfaces = [];
let frame = 0, last = 0;
const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
function tick(now) {
  frame = 0;
  const dt = clamp((now - last) / 1000, .001, .05); last = now;
  let again = false;
  for (const s of surfaces) {
    if (!s.visible || !s.dirty || !s.w) continue;
    s.dirty = false;
    if (s.paint(now / 1000, dt)) { s.dirty = true; again = true; }
  }
  if (again) wake();
}

/* A DPR-aware canvas that only paints while on screen. draw() returns true to keep animating. */
class Surface {
  constructor(id, draw, { cap = 2, gl = false } = {}) {
    this.cv = $(id); this.draw = draw; this.cap = cap; this.w = 0;
    this.visible = false; this.dirty = true;
    if (!gl) this.g = this.cv.getContext('2d');
    new ResizeObserver(() => this.fit()).observe(this.cv);
    new IntersectionObserver(es => {
      this.visible = es[es.length - 1].isIntersecting;
      if (this.visible) { this.onshow?.(); wake(); }
    }, { rootMargin: '60px' }).observe(this.cv);
    surfaces.push(this);
  }
  fit() {
    const r = this.cv.getBoundingClientRect();
    if (!r.width) return;
    this.dpr = Math.min(devicePixelRatio || 1, this.cap);
    this.w = r.width; this.h = r.height;
    this.cv.width = Math.round(r.width * this.dpr); this.cv.height = Math.round(r.height * this.dpr);
    this.onfit?.(); this.touch();
  }
  touch() { this.dirty = true; wake(); }
  paint(t, dt) {
    if (!this.g) return this.draw(t, dt);
    this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.g.clearRect(0, 0, this.w, this.h);
    return this.draw(this.g, this.w, this.h, t, dt);
  }
  at(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
}
still.addEventListener('change', () => surfaces.forEach(s => s.touch()));
document.fonts?.ready.then(() => surfaces.forEach(s => s.touch()));

/* ---------- mathematics in the prose ---------- */

/* Each .tex element carries readable HTML; KaTeX replaces it only if the CDN delivered. */
if (window.renderMathInElement) {
  for (const el of document.querySelectorAll('.tex')) {
    const before = el.innerHTML, big = 'display' in el.dataset;
    el.textContent = big ? `\\[${el.dataset.tex}\\]` : `\\(${el.dataset.tex}\\)`;
    try {
      renderMathInElement(el, {
        delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }],
        throwOnError: true, errorCallback() { throw new Error('tex'); },
      });
    } catch { el.innerHTML = before; }
  }
}

/* ---------- the graphon ---------- */

/* Offsets 0..8191 of F_2^13, two per character, each an index into LEVELS.
   LEVELS holds the weight (over 1000) for extra bit 0 and extra bit 1. */
const LEVELS = [[0, 0], [1000, 1000], [469, 469], [920, 920], [127, 127], [548, 548], [1000, 474], [1000, 886]];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const WEAVE = 'JJJJJJJJIIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBISSSSbbbbIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJAAAABBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJAAAABBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBbbbbSSSSBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJAAAABBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBbbbbSSSSBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBbbbbSSSSBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBI________IIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIAAAAJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJAAAABBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBbbbbSSSSBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBbbbbSSSSBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBI________IIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIAAAAJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBbbbbSSSSBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBI________IIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIAAAAJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIB________IIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIAAAAJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBJJJJJJJJIIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBISSSSbbbbIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBx222JJJJIIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIkkkkJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJAAAABBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJAAAABBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJkkkkBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJAAAABBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJkkkkBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJkkkkBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBI________IIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIAAAAJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJAAAABBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJkkkkBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBIAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJkkkkBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBI________IIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIAAAAJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBAAAAAAAABBBBBBBBJAJAJAJABIBIBIBIJJAAJJAABBIIBBIIJAAJJAAJBIIBBIIBJJJJkkkkBBBBIIIIJAJAAJAJBIBIIBIBJJAAAAJJBBIIIIBBJAAJAJJABIIBIBBI________IIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIAAAAJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIB________IIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIAAAAJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIBttttJJJJIIIIIIIIAJAJAJAJIBIBIBIBAAJJAAJJIIBBIIBBAJJAAJJAIBBIIBBIkkkkJJJJIIIIBBBBAJAJJAJAIBIBBIBIAAJJJJAAIIBBBBIIAJJAJAAJIBBIBIIB';
const weight = new Uint16Array(16384);
for (let i = 0; i < 4096; i++) {
  const v = ALPHABET.indexOf(WEAVE[i]);
  [v & 7, v >> 3].forEach((c, k) => { weight[2 * i + k] = LEVELS[c][0]; weight[8192 + 2 * i + k] = LEVELS[c][1]; });
}
const TABLE_SHA = '95134901b34a9d645653cf5a16bf8180750c6466004d729db9e43046b38adc22';

async function sha256(str) {
  if (!window.crypto?.subtle) return null;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

$('hash-go').addEventListener('click', async () => {
  const out = $('hash-out');
  const file = `8 1000 14 ${Array(14).fill(2).join(' ')}\n${weight.join(' ')}\n`;
  const got = await sha256(file);
  if (!got) { out.textContent = 'This browser only hashes on secure (https) pages.'; return; }
  const ok = got === TABLE_SHA;
  out.className = ok ? 'is-good' : 'is-bad';
  out.textContent = `${group(file.length)} bytes, SHA-256 ${got}. ${ok ? 'Equal to the certificate.' : 'Not equal to the certificate.'}`;
});

/* ---------- the woven field ---------- */

/* Three listings of the vertices. Entry k is the bit of the label flipped by bit k of the row or column. */
const LISTINGS = [
  [13, 12, 11, 10, 9, 8, 7, 6, 5, 4],
  [13, 12, 0, 8, 9, 10, 4, 5, 1, 2],
  [13, 8, 9, 10, 0, 1, 12, 4, 11, 2],
];
const labelOf = (i, listing) => { let v = 0; for (let k = 0; k < 10; k++) if (i >> k & 1) v ^= 1 << listing[k]; return v; };

const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes, uOrigin; uniform float uDpr, uCell, uBreath, uFront, uGain;
uniform vec4 uClear, uBox, uCalm, uRing; uniform vec2 uHover;
uniform int uA[10]; uniform int uB[10];
uniform highp sampler2D uW;
out vec4 color;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
int label(int i, int m[10]){ int v = 0; for (int k = 0; k < 10; k++) if (((i >> k) & 1) == 1) v ^= m[k]; return v; }
float look(int x){ return texelFetch(uW, ivec2(x & 127, x >> 7), 0).r; }
float w(int x){ float a = look(x), m = .5 * (a + look(x ^ 8192)); return m + (a - m) * uBreath; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 q = (px - uOrigin) / uCell; vec2 cell = floor(q);
  int i = (int(cell.x) + 512) & 1023, j = (int(cell.y) + 512) & 1023;
  float d = distance(px, uOrigin);
  float turned = step(d + hash(cell) * 160., uFront);
  float a = w(label(i, uA) ^ label(j, uA)), b = w(label(i, uB) ^ label(j, uB));
  float W = mix(a, b, turned);
  vec3 blue = vec3(.306, .659, .871), red = vec3(.933, .365, .365), slate = vec3(.055, .075, .106);
  float edge = abs(d + 80. - uFront);
  float I = uGain;
  if (uClear.z > 0.) {
    float ring = smoothstep(.99, 1.13, distance(px, uClear.xy) / uClear.z);
    vec2 e = abs(px - uBox.xy) / uBox.zw; e *= e;
    I *= mix(uClear.w, 1., min(ring, smoothstep(1., 1.14, sqrt(sqrt(dot(e, e))))));
  }
  I *= mix(.16, 1., max(smoothstep(uCalm.x, uCalm.y, px.x), smoothstep(uCalm.z, uCalm.w, px.y)));
  I *= 1. + 1.1 * exp(-edge * edge / 3600.);
  vec3 ink = mix(blue, red, W);
  if (uRing.z >= 0.) {
    float r = distance(px, uRing.xy), s = r - uRing.z * 720.;
    float k = exp(-s * s / 2600.) * exp(-uRing.z * 1.7);
    ink = mix(ink, uRing.w > .5 ? red : blue, k); I += k * .5;
  }
  I *= .8 + .2 * hash(floor(gl_FragCoord.xy / max(1., uDpr)));
  if (uHover.x > -9000. && (cell.x == uHover.x || cell.y == uHover.y)) I = min(1.25, I * 1.35 + .1);
  color = vec4(mix(slate, ink, clamp(I, 0., 1.)), 1.);
}`;

/* Draws W(u xor v) over a canvas. opts: cell, gain, layout() -> {origin, clear, calm}, period. */
function makeField(id, opts) {
  const cv = $(id);
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  const state = { now: 0, next: 1, clock: 0, front: 0, ring: null, hover: [-9999, -9999], breath: 1 };
  if (!gl) { plainField(cv, opts, state); return state; }

  const prog = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(kind); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const at = {};
  for (const n of ['uRes', 'uOrigin', 'uDpr', 'uCell', 'uBreath', 'uFront', 'uGain', 'uClear', 'uBox', 'uCalm', 'uRing', 'uHover', 'uA', 'uB']) at[n] = gl.getUniformLocation(prog, n);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 128, 128, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(weight, v => Math.round(v * .255)));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.bindVertexArray(gl.createVertexArray());

  const s = new Surface(id, (t, dt) => {
    const L = opts.layout(s.w, s.h), reach = Math.hypot(s.w, s.h) + 200;
    if (!still.matches) {
      state.clock += dt;
      if (state.clock > opts.period) state.front += dt * 520;
      if (state.front > reach) { state.now = state.next; state.next = (state.next + 1) % LISTINGS.length; state.front = 0; state.clock = 0; }
      state.breath = .5 + .5 * Math.cos(t * .9);
      if (state.ring && (state.ring.age += dt) > 2.6) state.ring = null;
    } else { state.front = 0; state.breath = 1; state.ring = null; }
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(at.uRes, cv.width, cv.height);
    gl.uniform2f(at.uOrigin, L.origin[0], L.origin[1]);
    gl.uniform1f(at.uDpr, s.dpr); gl.uniform1f(at.uCell, Math.round(opts.cell() * s.dpr) / s.dpr);
    gl.uniform1f(at.uBreath, state.breath); gl.uniform1f(at.uFront, state.front || -1e4); gl.uniform1f(at.uGain, opts.gain);
    gl.uniform4f(at.uClear, ...(L.clear || [0, 0, 0, 0])); gl.uniform4f(at.uBox, ...(L.box || [0, 0, 1, 1])); gl.uniform4f(at.uCalm, ...(L.calm || [-2, -1, -2, -1]));
    const r = state.ring; gl.uniform4f(at.uRing, ...(r ? [r.x, r.y, r.age, r.red] : [0, 0, -1, 0]));
    gl.uniform2f(at.uHover, ...state.hover);
    gl.uniform1iv(at.uA, LISTINGS[state.now].map(b => 1 << b));
    gl.uniform1iv(at.uB, LISTINGS[state.next].map(b => 1 << b));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return !still.matches;
  }, { gl: true, cap: 1.5 });
  state.surface = s;
  state.cellAt = (x, y) => {
    const L = opts.layout(s.w, s.h), c = Math.round(opts.cell() * s.dpr) / s.dpr;
    return [Math.floor((x - L.origin[0]) / c), Math.floor((y - L.origin[1]) / c)];
  };
  state.shown = (x, y) => Math.hypot(x, y) * opts.cell() + 80 < state.front ? state.next : state.now;
  return state;
}

/* Without WebGL 2: one still frame at the same scale. */
function plainField(cv, opts, state) {
  const s = new Surface(cv.id, (g, w, h) => {
    const L = opts.layout(w, h), c = opts.cell(), cols = Math.ceil(w / c) + 1, rows = Math.ceil(h / c) + 1;
    const step = (a, b, x) => smooth((x - a) / (b - a));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = Math.floor(x - L.origin[0] / c) + 512 & 1023, j = Math.floor(y - L.origin[1] / c) + 512 & 1023;
      let I = opts.gain;
      if (L.clear) I *= lerp(L.clear[3], 1, Math.min(step(.99, 1.13, Math.hypot(x * c - L.clear[0], y * c - L.clear[1]) / L.clear[2]), step(1, 1.14, Math.pow(Math.pow((x * c - L.box[0]) / L.box[2], 4) + Math.pow((y * c - L.box[1]) / L.box[3], 4), .25))));
      if (L.calm) I *= lerp(.12, 1, Math.max(step(L.calm[0], L.calm[1], x * c), step(L.calm[2], L.calm[3], y * c)));
      g.globalAlpha = I; g.fillStyle = blend(weight[labelOf(i, LISTINGS[0]) ^ labelOf(j, LISTINGS[0])] / 1000);
      g.fillRect(x * c, y * c, c, c);
    }
    g.globalAlpha = 1;
  });
  state.surface = s;
  state.cellAt = (x, y) => { const L = opts.layout(s.w, s.h), c = opts.cell(); return [Math.floor((x - L.origin[0]) / c), Math.floor((y - L.origin[1]) / c)]; };
  state.shown = () => 0;
}

/* ---------- complete graph on eight vertices ---------- */

const PAIRS = [];
for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) PAIRS.push([a, b]);
const pairIndex = (a, b) => PAIRS.findIndex(p => p[0] === Math.min(a, b) && p[1] === Math.max(a, b));
const PAIR = Array.from({ length: 8 }, (_, a) => Array.from({ length: 8 }, (_, b) => a === b ? -1 : pairIndex(a, b)));

{
  /* Eight vertices of the graphon whose 28 mutual weights are all 0 or 1. */
  const LABELS = [0, 3085, 7507, 106, 4850, 879, 7388, 1262];
  const first = PAIRS.map(([a, b]) => weight[LABELS[a] ^ LABELS[b]] === 1000 ? 1 : 0);
  const col = first.slice(), from = first.slice(), sweep = new Float32Array(28).fill(1), seat = new Float32Array(28).fill(.5);
  let hover = -1, focus = -1, cliques = [], stats = {}, showAt = 0, box = { x: 0, y: 0, r: 100 };
  const cv = $('k8'), slot = $('k8-slot');

  const field = makeField('field', {
    cell: () => innerWidth < 760 ? 3 : 4, gain: .82, period: 9,
    layout: (w, h) => {
      const narrow = innerWidth < 760;
      const hero = cv.getBoundingClientRect(), txt = document.querySelector('.hero-text').getBoundingClientRect(), cap = document.querySelector('.hero-caption').getBoundingClientRect();
      return { origin: [box.x, box.y], clear: [box.x, box.y, box.r * 1.0, .17],
        box: [box.x, (cap.top + cap.bottom) / 2 - hero.top, Math.min(cap.width / 2, 290), cap.height / 2 + 4],
        calm: narrow ? [w + 1, w + 2, txt.bottom - hero.top, txt.bottom - hero.top + 90] : [txt.right - hero.left - 30, txt.right - hero.left + 80, h + 1, h + 2] };
    },
  });

  const audit = () => {
    cliques = [];
    let tri = 0, quad = 0, best = 2;
    for (let m = 1; m < 256; m++) {
      const vs = []; for (let k = 0; k < 8; k++) if (m >> k & 1) vs.push(k);
      if (vs.length < 3) continue;
      const c = col[PAIR[vs[0]][vs[1]]];
      let ok = true;
      for (let a = 0; ok && a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) if (col[PAIR[vs[a]][vs[b]]] !== c) { ok = false; break; }
      if (!ok) continue;
      if (vs.length === 3) tri++; if (vs.length === 4) quad++;
      best = Math.max(best, vs.length); cliques.push({ vs, c });
    }
    cliques = cliques.filter(q => q.vs.length === best);
    stats = { tri, quad, best };
    say($('k8-count'), `<b>${tri}</b> of 56 triangles and <b>${quad}</b> of 70 four-cliques are one color.`);
    say($('k8-note'),
      best === 8 ? 'All 28 edges agree. A fair coin does this once in 134,217,728 tries.'
      : tri === 8 ? 'Eight is the fewest any coloring allows (Goodman, 1959). Click an edge to recolor it.'
      : `The largest one-color clique has ${best} vertices. Click an edge to recolor it.`);
  };

  const recolor = (e, u = .5) => {
    from[e] = col[e]; col[e] = 1 - col[e]; sweep[e] = 0; seat[e] = u;
    audit(); showAt = performance.now() / 1000;
    const [p, q] = PAIRS[e].map(spot);
    field.ring = { x: lerp(p[0], q[0], u), y: lerp(p[1], q[1], u), age: 0, red: col[e] };
    s.touch(); field.surface.touch();
  };

  const spot = k => { const a = (k + .5) * TAU / 8 - TAU / 4; return [box.x + box.r * Math.cos(a), box.y + box.r * Math.sin(a)]; };

  const s = new Surface('k8', (g, w, h, t, dt) => {
    const P = Array.from({ length: 8 }, (_, k) => spot(k));
    let busy = !still.matches;
    /* one clique at a time, or all of them faintly when motion is reduced */
    const n = cliques.length, turn = 2.1, lit = new Float32Array(28);
    const each = still.matches ? cliques.map(() => .35) : cliques.map((_, i) => {
      const local = ((t - showAt) / turn) % n - i;
      return local >= 0 && local < 1 ? Math.sin(local * Math.PI) : 0;
    });
    cliques.forEach((q, i) => {
      const k = each[i]; if (!k) return;
      for (let a = 0; a < q.vs.length; a++) for (let b = a + 1; b < q.vs.length; b++) lit[PAIR[q.vs[a]][q.vs[b]]] = Math.max(lit[PAIR[q.vs[a]][q.vs[b]]], k);
      g.globalAlpha = k * .2; g.fillStyle = q.c ? C.crimson : C.cerulean;
      g.beginPath(); q.vs.forEach((v, j) => j ? g.lineTo(...P[v]) : g.moveTo(...P[v])); g.closePath(); g.fill(); g.globalAlpha = 1;
    });
    const thick = box.r > 220 ? 2.6 : 2;
    PAIRS.forEach(([a, b], e) => {
      if (sweep[e] < 1) sweep[e] = still.matches ? 1 : Math.min(1, sweep[e] + dt * 2.4);
      const p = P[a], q = P[b], k = lit[e], on = e === hover || e === focus;
      const wdt = thick + k * 3.2 + (on ? 3 : 0);
      const part = (u0, u1, c) => {
        if (u1 <= u0) return;
        const x0 = lerp(p[0], q[0], u0), y0 = lerp(p[1], q[1], u0), x1 = lerp(p[0], q[0], u1), y1 = lerp(p[1], q[1], u1);
        const ink = c ? C.crimson : C.cerulean;
        g.strokeStyle = ink; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
        for (const [m, a] of [[2.2, .1], [4, .06], [7, .035]]) { g.globalAlpha = a * (1 + k * 2.4); g.lineWidth = wdt * m; g.stroke(); }
        line(g, x0, y0, x1, y1, ink, wdt, .82 + k * .18);
      };
      if (sweep[e] < 1) {
        const r = easeOut(sweep[e]), u0 = lerp(seat[e], 0, r), u1 = lerp(seat[e], 1, r);
        part(0, u0, from[e]); part(u1, 1, from[e]); part(u0, u1, col[e]);
      } else part(0, 1, col[e]);
      if (e === focus && document.activeElement === cv) line(g, ...p, ...q, C.ivory, 1.5);
    });
    for (const [x, y] of P) { disc(g, x, y, thick * 4.2, C.slate); disc(g, x, y, thick * 3, chalk(C.ivory)); }
    return busy;
  });
  s.onfit = () => {
    const a = s.cv.getBoundingClientRect(), b = slot.getBoundingClientRect();
    box = { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, r: Math.min(b.width, b.height) / 2 - 14 };
    field.surface?.touch();
  };
  new ResizeObserver(() => s.w && s.onfit()).observe(slot);

  const nearest = (x, y, slack) => {
    let best = -1, bd = slack, bu = .5;
    PAIRS.forEach(([a, b], e) => {
      const p = spot(a), q = spot(b), dx = q[0] - p[0], dy = q[1] - p[1];
      const u = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      const d = Math.hypot(p[0] + u * dx - x, p[1] + u * dy - y);
      if (d < bd) { bd = d; best = e; bu = u; }
    });
    return [best, bu];
  };
  cv.addEventListener('pointermove', e => { const [k] = nearest(...s.at(e), 13); if (k !== hover) { hover = k; cv.style.cursor = k < 0 ? '' : 'pointer'; s.touch(); } });
  cv.addEventListener('pointerleave', () => { hover = -1; s.touch(); });
  cv.addEventListener('click', e => { const [k, u] = nearest(...s.at(e), 24); if (k >= 0) { focus = -1; recolor(k, u); } });
  cv.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) focus = (focus + d + 28) % 28; else if ((e.key === 'Enter' || e.key === ' ') && focus >= 0) recolor(focus); else return;
    e.preventDefault(); s.touch();
  });
  cv.addEventListener('blur', () => { focus = -1; s.touch(); });
  const setAll = f => { PAIRS.forEach((_, e) => { const c = f(e); if (c !== col[e]) { from[e] = col[e]; col[e] = c; sweep[e] = 0; seat[e] = .5; } }); audit(); showAt = performance.now() / 1000; s.touch(); };
  $('k8-coins').addEventListener('click', () => { const r = crypto.getRandomValues(new Uint8Array(28)); setAll(e => r[e] & 1); });
  $('k8-reset').addEventListener('click', () => setAll(e => first[e]));
  audit();
}

/* The closing plate: the same field, uncovered. */
{
  const f = makeField('field-close', { cell: () => innerWidth < 760 ? 4 : 5, gain: .95, period: 7, layout: (w, h) => ({ origin: [w / 2, h / 2] }) });
  const cv = $('field-close'), out = $('weave-read'), rest = out.textContent;
  cv.addEventListener('pointermove', e => {
    const r = cv.getBoundingClientRect(), c = f.cellAt(e.clientX - r.left, e.clientY - r.top);
    const L = LISTINGS[f.shown(...c)], u = labelOf(c[1] + 512 & 1023, L), v = labelOf(c[0] + 512 & 1023, L);
    f.hover = c; f.surface.touch();
    out.textContent = `Vertices ${u} and ${v}, offset ${u ^ v}: crimson with probability ${(weight[u ^ v] / 1000).toFixed(3)}.`;
  });
  cv.addEventListener('pointerleave', () => { f.hover = [-9999, -9999]; out.textContent = rest; f.surface.touch(); });
}

/* ---------- shared: weight blocks drawn as dots ---------- */

/* Dot (a, b) of a cell turns crimson once the weight passes its rank, so a cell shows W as a proportion. */
const rankOf = (a, b) => (a * .7548776662 + b * .5698402910 + .5) % 1;

class Dots {
  constructor(n) { this.n = n; this.ink = new Float32Array(4 * n * n); this.fresh = true; }
  /* entries: [[a, b], [b, a]] as weights in [0, 1] */
  draw(g, x, y, size, entries, dt) {
    const n = this.n, gap = size * .035, cell = (size - gap) / 2, step = cell / n, r = step * .37;
    let moving = false;
    const red = new Path2D(), blue = new Path2D(), mid = [];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const k = ((i * 2 + j) * n + a) * n + b;
      const goal = rankOf(i > j ? b : a, i > j ? a : b) < entries[i][j] ? 1 : 0;
      const v = this.ink[k] = this.fresh ? goal : approach(this.ink[k], goal, dt, 11);
      if (v !== goal) moving = true;
      const cx = x + j * (cell + gap) + (b + .5) * step, cy = y + i * (cell + gap) + (a + .5) * step;
      if (v > .98) { red.moveTo(cx + r, cy); red.arc(cx, cy, r, 0, TAU); }
      else if (v < .02) { blue.moveTo(cx + r, cy); blue.arc(cx, cy, r, 0, TAU); }
      else mid.push([cx, cy, v]);
    }
    this.fresh = false;
    g.fillStyle = chalk(C.crimson); g.fill(red);
    g.fillStyle = chalk(C.cerulean); g.fill(blue);
    for (const [cx, cy, v] of mid) disc(g, cx, cy, r * (1 + .5 * Math.sin(v * Math.PI)), blend(v));
    const fs = clamp(size * .068, 12, 17);
    g.font = `500 ${fs}px ${MONO}`;
    const tw = g.measureText('0.000').width + fs * .9;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const cx = x + j * (cell + gap) + cell / 2, cy = y + i * (cell + gap) + cell / 2;
      g.fillStyle = C.board; g.beginPath(); g.roundRect(cx - tw / 2, cy - fs * .85, tw, fs * 1.7, 4); g.fill();
      text(g, entries[i][j].toFixed(3), cx, cy + 1, { size: fs, color: C.ivory, face: MONO, align: 'center', base: 'middle', weight: 500 });
    }
    return moving;
  }
}

/* ---------- the antipodal block-lift ---------- */

const CEILING = 263 * 57 * 57;            /* (1 - p0)(1 - p1)^2 in units of 10^-9 */
const lift = { d0: 0, d1: 0, a: 0, b: 0 };  /* targets in thousandths, and the values on screen */
{
  const A0 = new Dots(16), A1 = new Dots(16);
  const s = new Surface('lift', (g, w, h, t, dt) => {
    lift.a = approach(lift.a, lift.d0, dt, 7); lift.b = approach(lift.b, lift.d1, dt, 7);
    const a = lift.a / 1000, b = lift.b / 1000;
    let moving = lift.a !== lift.d0 || lift.b !== lift.d1;
    const pad = w < 520 ? 10 : 26, half = w / 2, head = 28;
    const size = Math.min(half - pad * 1.6, h * .5 - head);
    const x0 = half / 2 - size / 2, x1 = half + half / 2 - size / 2;
    const fs = w < 520 ? 14 : 17;
    text(g, 'A₀', x0, 18, { size: fs + 3, color: C.ivory, italic: true });
    text(g, w < 520 ? 'mean 0.737' : 'every row averages 0.737', x0 + size, 18, { size: fs - 1, align: 'right' });
    text(g, 'A₁', x1, 18, { size: fs + 3, color: C.ivory, italic: true });
    text(g, w < 520 ? 'mean 0.943' : 'every row averages 0.943', x1 + size, 18, { size: fs - 1, align: 'right' });
    moving = A0.draw(g, x0, head, size, [[.737 + a, .737 - a], [.737 - a, .737 + a]], dt) || moving;
    moving = A1.draw(g, x1, head, size, [[.943 + b, .943 - b], [.943 - b, .943 + b]], dt) || moving;

    const top = head + size + (h < 440 ? 22 : 34), bot = h - 8;
    signs(g, pad, top, half - pad * 2, bot - top, a, b, t, fs);
    plunge(g, half + pad * .6, top, half - pad * 1.6, bot - top, a, b, fs);
    return moving || (!still.matches && a > 0 && b !== 0);
  });

  /* A triangle with one B0 edge and two B1 edges, walked through all eight layer choices. */
  function signs(g, x, y, w, h, a, b, t, fs) {
    const live = a > .0005 && Math.abs(b) > .0005;
    const step = still.matches ? 0 : Math.floor(t / 1.15) % 8;
    const bit = [step >> 2 & 1, step >> 1 & 1, step & 1];
    const row = 22, R = Math.min(w * .36, (h - row - 14) * .56), cx = x + w / 2, cy = y + R * .98 + 6;
    const V = [-150, -30, 90].map(d => [cx + R * Math.cos(d * Math.PI / 180), cy + R * Math.sin(d * Math.PI / 180) * .95]);
    const E = [
      [0, 1, -a * (bit[0] === bit[1] ? 1 : -1), a / .263, 'B₀'],
      [1, 2, -b * (bit[1] === bit[2] ? 1 : -1), Math.abs(b) / .057, 'B₁'],
      [2, 0, -b * (bit[2] === bit[0] ? 1 : -1), Math.abs(b) / .057, 'B₁'],
    ];
    for (const [p, q, v, k, name] of E) {
      const [px, py] = V[p], [qx, qy] = V[q];
      line(g, px, py, qx, qy, C.ivory, 1.2, .3);
      if (k > .004) line(g, px, py, qx, qy, v > 0 ? C.cerulean : C.crimson, 1.5 + k * 5, .95);
      const mx = (px + qx) / 2, my = (py + qy) / 2, ox = mx - cx, oy = my - cy, l = Math.hypot(ox, oy) || 1;
      const sign = k > .004 ? (v > 0 ? '+' : '−') : '0';
      text(g, `${name} ${sign}`, mx + ox / l * (fs + (oy < -Math.abs(ox) ? 0 : 12)), my + oy / l * (fs + 1), { size: fs - 1, color: C.ivory, align: 'center', base: 'middle' });
    }
    V.forEach(([px, py], i) => {
      disc(g, px, py, 11, C.board); g.strokeStyle = chalk(C.ivory); g.lineWidth = 1.6; g.beginPath(); g.arc(px, py, 11, 0, TAU); g.stroke();
      text(g, String(bit[i]), px, py + 1, { size: 13, face: MONO, color: C.ivory, align: 'center', base: 'middle' });
    });
    text(g, live ? '−' : '0', cx, cy - R * .08, { size: R * .6, weight: 700, color: live ? C.cerulean : C.prose, align: 'center', base: 'middle' });
    const cell = Math.min(24, w / 9), y0 = y + h - 9;
    for (let k = 0; k < 8; k++) {
      const on = live && k === step;
      text(g, live ? '−' : '0', cx + (k - 3.5) * cell, y0, { size: on ? 22 : 16, weight: on ? 700 : 400, color: on ? C.cerulean : C.prose, align: 'center', base: 'middle' });
    }
  }

  /* Tr(B0 B1^2) against delta_1, for the current delta_0. */
  function plunge(g, x, y, w, h, a, b, fs) {
    const top = y + 24, floor = y + h - 30, H = floor - top;
    const X = v => x + w / 2 + v / .064 * w / 2, Y = v => top + v / 8.54487e-4 * H;
    line(g, x, top, x + w, top, C.ivory, 1.3, .5);
    text(g, '0', x + w, top - 7, { size: 13, face: MONO, align: 'right' });
    text(g, 'Tr(B₀B₁²)', x, top - 7, { size: fs - 1, color: C.ivory });
    g.setLineDash([7, 6]); line(g, x, floor, x + w, floor, C.gold, 1.8, .95); g.setLineDash([]);
    text(g, w < 230 ? 'the ceiling, −0.006836' : 'the universal ceiling, −0.006835896', x, floor + 19, { size: fs - 2, color: C.gold });
    const curve = new Path2D();
    for (let i = 0; i <= 60; i++) { const v = lerp(-.057, .057, i / 60), px = X(v), py = Y(a * v * v); i ? curve.lineTo(px, py) : curve.moveTo(px, py); }
    const area = new Path2D(curve); area.lineTo(X(.057), top); area.lineTo(X(-.057), top); area.closePath();
    g.globalAlpha = .13; g.fillStyle = C.cerulean; g.fill(area); g.globalAlpha = 1;
    g.strokeStyle = chalk(C.cerulean); g.lineWidth = 2.6; g.stroke(curve);
    const px = X(b), py = Y(a * b * b), hit = a > .2629 && Math.abs(b) > .0569;
    line(g, px, top, px, py, C.ivory, 1.3, .7);
    if (hit) disc(g, px, py, 14, C.gold, .25);
    disc(g, px, py, 6.5, hit ? C.gold : C.ivory);
  }

  const d0 = $('d0'), d1 = $('d1');
  const sync = () => {
    const a = +d0.value, b = +d1.value, k = a * b * b;
    lift.d0 = a; lift.d1 = b;
    const f3 = v => (v < 0 ? '−' : v > 0 ? '+' : '') + (Math.abs(v) / 1000).toFixed(3);
    $('d0-out').textContent = f3(a); $('d1-out').textContent = f3(b);
    d0.style.setProperty('--fill', `${a / 2.63}%`); d1.style.setProperty('--fill', `${(b + 57) / 1.14}%`);
    d0.setAttribute('aria-valuetext', f3(a)); d1.setAttribute('aria-valuetext', f3(b));
    /* 8 * a * b * b is an integer count of 10^-9 */
    $('lift-tr').textContent = k ? `−${(8 * k / 1e9).toFixed(9)}` : '0';
    $('lift-share').textContent = `${(100 * k / CEILING).toFixed(1)}%`;
    $('lift-share').className = k === CEILING ? 'locked' : '';
    $('lift-means').textContent = `${((737 + a + 737 - a) / 2000).toFixed(3)} and ${((943 + b + 943 - b) / 2000).toFixed(3)}`;
    say($('lift-note'), k === CEILING
      ? 'C₈₉ₑ ≤ 0.630203021839 · 2⁻²⁷. The change is 1,821.8 times that of refining one weight.'
      : k === 0 ? (a || b ? 'One block tilted. Every term of low order still cancels.' : 'Flat blocks: this is the graphon of [Bus2026].')
      : 'Between the ends, this board shows the cubic term only. The bound is certified at full tilt.');
    s.touch();
  };
  lift.go = (a, b) => { d0.value = a; d1.value = b; sync(); };
  d0.addEventListener('input', sync); d1.addEventListener('input', sync);
  $('lift-snap').addEventListener('click', () => lift.go(263, -57));
  sync();
}

/* ---------- the universal ceiling, M = 2..17 ---------- */
{
  const SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 16, 17];
  let M = 2, family = 'best', grow = 1;
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };

  /* Integer matrices B0, B1 (perturbations of the cerulean weights) over common denominators. */
  function build(m, fam) {
    const n = BigInt(m), idx = [...Array(m).keys()];
    if (fam === 'best') {
      const D = 1000n * (n - 1n);
      return {
        D0: D, B0: idx.map(i => idx.map(j => i === j ? -263n * (n - 1n) : 263n)),
        D1: 1000n, B1: idx.map(i => idx.map(j => i === j ? 57n * (n - 1n) : -57n)),
      };
    }
    const even = m % 2 === 0, big = even ? m / 2 : (m + 1) / 2;
    const v = idx.map(i => i < big ? (even ? 1n : n - 1n) : (even ? -1n : -(n + 1n)));
    return {
      D0: even ? 1000n : 1000n * (n + 1n) * (n + 1n), B0: v.map(p => v.map(q => -263n * p * q)),
      D1: even ? 1000n : 1000n * (n - 1n) * (n + 1n), B1: v.map(p => v.map(q => 57n * p * q)),
    };
  }
  /* Exact share of the ceiling, with every hypothesis of the theorem checked. */
  function measure(m, fam) {
    const { D0, B0, D1, B1 } = build(m, fam), n = BigInt(m);
    let tr = 0n;
    for (let i = 0; i < m; i++) {
      let r0 = 0n, r1 = 0n;
      for (let j = 0; j < m; j++) {
        r0 += B0[i][j]; r1 += B1[i][j];
        const w0 = 737n * D0 - 1000n * B0[i][j], w1 = 943n * D1 - 1000n * B1[i][j];
        if (w0 < 0n || w0 > 1000n * D0 || w1 < 0n || w1 > 1000n * D1 || B0[i][j] !== B0[j][i] || B1[i][j] !== B1[j][i]) throw new Error('not a weight block');
        for (let k = 0; k < m; k++) tr += B0[i][j] * B1[j][k] * B1[k][i];
      }
      if (r0 !== 0n || r1 !== 0n) throw new Error('row sum');
    }
    let num = -tr * 1000000000n, den = D0 * D1 * D1 * n * n * n * 854487n;
    const d = gcd(num, den); num /= d; den /= d;
    const W = (B, D, p) => B.map(r => r.map(x => p - Number(x) / Number(D)));
    return { num, den, share: Number(num) / Number(den), W0: W(B0, D0, .737), W1: W(B1, D1, .943) };
  }
  const table = {};
  for (const f of ['best', 'checker']) { table[f] = {}; for (const m of SIZES) table[f][m] = measure(m, f); }

  let layout = null;
  const s = new Surface('ceiling', (g, w, h, t, dt) => {
    if (grow < 1) grow = still.matches ? 1 : Math.min(1, grow + dt * 1.7);
    const narrow = w < 700, pw = narrow ? w : w * .54, ph = narrow ? h * .54 : h;
    const L = 44, R = pw - 14, T = 40, B = ph - 40;
    const X = m => lerp(L + 14, R, (m - 2) / 15), Y = v => lerp(B, T, v);
    layout = { X, L, R, T: 0, B: ph };
    for (const v of [0, .5]) { line(g, L, Y(v), R, Y(v), C.ivory, 1, v ? .14 : .45); }
    for (const v of [0, .5, 1]) text(g, `${v * 100}%`, L - 6, Y(v), { size: 13, face: MONO, align: 'right', base: 'middle' });
    g.setLineDash([8, 6]); line(g, L, Y(1), R, Y(1), C.gold, 2); g.setLineDash([]);
    text(g, 'the ceiling (1 − p₀)(1 − p₁)²', L + 4, Y(1) - 14, { size: 16, color: C.gold });
    const other = family === 'best' ? 'checker' : 'best';
    for (const m of SIZES) { g.strokeStyle = 'rgba(164,176,194,.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(X(m), Y(table[other][m].share), 4, 0, TAU); g.stroke(); }
    if (family === 'checker') {
      g.strokeStyle = chalk(C.ivory); g.globalAlpha = .35; g.lineWidth = 1.3; g.setLineDash([3, 5]); g.beginPath();
      for (let k = 0; k <= 70; k++) { const m = lerp(3, 17, k / 70), y = Y((m - 1) / (m + 1)); k ? g.lineTo(X(m), y) : g.moveTo(X(m), y); }
      g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    }
    for (const m of SIZES) {
      const v = table[family][m].share, x = X(m), y = Y(v), on = m === M, ink = v === 1 ? C.gold : C.crimson;
      line(g, x, Y(0), x, y, ink, on ? 3.5 : 1.6, on ? 1 : .4);
      if (on) disc(g, x, y, 15 * easeOut(grow), ink, .22);
      disc(g, x, y, on ? 7.5 : 5, ink);
      text(g, String(m), x, B + 21, { size: on ? 16 : 13, face: MONO, weight: on ? 700 : 400, align: 'center', color: on ? C.ivory : C.prose });
    }

    const q = table[family][M], bx = narrow ? 0 : pw + 26, bw = w - bx, gap = narrow ? 18 : 28;
    const size = Math.min((bw - gap) / 2, (narrow ? h - ph - 34 : h - 60)), by = narrow ? ph + 26 : (h - size) / 2 + 6;
    const x0 = bx + (bw - size * 2 - gap) / 2;
    [['A₀', q.W0, x0], ['A₁', q.W1, x0 + size + gap]].forEach(([name, W, x]) => {
      text(g, name, x, by - 10, { size: 19, color: C.ivory, italic: true });
      const c = size / M;
      for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
        const p = easeOut(grow * 1.8 - Math.abs(i - j) / M * .8), k = Math.max(.6, c * .94 * p);
        g.fillStyle = chalk(blend(W[i][j])); g.globalAlpha = p;
        g.fillRect(x + (j + .5) * c - k / 2, by + (i + .5) * c - k / 2, k, k);
      }
      g.globalAlpha = 1;
    });
    return grow < 1;
  });

  const f4 = v => String(+v.toFixed(4)).padEnd(5, '0');
  const pick = (m, f = family) => {
    M = m; family = f; grow = 0; s.touch();
    for (const b of $('m-list').children) b.setAttribute('aria-pressed', String(+b.textContent === m));
    const q = table[f][m], pct = q.share === 1 ? '100%' : `${q.num}/${q.den}, or ${(100 * q.share).toFixed(1)}%,`;
    let why;
    if (m === 2) why = 'This is the lift above. With two parts the families coincide.';
    else if (f === 'best') why = `A₀ is 1 on its diagonal and ${f4(q.W0[0][1])} elsewhere. A₁ is ${f4(q.W1[0][0])} on its diagonal and 1 elsewhere, so no cerulean triangle of this type remains.`;
    else if (m % 2) why = `An odd number of parts cannot be halved, and the checkerboard stops at (M\u00a0−\u00a01)/(M\u00a0+\u00a01).`;
    else why = 'The parts fall into two equal halves, so this is the two-part lift with each part subdivided.';
    say($('ceiling-note'), `<b>M = ${m}</b> reaches ${pct} of the ceiling. ${why}`);
  };
  for (const m of SIZES) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = m; b.setAttribute('aria-label', `${m} parts`);
    b.addEventListener('click', () => pick(m)); $('m-list').append(b);
  }
  document.querySelectorAll('input[name="family"]').forEach(r => r.addEventListener('change', () => pick(M, r.value)));
  const hit = e => {
    const [x, y] = s.at(e);
    if (!layout || y > layout.B || x < layout.L || x > layout.R + 14) return null;
    return SIZES.reduce((a, b) => Math.abs(layout.X(b) - x) < Math.abs(layout.X(a) - x) ? b : a);
  };
  s.cv.addEventListener('click', e => { const m = hit(e); if (m) pick(m); });
  s.cv.addEventListener('pointermove', e => { s.cv.style.cursor = hit(e) ? 'pointer' : ''; });
  pick(2);
}

/* ---------- 488-bit reconstruction ---------- */

/* Residues of the integer N modulo 2^61 - c, as released. */
const CRT = [
  [1n, 1453882487615915342n], [31n, 287079619384190833n], [45n, 1202026998902236809n], [229n, 81452241854894435n],
  [259n, 1337532005763185717n], [283n, 897309823147688440n], [339n, 137091378803206928n], [391n, 1659208168498433754n],
].map(([c, r]) => ({ c, p: (1n << 61n) - c, r }));
const N_RELEASED = -3226508865189166704220507850170465170566771151214475035529575330508617745909573042995200000000000000n;
/* [Bus2026] and the lifted graphon as fractions of 2^-27 */
const BUS = [9082202394868370472384205061158199196020433473015702798302548733022783620908130365807399n, (2n ** 57n) * 10n ** 71n];
const NEW = [4541091350910548794643322560767545122713675700218937780758221602914802123510260527224247n, (2n ** 56n) * 10n ** 71n];

const powmod = (b, e, m) => { let r = 1n; b %= m; for (; e; e >>= 1n, b = b * b % m) if (e & 1n) r = r * b % m; return r; };
const bits61 = v => Array.from({ length: 61 }, (_, k) => Number(v >> BigInt(60 - k) & 1n));

/* Garner's mixed-radix digits of |N|; N is negative, so the residues are negated first. */
function garner() {
  const digits = [], sums = [];
  let x = 0n, M = 1n;
  for (const { p, r } of CRT) {
    const v = ((p - r - x) % p + p) % p * powmod(M % p, p - 2n, p) % p;
    digits.push(v); x += v * M; M *= p; sums.push(x);
  }
  return { digits, sums, N: -x };
}
{
  const G = garner(), left = CRT.map(q => bits61(q.r)), right = G.digits.map(bits61);
  const START = k => k * .42, FLY = .85, END = START(7) + FLY + .7;
  let clock = -1, seen = false;
  const s = new Surface('crt', (g, w, h, t, dt) => {
    const narrow = w < 700, label = narrow ? 80 : 84;
    if (clock >= 0 && clock < END) { clock = still.matches ? END : clock + dt; if (clock >= END) done(); }
    const T = clock < 0 ? -1 : clock;
    const mid = narrow ? 0 : 118, rl = narrow ? 0 : 34;
    const cw = narrow ? (w - label - 4) / 61 : (w - label - mid - rl) / 122;
    const top = 34, rowH = narrow ? (h / 2 - top - 8) / 8 : (h - top - 6) / 8;
    const LX = label, RX = narrow ? label : label + cw * 61 + mid, RY = narrow ? h / 2 + 8 : 0;
    const ch = Math.min(rowH * .64, 26), y0 = k => top + k * rowH + rowH / 2;
    text(g, narrow ? 'Residues of N' : 'Residue of N, in binary', LX, 16, { size: 16, color: C.ivory });
    text(g, narrow ? 'Mixed-radix digits of |N|' : 'Digit contributed to |N|', RX, RY + 16, { size: 16, color: C.ivory });
    for (let k = 0; k < 8; k++) {
      const y = y0(k), ry = RY + y, blank = G.digits[k] === 0n;
      text(g, `2⁶¹ − ${CRT[k].c}`, label - 10, y, { size: narrow ? 12 : 14, face: MONO, align: 'right', base: 'middle' });
      if (narrow) text(g, `digit ${k + 1}`, label - 10, ry, { size: 13, align: 'right', base: 'middle' });
      const local = T - START(k), landed = clamp((local - FLY * .75) / .45, 0, 1);
      const inkL = chalk(k < 7 ? C.gold : C.ivory), inkR = chalk(C.viridian);
      for (let b = 0; b < 61; b++) {
        const x = LX + b * cw, on = left[k][b];
        g.globalAlpha = on ? .95 : .16; g.fillStyle = on ? inkL : C.prose;
        g.fillRect(x + cw * .12, y - (on ? ch / 2 : 1), cw * .76, on ? ch : 2);
        const rx = RX + b * cw, lit = right[k][b] && landed > b / 61;
        g.globalAlpha = lit ? .95 : .16; g.fillStyle = lit ? inkR : C.prose;
        g.fillRect(rx + cw * .12, ry - (lit ? ch / 2 : 1), cw * .76, lit ? ch : 2);
        if (on && local > 0) {
          const u = (local - b / 61 * .35) / FLY;
          if (u > 0 && u < 1) {
            const e = smooth(u), sx = x + cw / 2, ex = rx + cw / 2, px = lerp(sx, ex, e);
            const py = narrow ? lerp(y, ry, e) : y + Math.sin(u * Math.PI) * (b % 7 - 3) * rowH * .11;
            g.globalAlpha = Math.sin(u * Math.PI) * .9; g.fillStyle = blank ? C.prose : C.gold;
            g.fillRect(px - cw * .35, py - cw * .35, Math.max(2, cw * .7), Math.max(2, cw * .7));
          }
        }
      }
      g.globalAlpha = 1;
      if (landed >= 1 && !narrow) text(g, blank ? '= 0' : '', RX + 61 * cw + 8, ry, { size: 14, face: MONO, color: C.viridian, base: 'middle' });
    }
    return clock >= 0 && clock < END;
  });

  const run = () => { clock = 0; $('crt-go').disabled = true; say($('crt-note'), 'Folding in one prime at a time.'); $('crt-int').textContent = ''; s.touch(); };
  function done() {
    $('crt-go').disabled = false;
    /* N * 2^27 / (16384^7 * 1000^28) added to the [Bus2026] fraction must give the new one */
    const D = 16384n ** 7n * 1000n ** 28n;
    const same = G.N === N_RELEASED;
    const adds = (BUS[0] * D + G.N * (1n << 27n) * BUS[1]) * NEW[1] === NEW[0] * BUS[1] * D;
    const below = NEW[0] * 10n ** 12n < 630203021839n * NEW[1] && NEW[0] * BUS[1] < BUS[0] * NEW[1];
    const settled = G.sums.findIndex((x, k) => k < 7 && x === G.sums[7]) + 1;
    say($('crt-note'), same && adds && below
      ? `<span class="is-good">Exact.</span> |N| has ${G.sums[7].toString(2).length} bits and is settled after ${settled} primes, so the last two digits are 0. Added to the fraction of [Bus2026], N gives the new fraction, which is below 0.630203021839.`
      : '<span class="is-bad">The reconstruction does not match the certificate.</span>');
    $('crt-int').textContent = `N = −${group(-G.N).replace(/,/g, ',\u200b')}`;
  }
  $('crt-go').addEventListener('click', run);
  new IntersectionObserver(es => { if (es[0].isIntersecting && !seen) { seen = true; run(); } }, { threshold: .6 }).observe(s.cv);
}

/* ---------- triangulated double chain ---------- */
{
  const s = new Surface('tri', draw);
  let p = innerWidth < 760 ? 6 : 8, pts = [], tris = [], seen = new Set(), hover = null, focus = -1, moves = [], walking = false, wait = 0, flips = 0, warn = '';
  const key = (a, b) => a < b ? `${a},${b}` : `${b},${a}`;
  /* points 0..p-1 on the upper chain, p..2p-1 on the lower, both left to right */
  const side = i => i < p ? 0 : 1;
  const isChain = (a, b) => side(a) === side(b) && Math.abs(a - b) === 1;
  const cross = (o, a, b) => (pts[a][0] - pts[o][0]) * (pts[b][1] - pts[o][1]) - (pts[a][1] - pts[o][1]) * (pts[b][0] - pts[o][0]);
  const convex = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;

  function start() {
    pts = [];
    for (const sign of [-1, 1]) for (let i = 0; i < p; i++) { const x = -1 + 2 * i / (p - 1); pts.push([x, sign * (.36 + .62 * x * x * .55)]); }
    tris = [];
    const mid = p - 1 >> 1;
    for (const o of [0, p]) for (let i = 0; i < p - 1; i++) if (i !== mid && i + 1 !== mid) tris.push([o + mid, o + i, o + i + 1]);
    /* outer polygons are fans from the middle point; close each with its chord */
    tris.push([0, mid, p - 1], [p, p + mid, 2 * p - 1]);
    tris = tris.filter(q => !(q.includes(mid) && q.includes(0) && q.includes(p - 1) && mid === 0));
    for (let i = 0; i < p - 1; i++) { tris.push([i, i + 1, p + i], [i + 1, p + i, p + i + 1]); }
    seen = new Set([code()]); flips = 0; moves = []; focus = -1; hover = null; warn = ''; tell(); s.touch();
  }
  const edges = () => {
    const m = new Map();
    tris.forEach((q, t) => { for (const [i, j, k] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) { const e = key(q[i], q[j]); if (!m.has(e)) m.set(e, { a: Math.min(q[i], q[j]), b: Math.max(q[i], q[j]), far: [], t: [] }); m.get(e).far.push(q[k]); m.get(e).t.push(t); } });
    for (const e of m.values()) { e.chain = isChain(e.a, e.b); e.hull = e.far.length === 1; e.ok = !e.hull && convex(e.a, e.b, e.far[0], e.far[1]); }
    return m;
  };
  const code = () => [...edges().keys()].sort().join(' ');
  const open = () => [...edges().values()].filter(e => e.ok);
  function flip(e) {
    const [c, d] = e.far, { a, b } = e;
    tris = tris.filter((_, i) => !e.t.includes(i));
    tris.push([a, c, d], [b, c, d]);
    moves.push({ a, b, c, d, u: 0 }); flips++; seen.add(code()); hover = null; warn = ''; tell(); s.touch();
  }
  const choose = (n, k) => { let r = 1n; for (let i = 1n; i <= k; i++) r = r * (n - k + i) / i; return r; };
  const total = q => { const n = BigInt(q - 2), cat = choose(2n * n, n) / (n + 1n); return cat * cat * choose(BigInt(2 * q - 2), BigInt(q - 1)); };
  function tell() {
    const n = open().length;
    say($('tri-note'), warn || `Visited <b>${group(seen.size)}</b> of ${group(total(p))} triangulations of these ${2 * p} points. ${n} diagonal${n === 1 ? '' : 's'} can flip now.`);
  }

  const place = i => { const mx = s.w < 520 ? 16 : 40; return [lerp(mx, s.w - mx, (pts[i][0] + 1) / 2), s.h / 2 + pts[i][1] / .76 * (s.h / 2 - 20)]; };
  function draw(g, w, h, t, dt) {
    let busy = false;
    const es = edges(), P = pts.map((_, i) => place(i));
    for (const q of tris) {
      const up = q.filter(i => i < p).length;
      const ink = up === 3 ? C.cerulean : up === 0 ? C.crimson : up === 2 ? C.gold : C.ivory;
      g.globalAlpha = up === 3 || up === 0 ? .17 : .1 + .05 * ((q[0] + q[1] + q[2]) % 2);
      g.fillStyle = ink; g.beginPath(); q.forEach((i, k) => k ? g.lineTo(...P[i]) : g.moveTo(...P[i])); g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
    const moving = new Set(moves.map(m => key(m.c, m.d)));
    const at = focus >= 0 && document.activeElement === s.cv ? open()[focus] : hover;
    for (const [k, e] of es) {
      if (moving.has(k)) continue;
      const on = at && key(at.a, at.b) === k;
      if (e.chain) line(g, ...P[e.a], ...P[e.b], C.gold, 4);
      else line(g, ...P[e.a], ...P[e.b], C.ivory, e.ok ? 2.1 : 1.3, on ? 1 : e.ok ? .9 : .42);
    }
    if (at && at.ok) {
      const q = [at.a, at.far[0], at.b, at.far[1]];
      g.globalAlpha = .2; g.fillStyle = C.gold; g.beginPath(); q.forEach((i, k) => k ? g.lineTo(...P[i]) : g.moveTo(...P[i])); g.closePath(); g.fill(); g.globalAlpha = 1;
      line(g, ...P[at.a], ...P[at.b], C.ivory, 4);
      g.setLineDash([7, 7]); line(g, ...P[at.far[0]], ...P[at.far[1]], C.gold, 2.4); g.setLineDash([]);
    }
    for (const m of moves) {
      m.u = still.matches ? 1 : Math.min(1, m.u + dt * 3.2);
      const u = easeOut(m.u), mixP = (i, j) => [lerp(P[i][0], P[j][0], u), lerp(P[i][1], P[j][1], u)];
      line(g, ...mixP(m.a, m.c), ...mixP(m.b, m.d), C.gold, 3.4);
    }
    if (moves.length) busy = true;
    moves = moves.filter(m => m.u < 1);
    P.forEach(([x, y]) => { disc(g, x, y, 7.5, C.board); disc(g, x, y, 5, chalk(C.ivory)); });
    if (walking) { wait -= dt; if (wait <= 0) { const o = open(); flip(o[Math.floor(Math.random() * o.length)]); wait = still.matches ? .9 : .38; } busy = true; }
    return busy;
  }
  const near = (x, y, slack) => {
    let best = null, bd = slack;
    for (const e of edges().values()) {
      const a = place(e.a), b = place(e.b), dx = b[0] - a[0], dy = b[1] - a[1];
      const u = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      const d = Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y) + (e.ok ? 0 : 3);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };
  s.cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const k = near(...s.at(e), 14); if (k?.a !== hover?.a || k?.b !== hover?.b) { hover = k; s.cv.style.cursor = k?.ok ? 'pointer' : ''; s.touch(); }
  });
  s.cv.addEventListener('pointerleave', () => { hover = null; s.touch(); });
  s.cv.addEventListener('click', e => {
    const k = near(...s.at(e), 24); if (!k) return;
    focus = -1;
    if (k.ok) { flip(k); return; }
    warn = k.chain ? 'Gold edges belong to every triangulation. Nothing can cross them.' : k.hull ? 'This edge is on the boundary, so it has a triangle on one side only.' : 'The four-sided hole around this diagonal is not convex, so the other diagonal does not fit.';
    tell(); warn = '';
  });
  s.cv.addEventListener('keydown', e => {
    const o = open(), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) focus = (focus + d + o.length) % o.length; else if ((e.key === 'Enter' || e.key === ' ') && focus >= 0) { flip(o[focus]); focus = Math.min(focus, open().length - 1); } else return;
    e.preventDefault(); s.touch();
  });
  s.cv.addEventListener('blur', () => { focus = -1; s.touch(); });
  const n = $('tri-n'), size = () => { p = +n.value; $('tri-n-out').textContent = p; n.style.setProperty('--fill', `${(p - 4) / .08}%`); start(); };
  n.value = p; n.addEventListener('input', size);
  const walk = v => { walking = v; wait = 0; $('tri-walk').setAttribute('aria-pressed', String(v)); s.touch(); };
  $('tri-walk').addEventListener('click', () => walk(!walking));
  $('tri-reset').addEventListener('click', () => { walk(false); start(); });
  size();
}

/* ---------- the Koch chain ---------- */

/* Certified lower bounds on the growth rate of Twin-K_s in units of 10^-11, for s = 0..44,
   from the exact target comparison of the verifier applied at every depth. */
const BASES = [
  800000000000, 848528137423, 865678785582, 887533597260, 895572761397, 902446969073, 904901981175, 906775254590, 907435157256,
  907919189311, 908088784281, 908211358219, 908254216471, 908285015624, 908295775906, 908303491166, 908306185828, 908308115321,
  908308789473, 908309271966, 908309440401, 908309559329, 908309601352, 908309631310, 908309641837, 908309649333, 908309651968,
  908309653844, 908309654504, 908309654973, 908309655138, 908309655255, 908309655296, 908309655326, 908309655336, 908309655343,
  908309655346, 908309655348, 908309655348, 908309655349, 908309655349, 908309655349, 908309655349, 908309655349, 908309655349,
];
const baseText = v => `${String(v)[0]}.${String(v).slice(1)}`;
const koch = {};
{
  const PUBLISHED = [[21, 908309500000, '[RW2023]'], [32, 908309650000, '[Tir2026-111a]'], [44, 908309655349, 'here']];
  const ABOVE = ['', '1', '2', '106', '86812', '11428810631276'];  /* triangulations of the region above K_s */
  let target = 2, depth = 2;
  const s = new Surface('koch', (g, w, h, t, dt) => {
    depth = approach(depth, target, dt, 4.2);
    const small = w < 520, split = h * (small ? .42 : .47);
    curve(g, w, split, depth);
    plot(g, w, split, h, small);
    return depth !== target;
  });

  /* K_s in Koch's proportions: each edge gains a corner at 1/(2*sqrt 3) of its length, on alternating sides. */
  function curve(g, w, h, d) {
    const full = Math.floor(d), part = d - full, zoom = Math.max(1, Math.pow(3, (d - 11) / 2));
    const x0 = 12, y0 = 16, unit = Math.min(w - 24, (h - 34) / .2887) * zoom, ox = zoom > 1 ? 12 : (w - unit) / 2;
    const T = Math.sqrt(3) / 6, path = new Path2D(), fills = [new Path2D(), new Path2D()];
    path.moveTo(ox, y0);
    let drawn = 0;
    (function fold(ax, ay, bx, by, level, dir) {
      const len = Math.hypot(bx - ax, by - ay);
      if (Math.min(ax, bx) - len * .3 > w || Math.min(ay, by) - len * .3 > h + 40 || level >= full + (part > 0 ? 1 : 0)) { path.lineTo(bx, by); drawn++; return; }
      const k = level === full ? part : 1;
      const cx = (ax + bx) / 2 - (by - ay) * T * dir * k, cy = (ay + by) / 2 + (bx - ax) * T * dir * k;
      if (len > 14) { const f = fills[level % 2]; f.moveTo(ax, ay); f.lineTo(cx, cy); f.lineTo(bx, by); f.closePath(); }
      fold(ax, ay, cx, cy, level + 1, -dir); fold(cx, cy, bx, by, level + 1, -dir);
    })(ox, y0, ox + unit, y0, 0, 1);
    g.save(); g.beginPath(); g.rect(0, 0, w, h - 4); g.clip();
    g.globalAlpha = .1; g.fillStyle = C.gold; g.fill(fills[0]); g.fillStyle = C.cerulean; g.fill(fills[1]); g.globalAlpha = 1;
    g.strokeStyle = chalk(C.gold); g.lineWidth = d < 6 ? 3 : 1.7; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(path);
    if (d < 5.5) {
      const n = Math.round(Math.pow(2, full));
      let pts = [[ox, y0], [ox + unit, y0]];
      for (let l = 0, dir = 1; l < full; l++, dir = -dir) {
        const out = [pts[0]];
        for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; out.push([(ax + bx) / 2 - (by - ay) * T * dir, (ay + by) / 2 + (bx - ax) * T * dir], pts[i]); }
        pts = out;
      }
      if (n) for (const [x, y] of pts) { disc(g, x, y, 6, C.board); disc(g, x, y, 4.2, C.ivory); }
    }
    if (zoom > 1.01) {
      const f = g.createLinearGradient(w - 90, 0, w, 0); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = f; g.fillRect(w - 90, 0, 90, h); g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    if (zoom > 1.01) text(g, `magnified ${group(Math.round(zoom))} times`, 12, h - 12, { size: 15 });
  }

  /* Distance of each certified base below 9.08309655350, on a logarithmic scale. */
  function plot(g, w, y0, h, small) {
    const L = 46, R = w - 16, T = y0 + 34, B = h - 28;
    const gap = v => (908309655350 - v) / 1e11, X = k => lerp(L, R, k / 44), Y = v => lerp(T, B, clamp(-Math.log10(gap(v)) / 11, -.02, 1));
    text(g, small ? 'distance below 9.08309655350' : 'distance of the certified base below 9.08309655350', L, y0 + 18, { size: small ? 14.5 : 16, color: C.ivory });
    [0, 3, 6, 9].forEach(e => { const y = lerp(T, B, e / 11); line(g, L, y, R, y, C.ivory, 1, .13); text(g, e ? `10⁻${'⁰¹²³⁴⁵⁶⁷⁸⁹'[e]}` : '1', L - 7, y, { size: 12.5, face: MONO, align: 'right', base: 'middle' }); });
    (small ? [0, 21, 32, 44] : [0, 8, 21, 32, 44]).forEach(k => text(g, k === 0 ? 's = 0' : String(k), X(k), h - 8, { size: 13, face: MONO, align: k === 0 ? 'left' : k === 44 ? 'right' : 'center' }));
    g.strokeStyle = chalk(C.gold); g.globalAlpha = .35; g.lineWidth = 1.4; g.beginPath(); BASES.forEach((v, k) => k ? g.lineTo(X(k), Y(v)) : g.moveTo(X(k), Y(v))); g.stroke(); g.globalAlpha = 1;
    BASES.forEach((v, k) => disc(g, X(k), Y(v), small ? 2.4 : 3.2, k <= Math.round(depth) ? C.gold : '#5B6679'));
    for (const [k, v, name] of PUBLISHED) {
      const x = X(k), y = Y(v), last = k === 44;
      if (!last) { line(g, x - 5, y - 5, x + 5, y + 5, C.crimson, 2.2); line(g, x - 5, y + 5, x + 5, y - 5, C.crimson, 2.2); }
      const val = last ? '9.08309655349' : k === 21 ? '9.083095' : '9.0830965';
      if (last) {
        text(g, val, X(33), B - 1, { size: 12.5, face: MONO, color: C.gold, align: 'right' });
        text(g, 'this paper', X(33), B - 18, { size: 14, color: C.gold, align: 'right' });
        continue;
      }
      const under = small && k === 21, al = small ? 'right' : 'left', tx = under ? x - 9 : small ? w - 2 : x + 9, ty = under ? y + 16 : y - 24;
      text(g, name, tx, ty, { size: 14, color: C.ivory, align: al });
      text(g, val, tx, ty + 16, { size: 12.5, face: MONO, color: C.ivory, align: al });
    }
    const k = clamp(depth, 0, 44), a = Math.floor(k), b = Math.min(44, a + 1), y = lerp(Y(BASES[a]), Y(BASES[b]), k - a), x = X(k);
    line(g, x, y, x, B + 4, C.gold, 1.4, .5); disc(g, x, y, 11, C.gold, .22); disc(g, x, y, 6, C.gold);
  }

  const input = $('ks');
  const sync = () => {
    const k = target = +input.value, v = BASES[k], full = baseText(v), last = baseText(BASES[44]);
    let same = 0; while (same < full.length && full[same] === last[same]) same++;
    $('ks-out').textContent = k; input.style.setProperty('--fill', `${k / .44}%`);
    input.setAttribute('aria-valuetext', `depth ${k}`);
    $('koch-m').textContent = group(2n ** BigInt(k));
    $('koch-lb').innerHTML = `<span class="locked">${full.slice(0, same)}</span><span class="loose">${full.slice(same)}</span>`;
    say($('koch-note'),
      k === 0 ? 'A single edge gives the plain double chain and its base 8.'
      : k < 6 ? `${2 ** k + 1} points. The region above this chain alone has ${group(ABOVE[k])} triangulation${ABOVE[k] === '1' ? '' : 's'}.`
      : k <= 8 ? `${2 ** k + 1} points, with both polynomials known exactly.`
      : k === 21 ? 'Depth used in [RW2023], which states 9.083095.'
      : k === 32 ? 'Depth used in [Tir2026-111a], which states 9.0830965.'
      : k === 44 ? 'C₁₁₁ > 9,083,096,553 / 1,000,000,000, with 9.08309655349 to eleven digits.'
      : 'Gold digits agree with the final bound.');
    s.touch();
  };
  koch.go = k => { input.value = k; sync(); };
  input.addEventListener('input', sync); sync();
}

/* ---------- planted errors ---------- */
{
  class Rejected extends Error {}
  const need = (ok, msg) => { if (!ok) throw new Rejected(msg); };
  const bitlen = x => BigInt(x.toString(2).length);
  const sum = a => a.reduce((x, y) => x + y, 0n);

  /* Checkpoints of the certified recursion: 2^e * sum is a lower bound for the two witness sums. */
  const WITNESS = {
    21: { eU: 1365373n, sU: 68636353907468n, eL: 1115837n, sL: 2094475477104818818n },
    44: { eU: 9360789511853n, sU: 2717834288056107008n, eL: 11454007342543n, sL: 2083596661447279182883979264n },
  };
  const K8_DIGEST = '4507cc09e445f883833bc9ea813bf08263f75eebd40c391d2e2d9ef8a464eefc';

  /* Is (2^s-th power of) the witness strictly above num/den? The right side is rounded up at every squaring. */
  function checkTarget(s, num, den, P = 240n) {
    const { eU, sU, eL, sL } = WITNESS[s], lhs = sU * sL, le = 2n * 2n ** BigInt(s) + eU + eL;
    let f = -P, u = ((num << P) + den - 1n) / den;
    for (let i = 0; i < s; i++) {
      const sq = u * u, sh = bitlen(sq) > P ? bitlen(sq) - P : 0n;
      u = (sq + (1n << sh) - 1n) >> sh; f = 2n * f + sh;
    }
    const top = le + bitlen(lhs), other = f + bitlen(u);
    if (top - 1n >= other) return true;
    if (top <= other - 1n) return false;
    const d = le - f;
    return d >= 0n ? (lhs << d) > u : lhs > (u << -d);
  }

  /* Upper and lower triangulation polynomials of K_s by the literal dynamic program. */
  const mul = (A, B) => { const r = Array(A.length + B.length).fill(0n); A.forEach((a, i) => B.forEach((b, j) => { r[i + j] += a * b; })); return r; };
  function join(T, broken = false) {
    const n = T.length, dp = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0n)), out = mul(T, T);
    for (let l = n - 1; l >= 0; l--) for (let r = n - 1; r >= 0; r--) dp[l][r] = T[n - 1 - l] * T[n - 1 - r] + dp[l + 1][r] + (broken ? 0n : dp[l][r + 1]);
    for (let l = 0; l < n; l++) for (let r = 0; r < n; r++) out[2 * n - l - r - 1] += dp[l][r];
    return out;
  }
  /* The same polynomial from the one-dimensional identity. */
  function identity(T) {
    const n = T.length, B = T.map((_, u) => T[n - 1 - u] << BigInt(u)), BB = mul(B, B).slice(0, 2 * n - 1);
    const suf = Array(2 * n).fill(0n); for (let i = 2 * n - 2; i >= 0; i--) suf[i] = suf[i + 1] + BB[i];
    const C2 = Array.from({ length: 2 * n }, () => Array(2 * n).fill(0n));
    for (let i = 0; i < 2 * n; i++) { C2[i][0] = 1n; for (let j = 1; j <= i; j++) C2[i][j] = C2[i - 1][j - 1] + C2[i - 1][j]; }
    const H = Array(n).fill(0n);
    for (let u = 1; u < n; u++) { let a = 0n; for (let l = 0; l < n; l++) a += B[l] * (C2[l + u - 1][u - 1] << BigInt(2 * n - 1 - l - u)); H[u] = H[u - 1] + a; }
    const out = Array(2 * n).fill(0n);
    for (let S = 0; S < 2 * n; S++) {
      let v = (S ? BB[S - 1] << BigInt(2 * n - 1) : 0n) + (suf[S] << BigInt(2 * n - 2));
      for (let u = 1; u < n - S; u++) v -= B[S + u] * H[u];
      out[2 * n - 1 - S] = v >> BigInt(2 * n - 2 + S);
    }
    return out;
  }
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  let polys = null;
  const chains = () => {
    if (!polys) { polys = [[[1n], [1n]]]; for (let s = 0; s < 8; s++) polys.push([join(polys[s][1]), mul(polys[s][0], polys[s][0])]); }
    return polys;
  };

  const validate = (n, d, c) => {
    need(n % d === 0, 'd must divide n');
    need(c.length * d <= n, 'support exceeds n');
    for (const v of c) need(v >= 0n, 'all entries of c must be nonnegative');
  };
  /* Entrywise: c[u div d] * 2^e must not exceed the exact tilted coefficient. */
  function below(n, d, e, c, exact) {
    validate(n, d, c);
    for (let u = 0; u < c.length * d; u++) {
      const v = c[Math.floor(u / d)], T = exact[n - 1 - u], sh = BigInt(e + n - 1 - u);
      need(sh >= 0n ? (v << sh) <= T : v <= (T << -sh), `lower bound exceeds the exact coefficient at u = ${u}`);
    }
  }
  const isqrt = n => { let x = 1n << (bitlen(n) + 1n >> 1n); for (;;) { const y = x + n / x >> 1n; if (y >= x) return x; x = y; } };
  /* Integer upper bounds, scaled by 2^F, for P(Bin(l + u, 1/2) <= u - 1). */
  function hoeffding(l, u, F) {
    need(l > u && u >= 1n, 'the tail bound requires l > u >= 1');
    const num = 32n * (l + u), den = num + (l - u + 2n) ** 2n, m = (1n << 64n) - 1n;
    let r = ((num << 64n) + den - 1n) / den; for (let i = 0; i < 4; i++) r = r * r + m >> 64n;
    const v = r + (1n << 64n - F) - 1n >> 64n - F, half = 1n << F - 1n;
    return v < half ? v : half;
  }
  function leftBand(l, u, F) {
    const half = 1n << F - 1n, d = u - 1n - l; if (d === 0n) return half;
    const den = 2n * isqrt(3n * u - 2n), v = half + ((d << F) + den - 1n) / den, one = 1n << F;
    return v < one ? v : one;
  }
  function dominance(list, cut = 0n) {
    let n = 0;
    const tail = (l, u) => { let c = 1n, s = 1n; for (let j = 1n; j < u; j++) { c = c * (l + u - j + 1n) / j; s += c; } return s; };
    for (const F of list) for (const u of [1n, 2n, 3n, 5n, 10n, 25n, 60n]) {
      for (const l of [u + 1n, u + 2n, u + 5n, u + 15n, 2n * u + 1n]) { n++; need((hoeffding(l, u, F) - cut) << l + u >= tail(l, u) << F, `tail bound too small at l = ${l}, u = ${u}, F = ${F}`); }
      if (u > 1n) for (const l of [0n, u / 2n, u - 2n, u - 1n]) { n++; need((leftBand(l, u, F) - cut) << l + u >= tail(l, u) << F, `left-band bound too small at l = ${l}, u = ${u}, F = ${F}`); }
    }
    return n;
  }
  /* Squaring a coefficient list by packing it into one integer; each lane must hold its sum. */
  function packed(a, lane) {
    const top = a.reduce((x, y) => x > y ? x : y, 0n);
    need(top * top * BigInt(a.length) < 1n << lane, `Kronecker lane overflow: a coefficient can reach 2^${bitlen(top * top * BigInt(a.length)) - 1n}, the lane holds ${lane} bits`);
  }

  const T44 = [9083096553n, 1000000000n];
  const CASES = [
    { id: 'NC1', name: 'A target set too high', stage: 5, ask: 'Twin-K₄₄ witness > 9.08309659 ?', run: () => checkTarget(44, 908309659n, 100000000n) },
    { id: 'NC2', name: 'A broken recurrence', stage: 3, ask: 'Drop DP[l][r+1] at K₅, then compare with the 1D identity.', run: () => { const T = chains()[5][1]; need(same(join(T, true), identity(T)), 'the dynamic program disagrees with the 1D identity'); return true; } },
    { id: 'NC3', name: 'A negative coefficient', stage: 5, ask: 'Doubling step on c = [1, −1, 2, 1].', run: () => { validate(4, 1, [1n, -1n, 2n, 1n]); return true; } },
    { id: 'NC4', name: 'Blocks that do not fit', stage: 5, ask: 'State with n = 16 in blocks of d = 3.', run: () => { validate(16, 3, [1n, 1n, 1n]); return true; } },
    { id: 'NC5', name: 'A shorter chain', stage: 5, ask: 'Twin-K₂₁ witness > 9.083096553 ?', run: () => checkTarget(21, ...T44) },
    { id: 'NC6', name: 'A tail bound outside its domain', stage: 4, ask: 'Hoeffding bound at l = 10, u = 10.', run: () => { hoeffding(10n, 10n, 36n); return true; } },
    { id: 'NC7', name: 'A tail bound one unit low', stage: 4, ask: 'Subtract 2⁻³⁶ from every bound, compare with exact fractions.', run: () => { dominance([36n], 1n); return true; } },
    { id: 'NC8', name: '64-bit Kronecker overflow', stage: 5, ask: 'Square [2³², 2³²] in 64-bit lanes.', run: () => { packed([1n << 32n, 1n << 32n], 64n); return true; } },
    { id: 'NC9', name: 'Rounding up instead of down', stage: 3, ask: 'Coarsen K₆ with max in place of min.', run: () => {
      const T = chains()[6][0], c = T.map((_, u) => T[63 - u] << BigInt(u));
      below(64, 2, -63, Array.from({ length: 32 }, (_, j) => c[2 * j] > c[2 * j + 1] ? c[2 * j] : c[2 * j + 1]), T); return true; } },
    { id: 'NC10', name: 'A tampered SHA-256', stage: 3, ask: 'Replace the digest of the K₈ polynomial by zeros.', run: async () => {
      const got = await sha256(chains()[8][0].join(',')); need(got === '0'.repeat(64), `digest mismatch at s = 8: computed ${got ? got.slice(0, 16) : 'none'}…, certificate says 0000000000000000…`); return true; } },
  ];
  const GENUINE = { id: 'OK', name: 'The certificate as released', stage: 7 };

  async function genuine() {
    const log = [];
    log.push(['1  Syntax tree', 'the script audits its own source when it runs in Python']);
    need(T44[0] * 2000000n > 18166193n * T44[1], 'target does not exceed 9.0830965'); log.push(['2  Certificate', '9083096553/1000000000 > 18166193/2000000']);
    const P = chains(); for (let s = 0; s < 8; s++) need(same(P[s + 1][0], identity(P[s][1])), `identity fails at s = ${s + 1}`);
    const d = await sha256(P[8][0].join(',')); need(!d || d === K8_DIGEST, 'digest mismatch at s = 8');
    log.push(['3  Exact K₀ to K₈', `two formulas agree at every step${d ? `, SHA-256 of K₈ is ${d.slice(0, 12)}…` : ''}`]);
    log.push(['4  Binomial tails', `${dominance([42n, 46n, 52n])} bounds hold against exact fractions, F = 42, 46, 52`]);
    need(checkTarget(44, ...T44), 'target not certified'); need(checkTarget(44, 908309655349n, 10n ** 11n), 'eleven digits not certified'); need(checkTarget(21, 9083095n, 1000000n), 'K₂₁ does not reproduce 9.083095');
    log.push(['5  Twin-K₄₄', 'checkpoint sums exceed 9.083096553 and 9.08309655349']);
    let caught = 0; for (const c of CASES) { try { if (!(await c.run())) caught++; } catch (e) { if (!(e instanceof Rejected)) throw e; caught++; } }
    need(caught === 10, 'a planted error passed'); log.push(['6  Planted errors', `${caught} of 10 rejected`]);
    return log;
  }

  /* --- the six gates --- */
  const NAMES = ['Syntax tree', 'Certificate', 'Exact DP', 'Tails', 'Recursion', 'Errors'];
  const show = { stage: 7, x: 0, fail: false, ran: false };
  const s = new Surface('gates', (g, w, h, t, dt) => {
    const narrow = w < 640, cols = narrow ? 3 : 6, goal = show.ran ? Math.min(show.stage, 6) : 0;
    show.x = still.matches ? goal : Math.min(goal, show.x + dt * 4.2);
    const cw = w / cols, rh = narrow ? h / 2 : h, r = Math.min(cw * .3, narrow ? 34 : 46);
    const spot = k => { const row = narrow && k > 2 ? 1 : 0, c = row ? 5 - k : k; return [cw * ((narrow ? c : k) + .5), row * rh + rh * .42]; };
    for (let k = 0; k < 5; k++) { const [a, b] = spot(k), [c, d] = spot(k + 1), len = Math.hypot(c - a, d - b), ux = (c - a) / len, uy = (d - b) / len, lead = uy ? r + 34 : r + 6; line(g, a + ux * lead, b + uy * lead, c - ux * (r + 6), d - uy * (r + 6), k + 2 <= show.x ? C.viridian : C.ivory, 1.8, k + 2 <= show.x ? .9 : .3); }
    for (let k = 0; k < 6; k++) {
      const [x, y] = spot(k), here = show.x >= k + 1, bad = show.fail && here && k + 1 === show.stage, ink = bad ? C.crimson : here ? C.viridian : C.ivory;
      g.globalAlpha = here ? 1 : .55; g.strokeStyle = chalk(ink); g.lineWidth = bad ? 3.4 : 2;
      g.beginPath(); g.roundRect(x - r, y - r, r * 2, r * 2, 5); g.stroke();
      g.save(); g.translate(x, y); g.scale(r / 46, r / 46); glyph(g, k, ink); g.restore();
      if (bad) { line(g, x - r - 8, y - r - 8, x + r + 8, y + r + 8, C.crimson, 4); line(g, x + r + 8, y - r - 8, x - r - 8, y + r + 8, C.crimson, 4); }
      g.globalAlpha = 1;
      text(g, `${k + 1}  ${NAMES[k]}`, x, y + r + 22, { size: narrow ? 14.5 : 17, color: here ? ink : C.prose, align: 'center' });
    }
    return show.x < goal;
  });
  function glyph(g, k, ink) {
    g.strokeStyle = chalk(ink); g.fillStyle = ink; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
    const poly = (...p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
    const dot = (x, y, r = 4) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    if (k === 0) { poly([0, -24], [-18, 0], [-26, 24]); poly([-18, 0], [-8, 24]); poly([0, -24], [18, 0], [10, 24]); poly([18, 0], [27, 24]); [[0, -24], [-18, 0], [18, 0], [-26, 24], [-8, 24], [10, 24], [27, 24]].forEach(p => dot(...p)); }
    if (k === 1) { poly([-26, 0], [26, 0]); poly([-18, -20], [18, -20]); poly([-18, -10], [8, -10]); poly([-18, 12], [18, 12]); poly([-18, 22], [2, 22]); }
    if (k === 2) { for (let i = -1; i < 3; i++) { const u = i * 16 - 8; g.globalAlpha *= .5; poly([u, -24], [u, 24]); poly([-24, u], [24, u]); g.globalAlpha *= 2; } poly([-24, 24], [-24, 8], [-8, 8], [-8, -8], [8, -8], [8, -24], [24, -24]); }
    if (k === 3) { g.beginPath(); for (let i = -28; i <= 28; i += 2) { const y = 22 - 44 * Math.exp(-i * i / 170); i > -28 ? g.lineTo(i, y) : g.moveTo(i, y); } g.stroke(); poly([-28, 24], [28, 24]); poly([-11, 24], [-11, 2]); }
    if (k === 4) { const q = [[-27, 6], [-9, 6], [0, 21], [9, 6], [27, 6]]; poly(...q); q.forEach(p => dot(...p, 3.4)); poly([-13, -20], [13, -20]); poly([7, -26], [13, -20], [7, -14]); }
    if (k === 5) for (let i = 0; i < 10; i++) { const x = (i % 5 - 2) * 12, y = i < 5 ? -10 : 10; poly([x - 3.5, y - 5], [x + 3.5, y + 5]); poly([x + 3.5, y - 5], [x - 3.5, y + 5]); }
  }

  const list = $('nc-list'), verdict = $('nc-verdict'), out = $('nc-log');
  const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let turnId = 0;
  async function examine(c, quiet) {
    const id = ++turnId;
    for (const b of list.children) b.setAttribute('aria-pressed', String(b.dataset.id === c.id));
    let log = '', head = '', fail = false;
    if (c === GENUINE) {
      const rows = await genuine().catch(e => { fail = true; return [['', e.message]]; });
      head = fail ? 'Rejected.' : 'Accepted. Every check passes, and all ten planted errors are caught.';
      log = rows.map(([a, b]) => `<i class="is-good">${esc(a.padEnd(20))}</i>${esc(b)}`).join('\n');
    } else {
      let ok = false, msg = '';
      try { ok = await c.run(); msg = ok ? 'true' : 'false: the inequality does not hold'; }
      catch (e) { if (!(e instanceof Rejected)) throw e; msg = e.message; }
      fail = !ok;
      head = ok ? `${c.id} was not caught.` : `Rejected by a check of stage ${c.stage}, ${['syntax tree', 'certificate', 'exact DP', 'binomial tails', 'recursion'][c.stage - 1]}.`;
      log = `${esc(c.ask)}\n\n<i class="${ok ? 'is-good' : 'is-bad'}">${esc(msg)}</i>`;
    }
    if (id !== turnId) return;
    show.stage = c.stage; show.fail = fail; show.x = 0; show.ran = true; s.touch();
    say(verdict, head); out.innerHTML = log;
    if (!quiet && !wide.matches) $('gates').scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
  }
  for (const c of [GENUINE, ...CASES]) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.id = c.id; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<code>${c === GENUINE ? 'valid' : c.id}</code><span>${c.name}</span>`;
    b.addEventListener('click', () => examine(c)); list.append(b);
  }
  s.onshow = () => { s.onshow = null; examine(GENUINE, true); };

  $('own').addEventListener('submit', e => {
    e.preventDefault();
    const box = $('own-in'), m = /^\s*(\d{1,4})(?:[.](\d{1,16}))?\s*$/.exec(box.value);
    box.setAttribute('aria-invalid', String(!m)); turnId++;
    for (const b of list.children) b.setAttribute('aria-pressed', 'false');
    if (!m) { say(verdict, 'Enter a decimal such as 9.0830965, with at most 16 digits after the point.'); out.textContent = ''; return; }
    const frac = m[2] || '', num = BigInt(m[1] + frac), den = 10n ** BigInt(frac.length), ok = num === 0n || checkTarget(44, num, den);
    show.stage = 5; show.fail = !ok; show.x = 0; show.ran = true; s.touch();
    say(verdict, ok ? `Certified: C₁₁₁ > ${m[1]}${frac && '.' + frac}.` : `Not certified. The Twin-K₄₄ witness does not reach ${m[1]}${frac && '.' + frac}.`);
    out.innerHTML = `Twin-K₄₄ witness > ${group(num)} / ${group(den)} ?\n\n<i class="${ok ? 'is-good' : 'is-bad'}">${ok ? 'true' : 'false: the inequality does not hold'}</i>`;
  });
}

/* ---------- page: bar, margin rule, lessons ---------- */
{
  const bar = document.querySelector('.bar'), rule = document.querySelector('.rule'), lit = $('rule-lit');
  const links = [...document.querySelectorAll('.bar nav a')], parts = links.map(a => document.querySelector(a.hash));
  let queued = false;
  const onScroll = () => {
    queued = false;
    bar.classList.toggle('is-solid', scrollY > innerHeight * .6);
    lit.style.setProperty('--p', still.matches ? 1 : clamp((innerHeight * .62 - rule.getBoundingClientRect().top) / 1821.8, 0, 1));
    let on = -1; parts.forEach((p, i) => { if (p.getBoundingClientRect().top < innerHeight * .4) on = i; });
    links.forEach((a, i) => i === on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } };
  addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue); onScroll();

  const apply = step => step.dataset.s ? koch.go(+step.dataset.s) : lift.go(+step.dataset.d0, +step.dataset.d1);
  for (const lesson of document.querySelectorAll('.lesson')) {
    const steps = [...lesson.querySelectorAll('.step')], board = lesson.querySelector('.board');
    const mark = step => steps.forEach(x => x.classList.toggle('is-on', x === step));
    /* On wide screens the board follows the paragraph being read; dragging a slider still works at any time. */
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting && wide.matches) { mark(e.target); apply(e.target); } }, { rootMargin: '-48% 0px -48% 0px' });
    for (const step of steps) {
      io.observe(step);
      step.querySelector('.set').addEventListener('click', () => { mark(step); apply(step); if (!wide.matches) board.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' }); });
    }
  }
}
})();
