// <canvas>. A 2D context keeps what it's told to draw and writes it down as SVG, which Blotion paints with its own paths.
// When a script reads pixels back, Blotion paints the drawing so far and hands them over.
// WebGL contexts come from gl.js, which draws with the computer's own OpenGL library, in software when there's no card.
import {Path, reduce, write} from './path.js';
import {glContext} from './gl.js';

const f = (x) => +x.toFixed(3), esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const BLANK = [1, 0, 0, 1, 0, 0];
const times = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const turned = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const inverse = ([a, b, c, d, e, g]) => { const k = a * d - b * c || 1e-12; return [d / k, -b / k, -c / k, a / k, (c * g - d * e) / k, (b * e - a * g) / k]; };

class Gradient { constructor(kind, a) { this.kind = kind; this.a = a; this.stops = []; } addColorStop(at, c) { this.stops.push([at, c]); } }
class Tile { constructor(img, how) { this.img = img; this.how = how; } setTransform() {} }

// Points are turned as they come in, as a canvas does, so a path can be built under several transforms.
class Path2D {
  constructor(d) { this.s = []; this.x = this.y = this.sx = this.sy = 0; if (d instanceof Path2D) this.s = [...d.s]; else if (d) this._add(reduce(new Path(d).list), BLANK); }
  _add(l, m) { for (const i of l) { if (i.type === 'Z') { this.s.push('Z'); continue; } const p = turned(m, i.x, i.y); this.s.push(i.type === 'C' ? `C${[...turned(m, i.cp1x, i.cp1y), ...turned(m, i.cp2x, i.cp2y), ...p].map(f).join(' ')}` : `${i.type}${p.map(f).join(' ')}`); } }
  addPath(p) { this.s.push(...p.s); }
  _to(k, a) { this.s.push(k + a.map(f).join(' ')); }
  _m() { return BLANK; }
  moveTo(x, y) { this._to('M', turned(this._m(), x, y)); this.x = this.sx = x; this.y = this.sy = y; }
  lineTo(x, y) { if (!this.s.length) return this.moveTo(x, y); this._to('L', turned(this._m(), x, y)); this.x = x; this.y = y; }
  bezierCurveTo(a, b, c, d, x, y) { const m = this._m(); if (!this.s.length) this.moveTo(a, b); this._to('C', [...turned(m, a, b), ...turned(m, c, d), ...turned(m, x, y)]); this.x = x; this.y = y; }
  quadraticCurveTo(a, b, x, y) { const {x: u, y: v} = this; this.bezierCurveTo(u + (2 / 3) * (a - u), v + (2 / 3) * (b - v), x + (2 / 3) * (a - x), y + (2 / 3) * (b - y), x, y); }
  closePath() { if (this.s.length) this.s.push('Z'); this.x = this.sx; this.y = this.sy; }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  roundRect(x, y, w, h, r = 0) { r = (Array.isArray(r) ? r : [r]).map((v) => (typeof v === 'object' ? v.x : v)); let [a, b = a, c = a, d = b] = r; const k = Math.min(1, w / Math.max(1e-9, a + b), w / Math.max(1e-9, c + d), h / Math.max(1e-9, a + d), h / Math.max(1e-9, b + c)); a *= k; b *= k; c *= k; d *= k; this.moveTo(x + a, y); this.lineTo(x + w - b, y); if (b) this.arcTo(x + w, y, x + w, y + b, b); this.lineTo(x + w, y + h - c); if (c) this.arcTo(x + w, y + h, x + w - c, y + h, c); this.lineTo(x + d, y + h); if (d) this.arcTo(x, y + h, x, y + h - d, d); this.lineTo(x, y + a); if (a) this.arcTo(x, y, x + a, y, a); this.closePath(); }
  arc(x, y, r, a, b, back) { this.ellipse(x, y, r, r, 0, a, b, back); }
  ellipse(x, y, rx, ry, turn, a, b, back) {
    const full = 2 * Math.PI; let d = b - a; if (!back) { if (d >= full) d = full; else d = ((d % full) + full) % full; } else if (d <= -full) d = -full; else d = -(((-d % full) + full) % full);
    const c = Math.cos(turn), s = Math.sin(turn), at = (u, v) => [x + c * rx * u - s * ry * v, y + s * rx * u + c * ry * v], n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-9)), h = d / n, k = (4 / 3) * Math.tan(h / 4);
    const p = at(Math.cos(a), Math.sin(a)); if (this.s.length) this.lineTo(...p); else this.moveTo(...p);
    for (let i = 0; i < n && d; i++) { const t = a + i * h, e = t + h; this.bezierCurveTo(...at(Math.cos(t) - k * Math.sin(t), Math.sin(t) + k * Math.cos(t)), ...at(Math.cos(e) + k * Math.sin(e), Math.sin(e) - k * Math.cos(e)), ...at(Math.cos(e), Math.sin(e))); }
  }
  arcTo(a, b, c, d, r) { const {x, y} = this, u = Math.atan2(y - b, x - a), v = Math.atan2(d - b, c - a); let w = v - u; while (w > Math.PI) w -= 2 * Math.PI; while (w < -Math.PI) w += 2 * Math.PI; if (!r || Math.abs(Math.sin(w)) < 1e-6) return this.lineTo(a, b); const l = r / Math.tan(Math.abs(w) / 2), e = r / Math.sin(Math.abs(w) / 2), m = u + w / 2, cx = a + e * Math.cos(m), cy = b + e * Math.sin(m), px = a + l * Math.cos(u), py = b + l * Math.sin(u), qx = a + l * Math.cos(v), qy = b + l * Math.sin(v); this.lineTo(px, py); this.arc(cx, cy, r, Math.atan2(py - cy, px - cx), Math.atan2(qy - cy, qx - cx), w > 0); }
}

class Context extends Path2D {
  constructor(el) { super(); this.canvas = el; this._reset(); }
  _reset() { this.out = []; this.defs = []; this.n = 0; this.s = []; this.stack = []; Object.assign(this, {m: BLANK, clips: [], fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, dash: [], lineDashOffset: 0, globalAlpha: 1, globalCompositeOperation: 'source-over', font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', letterSpacing: '0px', shadowColor: 'transparent', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, filter: 'none', imageSmoothingEnabled: true, imageSmoothingQuality: 'low', direction: 'ltr'}); }
  reset() { this._reset(); this.canvas._drawn(); }
  _m() { return this.m; }
  save() { const k = {}; for (const n of ['m', 'clips', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'dash', 'lineDashOffset', 'globalAlpha', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'letterSpacing', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'filter']) k[n] = this[n]; this.stack.push(k); }
  restore() { const k = this.stack.pop(); if (k) Object.assign(this, k); }
  scale(x, y) { this.m = times(this.m, [x, 0, 0, y, 0, 0]); } translate(x, y) { this.m = times(this.m, [1, 0, 0, 1, x, y]); } rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.m = times(this.m, [c, s, -s, c, 0, 0]); }
  transform(...a) { this.m = times(this.m, a); } setTransform(a, ...r) { this.m = a === undefined ? BLANK : typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, ...r]; } resetTransform() { this.m = BLANK; }
  getTransform() { return new globalThis.DOMMatrix([...this.m]); }
  beginPath() { this.s = []; }
  setLineDash(l) { this.dash = [...l]; } getLineDash() { return [...this.dash]; }
  createLinearGradient(...a) { return new Gradient('linear', a); } createRadialGradient(...a) { return new Gradient('radial', a); } createConicGradient(...a) { return new Gradient('conic', a); }
  createPattern(img, how) { return new Tile(img, how); }
  _id() { return `${this.canvas._key}-${this.n++}`; }
  // A colour or gradient as an SVG paint. Gradients count in the space that holds when something is drawn.
  _paint(p) {
    if (typeof p === 'string') return p;
    if (p instanceof Tile) { const w = p.img.width, h = p.img.height, id = this._id(), src = pictureOf(p.img); this.defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${h}">${src(0, 0, w, h)}</pattern>`); return `url(#${id})`; }
    if (!(p instanceof Gradient)) return '#000';
    const id = this._id(), a = p.a, t = ` gradientUnits="userSpaceOnUse" gradientTransform="matrix(${this.m.map(f).join(' ')})"`; let st = [...p.stops].sort((x, y) => x[0] - y[0]), head;
    if (p.kind === 'linear') head = `<linearGradient id="${id}" x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(a[2])}" y2="${f(a[3])}"${t}>`;
    else if (p.kind === 'radial') { const k = a[5] ? a[2] / a[5] : 0; st = st.map(([s, c]) => [k + s * (1 - k), c]); head = `<radialGradient id="${id}" cx="${f(a[3])}" cy="${f(a[4])}" r="${f(a[5])}" fx="${f(a[0])}" fy="${f(a[1])}"${t}>`; }
    else return st[0]?.[1] ?? '#000';
    this.defs.push(`${head}${st.map(([s, c]) => `<stop offset="${f(s)}" stop-color="${esc(c)}"/>`).join('')}</${p.kind === 'linear' ? 'linear' : 'radial'}Gradient>`);
    return `url(#${id})`;
  }
  _put(s) {
    if (this.direct) { this.last = this.direct; this.direct = null; }
    const o = this.globalAlpha < 1 ? ` opacity="${f(this.globalAlpha)}"` : ''; let css = '';
    if (this.shadowColor !== 'transparent' && (this.shadowBlur || this.shadowOffsetX || this.shadowOffsetY)) css += `filter:drop-shadow(${f(this.shadowOffsetX)}px ${f(this.shadowOffsetY)}px ${f(this.shadowBlur / 2)}px ${esc(this.shadowColor)});`;
    if (this.filter !== 'none') css += `filter:${esc(this.filter)};`;
    const g = this.globalCompositeOperation; if (g === 'lighter') css += 'mix-blend-mode:plus-lighter;'; else if (!/^(source|destination|copy|xor)/.test(g)) css += `mix-blend-mode:${g};`;
    if (o || css) s = `<g${o}${css ? ` style="${css}"` : ''}>${s}</g>`;
    for (const c of this.clips) s = `<g clip-path="url(#${c})">${s}</g>`;
    if (g === 'destination-over') this.out.unshift(s);
    else if (g === 'destination-out' && this.out.length) { const id = this._id(); this.defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${this.canvas.width}" height="${this.canvas.height}"><rect width="100%" height="100%" fill="#fff"/>${s.replace(/(fill|stroke)="(?!none)[^"]*"/g, '$1="#000"')}</mask>`); this.out = [`<g mask="url(#${id})">${this.out.join('')}</g>`]; }
    else if ((g === 'source-in' || g === 'source-atop' || g === 'destination-in') && this.out.length) { const id = this._id(), all = this.out.join(''), over = g === 'destination-in' ? s : all, what = g === 'destination-in' ? all : s; this.defs.push(`<mask id="${id}" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="${this.canvas.width}" height="${this.canvas.height}">${over}</mask>`); this.out = [g === 'source-atop' ? all : '', `<g mask="url(#${id})">${what}</g>`]; }
    else if (g === 'copy') this.out = [s]; else this.out.push(s);
    this.canvas._drawn();
  }
  fill(p, how) { if (typeof p === 'string') { how = p; p = null; } const d = p ? this._of(p) : this.s.join(''); if (d) this._put(`<path d="${d}" fill="${esc(this._paint(this.fillStyle))}"${how === 'evenodd' ? ' fill-rule="evenodd"' : ''}/>`); }
  _of(p) { return this.m === BLANK ? p.s.join('') : (() => { const q = new Path2D(); q._add(reduce(new Path(p.s.join('')).list), this.m); return q.s.join(''); })(); }
  // A pen is as wide as the transform makes it. The path is brought back to where it was drawn, so a skewed pen comes out right too.
  stroke(p) {
    const d = p ? p.s.join('') : this.s.join(''); if (!d || !(this.lineWidth > 0)) return; const [a, b, c, e] = this.m, k = Math.hypot(a, b), even = Math.abs(k - Math.hypot(c, e)) < 1e-4 * k && Math.abs(a * c + b * e) < 1e-4 * k * k;
    const look = (z) => ` fill="none" stroke="${esc(this._paint(this.strokeStyle))}" stroke-width="${f(this.lineWidth * z)}" stroke-linecap="${this.lineCap}" stroke-linejoin="${this.lineJoin}" stroke-miterlimit="${this.miterLimit}"${this.dash.length ? ` stroke-dasharray="${this.dash.map((v) => f(v * z)).join(' ')}" stroke-dashoffset="${f(this.lineDashOffset * z)}"` : ''}`;
    if (even) return this._put(`<path d="${p ? this._of(p) : d}"${look(k)}/>`);
    let own = d; if (!p) { const q = new Path2D(); q._add(reduce(new Path(d).list), inverse(this.m)); own = q.s.join(''); }
    const m = this.m; this.m = BLANK; const l = look(1); this.m = m; this._put(`<g transform="matrix(${m.map(f).join(' ')})"><path d="${own}"${l}/></g>`);
  }
  clip(p, how) { if (typeof p === 'string') { how = p; p = null; } const id = this._id(); this.defs.push(`<clipPath id="${id}"><path d="${p ? this._of(p) : this.s.join('')}"${how === 'evenodd' ? ' clip-rule="evenodd"' : ''}/></clipPath>`); this.clips = [...this.clips, id]; }
  _box(x, y, w, h, draw) { const s = this.s, k = [this.x, this.y, this.sx, this.sy]; this.s = []; this.rect(x, y, w, h); draw(); this.s = s; [this.x, this.y, this.sx, this.sy] = k; }
  fillRect(x, y, w, h) { this._box(x, y, w, h, () => this.fill()); } strokeRect(x, y, w, h) { this._box(x, y, w, h, () => this.stroke()); }
  clearRect(x, y, w, h) {
    const p = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => turned(this.m, a, b)), l = Math.min(...p.map((q) => q[0])), t = Math.min(...p.map((q) => q[1])), r = Math.max(...p.map((q) => q[0])), b = Math.max(...p.map((q) => q[1]));
    // Clearing it all is how most frames start.
    if (l <= 0.5 && t <= 0.5 && r >= this.canvas.width - 0.5 && b >= this.canvas.height - 0.5 && !this.clips.length) { this.out = []; if (!this.stack.length) this.defs = []; this.canvas._drawn(); return; }
    if (this.out.length) { const c = this.globalCompositeOperation, a = this.globalAlpha; this.globalCompositeOperation = 'destination-out'; this.globalAlpha = 1; this._box(x, y, w, h, () => this.fill()); this.globalCompositeOperation = c; this.globalAlpha = a; }
  }
  _font() { const m = /^(.*?)([\d.]+)(px|pt|em|rem|%)?(?:\s*\/\s*\S+)?\s+(.+)$/.exec(this.font) ?? [0, '', '10', 'px', 'sans-serif']; return {family: m[4], size: +m[2] * (m[3] === 'pt' ? 4 / 3 : m[3] === 'em' || m[3] === 'rem' ? 16 : 1), weight: /\b(bold|[1-9]00)\b/.exec(m[1])?.[1] ?? '400', italic: /italic|oblique/.test(m[1]), tracking: parseFloat(this.letterSpacing) || 0}; }
  measureText(t) { const o = this._font(), w = globalThis.__web.textWidth(String(t), o), b = globalThis.__web.fontBox(o.family, o.size, o.weight, o.italic), {dy} = this._line(b, o), left = this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' || this.textAlign === 'end' ? w : 0; return {width: w, actualBoundingBoxLeft: left, actualBoundingBoxRight: w - left, actualBoundingBoxAscent: o.size * 0.72 - dy, actualBoundingBoxDescent: o.size * 0.2 + dy, fontBoundingBoxAscent: b.up - dy, fontBoundingBoxDescent: b.down + dy, emHeightAscent: b.up, emHeightDescent: b.down, alphabeticBaseline: 0, hangingBaseline: b.up * 0.8, ideographicBaseline: -b.down}; }
  _line(b, o) { const t = this.textBaseline; return {dy: t === 'top' ? b.up : t === 'hanging' ? b.up * 0.8 : t === 'middle' ? (b.up - b.down) / 2 : t === 'bottom' || t === 'ideographic' ? -b.down : 0, o}; }
  _text(t, x, y, most, look) {
    t = String(t); const o = this._font(), b = globalThis.__web.fontBox(o.family, o.size, o.weight, o.italic), {dy} = this._line(b, o), w = globalThis.__web.textWidth(t, o), k = most && w > most ? most / w : 1, a = this.textAlign, dx = (a === 'center' ? -w / 2 : a === 'right' || a === 'end' ? -w : 0) * k;
    const m = times(this.m, [k, 0, 0, 1, x + dx, y + dy]);
    const at = this.m; this.m = times(BLANK, [1 / k, 0, 0, 1, -(x + dx) / k, -(y + dy)]); const l = look(); this.m = at;
    this._put(`<text transform="matrix(${m.map(f).join(' ')})" font-family="${esc(o.family.replace(/["']/g, ''))}" font-size="${o.size}" font-weight="${o.weight}"${o.italic ? ' font-style="italic"' : ''}${o.tracking ? ` letter-spacing="${o.tracking}"` : ''} xml:space="preserve"${l}>${esc(t)}</text>`);
  }
  fillText(t, x, y, most) { this._text(t, x, y, most, () => ` fill="${esc(this._paint(this.fillStyle))}"`); }
  strokeText(t, x, y, most) { this._text(t, x, y, most, () => ` fill="none" stroke="${esc(this._paint(this.strokeStyle))}" stroke-width="${f(this.lineWidth)}" stroke-linejoin="${this.lineJoin}"`); }
  drawImage(img, ...a) {
    const w = img.naturalWidth || img.videoWidth || img.width, h = img.naturalHeight || img.videoHeight || img.height; if (!w || !h) return;
    let [sx, sy, sw, sh, x, y, dw, dh] = a.length > 4 ? a : [0, 0, w, h, a[0], a[1], a[2] ?? w, a[3] ?? h]; if (!sw || !sh || !dw || !dh) return;
    const whole = sx === 0 && sy === 0 && Math.abs(sw - w) < 0.01 && Math.abs(sh - h) < 0.01, kx = dw / sw, ky = dh / sh, video = img.localName === 'video';
    // A video laid straight over the whole canvas, which is how it gets onto a 3D object: its pixels are the canvas's.
    if (video && whole && this.m.every((v, i) => v === BLANK[i]) && x === 0 && y === 0 && dw === this.canvas.width && dh === this.canvas.height && dw === w && dh === h && this.globalAlpha === 1 && !this.clips.length) { this.out = []; this.defs = []; this.direct = globalThis.__web.pixelsOf(img); this.out.push(null); this.canvas._drawn(); return; }
    const draw = pictureOf(img); let s = `<g transform="matrix(${this.m.map(f).join(' ')})">`;
    if (whole) s += draw(x, y, dw, dh); else { const id = this._id(); this.defs.push(`<clipPath id="${id}"><rect x="${f(x)}" y="${f(y)}" width="${f(dw)}" height="${f(dh)}"/></clipPath>`); s += `<g clip-path="url(#${id})">${draw(x - sx * kx, y - sy * ky, w * kx, h * ky)}</g>`; }
    this._put(s + '</g>');
  }
  getImageData(x, y, w, h) { const o = new globalThis.ImageData(w, h); if (!this.out.length) return o; const {px, w: W, h: H} = globalThis.__web.pixelsOf(this.canvas); for (let j = 0; j < h; j++) { const r = y + j; if (r < 0 || r >= H) continue; const a = Math.max(0, x), b = Math.min(W, x + w); if (b > a) o.data.set(px.subarray((r * W + a) * 4, (r * W + b) * 4), (j * w + a - x) * 4); } return o; }
  createImageData(w, h) { return typeof w === 'object' ? new globalThis.ImageData(w.width, w.height) : new globalThis.ImageData(w, h); }
  putImageData(d, x, y) { const p = rawPicture(d.data, d.width, d.height); if (!x && !y && d.width >= this.canvas.width && d.height >= this.canvas.height) { this.out = []; } this.out.push(`<image href="${p}" x="${f(x)}" y="${f(y)}" width="${d.width}" height="${d.height}"/>`); this.canvas._drawn(); }
  isPointInPath() { return false; } isPointInStroke() { return false; } getContextAttributes() { return {alpha: true}; } drawFocusIfNeeded() {}
}
for (const n of ['fillStyle', 'strokeStyle', 'filter', 'font']) { const k = '$' + n; Object.defineProperty(Context.prototype, n, {get() { return this[k]; }, set(v) { if (v != null && v !== '') this[k] = typeof v === 'string' ? v : v; }}); }
globalThis.Path2D = Path2D; globalThis.CanvasRenderingContext2D = Context; globalThis.CanvasGradient = Gradient; globalThis.CanvasPattern = Tile;

// Straight pixels as a QOI file, a simple format without loss that Blotion reads quickly.
let made = 0;
export const rawPicture = (px, w, h, flip) => { const p = `${globalThis.__web.place.cache}/px-${globalThis.__native.pid}-c${globalThis.__blot?.worker ?? 0}-${made++}.qoi`; globalThis.__native.writeQoi(p, px, w, h, !!flip); return p; };
// How a picture, a video or another canvas is written inside SVG.
const pictureOf = (img) => {
  if (img.localName === 'canvas') { const s = img._inside(); return (x, y, w, h) => `<svg x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" viewBox="0 0 ${img.width} ${img.height}" preserveAspectRatio="none">${s}</svg>`; }
  if (img.data) { const p = rawPicture(img.data, img.width, img.height); return (x, y, w, h) => `<image href="${p}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="none"/>`; }
  if (img.localName === 'video') { const {px, w: W, h: H} = globalThis.__web.pixelsOf(img), p = rawPicture(px, W, H); return (x, y, w, h) => `<image href="${p}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="none"/>`; }
  const p = globalThis.__web.fileOf(img.currentSrc || img.src);
  return (x, y, w, h) => `<image href="${esc(p)}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="none"/>`;
};

let keys = 0;
export const canvasFor = (Base) => class extends Base {
  get _key() { return (this._k ??= `cv${keys++}`); }
  get width() { return Math.floor(+(this.getAttribute('width') ?? 300)); } set width(v) { this._attrs.set('width', String(Math.floor(+v || 0))); this._wipe(); } get height() { return Math.floor(+(this.getAttribute('height') ?? 150)); } set height(v) { this._attrs.set('height', String(Math.floor(+v || 0))); this._wipe(); }
  _wipe() { if (this._c2) this._c2._reset(); this._gl?._sized?.(); this._drawn(); }
  _drawn() { for (let n = this; n && n._html !== null; n = n.parentNode) n._html = null; }
  getContext(kind, o) { if (kind === '2d') return this._gl ? null : (this._c2 ??= new Context(this)); if (/webgl/.test(kind)) { if (this._c2) return null; return (this._gl ??= glContext(this, kind, o)); } return null; }
  _inside() { if (this._c2) { const c = this._c2; if (c.out[0] === null) c.out[0] = c.direct || c.last ? `<image href="${rawPicture((c.direct ?? c.last).px, this.width, this.height)}" width="${this.width}" height="${this.height}"/>` : ''; return `${c.defs.length ? `<defs>${c.defs.join('')}</defs>` : ''}${c.out.join('')}`; } const p = this._gl?._picture(); return p ? `<image href="${p}" width="${this.width}" height="${this.height}"/>` : ''; }
  _draw(css) { const w = this.width, h = this.height, c = css.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); if (this._gl) { const p = this._gl._picture(); return p ? `<img src="${p}" width="${w}" height="${h}" style="${c}">` : `<div style="width:${w}px;height:${h}px;${c}"></div>`; } return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="overflow:hidden;${c}">${this._inside()}</svg>`; }
  toDataURL(kind) { if (this._gl || kind !== 'image/svg+xml') { const {px, w, h} = globalThis.__web.pixelsOf(this), p = rawPicture(px, w, h); return 'data:image/qoi;base64,' + globalThis.__web.toBase64(new Uint8Array(globalThis.__native.readBytes(p))); } return this._svg(); }
  _svg() { return 'data:image/svg+xml;base64,' + globalThis.btoa(unescape(encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${this.width}" height="${this.height}" viewBox="0 0 ${this.width} ${this.height}">${this._inside()}</svg>`))); }
  toBlob(f) { Promise.resolve().then(() => f(new globalThis.Blob([globalThis.atob(this._svg().split(',')[1])], {type: 'image/svg+xml'}))); }
  captureStream() { return {getTracks: () => []}; } transferControlToOffscreen() { return this; }
};
