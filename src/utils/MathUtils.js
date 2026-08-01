export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function inverseLerp(a, b, v) { return a === b ? 0 : (v - a) / (b - a); }

// Frame-rate-independent exponential smoothing ("damping"), see Game Programming Gems / Freya Holmer.
export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

// Shortest signed angular difference (to - from), wrapped to [-PI, PI].
// JS's `%` keeps the sign of its left operand (unlike mathematical modulo),
// so this needs an explicit second wrap rather than a single `% (2*PI)`.
export function angleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  else if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function dampAngle(current, target, lambda, dt) {
  const delta = angleDelta(current, target);
  return current + delta * (1 - Math.exp(-lambda * dt));
}

export function randRange(min, max) { return min + Math.random() * (max - min); }
export function randInt(min, max) { return Math.floor(randRange(min, max + 1)); }
export function choice(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Deterministic small hash noise (not a full Perlin implementation, but enough
// for stylized terrain variation / dust particle jitter without extra deps).
export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function valueNoise2D(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
