// SVG paths: reading, measuring and changing them. The same work as ../../blotion/path.blood, for scripts.
const COUNT = {m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0};
export const parse = (d) => {
  const o = [], re = /([a-zA-Z])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g; let c = null, a = [], flags = null;
  // The two flags of an arc may be written without spaces.
  const text = String(d).replace(/[aA][^a-zA-Z]*/g, (s) => { flags = s.slice(1).match(/-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []; if (flags.length % 7 === 0) return s; const out = []; let r = s.slice(1), k = 0; while ((r = r.replace(/^[\s,+]+/, ''))) { const m = k % 7 === 3 || k % 7 === 4 ? /^[01]/.exec(r) : /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(r); if (!m) break; out.push(m[0]); r = r.slice(m[0].length); k++; } return s[0] + out.join(' '); });
  for (const m of text.matchAll(re)) {
    if (m[1]) { c = m[1]; a = []; if (c === 'z' || c === 'Z') o.push({type: c}); continue; }
    a.push(+m[2]);
    const n = COUNT[c?.toLowerCase()]; if (!n || a.length < n) continue;
    const t = c.toLowerCase();
    o.push(t === 'h' ? {type: c, x: a[0]} : t === 'v' ? {type: c, y: a[0]} : t === 'c' ? {type: c, cp1x: a[0], cp1y: a[1], cp2x: a[2], cp2y: a[3], x: a[4], y: a[5]} : t === 's' || t === 'q' ? {type: c, cpx: a[0], cpy: a[1], x: a[2], y: a[3]} : t === 'a' ? {type: c, rx: a[0], ry: a[1], xAxisRotation: a[2], largeArcFlag: !!a[3], sweepFlag: !!a[4], x: a[5], y: a[6]} : {type: c, x: a[0], y: a[1]});
    a = []; if (c === 'm') c = 'l'; else if (c === 'M') c = 'L';
  }
  return o;
};
const order = {m: ['x', 'y'], l: ['x', 'y'], t: ['x', 'y'], h: ['x'], v: ['y'], c: ['cp1x', 'cp1y', 'cp2x', 'cp2y', 'x', 'y'], s: ['cpx', 'cpy', 'x', 'y'], q: ['cpx', 'cpy', 'x', 'y'], a: ['rx', 'ry', 'xAxisRotation', 'largeArcFlag', 'sweepFlag', 'x', 'y'], z: []};
export const write = (l) => l.map((i) => [i.type, ...order[i.type.toLowerCase()].map((k) => Number(i[k]))].join(' ')).join(' ');
// Every step counted from the corner instead of from the last point.
export const absolute = (l) => {
  let x = 0, y = 0, sx = 0, sy = 0;
  return l.map((i) => {
    const t = i.type, r = t === t.toLowerCase(), o = {...i, type: t.toUpperCase()};
    if (r) { for (const k of ['x', 'cp1x', 'cp2x', 'cpx']) if (o[k] !== undefined) o[k] += x; for (const k of ['y', 'cp1y', 'cp2y', 'cpy']) if (o[k] !== undefined) o[k] += y; }
    if (o.type === 'Z') { x = sx; y = sy; } else { x = o.x ?? x; y = o.y ?? y; if (o.type === 'M') { sx = x; sy = y; } }
    return o;
  });
};
const arc = (x0, y0, i) => {
  let {rx, ry} = i; const {x, y, largeArcFlag: big, sweepFlag: cw} = i; rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry || (x === x0 && y === y0)) return [{type: 'L', x, y}];
  const f = (i.xAxisRotation * Math.PI) / 180, c = Math.cos(f), s = Math.sin(f), dx = (x0 - x) / 2, dy = (y0 - y) / 2, a = c * dx + s * dy, b = -s * dx + c * dy, l = (a * a) / (rx * rx) + (b * b) / (ry * ry);
  if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const k = (big === cw ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * b * b - ry * ry * a * a) / (rx * rx * b * b + ry * ry * a * a))), u = (k * rx * b) / ry, v = (-k * ry * a) / rx, cx = c * u - s * v + (x0 + x) / 2, cy = s * u + c * v + (y0 + y) / 2;
  const t0 = Math.atan2((b - v) / ry, (a - u) / rx); let d = Math.atan2((-b - v) / ry, (-a - u) / rx) - t0;
  if (cw && d < 0) d += 2 * Math.PI; if (!cw && d > 0) d -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-9)), h = d / n, q = (4 / 3) * Math.tan(h / 4), o = [], at = (e, g) => [cx + c * rx * e - s * ry * g, cy + s * rx * e + c * ry * g];
  for (let j = 0; j < n; j++) { const p = t0 + j * h, e = p + h, [ax, ay] = at(Math.cos(p) - q * Math.sin(p), Math.sin(p) + q * Math.cos(p)), [bx, by] = at(Math.cos(e) + q * Math.sin(e), Math.sin(e) - q * Math.cos(e)), [ex, ey] = j === n - 1 ? [x, y] : at(Math.cos(e), Math.sin(e)); o.push({arc: true, type: 'C', cp1x: ax, cp1y: ay, cp2x: bx, cp2y: by, x: ex, y: ey}); }
  return o;
};
// Only moves, lines, curves and closes.
export const reduce = (l) => {
  const o = []; let x = 0, y = 0, sx = 0, sy = 0, last = '', px = 0, py = 0;
  for (const i of absolute(l)) {
    const t = i.type; let r;
    if (t === 'M' || t === 'L') r = [i]; else if (t === 'H') r = [{type: 'L', x: i.x, y}]; else if (t === 'V') r = [{type: 'L', x, y: i.y}]; else if (t === 'C') r = [i];
    else if (t === 'S') r = [{type: 'C', cp1x: last === 'C' ? 2 * x - px : x, cp1y: last === 'C' ? 2 * y - py : y, cp2x: i.cpx, cp2y: i.cpy, x: i.x, y: i.y}];
    else if (t === 'Q' || t === 'T') { const qx = t === 'Q' ? i.cpx : last === 'Q' ? 2 * x - px : x, qy = t === 'Q' ? i.cpy : last === 'Q' ? 2 * y - py : y; r = [{type: 'C', cp1x: x + (2 / 3) * (qx - x), cp1y: y + (2 / 3) * (qy - y), cp2x: i.x + (2 / 3) * (qx - i.x), cp2y: i.y + (2 / 3) * (qy - i.y), x: i.x, y: i.y}]; px = qx; py = qy; }
    else if (t === 'A') r = arc(x, y, i); else r = [i];
    o.push(...r);
    if (t === 'Z') { x = sx; y = sy; last = ''; continue; }
    const e = r[r.length - 1];
    if (t === 'C' || t === 'S') { px = e.cp2x; py = e.cp2y; last = 'C'; } else last = t === 'Q' || t === 'T' ? 'Q' : '';
    x = e.x; y = e.y; if (t === 'M') { sx = x; sy = y; }
  }
  return o;
};

// Five-point Gauss on halves until it stops changing: the length of a curve.
const GX = [0, 0.5384693101056831, -0.5384693101056831, 0.906179845938664, -0.906179845938664], GW = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];
const speed = (p, t) => { const u = 1 - t, a = 3 * u * u, b = 6 * u * t, c = 3 * t * t; return Math.hypot(a * (p[2] - p[0]) + b * (p[4] - p[2]) + c * (p[6] - p[4]), a * (p[3] - p[1]) + b * (p[5] - p[3]) + c * (p[7] - p[5])); };
const span = (p, a, b) => { const h = (b - a) / 2, m = (a + b) / 2; let s = 0; for (let i = 0; i < 5; i++) s += GW[i] * speed(p, m + h * GX[i]); return s * h; };
const curve = (p, a, b, whole = span(p, a, b), deep = 0) => { const m = (a + b) / 2, l = span(p, a, m), r = span(p, m, b); return deep > 12 || Math.abs(l + r - whole) < 1e-7 ? l + r : curve(p, a, m, l, deep + 1) + curve(p, m, b, r, deep + 1); };
const on = (p, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return {x: a * p[0] + b * p[2] + c * p[4] + d * p[6], y: a * p[1] + b * p[3] + c * p[5] + d * p[7]}; };

const known = new Map();
export class Path {
  constructor(d) {
    const old = known.get(d); if (old) return old;
    this.list = parse(d); this.steps = reduce(this.list); this.parts = []; let x = 0, y = 0, sx = 0, sy = 0, at = 0;
    this.steps.forEach((i, n) => {
      if (i.type === 'M') { x = sx = i.x; y = sy = i.y; if (!this.parts.length) this.first = {x, y}; return; }
      const p = i.type === 'C' ? [x, y, i.cp1x, i.cp1y, i.cp2x, i.cp2y, i.x, i.y] : i.type === 'Z' ? [x, y, sx, sy] : [x, y, i.x, i.y], len = p.length === 8 ? curve(p, 0, 1) : Math.hypot(p[2] - p[0], p[3] - p[1]);
      if (len > 0) this.parts.push({p, at, len, n, arc: i.arc}); at += len; x = p[p.length - 2]; y = p[p.length - 1];
    });
    this.length = at;
    if (known.size > 500) known.clear(); known.set(d, this);
  }
  find(l) { let q = this.parts[this.parts.length - 1]; for (const s of this.parts) if (l <= s.at + s.len) { q = s; break; } return q; }
  // How far along a curve a distance is, by halving.
  part(s, l) { if (s.p.length === 4) return Math.min(1, Math.max(0, l / s.len)); if (l <= 0) return 0; if (l >= s.len) return 1; let t = l / s.len; for (let i = 0; i < 12; i++) { const e = curve(s.p, 0, t) - l; if (Math.abs(e) < 1e-7) break; t = Math.min(1, Math.max(0, t - e / (speed(s.p, t) || 1))); } return t; }
  at(l) { const s = this.find(Math.max(0, l)); if (!s) return this.first ?? {x: 0, y: 0}; const t = this.part(s, l - s.at); return s.p.length === 8 ? on(s.p, t) : {x: s.p[0] + (s.p[2] - s.p[0]) * t, y: s.p[1] + (s.p[3] - s.p[1]) * t}; }
  tangent(l) { const s = this.find(Math.max(0, l)); if (!s) return {x: 0, y: 0}; const p = s.p; let dx, dy; if (p.length === 4) { dx = p[2] - p[0]; dy = p[3] - p[1]; } else { const t = this.part(s, l - s.at), u = 1 - t; dx = u * u * (p[2] - p[0]) + 2 * u * t * (p[4] - p[2]) + t * t * (p[6] - p[4]); dy = u * u * (p[3] - p[1]) + 2 * u * t * (p[5] - p[3]) + t * t * (p[7] - p[5]); if (!dx && !dy) { dx = p[6] - p[0]; dy = p[7] - p[1]; } } const h = Math.hypot(dx, dy) || 1; return {x: dx / h, y: dy / h}; }
  box() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const see = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    for (const i of this.steps) if (i.type === 'M') see(i.x, i.y);
    for (const {p} of this.parts) { see(p[0], p[1]); see(p[p.length - 2], p[p.length - 1]); if (p.length === 8) for (const k of [0, 1]) { const a = -p[k] + 3 * p[k + 2] - 3 * p[k + 4] + p[k + 6], b = 2 * (p[k] - 2 * p[k + 2] + p[k + 4]), c = p[k + 2] - p[k], r = []; if (Math.abs(a) < 1e-12) { if (b) r.push(-c / b); } else { const d = b * b - 4 * a * c; if (d >= 0) r.push((-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a)); } for (const t of r) if (t > 0 && t < 1) { const q = on(p, t); see(q.x, q.y); } } }
    return x1 < x0 ? {x: 0, y: 0, width: 0, height: 0, x1: 0, y1: 0, x2: 0, y2: 0} : {x: x0, y: y0, width: x1 - x0, height: y1 - y0, x1: x0, y1: y0, x2: x1, y2: y1};
  }
  // The first `l` of it, as steps.
  cut(l) {
    const o = []; let k = 0;
    for (let n = 0; n < this.steps.length; n++) {
      const i = this.steps[n]; if (i.type === 'M') { o.push(i); continue; }
      const s = this.parts[k]; if (!s || s.n !== n) continue; k++;
      if (s.at + s.len <= l) { o.push(i.type === 'Z' ? (k === this.parts.length ? i : {type: 'L', x: s.p[2], y: s.p[3]}) : i); continue; }
      const t = this.part(s, l - s.at); if (t <= 0) break;
      if (s.p.length === 4) o.push({type: 'L', x: s.p[0] + (s.p[2] - s.p[0]) * t, y: s.p[1] + (s.p[3] - s.p[1]) * t});
      else { const m = (a, b) => a + (b - a) * t, [a, b, c, d, e, f, g, h] = s.p, x1 = m(a, c), y1 = m(b, d), x2 = m(c, e), y2 = m(d, f), x3 = m(e, g), y3 = m(f, h), xa = m(x1, x2), ya = m(y1, y2), xb = m(x2, x3), yb = m(y2, y3); o.push({type: 'C', cp1x: x1, cp1y: y1, cp2x: xa, cp2y: ya, x: m(xa, xb), y: m(ya, yb)}); }
      break;
    }
    return o;
  }
}
