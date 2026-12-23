// Springs and bezier curves, the same maths as ../../blotion/time.blood.
const cube = (a, b, t) => { const u = 1 - t; return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t; };
export const bezierAt = (x1, y1, x2, y2, t) => {
  if (t <= 0) return 0; if (t >= 1) return 1; if (x1 === y1 && x2 === y2) return t;
  let u = t;
  for (let i = 0; i < 8; i++) { const e = cube(x1, x2, u) - t; if (Math.abs(e) < 1e-10) return cube(y1, y2, u); const s = 3 * (1 - u) ** 2 * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2); if (Math.abs(s) < 1e-6) break; u -= e / s; }
  let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { u = (lo + hi) / 2; if (cube(x1, x2, u) < t) lo = u; else hi = u; }
  return cube(y1, y2, u);
};
const raw = ({mass = 1, damping = 10, stiffness = 100, clamp = false}, s) => {
  if (s <= 0) return 0;
  const w = Math.sqrt(stiffness / mass), z = damping / (2 * Math.sqrt(stiffness * mass)); let x;
  if (z < 1) { const d = w * Math.sqrt(1 - z * z); x = 1 - Math.exp(-z * w * s) * (((z * w) / d) * Math.sin(d * s) + Math.cos(d * s)); } else x = 1 - Math.exp(-w * s) * (1 + w * s);
  return clamp && x > 1 ? 1 : x;
};
const known = new Map();
export const springLength = (k, fps) => {
  const key = `${k.mass}|${k.damping}|${k.stiffness}|${k.clamp}|${k.rest}|${fps}`; let last = known.get(key); if (last !== undefined) return last;
  last = 0; let calm = 0; const rest = k.rest ?? 0.005;
  for (let n = 0; calm < 60 && n < 100000; n++) if (Math.abs(raw(k, n / fps) - 1) >= rest) { last = n + 1; calm = 0; } else calm++;
  known.set(key, last); return last;
};
export const springAt = (k, frame, fps) => {
  let t = frame; const natural = k.frames || k.reverse ? springLength(k, fps) : 0, whole = k.frames || natural, delay = k.delay ?? 0;
  if (k.reverse) t = whole - t + delay; else t -= delay;
  if (k.frames) { if (t > whole) return 1; t = (t * natural) / k.frames; }
  return raw(k, t / fps);
};
