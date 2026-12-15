// Small, dependency-free math for scroll-driven motion.
// Everything visual is a pure function of a progress value (deterministic, scrubbable):
// the rule from bang-motion's timeline work and Remotion's interpolate().

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const range = (v, a, b) => clamp((v - a) / (b - a));
export const smooth = (t) => t * t * (3 - 2 * t);

// manim's double_smooth: two smooth halves, so long transitions breathe in the middle
export const doubleSmooth = (t) => (t < 0.5 ? 0.5 * smooth(2 * t) : 0.5 * (1 + smooth(2 * t - 1)));

// The one easing curve used across the page, cubic-bezier(0.22, 1, 0.36, 1)
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = sx(t) - x;
      const d = dx(t);
      if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    return sy(clamp(t));
  };
}
export const easeOut = bezier(0.22, 1, 0.36, 1);
export const easeIn = (t) => t * t * t; // fast exits

// Enter slowly, leave quickly (asymmetric in/out, after bang-motion's anti-slide rules)
// Returns 0..1 visibility for a window [a,b] with entry length ein and exit length eout.
export function windowed(p, a, b, ein = 0.06, eout = 0.035) {
  if (p < a || p > b) return 0;
  const i = easeOut(range(p, a, a + ein));
  const o = 1 - easeIn(range(p, b - eout, b));
  return Math.min(i, o);
}

// Perceptual scale: interpolate zoom in log space so it feels even (Remotion's perceptual-scale).
export const perceptualScale = (from, to, t) => Math.exp(lerp(Math.log(from), Math.log(to), t));

// A follower that keeps its velocity when the target moves (the idea behind ola),
// implemented as a critically damped spring. Smooths wheel steps without hijacking scroll.
export class Follower {
  constructor(value = 0, response = 0.12) {
    this.value = value; this.velocity = 0; this.target = value; this.response = response;
  }
  set(target) { this.target = target; }
  jump(v) { this.value = this.target = v; this.velocity = 0; }
  step(dt) {
    const w = 2 / this.response;
    const x = w * dt;
    const k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = this.value - this.target;
    const temp = (this.velocity + w * change) * dt;
    this.velocity = (this.velocity - w * temp) * k;
    this.value = this.target + (change + temp) * k;
    if (Math.abs(this.value - this.target) < 1e-5 && Math.abs(this.velocity) < 1e-5) {
      this.value = this.target; this.velocity = 0;
    }
    return this.value;
  }
  get settled() { return this.value === this.target && this.velocity === 0; }
}

// ---------- Projective geometry ----------
// Solve the 3x3 homography mapping 4 source points to 4 destination points.
function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  return [...solve(A, b), 1]; // row-major 3x3
}
export function invert3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const s = 1 / det;
  return [
    A * s, -(b * i - c * h) * s, (b * f - c * e) * s,
    B * s, (a * i - c * g) * s, -(a * f - c * d) * s,
    C * s, -(a * h - b * g) * s, (a * e - b * d) * s,
  ];
}
export function apply3(m, x, y) {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}
export const lerpPts = (A, B, t) => A.map((p, i) => [lerp(p[0], B[i][0], t), lerp(p[1], B[i][1], t)]);

// ---------- Light ----------
// Blackbody colour temperature to linear Rec.709 RGB.
// Coefficients from Blender's colormanagement.cc (blackbody_temperature_to_rec709).
const BR = [[1.61919106e3, -2.05010916e-3, 5.02995757], [2.48845471e3, -1.11330907e-3, 3.22621544], [3.34143193e3, -4.86551192e-4, 1.76486769], [4.09461742e3, -1.27446582e-4, 0.725731635], [4.67028036e3, 2.91258199e-5, 0.126703442], [4.59509185e3, 2.87495649e-5, 0.15034502], [3.7871745e3, 9.35907826e-6, 0.399075871]];
const BG = [[-4.88999748e2, 6.04330754e-4, -7.55807526e-2], [-7.55994277e2, 3.16730098e-4, 0.478306139], [-1.02363977e3, 1.2022347e-4, 0.936662319], [-1.26571316e3, 4.87340896e-6, 1.27054498], [-1.42529332e3, -4.01150431e-5, 1.43972784], [-1.17554822e3, -2.16378048e-5, 1.30408023], [-5.00799571e2, -4.59832026e-6, 1.09098763]];
const BB = [[5.96945309e-11, -4.85742887e-8, -9.70622247e-5, -4.07936148e-3], [2.40430366e-11, 5.55021075e-8, -1.98503712e-4, 2.89312858e-2], [-1.40949732e-11, 1.89878968e-7, -3.56632824e-4, 9.10767778e-2], [-3.61460868e-11, 2.84822009e-7, -4.93211319e-4, 0.15672344], [-1.97075738e-11, 1.75359352e-7, -2.50542825e-4, -2.22783266e-2], [-1.61997957e-13, -1.64216008e-8, 3.86216271e-4, -0.738077418], [6.72650283e-13, -2.73078809e-8, 4.24098264e-4, -0.752335691]];
export function blackbody(t) {
  const i = t >= 6365 ? 6 : t >= 3315 ? 5 : t >= 1902 ? 4 : t >= 1449 ? 3 : t >= 1167 ? 2 : t >= 965 ? 1 : 0;
  const r = BR[i], g = BG[i], b = BB[i];
  const ti = 1 / t;
  const rgb = [r[0] * ti + r[1] * t + r[2], g[0] * ti + g[1] * t + g[2], ((b[0] * t + b[1]) * t + b[2]) * t + b[3]];
  const m = Math.max(...rgb);
  return rgb.map((v) => Math.max(0, v / m)); // normalised so brightness is set separately
}

export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const hexToLinear = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => srgbToLinear(v / 255));
};
export const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
};

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
