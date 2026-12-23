// @remotion/paths, @remotion/shapes and @remotion/noise, from their documentation.
import React, {createElement as h} from 'react';
import {absolute, parse, Path, reduce, write} from '../js/path.js';
import {random} from './remotion.js';

// Steps that count from the last point are called dx and dy outside, as in Remotion.
const REL = {x: 'dx', y: 'dy', cp1x: 'cp1dx', cp1y: 'cp1dy', cp2x: 'cp2dx', cp2y: 'cp2dy', cpx: 'cpdx', cpy: 'cpdy'}, BACK = Object.fromEntries(Object.entries(REL).map(([a, b]) => [b, a]));
const renamed = (i, m) => Object.fromEntries(Object.entries(i).map(([k, v]) => [m[k] ?? k, v]));
const outward = (i) => (/z/i.test(i.type) ? {type: 'Z'} : i.type === i.type.toLowerCase() ? renamed(i, REL) : i), inward = (i) => (i.type === i.type.toLowerCase() ? renamed(i, BACK) : i);
export const parsePath = (d) => parse(d).map(outward), serializeInstructions = (l) => write(l.map(inward)), reduceInstructions = (l) => reduce(l.map(inward)).map(({arc, ...i}) => i), normalizePath = (d) => write(absolute(parse(d)));
export const getLength = (d) => new Path(d).length;
const inside = (d, l) => { const p = new Path(d); return l > p.length + 1e-6 ? null : p; };
export const getPointAtLength = (d, l) => inside(d, l)?.at(l) ?? null;
// On arcs Remotion's direction points backwards. Things turned by it have to turn the same way here.
export const getTangentAtLength = (d, l) => { const p = inside(d, l); if (!p) return null; const t = p.tangent(l); return p.find(Math.max(0, l))?.arc ? {x: -t.x, y: -t.y} : t; };
export const getBoundingBox = (d) => { const b = new Path(d).box(); return {x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2, viewBox: `${b.x1} ${b.y1} ${b.width} ${b.height}`, width: b.width, height: b.height}; };
// The first step of a piece says where it starts, even when it was written as a step from the piece before.
export const getSubpaths = (d) => { const o = [], l = parse(d), a = absolute(l); l.forEach((i, n) => { if (/m/i.test(i.type) || !o.length) o.push([a[n]]); else o[o.length - 1].push(i); }); return o.map(write); };
export const getInstructionIndexAtLength = (d, l) => { const s = new Path(d).find(l); return s ? {index: s.n - 1, lengthIntoInstruction: l - s.at} : {index: 0, lengthIntoInstruction: 0}; };
const each = (l, f) => l.map((i) => { const o = {...i}; for (const [a, b] of [['x', 'y'], ['cp1x', 'cp1y'], ['cp2x', 'cp2y'], ['cpx', 'cpy']]) if (o[a] !== undefined && o[b] !== undefined) [o[a], o[b]] = f(o[a], o[b]); return o; });
// Lines that only say x or y become whole ones, so any change can be made to them.
const whole = (d) => { let x = 0, y = 0, sx = 0, sy = 0; return absolute(parse(d)).map((i) => { const o = i.type === 'H' ? {type: 'L', x: i.x, y} : i.type === 'V' ? {type: 'L', x, y: i.y} : i; if (o.type === 'Z') { x = sx; y = sy; } else { x = o.x; y = o.y; if (o.type === 'M') { sx = x; sy = y; } } return o; }); };
export const translatePath = (d, x, y = 0) => write(each(whole(d), (a, b) => [a + x, b + y]));
export const scalePath = (d, x, y = x) => { const b = new Path(d).box(); return write(each(whole(d), (a, c) => [(a - b.x1) * x + b.x1, (c - b.y1) * y + b.y1]).map((i) => (i.type === 'A' ? {...i, rx: i.rx * Math.abs(x), ry: i.ry * Math.abs(y), sweepFlag: x * y < 0 ? !i.sweepFlag : i.sweepFlag} : i))); };
export const resetPath = (d) => { const b = new Path(d).box(); return translatePath(d, -b.x1, -b.y1); };
export const centerPath = (d) => { const b = new Path(d).box(); return translatePath(d, -b.x1 - b.width / 2, -b.y1 - b.height / 2); };
export const reversePath = (d) => getSubpaths(write(reduce(parse(d)))).map((s) => { const l = parse(s), shut = l[l.length - 1].type === 'Z', q = shut ? l.slice(0, -1) : l, o = [{type: 'M', x: q[q.length - 1].x, y: q[q.length - 1].y}]; for (let i = q.length - 1; i > 0; i--) { const a = q[i], to = q[i - 1]; o.push(a.type === 'C' ? {type: 'C', cp1x: a.cp2x, cp1y: a.cp2y, cp2x: a.cp1x, cp2y: a.cp1y, x: to.x, y: to.y} : {type: 'L', x: to.x, y: to.y}); } if (shut) o.push({type: 'Z'}); return write(o); }).join(' ');
export const cutPath = (d, l) => write(new Path(d).cut(l));
export const evolvePath = (p, d) => { const l = getLength(d), e = l * p; return {strokeDasharray: `${l} ${l}`, strokeDashoffset: l - e}; };
export const extendViewBox = (v, k) => { const [x, y, w, z] = v.split(' ').map(Number); return `${x - (w * k - w) / 2} ${y - (z * k - z) / 2} ${w * k} ${z * k}`; };
export const warpPath = (d, f, o = {}) => { const p = new Path(d), most = o.interpolationThreshold ?? 4, r = []; for (const i of p.steps) if (i.type === 'M') r.push({...i}); void r; const out = []; let k = 0; p.steps.forEach((i, n) => { if (i.type === 'M') { const q = f({x: i.x, y: i.y}); out.push({type: 'M', ...q}); return; } const s = p.parts[k]; if (s?.n === n) { k++; const c = Math.max(1, Math.ceil(s.len / most)); for (let j = 1; j <= c; j++) { const a = p.at(s.at + (s.len * j) / c); out.push({type: 'L', ...f(a)}); } } if (i.type === 'Z') out.push({type: 'Z'}); }); return write(out); };
export const interpolatePath = (v, a, b) => {
  if (v === 0) return a; if (v === 1) return b;
  const p = whole(a), q = whole(b), mix = (x, y) => x + (y - x) * v;
  if (p.length === q.length && p.every((i, n) => i.type === q[n].type)) return write(p.map((i, n) => { const o = {...i}; for (const k in o) if (typeof o[k] === 'number') o[k] = mix(o[k], q[n][k]); return o; }));
  // The one with fewer steps has its longest curves halved until both have the same number.
  const curves = (d) => { let x = 0, y = 0; return reduce(parse(d)).filter((i) => i.type !== 'Z').map((i) => { const o = i.type === 'L' ? {type: 'C', cp1x: x, cp1y: y, cp2x: i.x, cp2y: i.y, x: i.x, y: i.y} : i; x = i.x; y = i.y; return o; }); };
  const s = curves(a), t = curves(b), n = Math.max(s.length, t.length);
  const grow = (l) => { while (l.length < n) { let at = 1, most = -1; for (let i = 1; i < l.length; i++) { const u = l[i - 1], w = l[i], e = w.type === 'C' ? Math.hypot(w.x - u.x, w.y - u.y) : -1; if (e > most) { most = e; at = i; } } const u = l[at - 1], w = l[at]; if (!w || w.type !== 'C') { l.push({...l[l.length - 1]}); continue; } const m = (c, d) => (c + d) / 2, x1 = m(u.x, w.cp1x), y1 = m(u.y, w.cp1y), x2 = m(w.cp1x, w.cp2x), y2 = m(w.cp1y, w.cp2y), x3 = m(w.cp2x, w.x), y3 = m(w.cp2y, w.y), xa = m(x1, x2), ya = m(y1, y2), xb = m(x2, x3), yb = m(y2, y3); l.splice(at, 1, {type: 'C', cp1x: x1, cp1y: y1, cp2x: xa, cp2y: ya, x: m(xa, xb), y: m(ya, yb)}, {type: 'C', cp1x: xb, cp1y: yb, cp2x: x3, cp2y: y3, x: w.x, y: w.y}); } return l; };
  grow(s); grow(t);
  return write(s.map((i, k) => { const j = t[k], o = {type: i.type === j.type ? i.type : 'C'}; for (const c of i.type === 'M' ? ['x', 'y'] : ['cp1x', 'cp1y', 'cp2x', 'cp2y', 'x', 'y']) o[c] = mix(i[c] ?? i.x, j[c] ?? j.x); return o; })) + (/z\s*$/i.test(a) && /z\s*$/i.test(b) ? ' Z' : '');
};
export const interpolatePaths = (x, xs, ds, o = {}) => { let i = 1; while (i < xs.length - 1 && x >= xs[i]) i++; let t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); if (o.extrapolateLeft !== 'extend') t = Math.max(0, t); if (o.extrapolateRight !== 'extend') t = Math.min(1, t); return interpolatePath((o.easing ?? ((v) => v))(t), ds[i - 1], ds[i]); };
export const PathInternals = {};

// ---- shapes

const R = 0.5522847498307936, S = (type, k) => ({type, ...k});
const done = (l, width, height, origin = `${width / 2} ${height / 2}`) => ({path: write(l), instructions: l, width, height, transformOrigin: origin});
// Outlines start at the first corner. Rounded ones start just before the second, so that lines drawn on along them begin where Remotion's do.
const corners = (p, r) => {
  const n = p.length; if (!r) return [...p.map(([x, y], i) => S(i ? 'L' : 'M', {x, y})), S('L', {x: p[0][0], y: p[0][1]}), S('Z')];
  const o = [];
  for (let k = 1; k <= n; k++) { const c = p[k % n], a = p[(k + n - 1) % n], b = p[(k + 1) % n], la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]), q = Math.min(r, la / 2, lb / 2), at = {x: c[0] + ((a[0] - c[0]) * q) / la, y: c[1] + ((a[1] - c[1]) * q) / la}; if (k === 1) o.push(S('M', at)); o.push(S('L', at), S('C', {cp1x: c[0], cp1y: c[1], cp2x: c[0], cp2y: c[1], x: c[0] + ((b[0] - c[0]) * q) / lb, y: c[1] + ((b[1] - c[1]) * q) / lb})); }
  return [...o, S('Z')];
};
export const makeRect = ({width: w, height: z, edgeRoundness = null, cornerRadius: r = 0}) => {
  if (edgeRoundness !== null) return done(bent([[0, 0], [w, 0], [w, z], [0, z]], edgeRoundness), w, z);
  if (!r) return done(corners([[0, 0], [w, 0], [w, z], [0, z]], 0), w, z);
  const k = Math.min(r, w / 2, z / 2), A = (x, y) => S('a', {rx: k, ry: k, xAxisRotation: 0, largeArcFlag: false, sweepFlag: true, x, y});
  return done([S('M', {x: w - k, y: 0}), S('L', {x: w - k, y: 0}), A(k, k), S('L', {x: w, y: z - k}), A(-k, k), S('L', {x: k, y: z}), A(-k, -k), S('L', {x: 0, y: k}), A(k, -k), S('Z')], w, z);
};
export const makeEllipse = ({rx, ry}) => done([S('M', {x: rx, y: 0}), S('a', {rx, ry, xAxisRotation: 0, largeArcFlag: true, sweepFlag: false, x: 1, y: 0}), S('Z')], rx * 2, ry * 2);
export const makeCircle = ({radius: r}) => { const A = (y) => S('a', {rx: r, ry: r, xAxisRotation: 0, largeArcFlag: true, sweepFlag: true, x: 0, y}); return done([S('M', {x: r, y: 0}), A(r * 2), A(-r * 2), S('Z')], r * 2, r * 2); };
export const makeTriangle = ({length: n, direction = 'right', cornerRadius = 0, edgeRoundness = null}) => {
  const q = (n * Math.sqrt(3)) / 2, m = n / 2, [p, w, z, o] = {right: [[[0, 0], [0, n], [q, m]], q, n, `${q / 3} ${m}`], left: [[[q, 0], [q, n], [0, m]], q, n, `${(q * 2) / 3} ${m}`], up: [[[m, 0], [0, q], [n, q]], n, q, `${m} ${(q * 2) / 3}`], down: [[[0, 0], [n, 0], [m, q]], n, q, `${m} ${q / 3}`]}[direction];
  return done(edgeRoundness === null ? corners(p, cornerRadius) : bent(p, edgeRoundness), w, z, o);
};
// Edges that bulge: from the middle of one side to the middle of the next, by way of the corner between them.
const bent = (p, e) => { const n = p.length, mid = (i) => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2], o = [S('M', {x: mid(0)[0], y: mid(0)[1]})]; for (let i = 1; i <= n; i++) { const a = o[o.length - 1], c = p[i % n], b = mid(i); o.push(S('C', {cp1x: a.x + (c[0] - a.x) * e, cp1y: a.y + (c[1] - a.y) * e, cp2x: b[0] + (c[0] - b[0]) * e, cp2y: b[1] + (c[1] - b[1]) * e, x: b[0], y: b[1]})); } return [...o, S('Z')]; };
// Brought to the corner by the box around what's left after rounding.
const ring = (p, r, e, middle) => { const l = e === null || e === undefined ? corners(p, r) : bent(p, e), b = new Path(write(l)).box(); return done(each(l, (x, y) => [x - b.x1, y - b.y1]), b.width, b.height, middle === undefined ? undefined : `${b.width / 2} ${middle}`); };
export const makeStar = ({points, innerRadius, outerRadius, cornerRadius = 0, edgeRoundness = null}) => ring(Array.from({length: points * 2}, (_, i) => { const r = i % 2 ? innerRadius : outerRadius, a = (i / points) * Math.PI; return [r * Math.sin(a), -r * Math.cos(a)]; }), cornerRadius, edgeRoundness, outerRadius);
// A plain polygon ends on its first corner without closing, as Remotion's does.
export const makePolygon = (o) => { const s = polygon(o); return o.cornerRadius || (o.edgeRoundness ?? null) !== null ? s : done(s.instructions.slice(0, -1), s.width, s.height); };
const polygon = ({points, radius, cornerRadius = 0, edgeRoundness = null}) => ring(Array.from({length: points}, (_, i) => { const a = (i / points) * 2 * Math.PI; return [radius * Math.sin(a), -radius * Math.cos(a)]; }), cornerRadius, edgeRoundness);
export const makePie = ({progress, radius: r, closePath = true, counterClockwise = false, rotation = 0}) => {
  const p = Math.min(Math.max(progress, 0), 1), w = counterClockwise ? -1 : 1, at = (t) => ({x: r + r * Math.sin(rotation + t * 2 * Math.PI * w), y: r - r * Math.cos(rotation + t * 2 * Math.PI * w)}), A = (t, big = false) => S('A', {rx: r, ry: r, xAxisRotation: 0, largeArcFlag: big, sweepFlag: !counterClockwise, ...at(t)});
  return done([S('M', at(0)), ...(p > 0.5 ? [A(0.5), A(p)] : [A(p)]), ...(closePath ? [...(p < 1 ? [S('L', {x: r, y: r})] : []), S('Z')] : [])], r * 2, r * 2);
};
export const makeHeart = ({height}) => { const k = height / 100, l = each(absolute(parse('M 55 100 C 32 69 0 60 0 25 C 0 13 13 0 27.5 0 C 42 0 50 7 55 17 C 60 7 70 0 82.5 0 C 97 0 110 13 110 25 C 110 60 78 69 55 100 Z')), (x, y) => [x * k, y * k]); return done(l, height * 1.1, height); };
export const makeArrow = ({length = 300, headWidth = 185, headLength = 120, shaftWidth = 80, direction = 'right', cornerRadius = 0}) => { const a = (headWidth - shaftWidth) / 2, b = (headWidth + shaftWidth) / 2, n = length - headLength, p = [[0, a], [n, a], [n, 0], [length, headWidth / 2], [n, headWidth], [n, b], [0, b]].map(([x, y]) => ({right: [x, y], left: [length - x, y], down: [y, x], up: [y, length - x]})[direction]), up = direction === 'up' || direction === 'down'; return done(corners(p, cornerRadius), up ? headWidth : length, up ? length : headWidth); };
export const makeCallout = ({width: w = 500, height: z = 200, pointerLength: l = 40, pointerBaseWidth: b = 60, pointerPosition: at = 0.5, pointerDirection: d = 'down', cornerRadius: r = 0}) => {
  const k = b / 2, dx = d === 'left' ? l : 0, dy = d === 'up' ? l : 0, x = w * at, y = z * at, c = [[0, 0], [w, 0], [w, z], [0, z]], tip = {down: [[x + k, z], [x, z + l], [x - k, z]], up: [[x - k, 0], [x, -l], [x + k, 0]], right: [[w, y - k], [w + l, y], [w, y + k]], left: [[0, y + k], [-l, y], [0, y - k]]}[d], side = {up: 0, right: 1, down: 2, left: 3}[d], o = [];
  c.forEach((p, i) => { const a = c[(i + 3) % 4], n = c[(i + 1) % 4], q = Math.min(r, w / 2, z / 2), t = (u) => { const g = Math.hypot(u[0] - p[0], u[1] - p[1]); return {x: p[0] + ((u[0] - p[0]) * q) / g + dx, y: p[1] + ((u[1] - p[1]) * q) / g + dy}; }; o.push(S(i ? 'L' : 'M', t(a))); if (q) o.push(S('A', {rx: q, ry: q, xAxisRotation: 0, largeArcFlag: false, sweepFlag: true, ...t(n)})); if (i === side) for (const e of tip) o.push(S('L', {x: e[0] + dx, y: e[1] + dy})); });
  return done([...o, S('Z')], w + (d === 'left' || d === 'right' ? l : 0), z + (d === 'up' || d === 'down' ? l : 0));
};
export const makeSpark = ({width: w = 100, height: z = 100}) => { const x = w / 2, y = z / 2, a = 1 - R, C = (...v) => S('C', {cp1x: v[0], cp1y: v[1], cp2x: v[2], cp2y: v[3], x: v[4], y: v[5]}); return done([S('M', {x, y: 0}), C(x, y * R, x + x * a, y, w, y), C(x + x * a, y, x, y + y * a, x, z), C(x, y + y * a, x * R, y, 0, y), C(x * R, y, x, y * R, x, 0), S('Z')], w, z); };
const shape = (name, make, keys) => { const C = React.forwardRef((p, ref) => { const s = make(p), rest = {}; for (const k in p) if (!keys.includes(k)) rest[k] = p[k]; const {pathStyle, style, fill, stroke, strokeWidth, strokeDasharray, strokeDashoffset, strokeLinecap, strokeLinejoin, strokeMiterlimit, strokeOpacity, fillOpacity, fillRule, ...svg} = rest; return h('svg', {ref, width: s.width, height: s.height, viewBox: `0 0 ${s.width} ${s.height}`, xmlns: 'http://www.w3.org/2000/svg', style: {overflow: 'visible', ...style}, ...svg}, h('path', {d: s.path, fill, stroke, strokeWidth, strokeDasharray, strokeDashoffset, strokeLinecap, strokeLinejoin: strokeLinejoin ?? (p.edgeRoundness !== undefined && p.edgeRoundness !== null ? 'miter' : undefined), strokeMiterlimit, strokeOpacity, fillOpacity, fillRule, style: {transformOrigin: s.transformOrigin, transformBox: 'fill-box', ...pathStyle}})); }); C.displayName = name; return C; };
export const Rect = shape('Rect', makeRect, ['width', 'height', 'edgeRoundness', 'cornerRadius']), Circle = shape('Circle', makeCircle, ['radius']), Ellipse = shape('Ellipse', makeEllipse, ['rx', 'ry']), Triangle = shape('Triangle', makeTriangle, ['length', 'direction', 'cornerRadius', 'edgeRoundness']), Star = shape('Star', makeStar, ['points', 'innerRadius', 'outerRadius', 'cornerRadius', 'edgeRoundness']), Polygon = shape('Polygon', makePolygon, ['points', 'radius', 'cornerRadius', 'edgeRoundness']), Pie = shape('Pie', makePie, ['progress', 'radius', 'closePath', 'counterClockwise', 'rotation']), Heart = shape('Heart', makeHeart, ['height']), Arrow = shape('Arrow', makeArrow, ['length', 'headWidth', 'headLength', 'shaftWidth', 'direction', 'cornerRadius']), Callout = shape('Callout', makeCallout, ['width', 'height', 'pointerLength', 'pointerBaseWidth', 'pointerPosition', 'pointerDirection', 'cornerRadius']), Spark = shape('Spark', makeSpark, ['width', 'height']);

// ---- noise: simplex-noise 4 by Jonas Wagner (MIT), after Stefan Gustavson's

const G2 = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 1, 0, -1, 0, 0, 1, 0, -1, 0, 1, 0, -1], G3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1];
const G4 = Array.from({length: 32}, (_, n) => { const hole = n < 24 ? n >> 3 : 3, o = [0, 0, 0, 0]; let bit = 4; for (let a = 0; a < 4; a++) if (a !== hole) { o[a] = n & bit ? -1 : 1; bit >>= 1; } return o; });
const tables = new Map(), table = (r) => { let p = tables.get(r); if (!p) { p = Array.from({length: 256}, (_, i) => i); for (let i = 0; i < 255; i++) { const q = i + Math.floor(r * (256 - i)), t = p[i]; p[i] = p[q]; p[q] = t; } p = Uint8Array.from([...p, ...p]); if (tables.size > 200) tables.clear(); tables.set(r, p); } return p; };
export const noise2D = (seed, x, y) => {
  const p = table(random(seed)), g = (3 - Math.sqrt(3)) / 6, s = (x + y) * 0.5 * (Math.sqrt(3) - 1), i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * g, x0 = x - (i - t), y0 = y - (j - t), i1 = x0 > y0 ? 1 : 0; let sum = 0;
  for (let c = 0; c < 3; c++) { const di = c === 0 ? 0 : c === 1 ? i1 : 1, dj = c === 0 ? 0 : c === 1 ? 1 - i1 : 1, dx = x0 - di + c * g, dy = y0 - dj + c * g, q = 0.5 - dx * dx - dy * dy; if (q < 0) continue; const k = p[(i & 255) + di + p[(j & 255) + dj]] % 12; sum += q * q * q * q * (G2[k * 2] * dx + G2[k * 2 + 1] * dy); }
  return 70 * sum;
};
export const noise3D = (seed, x, y, z) => {
  const p = table(random(random(seed))), s = (x + y + z) / 3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) / 6, x0 = x - (i - t), y0 = y - (j - t), z0 = z - (k - t); let sum = 0;
  const [a, b] = x0 >= y0 ? (y0 >= z0 ? [[1, 0, 0], [1, 1, 0]] : x0 >= z0 ? [[1, 0, 0], [1, 0, 1]] : [[0, 0, 1], [1, 0, 1]]) : y0 < z0 ? [[0, 0, 1], [0, 1, 1]] : x0 < z0 ? [[0, 1, 0], [0, 1, 1]] : [[0, 1, 0], [1, 1, 0]];
  [[0, 0, 0], a, b, [1, 1, 1]].forEach((d, c) => { const dx = x0 - d[0] + c / 6, dy = y0 - d[1] + c / 6, dz = z0 - d[2] + c / 6, q = 0.6 - dx * dx - dy * dy - dz * dz; if (q < 0) return; const n = p[(i & 255) + d[0] + p[(j & 255) + d[1] + p[(k & 255) + d[2]]]] % 12; sum += q * q * q * q * (G3[n * 3] * dx + G3[n * 3 + 1] * dy + G3[n * 3 + 2] * dz); });
  return 32 * sum;
};
export const noise4D = (seed, ...at) => {
  const p = table(random(random(seed))), g = (5 - Math.sqrt(5)) / 20, s = (at.reduce((a, b) => a + b) * (Math.sqrt(5) - 1)) / 4, base = at.map((v) => Math.floor(v + s)), all = base.reduce((a, b) => a + b), d0 = at.map((v, a) => v - (base[a] - all * g)), rank = [0, 0, 0, 0]; let sum = 0;
  for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) if (d0[a] > d0[b]) rank[a]++; else rank[b]++;
  for (let c = 0; c < 5; c++) { let q = 0.6; const st = rank.map((r) => (c > 0 && r + c >= 4 ? 1 : 0)), d = d0.map((v, a) => { const e = v - st[a] + c * g; q -= e * e; return e; }); if (q < 0) continue; const f = (a) => (base[a] & 255) + st[a], v = G4[p[f(0) + p[f(1) + p[f(2) + p[f(3)]]]] % 32]; sum += q * q * q * q * (v[0] * d[0] + v[1] * d[1] + v[2] * d[2] + v[3] * d[3]); }
  return 27 * sum;
};
