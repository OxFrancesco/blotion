// What a page finds around it in a browser: window, timers, fetch, pictures, fonts. Runs before the project's own code.
// Time doesn't pass by itself. Timers run in order when a frame waits for something, so a render never depends on the clock.
import {Comment, Document, families, noteFonts, Element, Event, EventTarget, Fragment, HTMLElement, Node, parseMarkup, restyle, Style, SVGElement, Text} from './dom.js';
import {addSheet, fontFaces, forget, named, needsVars, resolveVars, rgbaText, sheetFor, toRgba} from './css.js';
import {install} from './intl.js';
import {Path} from './path.js';
import {canvasFor} from './canvas.js';
import {N} from './native.js';

const g = globalThis;
g.window = g.self = g.top = g.parent = g;
install(g);

// ---- time

let clock = 0, ids = 1; const timers = new Map();
const t0 = 1.7e12;
const later = (f, ms = 0, a = [], every = 0) => { const id = ids++; if (typeof f === 'function') timers.set(id, {f, at: clock + Math.max(0, Math.trunc(+ms) || 0), a, every}); return id; };
g.setTimeout = (f, ms, ...a) => later(f, ms, a);
g.setInterval = (f, ms, ...a) => later(f, ms, a, Math.max(1, Math.trunc(+ms) || 1));
g.setImmediate = (f, ...a) => later(f, 0, a);
g.clearTimeout = g.clearInterval = g.clearImmediate = g.cancelAnimationFrame = g.cancelIdleCallback = (id) => { timers.delete(id); };
g.requestAnimationFrame = (f) => later(() => f(clock), 16);
g.requestIdleCallback = (f) => later(() => f({didTimeout: false, timeRemaining: () => 50}), 1);
g.queueMicrotask ??= (f) => { Promise.resolve().then(f); };
g.performance = {now: () => clock, timeOrigin: t0, mark() {}, measure() {}, clearMarks() {}, clearMeasures() {}, getEntriesByName: () => [], getEntriesByType: () => [], getEntries: () => []};
g.MessageChannel = class { constructor() { const a = new EventTarget(), b = new EventTarget(), link = (x, y) => { x.postMessage = (data) => later(() => y.dispatchEvent(new Event('message', {data})), 0); x.start = x.close = () => {}; }; link(a, b); link(b, a); this.port1 = a; this.port2 = b; } };
g.MessagePort = class {};
// Runs the timer that's due first. False when there's none within `most` milliseconds.
export const tick = (most = Infinity) => {
  let id = 0, t = null;
  for (const [k, v] of timers) if (!t || v.at < t.at) { id = k; t = v; }
  if (!t || t.at > clock + most) return false;
  clock = Math.max(clock, t.at);
  if (t.every) t.at = clock + t.every; else timers.delete(id);
  t.f(...t.a);
  N.jobs();
  return true;
};
export const now = () => clock;
export const setClock = (ms) => { clock = Math.max(clock, ms); };
export const due = () => { for (const v of timers.values()) if (v.at <= clock && !v.every) return true; return false; };

// ---- words and addresses

const show = (x, deep = 0) => { if (typeof x === 'string') return deep ? JSON.stringify(x) : x; if (x instanceof Error) return `${x.message}\n${x.stack ?? ''}`; if (typeof x === 'function') return `[function ${x.name}]`; if (typeof x !== 'object' || x === null) return String(x); if (x instanceof Node) return `<${x.nodeName}>`; if (deep > 2) return '…'; try { return Array.isArray(x) ? `[${x.slice(0, 50).map((v) => show(v, deep + 1)).join(', ')}]` : `{${Object.entries(x).slice(0, 30).map(([k, v]) => `${k}: ${show(v, deep + 1)}`).join(', ')}}`; } catch { return '[object]'; } };
export const said = new Set();
const say = (kind) => (...a) => { let s = a; if (typeof a[0] === 'string' && /%[sdifoOc]/.test(a[0])) { let i = 1; s = [a[0].replace(/%([sdifoOc])/g, (m, c) => (i < a.length ? (c === 'c' ? (i++, '') : show(a[i++])) : m)), ...a.slice(i)]; } const t = s.map((x) => show(x)).join(' '); if (g.__blot?.quiet || said.has(t)) return; if (said.size < 500) said.add(t); N.log(kind + t); };
g.console = {log: say(''), info: say(''), debug() {}, trace() {}, warn: say('warning: '), error: say('error: '), group() {}, groupCollapsed() {}, groupEnd() {}, time() {}, timeEnd() {}, table: say(''), assert() {}, count() {}, dir: say('')};

g.TextEncoder = class { get encoding() { return 'utf-8'; } encode(s = '') { s = String(s); const o = []; for (const ch of s) { const c = ch.codePointAt(0); if (c < 128) o.push(c); else if (c < 2048) o.push(192 | (c >> 6), 128 | (c & 63)); else if (c < 65536) o.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63)); else o.push(240 | (c >> 18), 128 | ((c >> 12) & 63), 128 | ((c >> 6) & 63), 128 | (c & 63)); } return new Uint8Array(o); } encodeInto(s, u) { const b = this.encode(s); u.set(b.subarray(0, u.length)); return {read: s.length, written: Math.min(b.length, u.length)}; } };
g.TextDecoder = class {
  constructor(e = 'utf-8') { this.encoding = String(e).toLowerCase(); }
  decode(b) {
    if (!b) return '';
    const u = b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength), p = []; let s = '';
    if (/16/.test(this.encoding)) { for (let i = 0; i + 1 < u.length; i += 2) s += String.fromCharCode(u[i] | (u[i + 1] << 8)); return s; }
    for (let i = u[0] === 0xef && u[1] === 0xbb ? 3 : 0; i < u.length;) { const c = u[i++]; let v; if (c < 128) v = c; else if (c < 224) v = ((c & 31) << 6) | (u[i++] & 63); else if (c < 240) v = ((c & 15) << 12) | ((u[i++] & 63) << 6) | (u[i++] & 63); else v = ((c & 7) << 18) | ((u[i++] & 63) << 12) | ((u[i++] & 63) << 6) | (u[i++] & 63); p.push(v > 0x10ffff ? 0xfffd : v); if (p.length > 4000) { s += String.fromCodePoint(...p); p.length = 0; } }
    return s + String.fromCodePoint(...p);
  }
};
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export const toBase64 = (u) => { const o = []; for (let i = 0; i < u.length; i += 3) { const n = (u[i] << 16) | ((u[i + 1] ?? 0) << 8) | (u[i + 2] ?? 0); o.push(B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < u.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < u.length ? B64[n & 63] : '=')); } return o.join(''); };
const back64 = new Uint8Array(256); for (let i = 0; i < 64; i++) back64[B64.charCodeAt(i)] = i; back64[45] = 62; back64[95] = 63;
export const fromBase64 = (s) => { s = s.replace(/[\s=]+/g, ''); const o = new Uint8Array(Math.floor((s.length * 3) / 4)); let k = 0; for (let i = 0; i < s.length; i += 4) { const n = (back64[s.charCodeAt(i)] << 18) | (back64[s.charCodeAt(i + 1)] << 12) | ((back64[s.charCodeAt(i + 2)] ?? 0) << 6) | (back64[s.charCodeAt(i + 3)] ?? 0); o[k++] = n >> 16; if (k < o.length) o[k++] = n >> 8; if (k < o.length) o[k++] = n; } return o; };
g.btoa = (s) => toBase64(Uint8Array.from(String(s), (c) => c.charCodeAt(0)));
g.atob = (s) => { const u = fromBase64(String(s)); let o = ''; for (const c of u) o += String.fromCharCode(c); return o; };

g.URLSearchParams = class URLSearchParams {
  constructor(i = '') { this.l = []; const d = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } }; if (typeof i === 'string') { for (const p of i.replace(/^\?/, '').split('&')) if (p) { const k = p.indexOf('='); this.l.push(k < 0 ? [d(p), ''] : [d(p.slice(0, k)), d(p.slice(k + 1))]); } } else for (const [k, v] of i[Symbol.iterator] ? i : Object.entries(i)) this.l.push([String(k), String(v)]); }
  get(k) { return this.l.find((x) => x[0] === k)?.[1] ?? null; } getAll(k) { return this.l.filter((x) => x[0] === k).map((x) => x[1]); } has(k) { return this.l.some((x) => x[0] === k); }
  set(k, v) { const i = this.l.findIndex((x) => x[0] === k); if (i < 0) this.l.push([k, String(v)]); else { this.l[i][1] = String(v); this.l = this.l.filter((x, j) => j <= i || x[0] !== k); } }
  append(k, v) { this.l.push([k, String(v)]); } delete(k) { this.l = this.l.filter((x) => x[0] !== k); } sort() { this.l.sort((a, b) => (a[0] < b[0] ? -1 : 1)); }
  forEach(f) { for (const [k, v] of this.l) f(v, k, this); } keys() { return this.l.map((x) => x[0])[Symbol.iterator](); } values() { return this.l.map((x) => x[1])[Symbol.iterator](); } entries() { return this.l[Symbol.iterator](); } [Symbol.iterator]() { return this.entries(); }
  toString() { const e = (s) => encodeURIComponent(s).replace(/%20/g, '+'); return this.l.map(([k, v]) => `${e(k)}=${e(v)}`).join('&'); }
};
const blobs = new Map();
g.URL = class URL {
  constructor(u, b) {
    u = String(u).trim();
    let m = /^([a-zA-Z][-+.\w]*):(?:\/\/(?:([^/?#@]*)@)?([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/.exec(u);
    if (!m) { if (b === undefined) throw new TypeError(`Invalid URL: ${u}`); const p = new URL(b); const at = p.protocol + '//' + p.host; if (u.startsWith('//')) u = p.protocol + u; else if (u[0] === '/') u = at + u; else if (u[0] === '?') u = at + p.pathname + u; else if (u[0] === '#') u = at + p.pathname + p.search + u; else u = at + (u ? p.pathname.replace(/[^/]*$/, '') + u : p.pathname + p.search); m = /^([a-zA-Z][-+.\w]*):(?:\/\/(?:([^/?#@]*)@)?([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/.exec(u); }
    this.protocol = m[1].toLowerCase() + ':'; const [user = '', pass = ''] = (m[2] ?? '').split(':'); this.username = user; this.password = pass; this._slash = m[3] !== undefined;
    const h = /^(.*?)(?::(\d+))?$/.exec(m[3] ?? ''); this.hostname = h[1].toLowerCase(); this.port = h[2] ?? '';
    let p = m[4]; if (this._slash) { const o = []; for (const s of (p || '/').split('/').slice(1)) { if (s === '..') o.pop(); else if (s !== '.') o.push(s); } p = '/' + o.join('/'); } this.pathname = p.replace(/ /g, '%20'); this.hash = m[6] && m[6] !== '#' ? m[6] : ''; this.searchParams = new g.URLSearchParams(m[5] ?? ''); this._q = m[5] ?? '';
  }
  get search() { const s = this.searchParams.toString(); const was = new g.URLSearchParams(this._q).toString(); return s === was ? (this._q === '?' ? '' : this._q) : s ? '?' + s : ''; } set search(v) { this._q = v; this.searchParams = new g.URLSearchParams(v); }
  get host() { return this.hostname + (this.port ? ':' + this.port : ''); } get origin() { return this._slash ? `${this.protocol}//${this.host}` : 'null'; }
  get href() { return `${this.protocol}${this._slash ? '//' : ''}${this.username ? this.username + (this.password ? ':' + this.password : '') + '@' : ''}${this.host}${this.pathname}${this.search}${this.hash}`; }
  toString() { return this.href; } toJSON() { return this.href; }
  static canParse(u, b) { try { return !!new URL(u, b); } catch { return false; } }
  static createObjectURL(b) { const k = `blob:blotion/${ids++}`; blobs.set(k, b); return k; } static revokeObjectURL() {}
};
g.location = new g.URL('http://localhost:3000/'); g.location.reload = g.location.assign = g.location.replace = () => {}; g.location.ancestorOrigins = [];
g.history = {pushState() {}, replaceState() {}, back() {}, forward() {}, state: null, length: 1};
g.navigator = {userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Blotion', platform: 'Linux x86_64', vendor: 'Google Inc.', language: 'en-US', languages: ['en-US', 'en'], onLine: true, hardwareConcurrency: 1, maxTouchPoints: 0, mediaDevices: {}, clipboard: {}, permissions: {query: async () => ({state: 'denied'})}};

// ---- files: a path on this computer, a data: or blob: address, or something on the web, which is fetched once and kept

export const place = {public: '', cache: '', dir: '', ...g.__places};
const hash = (s) => { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); b = Math.imul(b ^ s.charCodeAt(i), 0x85ebca6b) ^ (b >>> 13); } return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'); };
const ENDS = {'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg', 'image/avif': '.avif', 'image/qoi': '.qoi', 'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'video/mp4': '.mp4', 'video/webm': '.webm', 'font/woff2': '.woff2', 'font/ttf': '.ttf'};
const TYPES = {json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', txt: 'text/plain', css: 'text/css', html: 'text/html', js: 'text/javascript', csv: 'text/csv', ttf: 'font/ttf', woff2: 'font/woff2'};
const kept = new Map();
// The file behind an address, or null when there's none.
export const fileOf = (u, headers) => {
  u = String(u); const was = u; let p = kept.get(u); if (p !== undefined) return p;
  p = null;
  if (u.startsWith('data:')) {
    const c = u.indexOf(','), head = u.slice(5, c), body = u.slice(c + 1), type = head.split(';')[0];
    p = `${place.cache}/${hash(u)}${ENDS[type] ?? '.bin'}`;
    if (!N.exists(p)) N.writeBytes(p, /;base64/i.test(head) ? fromBase64(decodeURIComponent(body)) : new g.TextEncoder().encode(decodeURIComponent(body)));
  } else if (u.startsWith('blob:')) { const b = blobs.get(u); if (b) { p = `${place.cache}/${hash(u + b.size)}-${ids++}${ENDS[b.type] ?? '.bin'}`; N.writeBytes(p, b._u); } }
  else {
    if (/^https?:\/\/localhost(:\d+)?\//.test(u)) u = u.replace(/^https?:\/\/[^/]*/, '');
    if (/^(https?:)?\/\//.test(u)) {
      if (u.startsWith('//')) u = 'https:' + u;
      const end = /\.(\w{2,5})(?:$|[?#])/.exec(u.split('?')[0])?.[1]; p = `${place.cache}/${hash(u + (headers ? JSON.stringify(headers) : ''))}${end ? '.' + end : ''}`;
      if (!N.exists(p)) { if (!N.fetch(u, p, Object.entries(headers ?? {}).map(([k, v]) => `${k}: ${v}`))) p = null; }
    } else {
      let q = u.replace(/^file:\/\//, '').split('#')[0]; if (!N.exists(q)) q = q.split('?')[0]; const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
      for (const t of [q, dec(q), `${place.public}/${q.replace(/^\/+/, '')}`, `${place.public}/${dec(q).replace(/^\/+/, '')}`, `${place.dir}/${q.replace(/^\/+/, '')}`]) if (N.exists(t) === 1) { p = t; break; }
    }
  }
  kept.set(was, p);
  return p;
};

// A path that can stand in a style without quoting: an odd one gets a link with a plain name.
const plainPath = (p) => { if (!/['"()\s;,&<>%#?]/.test(p)) return p; const l = `${place.cache}/link-${hash(p)}${/\.\w+$/.exec(p)?.[0] ?? ''}`; if (!N.exists(l)) N.link(p, l); return l; };
needsVars.file = (u) => { if (u[0] === '#') return u; const p = fileOf(u); if (!p) throw new Error(`cannot read picture ${u.slice(0, 200)}`); return p; };
const turnedUrls = new Map();
needsVars.urls = (s) => { let o = turnedUrls.get(s); if (o === undefined) { o = s.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/g, (m, a, b, c) => { const u = a ?? b ?? c; return u[0] === '#' ? m : `url(${plainPath(needsVars.file(u))})`; }); if (turnedUrls.size > 500) turnedUrls.clear(); turnedUrls.set(s, o); } return o; };

// The simple half of streams: what's put in comes out in order.
g.ReadableStream = class ReadableStream {
  constructor(src = {}) { this.q = []; this.w = []; this.done = false; this.src = src; const c = {enqueue: (v) => { const r = this.w.shift(); if (r) r[0]({value: v, done: false}); else this.q.push(v); }, close: () => { this.done = true; for (const r of this.w) r[0]({value: undefined, done: true}); this.w = []; }, error: (e) => { this.bad = e; for (const r of this.w) r[1](e); }, desiredSize: 1}; this.c = c; this.up = Promise.resolve(src.start?.(c)); }
  getReader() { const s = this; return {read: () => new Promise((ok, no) => { if (s.q.length) return ok({value: s.q.shift(), done: false}); if (s.bad) return no(s.bad); if (s.done) return ok({value: undefined, done: true}); s.w.push([ok, no]); s.up.then(() => s.src.pull?.(s.c)).catch(no); }), releaseLock() {}, cancel: async () => { s.src.cancel?.(); }, closed: Promise.resolve()}; }
  async *[Symbol.asyncIterator]() { const r = this.getReader(); for (;;) { const {value, done} = await r.read(); if (done) return; yield value; } } async cancel() {} get locked() { return false; } tee() { return [this, this]; }
  pipeThrough(t) { this.pipeTo(t.writable); return t.readable; } async pipeTo(w) { const o = w.getWriter(); for await (const v of this) await o.write(v); await o.close(); }
};
g.WritableStream = class { constructor(s = {}) { this.s = s; } getWriter() { return {write: async (v) => this.s.write?.(v), close: async () => this.s.close?.(), abort: async () => {}, releaseLock() {}, ready: Promise.resolve(), closed: Promise.resolve()}; } };
g.TransformStream = class { constructor(t = {}) { let c; this.readable = new g.ReadableStream({start: (x) => { c = x; }}); this.writable = new g.WritableStream({write: (v) => (t.transform ? t.transform(v, c) : c.enqueue(v)), close: async () => { await t.flush?.(c); c.close(); }}); } };

class Headers { constructor(o = {}) { this.m = new Map(); for (const [k, v] of o instanceof Headers ? o.m : Array.isArray(o) ? o : Object.entries(o ?? {})) this.set(k, v); } get(k) { return this.m.get(k.toLowerCase()) ?? null; } set(k, v) { this.m.set(k.toLowerCase(), String(v)); } has(k) { return this.m.has(k.toLowerCase()); } append(k, v) { this.set(k, v); } delete(k) { this.m.delete(k.toLowerCase()); } forEach(f) { this.m.forEach((v, k) => f(v, k)); } entries() { return this.m.entries(); } [Symbol.iterator]() { return this.m.entries(); } }
g.Headers = Headers;
const bytesOf = (x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : x instanceof g.Blob ? x._u : new g.TextEncoder().encode(String(x)));
g.Blob = class Blob { constructor(p = [], o = {}) { const l = p.map(bytesOf), n = l.reduce((a, b) => a + b.length, 0); this._u = new Uint8Array(n); let i = 0; for (const b of l) { this._u.set(b, i); i += b.length; } this.type = o.type ?? ''; } get size() { return this._u.length; } async arrayBuffer() { return this._u.slice().buffer; } async text() { return new g.TextDecoder().decode(this._u); } slice(a, b, type) { return new Blob([this._u.slice(a, b)], {type: type ?? this.type}); } };
g.File = class extends g.Blob { constructor(p, name, o) { super(p, o); this.name = name; } };
g.FileReader = class extends EventTarget { _go(f) { Promise.resolve().then(() => { this.result = f(); this.readyState = 2; this.dispatchEvent(new Event('load')); this.dispatchEvent(new Event('loadend')); }); } readAsDataURL(b) { this._go(() => `data:${b.type};base64,${toBase64(b._u)}`); } readAsText(b) { this._go(() => new g.TextDecoder().decode(b._u)); } readAsArrayBuffer(b) { this._go(() => b._u.slice().buffer); } };
g.Response = class Response { constructor(b, o = {}) { this._u = b == null ? new Uint8Array(0) : bytesOf(b); this.status = o.status ?? 200; this.ok = this.status < 300; this.statusText = o.statusText ?? ''; this.headers = new Headers(o.headers); this.url = o.url ?? ''; this.type = 'basic'; } get body() { return (this._b ??= new g.ReadableStream({start: (c) => { if (this._u.length) c.enqueue(this._u); c.close(); }})); } get bodyUsed() { return false; } async arrayBuffer() { return this._u.slice().buffer; } async text() { return new g.TextDecoder().decode(this._u); } async json() { return JSON.parse(await this.text()); } async blob() { return new g.Blob([this._u], {type: this.headers.get('content-type') ?? ''}); } clone() { return new Response(this._u, this); } };
g.Request = class { constructor(u, o = {}) { this.url = String(u.url ?? u); Object.assign(this, o); } };
g.fetch = async (u, o = {}) => {
  const url = String(u?.url ?? u); if (o.method && !/^(GET|HEAD)$/i.test(o.method)) throw new TypeError(`Blotion only fetches files and pages: ${o.method} ${url}`);
  const p = fileOf(url, o.headers ? Object.fromEntries(new Headers(o.headers)) : undefined), b = p && N.readBytes(p);
  if (!b) { if (/^https?:/.test(url) && !/^https?:\/\/localhost/.test(url)) throw new TypeError(`Failed to fetch ${url}`); return new g.Response('not found', {status: 404, url}); }
  const e = (p.match(/\.(\w+)$/) ?? [])[1]?.toLowerCase(), part = /^bytes=(\d+)-(\d*)$/.exec(new Headers(o.headers ?? u?.headers).get('range') ?? '');
  if (part) { const from = +part[1], to = part[2] ? Math.min(+part[2], b.byteLength - 1) : b.byteLength - 1; return new g.Response(b.slice(from, to + 1), {status: 206, url, headers: {'content-type': TYPES[e] ?? 'application/octet-stream', 'content-length': to + 1 - from, 'content-range': `bytes ${from}-${to}/${b.byteLength}`, 'accept-ranges': 'bytes'}}); }
  return new g.Response(b, {url, headers: {'content-type': TYPES[e] ?? 'application/octet-stream', 'content-length': b.byteLength}});
};
g.XMLHttpRequest = class extends EventTarget { open(m, u) { this.u = u; this.readyState = 1; } setRequestHeader() {} getResponseHeader() { return null; } getAllResponseHeaders() { return ''; } abort() {} overrideMimeType() {} send() { g.fetch(this.u).then(async (r) => { this.status = r.status; this.readyState = 4; this.responseURL = this.u; this.response = this.responseType === 'arraybuffer' ? await r.arrayBuffer() : this.responseType === 'json' ? await r.json() : this.responseType === 'blob' ? await r.blob() : await r.text(); if (typeof this.response === 'string') this.responseText = this.response; this.dispatchEvent(new Event('readystatechange')); this.dispatchEvent(new Event('load')); this.dispatchEvent(new Event('loadend')); }, (e) => this.dispatchEvent(new Event('error', {error: e}))); } };

// ---- odds and ends

g.Event = Event; g.EventTarget = EventTarget;
g.CustomEvent = class extends Event { constructor(t, o = {}) { super(t, o); this.detail = o.detail ?? null; } };
for (const n of ['MouseEvent', 'PointerEvent', 'KeyboardEvent', 'FocusEvent', 'InputEvent', 'UIEvent', 'WheelEvent', 'TouchEvent', 'MessageEvent', 'ProgressEvent', 'ErrorEvent', 'AnimationEvent', 'TransitionEvent', 'ClipboardEvent', 'DragEvent']) g[n] = class extends Event {};
g.AbortController = class { constructor() { this.signal = new EventTarget(); this.signal.aborted = false; this.signal.throwIfAborted = () => {}; } abort(r) { if (this.signal.aborted) return; this.signal.aborted = true; this.signal.reason = r; this.signal.dispatchEvent(new Event('abort')); } }; g.AbortSignal = class {};
g.DOMException = class extends Error { constructor(m, n = 'Error') { super(m); this.name = n; } };
g.structuredClone ??= (x) => { const seen = new Map(), go = (v) => { if (typeof v !== 'object' || v === null) return v; if (seen.has(v)) return seen.get(v); if (v instanceof Date) return new Date(+v); if (v instanceof RegExp) return new RegExp(v); if (v instanceof ArrayBuffer) return v.slice(0); if (ArrayBuffer.isView(v)) return v.slice ? v.slice() : new v.constructor(v.buffer.slice(0)); let o; if (v instanceof Map) { o = new Map(); seen.set(v, o); v.forEach((b, a) => o.set(go(a), go(b))); return o; } if (v instanceof Set) { o = new Set(); seen.set(v, o); v.forEach((a) => o.add(go(a))); return o; } o = Array.isArray(v) ? [] : {}; seen.set(v, o); for (const k of Object.keys(v)) o[k] = go(v[k]); return o; }; return go(x); };
// Random numbers have to be the same in every worker. Remotion tells people to use random() for that reason; here even Math.random is repeatable.
let seed = 0x9e3779b9; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = rnd;
g.crypto = {getRandomValues: (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(rnd() * 4294967296); return a; }, randomUUID: () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(rnd() * 16).toString(16)), subtle: {}};
const watcher = class { constructor(f) { this.f = f; } observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
g.MutationObserver = g.PerformanceObserver = watcher;
g.IntersectionObserver = class extends watcher { observe(el) { later(() => this.f([{target: el, isIntersecting: true, intersectionRatio: 1, boundingClientRect: el.getBoundingClientRect()}], this), 0); } };
g.ResizeObserver = class extends watcher { observe(el) { later(() => { const r = el.getBoundingClientRect(), s = [{inlineSize: r.width, blockSize: r.height}]; if (el.isConnected) this.f([{target: el, contentRect: {x: 0, y: 0, top: 0, left: 0, width: r.width, height: r.height, right: r.width, bottom: r.height}, borderBoxSize: s, contentBoxSize: s, devicePixelContentBoxSize: s}], this); }, 0); } };
const store = () => { const m = new Map(); return {getItem: (k) => m.get(String(k)) ?? null, setItem: (k, v) => void m.set(String(k), String(v)), removeItem: (k) => void m.delete(String(k)), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }}; };
g.localStorage = store(); g.sessionStorage = store();
g.alert = g.confirm = g.prompt = g.scrollTo = g.scroll = g.focus = g.blur = g.close = g.postMessage = g.print = () => {}; g.open = () => null;
Object.assign(g, {scrollX: 0, scrollY: 0, pageXOffset: 0, pageYOffset: 0, devicePixelRatio: 1, isSecureContext: true, origin: 'http://localhost:3000', screen: {width: 1920, height: 1080, availWidth: 1920, availHeight: 1080, colorDepth: 24, orientation: {type: 'landscape-primary', angle: 0}}, innerWidth: 1920, innerHeight: 1080, outerWidth: 1920, outerHeight: 1080, frames: [], length: 0, name: ''});
const here = new EventTarget(); for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent']) g[k] = (...a) => here[k](...a);
g.matchMedia = (q) => ({matches: mediaNow(q), media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false});
import {media as mediaNow} from './css.js';
g.CSS = {escape: (s) => String(s).replace(/[^-\w\u0080-\uffff]/g, (c) => '\\' + c).replace(/^\d/, (c) => `\\3${c} `), supports: () => true, registerProperty() {}, px: (n) => `${n}px`};
g.customElements = {define() {}, get: () => undefined, whenDefined: async () => {}};
g.DOMParser = class { parseFromString(s, t) { const d = new Document(make); const l = parseMarkup(d, s); if (/xml/.test(t)) { d.removeChild(d.documentElement); for (const n of l) if (n.nodeType === 1) { d.appendChild(n); d.documentElement = n; } } else for (const n of l) d.body.appendChild(n); return d; } };
g.XMLSerializer = class { serializeToString(n) { let s = n.outerHTML ?? n.documentElement?.outerHTML ?? ''; if (n.localName === 'svg' && !/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); return s; } };
g.DOMMatrix = g.WebKitCSSMatrix = class DOMMatrix {
  constructor(m) { const v = Array.isArray(m) ? m : typeof m === 'string' && /matrix\(/.test(m) ? m.match(/-?[\d.e-]+/g).map(Number) : [1, 0, 0, 1, 0, 0]; [this.a, this.b, this.c, this.d, this.e, this.f] = v; }
  get m11() { return this.a; } get m12() { return this.b; } get m21() { return this.c; } get m22() { return this.d; } get m41() { return this.e; } get m42() { return this.f; } get is2D() { return true; }
  multiply(o) { return new DOMMatrix([this.a * o.a + this.c * o.b, this.b * o.a + this.d * o.b, this.a * o.c + this.c * o.d, this.b * o.c + this.d * o.d, this.a * o.e + this.c * o.f + this.e, this.b * o.e + this.d * o.f + this.f]); }
  translate(x = 0, y = 0) { return this.multiply({a: 1, b: 0, c: 0, d: 1, e: x, f: y}); } scale(x = 1, y = x) { return this.multiply({a: x, b: 0, c: 0, d: y, e: 0, f: 0}); } rotate(r = 0) { const t = (r * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return this.multiply({a: c, b: s, c: -s, d: c, e: 0, f: 0}); }
  inverse() { const {a, b, c, d, e, f} = this, k = a * d - b * c; return new DOMMatrix([d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]); }
  transformPoint(p) { return {x: this.a * p.x + this.c * p.y + this.e, y: this.b * p.x + this.d * p.y + this.f, z: 0, w: 1}; } toString() { return `matrix(${this.a}, ${this.b}, ${this.c}, ${this.d}, ${this.e}, ${this.f})`; }
};
g.DOMPoint = class { constructor(x = 0, y = 0, z = 0, w = 1) { Object.assign(this, {x, y, z, w}); } matrixTransform(m) { return m.transformPoint(this); } };
g.DOMRect = class { constructor(x = 0, y = 0, width = 0, height = 0) { Object.assign(this, {x, y, width, height, left: x, top: y, right: x + width, bottom: y + height}); } };

// ---- pictures, footage and fonts as elements

// Width and height from the first bytes of a picture.
const sizes = new Map();
export const pictureSize = (p) => {
  let r = sizes.get(p); if (r !== undefined) return r;
  const b = p && N.readBytes(p); r = null;
  if (b) {
    const u = new Uint8Array(b), v = new DataView(b), s4 = (i) => String.fromCharCode(u[i], u[i + 1], u[i + 2], u[i + 3]);
    if (u[0] === 0x89 && s4(12) === 'IHDR') r = [v.getUint32(16), v.getUint32(20)];
    else if (s4(0) === 'GIF8') r = [v.getUint16(6, true), v.getUint16(8, true)];
    else if (s4(0) === 'RIFF' && s4(8) === 'WEBP') r = s4(12) === 'VP8X' ? [1 + (u[24] | (u[25] << 8) | (u[26] << 16)), 1 + (u[27] | (u[28] << 8) | (u[29] << 16))] : s4(12) === 'VP8L' ? [1 + (((u[22] & 63) << 8) | u[21]), 1 + (((u[24] & 15) << 10) | (u[23] << 2) | (u[22] >> 6))] : [v.getUint16(26, true) & 16383, v.getUint16(28, true) & 16383];
    else if (u[0] === 0xff && u[1] === 0xd8) { let i = 2, turn = 0; while (i < u.length - 9) { if (u[i] !== 0xff) { i++; continue; } const m = u[i + 1]; if (m === 0xe1 && s4(i + 4) === 'Exif') { const t = i + 10, le = u[t] === 0x49, d = t + v.getUint32(t + 4, le), n = v.getUint16(d, le); for (let k = 0; k < n; k++) if (v.getUint16(d + 2 + k * 12, le) === 0x112) turn = v.getUint16(d + 10 + k * 12, le); } if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { r = [v.getUint16(i + 7), v.getUint16(i + 5)]; if (turn > 4) r.reverse(); break; } i += 2 + (m >= 0xd0 && m <= 0xd9 ? 0 : v.getUint16(i + 2)); } }
    else { const t = new g.TextDecoder().decode(u.subarray(0, 4000)); if (t.includes('<svg')) { const w = /<svg[^>]*\swidth="([\d.]+)/.exec(t), h = /<svg[^>]*\sheight="([\d.]+)/.exec(t), q = /viewBox="([^"]+)"/.exec(t)?.[1].trim().split(/[\s,]+/).map(Number); r = w && h ? [+w[1], +h[1]] : q ? [q[2], q[3]] : [300, 150]; } else { const i = N.probe(p); if (i?.width) r = [i.width, i.height]; } }
  }
  sizes.set(p, r);
  return r;
};
const probes = new Map();
export const probe = (src) => { const p = fileOf(src); if (!p) return null; let i = probes.get(p); if (i === undefined) probes.set(p, (i = N.probe(p))); return i; };

class HTMLImageElement extends HTMLElement {
  get src() { return this.getAttribute('src') ?? ''; } set src(v) { this.setAttribute('src', v); }
  _source() { const s = this.src; Promise.resolve().then(() => { if (this.src !== s) return; const ok = pictureSize(fileOf(s)); this._ok = !!ok; this.dispatchEvent(new Event(ok ? 'load' : 'error')); }); }
  get naturalWidth() { return pictureSize(fileOf(this.src))?.[0] ?? 0; } get naturalHeight() { return pictureSize(fileOf(this.src))?.[1] ?? 0; }
  get width() { return +(this.getAttribute('width') ?? this.naturalWidth); } set width(v) { this.setAttribute('width', v); } get height() { return +(this.getAttribute('height') ?? this.naturalHeight); } set height(v) { this.setAttribute('height', v); }
  get complete() { return true; } async decode() { if (!pictureSize(fileOf(this.src))) throw new Error(`cannot read picture ${this.src}`); } set crossOrigin(v) {} set decoding(v) {} set loading(v) {} set alt(v) {}
  _draw(css) {
    const s = this.src; if (!s) return ''; const p = fileOf(s); if (!p) throw new Error(`cannot read picture ${s}`);
    if (/\.svg$/i.test(p) || (!/\.(png|jpe?g|webp|gif|avif|bmp|qoi)$/i.test(p) && N.readText(p)?.slice(0, 1000).includes('<svg'))) return svgPicture(p, css, this);
    return `<img src="${p.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"${['width', 'height'].map((k) => (this.hasAttribute(k) ? ` ${k}="${this.getAttribute(k)}"` : '')).join('')} style="${attr(css)}">`;
  }
}
export const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const drawings = new Map();
// An SVG file as a picture: the drawing itself, sized as an image would be. Names inside it get a mark of their own, because
// two files may both have a `.cls-1`.
const svgPicture = (p, css, el) => {
  let d = drawings.get(p);
  if (!d) {
    let t = N.readText(p).replace(/<\?xml[^]*?\?>|<!DOCTYPE[^>]*>|<!--[^]*?-->/g, '').trim(); t = t.slice(t.indexOf('<svg')); const own = `s${drawings.size}-`, [w, h] = pictureSize(p);
    // Its pictures are beside it. One that isn't there is left out, as in a browser.
    t = t.replace(/(<image\b[^>]*?\s(?:xlink:)?href=)("[^"]*"|'[^']*')/g, (m, a, q) => { const u = q.slice(1, -1).replace(/&amp;/g, '&'); return u[0] === '#' || u.startsWith('data:') ? m : `${a}"${attr(fileOf(/^(\/|https?:)/.test(u) ? u : `${p.replace(/\/[^/]*$/, '')}/${u}`) ?? '')}"`; });
    for (const m of t.matchAll(/font-family\s*[=:]\s*["']?([^"';>]+)/g)) families.add(m[1]);
    t = t.replace(/\sclass="([^"]*)"/g, (_, c) => ` class="${c.split(/\s+/).filter(Boolean).map((x) => own + x).join(' ')}"`).replace(/\sid="([^"]*)"/g, ` id="${own}$1"`).replace(/url\((["']?)#([^)"']+)\1\)/g, `url(#${own}$2)`).replace(/href="#([^"]+)"/g, `href="#${own}$1"`)
      .replace(/(<style[^>]*>)([^]*?)(<\/style>)/g, (_, a, c, z) => a + c.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/([^{}]+)\{/g, (m) => m.replace(/([.#])(-?[_a-zA-Z][-\w]*)/g, `$1${own}$2`)) + z);
    const head = /^<svg[^>]*>/.exec(t)[0]; let q = head.replace(/\s(width|height|style)=("[^"]*"|'[^']*')/g, ''); if (!/viewBox=/.test(q)) q = q.replace(/>$/, ` viewBox="0 0 ${w} ${h}">`);
    drawings.set(p, (d = {head: q, rest: t.slice(head.length), w, h}));
  }
  const at = (k) => el.hasAttribute(k) || new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*(?!auto)`).test(css), wide = at('width'), high = at('height'), fit = /object-fit:\s*([-\w]+)/.exec(css)?.[1], keep = fit === 'cover' ? 'xMidYMid slice' : fit === 'contain' || fit === 'scale-down' ? 'xMidYMid meet' : wide && high && (!fit || fit === 'fill') ? 'none' : null;
  let head = d.head; if (keep) head = head.replace(/\spreserveAspectRatio="[^"]*"/, '').replace(/>$/, ` preserveAspectRatio="${keep}">`);
  // With one side given, the other follows from the shape.
  if (wide !== high) { const [a, b, k] = wide ? ['width', 'height', d.h / d.w] : ['height', 'width', d.w / d.h], v = new RegExp(`(?:^|;)\\s*${a}\\s*:\\s*([\\d.]+)px`).exec(css)?.[1] ?? (el.hasAttribute(a) ? parseFloat(el.getAttribute(a)) : 0); if (v) css = `${css.replace(new RegExp(`(^|;)\\s*${b}\\s*:\\s*auto`), '$1')};${b}:${v * k}px`; }
  const size = wide || high ? ['width', 'height'].filter((k) => el.hasAttribute(k)).map((k) => ` ${k}="${el.getAttribute(k)}"`).join('') : ` width="${d.w}" height="${d.h}"`;
  return head.replace(/^<svg/, `<svg${size} style="${attr(css)}"`) + d.rest;
};
g.Image = class { constructor(w, h) { const i = g.document.createElement('img'); if (w) i.width = w; if (h) i.height = h; return i; } };

class HTMLMediaElement extends HTMLElement {
  get src() { return this.getAttribute('src') ?? ''; } set src(v) { this.setAttribute('src', v); } get currentSrc() { return this.src; }
  _source() { const s = this.src; Promise.resolve().then(() => { if (this.src !== s) return; const i = probe(s); for (const e of i ? ['loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough'] : ['error']) this.dispatchEvent(new Event(e)); }); }
  get duration() { return probe(this.src)?.duration ?? NaN; } get videoWidth() { return probe(this.src)?.width ?? 0; } get videoHeight() { return probe(this.src)?.height ?? 0; }
  get currentTime() { return this._t ?? 0; } set currentTime(v) { this._t = v; if (this._video) this.setAttribute('at', v); later(() => { this.dispatchEvent(new Event('timeupdate')); this.dispatchEvent(new Event('seeked')); }, 0); }
  get paused() { return true; } get readyState() { return 4; } load() {} pause() {} async play() {} canPlayType() { return 'maybe'; }
}
class HTMLVideoElement extends HTMLMediaElement {
  get _video() { return true; } get width() { return +(this.getAttribute('width') ?? 0); } get height() { return +(this.getAttribute('height') ?? 0); } requestVideoFrameCallback(f) { return later(() => f(clock, {mediaTime: this.currentTime}), 16); }
  _draw(css) { const s = this.src || this.querySelector('source')?.getAttribute('src'); if (!s) return ''; const p = fileOf(s); if (!p) throw new Error(`cannot read video ${s}`); return `<video src="${attr(p)}" at="${this.getAttribute('at') ?? this._t ?? 0}"${['width', 'height'].map((k) => (this.hasAttribute(k) ? ` ${k}="${this.getAttribute(k)}"` : '')).join('')} style="${attr(css)}"></video>`; }
}
class HTMLAudioElement extends HTMLMediaElement { _draw() { return ''; } }
g.Audio = class { constructor(s) { const a = g.document.createElement('audio'); if (s) a.src = s; return a; } };
class HTMLStyleElement extends HTMLElement { get sheet() { const el = this; return {cssRules: [], insertRule(r, i = 0) { this.cssRules.splice(i, 0, {cssText: r}); el._extra = this.cssRules.map((x) => x.cssText); g.document._styled(el); return i; }, deleteRule(i) { this.cssRules.splice(i, 1); }}; } }
class HTMLInputElement extends HTMLElement { get value() { return this._val ?? this.getAttribute('value') ?? ''; } set value(v) { this._val = String(v); this.setAttribute('value', v); } get checked() { return this.hasAttribute('checked'); } set checked(v) { this.toggleAttribute('checked', !!v); } get type() { return this.getAttribute('type') ?? 'text'; } set type(v) { this.setAttribute('type', v); } get defaultValue() { return this.getAttribute('value') ?? ''; } set defaultValue(v) { this.setAttribute('value', v); }
  _draw(css) { const t = this.type; if (t === 'hidden') return ''; if (!/^(text|search|email|url|tel|password|number)$/.test(t)) return undefined; const v = this.value, p = this.getAttribute('placeholder') ?? ''; return `<span style="display:inline-block;white-space:pre;overflow:hidden;${attr(css)}">${attr(v ? (t === 'password' ? '•'.repeat(v.length) : v) : p) || '&nbsp;'}</span>`; } }
class HTMLTextAreaElement extends HTMLElement { get value() { return this._val ?? this.textContent; } set value(v) { this._val = String(v); this.textContent = v; } get defaultValue() { return this.textContent; } set defaultValue(v) { this.textContent = v; } }
class HTMLSelectElement extends HTMLElement { get options() { return this.querySelectorAll('option'); } get value() { return this.options[0]?.getAttribute('value') ?? ''; } set value(v) {} }
class HTMLAnchorElement extends HTMLElement { get href() { return this.getAttribute('href') ?? ''; } set href(v) { this.setAttribute('href', v); } }
class HTMLCanvasElement extends canvasFor(HTMLElement) {}
const make = {img: HTMLImageElement, video: HTMLVideoElement, audio: HTMLAudioElement, style: HTMLStyleElement, input: HTMLInputElement, textarea: HTMLTextAreaElement, select: HTMLSelectElement, a: HTMLAnchorElement, canvas: HTMLCanvasElement};
Object.assign(g, {Node, Text, Comment, Element, HTMLElement, SVGElement, Document, DocumentFragment: Fragment, HTMLImageElement, HTMLMediaElement, HTMLVideoElement, HTMLAudioElement, HTMLStyleElement, HTMLInputElement, HTMLTextAreaElement, HTMLSelectElement, HTMLAnchorElement, HTMLCanvasElement, CSSStyleDeclaration: Style, HTMLDocument: Document, NodeList: Array, HTMLCollection: Array});
for (const n of ['IFrame', 'Div', 'Span', 'Button', 'Form', 'Label', 'Option', 'Paragraph', 'Heading', 'Link', 'Script', 'Template', 'Table', 'Body', 'Html', 'Head']) g[`HTML${n}Element`] ??= class extends HTMLElement {};
for (const n of ['SVG', 'Path', 'Graphics', 'Geometry', 'Text', 'TextContent', 'Circle', 'Rect', 'Line', 'G']) g[`SVG${n}Element`] ??= class extends SVGElement { static [Symbol.hasInstance](x) { return x instanceof SVGElement; } };
g.ShadowRoot = class {}; g.NodeFilter = {SHOW_ALL: -1, SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1};
g.OffscreenCanvas = class { constructor(w, h) { const c = g.document.createElement('canvas'); c.width = w; c.height = h; c.convertToBlob = async () => new g.Blob([]); c.transferToImageBitmap = () => c; return c; } };
g.createImageBitmap = async (x) => { if (x instanceof g.Blob) { const i = new g.Image(); i.src = g.URL.createObjectURL(x); return i; } return x; };
g.ImageData = class { constructor(a, b, c) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); } else { this.data = a; this.width = b; this.height = c ?? a.length / 4 / b; } } };

const doc = (g.document = new Document(make)); doc.defaultView = g; doc.location = g.location; doc.baseURI = g.location.href; doc.URL = g.location.href;

// ---- style sheets, in the order they arrived

const inPage = new Set(); let fixed = [];
export const style = (text, base) => { fixed.push([text, base]); addSheet(text, base); forget(); restyle(doc.documentElement); readFaces(); };
import {clearSheets} from './css.js';
export const rebuild = () => { clearSheets(); forget(); for (const [t, b] of fixed) addSheet(t, b); for (const s of inPage) if (s.isConnected) addSheet(s.textContent + '\n' + (s._extra ?? []).join('\n')); restyle(doc.documentElement); readFaces(); };
doc._styled = (s) => { inPage.add(s); if (s.isConnected) { fresh = true; } };
let fresh = false;
doc._arrived = (n) => { if (n.localName === 'style') { doc._styled(n); return; } if (n.localName === 'link' && /stylesheet/.test(n.getAttribute('rel') ?? '')) { const p = fileOf(n.getAttribute('href')); if (p) style(N.readText(p), p.replace(/\/[^/]*$/, '')); Promise.resolve().then(() => n.dispatchEvent(new Event(p ? 'load' : 'error'))); } if (n.localName === 'script') Promise.resolve().then(() => n.dispatchEvent(new Event('error'))); if (n.firstChild && n._hasStyle !== false) { let any = false; for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && c.localName === 'style') { inPage.add(c); any = true; } if (any && n.isConnected) fresh = true; } };
doc._left = (n) => { if (inPage.size && (n.localName === 'style' || [...inPage].some((s) => n.contains(s)))) { for (const s of inPage) if (n.contains(s)) inPage.delete(s); fresh = true; } };
export const settle = () => { if (fresh) { fresh = false; rebuild(); } };
g.getComputedStyle = (el, which) => {
  settle(); const own = which ? {} : el._look(), vars = el._custom(), up = 'color font-family font-size font-weight font-style line-height letter-spacing text-align text-transform white-space visibility'.split(' ');
  const get = (n) => { if (n.startsWith('--')) return vars?.[n] ?? ''; let v; for (let e = el; e?.nodeType === 1; e = up.includes(n) ? e.parentNode : null) { v = (e === el ? own : e._look())[n]; if (v !== undefined && v !== 'inherit') break; }
    if (v !== undefined && v.includes('var(')) v = resolveVars(v, vars);
    if ((n === 'width' || n === 'height') && !/px$/.test(v ?? '')) return el.getBoundingClientRect()[n] + 'px';
    if (n === 'font-size') return fontSize(el) + 'px';
    if (v !== undefined && /color$/.test(n)) { const c = toRgba(v); return c ? rgbaText(c).replace(/,/g, ', ') : v; }
    return v ?? {display: el instanceof SVGElement || /^(span|a|b|i|em|strong|img|canvas|svg)$/.test(el.localName) ? 'inline' : 'block', position: 'static', opacity: '1', transform: 'none', color: 'rgb(0, 0, 0)', 'font-family': 'sans-serif', 'font-weight': '400', 'font-style': 'normal', 'line-height': 'normal', 'letter-spacing': 'normal', visibility: 'visible', overflow: 'visible', 'background-color': 'rgba(0, 0, 0, 0)', 'box-sizing': 'border-box', direction: 'ltr', 'writing-mode': 'horizontal-tb'}[n] ?? (/^(padding|margin|border).*(top|right|bottom|left|width)$/.test(n) ? '0px' : ''); };
  return new Proxy({getPropertyValue: get, getPropertyPriority: () => '', length: 0}, {get: (t, k) => (typeof k !== 'string' || k in t ? t[k] : get(k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()).replace(/^webkit/, '-webkit')))});
};
export const fontSize = (el) => { const up = el.parentNode?.nodeType === 1 ? fontSize(el.parentNode) : 16; let v = el._look?.()['font-size']; if (v === undefined) { const k = {h1: 2, h2: 1.5, h3: 1.17, small: 0.833}[el.localName]; return k ? up * k : up; } if (v.includes('var(')) v = resolveVars(v, el._custom()); const n = parseFloat(v); return /rem$/.test(v) ? n * 16 : /em$/.test(v) ? n * up : /%$/.test(v) ? (n / 100) * up : /vw$/.test(v) ? (n * g.innerWidth) / 100 : /vh$/.test(v) ? (n * g.innerHeight) / 100 : Number.isNaN(n) ? up : n; };

// ---- fonts: names and files, handed to Blotion before it draws

export const fonts = []; // {family, path, weight, slant}
const has = new Set();
export const useFont = (family, path, weight, italic) => { family = family.replace(/^["']|["']$/g, ''); const k = `${family}|${path}|${weight}|${italic}`; if (has.has(k)) return; has.add(k); fonts.push({family, path, weight, italic: !!italic}); };
const oneWeight = (w) => { w = String(w ?? '400').trim(); if (/\s/.test(w)) return 0; return w === 'normal' ? 400 : w === 'bold' ? 700 : +w || 400; };
const urlOf = (s) => { const l = [...String(s).matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)(?:\s*format\(\s*["']?([-\w]+))?/g)].map((m) => ({u: m[1] ?? m[2] ?? m[3], f: m[4]})); return l; };
const loadFace = (family, src, d, base = '') => {
  if (typeof src !== 'string') { const b = new g.Blob([src]), p = fileOf(g.URL.createObjectURL(b)); useFont(family, p, oneWeight(d.weight), /italic|oblique/.test(d.style ?? '')); return true; }
  for (const {u} of urlOf(src)) { const p = fileOf(base && !/^(data:|blob:|https?:|\/)/.test(u) ? `${base}/${u}` : u); if (p) { useFont(family, p, oneWeight(d.weight), /italic|oblique/.test(d.style ?? '')); return true; } }
  return false;
};
g.FontFace = class { constructor(family, src, d = {}) { this.family = family; this._src = src; this._d = d; this.status = 'unloaded'; this.weight = d.weight ?? 'normal'; this.style = d.style ?? 'normal'; this.loaded = Promise.resolve(this); } async load() { if (this.status !== 'loaded') { if (!loadFace(this.family, this._src, this._d)) { this.status = 'error'; throw new Error(`cannot load the font ${this.family}`); } this.status = 'loaded'; } return this; } };
const set = new Set(); doc.fonts = {add: (f) => { set.add(f); f.load().catch(() => {}); return doc.fonts; }, delete: (f) => set.delete(f), has: (f) => set.has(f), clear: () => set.clear(), forEach: (f) => set.forEach(f), get size() { return set.size; }, get ready() { return Promise.resolve(doc.fonts); }, status: 'loaded', check: () => true, load: async () => [], addEventListener() {}, removeEventListener() {}, [Symbol.iterator]: () => set[Symbol.iterator]()};
let facesRead = 0;
const readFaces = () => { for (; facesRead < fontFaces.length; facesRead++) { const f = fontFaces[facesRead]; if (f['font-family'] && f.src) { const r = f['unicode-range']; if (r && !/U\+0{0,4}(00)?-|U\+0000/i.test(r)) continue; loadFace(f['font-family'], f.src, {weight: f['font-weight'], style: f['font-style']}, f.base); } } if (facesRead > fontFaces.length) facesRead = fontFaces.length; };

// Fonts of this computer, as the browser finds them: by name, and by kind. Like Chrome, a stand-in counts only when its letters are as wide.
const asked = new Map();
export const systemFont = (name, weight, italic) => {
  const k = `${name}|${weight}|${italic}`; let p = asked.get(k); if (p !== undefined) return p;
  const kind = {'system-ui': 'sans-serif', 'ui-sans-serif': 'sans-serif', '-apple-system': '', BlinkMacSystemFont: '', 'ui-monospace': 'monospace', 'ui-serif': 'serif', 'ui-rounded': 'sans-serif'}[name] ?? name; p = null;
  if (kind) { const o = N.fontMatch(kind, {100: 0, 200: 40, 300: 50, 400: 80, 500: 100, 600: 180, 700: 200, 800: 205, 900: 210}[Math.round(weight / 100) * 100] ?? 80, !!italic); if (o) { const [file, fam, variable] = o.split('\n'); const same = fam.toLowerCase().split(',').includes(kind.toLowerCase()), swap = /^(liberation|arimo|tinos|cousine|gelasio|carlito|caladea)/i.test(fam); if (same || swap || /^(sans-serif|serif|monospace|cursive|fantasy|emoji)$/.test(kind)) p = {file, variable: variable === 'True', same}; } }
  asked.set(k, p);
  return p;
};
const seen = new Set();
// Brings in this computer's own fonts for the families nobody has loaded.
export const systemFonts = (more = families) => {
  for (const v of more.size ? more : ['serif']) {
    if (seen.has(v)) continue; seen.add(v);
    // The short form has the family after the size.
    const list = /^[^,"']*?\d[\d.]*(px|em|rem|pt|%|vw|vh)\S*\s+/.test(v) ? v.replace(/^[^,"']*?\d[\d.]*(px|em|rem|pt|%|vw|vh)\S*\s+/, '') : v;
    for (const n of [...list.split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')), 'serif', 'emoji']) {
      if (!n || seen.has(`=${n}`) || fonts.some((f) => f.family === n)) continue; seen.add(`=${n}`);
      for (const [w, i] of n === 'emoji' ? [[400, false]] : [[400, false], [700, false], [400, true], [700, true], [500, false], [600, false], [300, false], [800, false], [900, false]]) { const s = systemFont(n, w, i); if (s) { useFont(n, s.file, s.variable ? 0 : w, i && /italic|oblique/i.test(s.file)); if (s.variable) break; } }
    }
  }
};
// The file and weight a style ends up with, for measuring text.
const faces = new Map();
export const faceFor = (family, weight = 400, italic = false, ch = 65) => {
  const w = oneWeight(weight), l = String(family ?? '').split(',').map((s) => s.trim().replace(/^["']|["']$/g, ''));
  for (const n of [...l, 'serif', 'emoji']) {
    if (!fonts.some((f) => f.family === n)) systemFonts(new Set([n]));
    let best = null, off = 1e9;
    for (const f of fonts) if (f.family === n) { const d = (f.weight ? Math.abs(f.weight - w) : 0) + (f.italic === italic ? 0 : 1000); if (d < off) { let h = faces.get(f.path); if (h === undefined) faces.set(f.path, (h = N.font(f.path))); if (ch > 32 && !N.covers(h, ch)) continue; off = d; best = {h, weight: f.weight ? 0 : w}; } }
    if (best) return best;
  }
  return null;
};
export const textWidth = (text, {family, size, weight = 400, italic = false, tracking = 0}) => {
  let x = 0, run = '', now = null; const flush = () => { if (run && now) x += N.textWidth(now.h, size, now.weight, tracking, run); run = ''; };
  for (const c of text) { const k = c.codePointAt(0); if (k !== 32 && k !== 0x200d && k !== 0xfe0f) { const f = faceFor(family, weight, italic, k) ?? now; if (now && f?.h !== now.h) flush(); now = f; } run += c; }
  now ??= faceFor(family, weight, italic); flush();
  return x;
};
export const fontBox = (family, size, weight, italic) => { const f = faceFor(family, weight, italic); if (!f) return {up: size * 0.9, down: size * 0.25, line: size * 1.15}; const [up, down, line] = N.fontBox(f.h, size, f.weight); return {up, down, line}; };

// ---- where things are: Blotion lays the page out and tells

let boxes = null, boxesFor = null, told = 0;
export const fontLine = (f) => `${f.weight || 0}\t${f.italic ? 1 : 0}\t${f.family}\t${f.path}`;
// The page as Blotion gets it: what `html` and `body` pass on, and a serif font to start from, as in Chrome.
export const wrapped = (inside) => { const a = doc.documentElement, b = doc.body, css = [a, b].map((e) => { let c = e._cascaded().css + ';' + (e._style?.cssText ?? ''); if (c.includes('--')) { c = resolveVars(c, e._custom()); noteFonts(c); } return needsVars.urls(needsVars.colors.test(c) ? needsVars.plain(c) : c); }).join(';'); return `<div style="font-family:serif;${attr(css)};position:absolute;top:0;left:0;width:${sheetFor.size.w}px;height:${sheetFor.size.h}px;margin:0;padding:0;display:block;min-height:0">${inside}</div>`; };
doc._boxOf = (el, plain) => {
  settle();
  const root = g.__blot?.page ?? doc.body; let top = el; while (top.parentNode?.nodeType === 1) top = top.parentNode;
  if (top !== doc.documentElement) return [0, 0, 0, 0];
  const html = wrapped(root._write());
  if (boxesFor !== html) {
    systemFonts();
    // The elements in the order they're written down, to match what comes back.
    const l = [], skip = (n) => n._html === '' && n.nodeType === 1, go = (n) => { for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && !skip(c)) { l.push(c); if (!(c.localName === 'svg' || c._draw)) go(c); } };
    l.push(root); go(root);
    const more = fonts.slice(told).map(fontLine).join('\n'); told = fonts.length;
    const r = N.ask(`${sheetFor.size.w} ${sheetFor.size.h}${more ? `\n${more}` : ''}\n\n${html}`).split('\n').map((x) => x.split('\t').map(Number));
    boxes = new Map(); let k = 1;
    for (const n of l) { const b = r[k++]; if (b) boxes.set(n, b); }
    boxesFor = html;
  }
  let b = boxes.get(el);
  if (!b) { for (let n = el; n; n = n.parentNode) if (boxes.get(n)) { b = boxes.get(n); break; } if (el instanceof SVGElement && el.localName !== 'svg' && b) { const q = el.getBBox(); return [b[0] + q.x, b[1] + q.y, q.width, q.height]; } }
  if (!b) return [0, 0, 0, 0];
  return plain ? [b[4], b[5], b[6], b[7]] : b.slice(0, 4);
};

// The pixels of a picture, a video at its moment, or a canvas. A 2D canvas is painted by Blotion for that.
const pictures = new Map();
export const pixelsOf = (x) => {
  if (x.localName === 'canvas') {
    if (x._gl) { const u = x._gl._pixels(), {w, h} = x._gl, o = new Uint8Array(u.length); for (let y = 0; y < h; y++) o.set(u.subarray(y * w * 4, y * w * 4 + w * 4), (h - 1 - y) * w * 4); return {px: o, w, h}; }
    if (x._c2?.direct) return x._c2.direct;
    const w = x.width, h = x.height, key = x._inside(); if (x._px?.key === key) return x._px; systemFonts(); const more = fonts.slice(told).map(fontLine).join('\n'); told = fonts.length;
    const r = N.ask(`${w} ${h} draw${more ? `\n${more}` : ''}\n\n<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block">${key}</svg>`), i = N.pixels(r); if (!i) throw new Error('cannot read a canvas back'); N.drop(r);
    const px = new Uint8Array(i.px); return (x._px = {key, px: i.w === w && i.h === h ? px : (() => { const o = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) o.set(px.subarray(y * i.w * 4, y * i.w * 4 + w * 4), y * w * 4); return o; })(), w, h});
  }
  const src = x.currentSrc || x.src, video = x.localName === 'video', p = fileOf(src), key = `${p}@${video ? x.currentTime : 0}`; let r = pictures.get(key); if (r) return r;
  if (/\.svg$/i.test(p)) { const c = doc.createElement('canvas'), [w, h] = pictureSize(p); c.width = x.width || w; c.height = x.height || h; c.getContext('2d').drawImage(x, 0, 0, c.width, c.height); return pixelsOf(c); }
  const i = p && N.pixels(p, video ? x.currentTime : 0); if (!i) throw new Error(`cannot read the pixels of ${src}`);
  r = {px: new Uint8Array(i.px), w: i.w, h: i.h}; if (pictures.size > (video ? 2 : 50)) pictures.clear(); pictures.set(key, r); return r;
};

// ---- SVG measures

const num = (el, k) => parseFloat(el.getAttribute(k) ?? 0) || 0;
const outline = (el) => { switch (el.localName) { case 'path': return el.getAttribute('d') ?? ''; case 'line': return `M${num(el, 'x1')} ${num(el, 'y1')}L${num(el, 'x2')} ${num(el, 'y2')}`; case 'rect': return `M${num(el, 'x')} ${num(el, 'y')}h${num(el, 'width')}v${num(el, 'height')}h${-num(el, 'width')}z`; case 'circle': case 'ellipse': { const rx = num(el, el.localName === 'circle' ? 'r' : 'rx'), ry = num(el, el.localName === 'circle' ? 'r' : 'ry'), x = num(el, 'cx'), y = num(el, 'cy'); return `M${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}Z`; } case 'polygon': case 'polyline': { const p = (el.getAttribute('points') ?? '').trim().split(/[\s,]+/); return p.length > 1 ? 'M' + p.join(' ') + (el.localName === 'polygon' ? 'Z' : '') : ''; } default: return ''; } };
const words = (el) => { const s = g.getComputedStyle(el), a = (n, k) => { for (let e = el; e?.nodeType === 1; e = e.parentNode) { const v = e.getAttribute(n); if (v !== null) return v; } return s[k]; }; return {family: a('font-family', 'fontFamily'), size: parseFloat(a('font-size', 'fontSize')) || 16, weight: a('font-weight', 'fontWeight')}; };
SVGElement.paths = {
  length: (el) => new Path(outline(el)).length, at: (el, l) => new Path(outline(el)).at(l),
  text: (el) => textWidth(el.textContent, words(el)),
  box: (el) => { if (el.localName === 'text' || el.localName === 'tspan') { const w = words(el), wide = textWidth(el.textContent, w), b = fontBox(w.family, w.size, w.weight), anchor = el.getAttribute('text-anchor'), x = num(el, 'x') - (anchor === 'middle' ? wide / 2 : anchor === 'end' ? wide : 0); return {x, y: num(el, 'y') - b.up, width: wide, height: b.up + b.down}; } const d = outline(el); if (d) return new Path(d).box(); let r = null; for (const c of el.children) { const b = c.getBBox?.(); if (b && (b.width || b.height)) r = r ? [Math.min(r[0], b.x), Math.min(r[1], b.y), Math.max(r[2], b.x + b.width), Math.max(r[3], b.y + b.height)] : [b.x, b.y, b.x + b.width, b.y + b.height]; } return r ? {x: r[0], y: r[1], width: r[2] - r[0], height: r[3] - r[1]} : {x: 0, y: 0, width: 0, height: 0}; }
};

export const colours = (list) => { for (const [n, v] of Object.entries(list)) named[n] = [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1]; };
g.__web = {fileOf, probe, pictureSize, fonts, useFont, textWidth, fontBox, faceFor, place, now, tick, style, toRgba, rgbaText, toBase64, later, due, fontSize, setClock, settle, sheetFor, systemFonts, rebuild, colours, families, fontLine, wrapped, pixelsOf};
