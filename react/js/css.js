// Style sheets: finds the rules that hold for an element and writes them out as one list of styles, so that Blotion only ever sees inline styles.
// Handles selectors, @media, @layer, @supports, nesting, custom properties, ::before and ::after, and the newer ways to write a colour.
import {declarations, noteFonts} from './dom.js';

// ---- selectors

const cache = new Map();
export const parseSelector = (s) => {
  let q = cache.get(s);
  if (!q) cache.set(s, (q = split(s, ',').map(complex)));
  return q;
};
const split = (s, sep) => { const o = []; let d = 0, q = '', f = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '\\') { i++; continue; } if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (c === sep && !d) { o.push(s.slice(f, i).trim()); f = i + 1; } } o.push(s.slice(f).trim()); return o.filter(Boolean); };
const NAME = /^(?:[-\w\u0080-\uffff]|\\[0-9a-fA-F]{1,6} ?|\\.)+/;
const clean = (s) => s.replace(/\\([0-9a-fA-F]{1,6}) ?|\\(.)/g, (_, h, c) => (h ? String.fromCodePoint(parseInt(h, 16)) : c));

// A list of steps, last one first: what an element must be, and how the next step lies to it.
const complex = (s) => {
  const parts = []; let cur = null, comb = '', i = 0, spec = 0, pseudo = '';
  const need = () => (cur ??= {tag: '', id: '', classes: [], attrs: [], tests: [], comb});
  const push = (c) => { if (cur) { parts.push(cur); cur = null; } comb = c; };
  while (i < s.length) {
    const r = s.slice(i), c = r[0];
    if (/\s/.test(c)) { i += /^\s+/.exec(r)[0].length; if (i < s.length && !/[>+~]/.test(s[i]) && cur) push(' '); continue; }
    if (c === '>' || c === '+' || c === '~') { push(c); i++; continue; }
    if (c === '*') { need(); i++; continue; }
    if (c === '&') { need().tests.push(['scope']); i++; continue; }
    if (c === '#') { const m = NAME.exec(r.slice(1))[0]; need().id = clean(m); spec += 1e6; i += m.length + 1; continue; }
    if (c === '.') { const m = NAME.exec(r.slice(1)); if (!m) return {parts: [], spec: 0, never: true}; need().classes.push(clean(m[0])); spec += 1e3; i += m[0].length + 1; continue; }
    if (c === '[') { const e = r.indexOf(']'), m = /^\s*([-\w:]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))\s*([is])?)?\s*$/.exec(r.slice(1, e)); if (m) { need().attrs.push([m[1], m[2] ?? '', m[3] ?? m[4] ?? m[5] ?? '']); (sheetFor.attrs ??= new Set()).add(m[1]); } spec += 1e3; i += e + 1; continue; }
    if (c === ':') {
      const two = r[1] === ':', m = NAME.exec(r.slice(two ? 2 : 1)); if (!m) return {parts: [], spec: 0, never: true};
      let name = m[0], n = (two ? 2 : 1) + name.length, arg = '';
      if (s[i + n] === '(') { let d = 0, e = i + n; for (; e < s.length; e++) { if (s[e] === '(') d++; else if (s[e] === ')' && !--d) break; } arg = s.slice(i + n + 1, e); n = e + 1 - i; }
      i += n;
      if (two || name === 'before' || name === 'after') { pseudo = name; need(); spec += 1; continue; }
      if (name === 'where') { need().tests.push(['is', parseSelector(arg)]); continue; }
      if (name === 'is' || name === 'not' || name === 'has') { const l = parseSelector(name === 'has' ? arg.replace(/(^|,)\s*([>+~])/g, '$1:scope $2') : arg); need().tests.push([name, l]); spec += Math.max(0, ...l.map((x) => x.spec)); if (name === 'has') sheetFor.sibling = true; continue; }
      need().tests.push([name, arg]); spec += 1e3;
      if (/child|of-type|empty/.test(name)) sheetFor.sibling = true;
      continue;
    }
    const m = NAME.exec(r); if (!m) return {parts: [], spec: 0, never: true};
    need().tag = clean(m[0]); spec += 1; i += m[0].length;
  }
  if (cur) parts.push(cur);
  if (parts.some((p) => p.comb === '+' || p.comb === '~')) sheetFor.sibling = true;
  return {parts: parts.reverse(), spec, pseudo};
};
const nth = (a, n) => { a = a.replace(/\s/g, ''); if (a === 'odd') return n % 2 === 1; if (a === 'even') return n % 2 === 0; const m = /^([+-]?\d*)n([+-]\d+)?$/.exec(a); if (!m) return n === +a; const k = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : +m[1], b = +(m[2] ?? 0); return k === 0 ? n === b : (n - b) % k === 0 && (n - b) / k >= 0; };
const place = (el, back, same) => { let n = 1; for (let c = back ? el.nextElementSibling : el.previousElementSibling; c; c = back ? c.nextElementSibling : c.previousElementSibling) if (!same || c.localName === el.localName) n++; return n; };
const test = (el, [name, arg], scope) => {
  switch (name) {
    case 'is': return matches(el, arg, scope);
    case 'not': return !matches(el, arg, scope);
    case 'has': { const go = (n) => { for (let c = n.firstElementChild; c; c = c.nextElementSibling) if (matches(c, arg, el) || go(c)) return true; return false; }; return go(el); }
    case 'scope': return scope ? el === scope : el.parentNode?.nodeType === 9;
    case 'root': return el.localName === 'html'; case 'host': return el.localName === 'html';
    case 'first-child': return !el.previousElementSibling; case 'last-child': return !el.nextElementSibling; case 'only-child': return !el.previousElementSibling && !el.nextElementSibling;
    case 'nth-child': return nth(arg.split(' of ')[0], place(el, false, false)); case 'nth-last-child': return nth(arg, place(el, true, false));
    case 'first-of-type': return place(el, false, true) === 1; case 'last-of-type': return place(el, true, true) === 1; case 'only-of-type': return place(el, false, true) === 1 && place(el, true, true) === 1;
    case 'nth-of-type': return nth(arg, place(el, false, true)); case 'nth-last-of-type': return nth(arg, place(el, true, true));
    case 'empty': return !el.firstChild; case 'link': case 'any-link': return el.localName === 'a' && el.hasAttribute('href');
    case 'enabled': return !el.hasAttribute('disabled'); case 'disabled': return el.hasAttribute('disabled'); case 'checked': return el.hasAttribute('checked'); case 'defined': return true;
    case 'lang': case 'dir': return false;
    default: return false; // :hover, :focus and the rest never hold in a video
  }
};
export const matchOne = (el, p, scope) => {
  if (p.tag && p.tag !== el.localName && p.tag.toLowerCase() !== el.localName) return false;
  if (p.id && el._attrs.get('id') !== p.id) return false;
  if (p.classes.length) { const c = ' ' + (el._attrs.get('class') ?? '').replace(/\s+/g, ' ') + ' '; for (const x of p.classes) if (!c.includes(' ' + x + ' ')) return false; }
  for (const [n, op, v] of p.attrs) { const a = el.getAttribute(n); if (a === null) return false; if (op && !(op === '=' ? a === v : op === '^=' ? v && a.startsWith(v) : op === '$=' ? v && a.endsWith(v) : op === '*=' ? v && a.includes(v) : op === '~=' ? a.split(/\s+/).includes(v) : a === v || a.startsWith(v + '-'))) return false; }
  for (const t of p.tests) if (!test(el, t, scope)) return false;
  return true;
};
const chain = (el, parts, i, scope) => {
  if (!matchOne(el, parts[i], scope)) return false;
  if (i === parts.length - 1) return true;
  const c = parts[i].comb;
  if (c === '>') return el.parentNode?.nodeType === 1 && chain(el.parentNode, parts, i + 1, scope);
  if (c === '+') { const p = el.previousElementSibling; return !!p && chain(p, parts, i + 1, scope); }
  if (c === '~') { for (let p = el.previousElementSibling; p; p = p.previousElementSibling) if (chain(p, parts, i + 1, scope)) return true; return false; }
  for (let p = el.parentNode; p?.nodeType === 1; p = p.parentNode) if (chain(p, parts, i + 1, scope)) return true;
  return false;
};
export const matches = (el, list, scope) => { for (const s of list) if (!s.never && !s.pseudo && s.parts.length && chain(el, s.parts, 0, scope)) return true; return false; };

// ---- sheets

// `sibling` when a rule depends on neighbours, `attrs` the attributes rules look at: both decide what goes stale on a change.
export const sheetFor = {sibling: false, attrs: null, size: {w: 1920, h: 1080}};
let rules = {id: new Map(), class: new Map(), tag: new Map(), any: []}, order = 0, layers = [], all = [];
export const fontFaces = [];
export const keyframes = new Map();
const props = new Map(); // @property defaults

export const clearSheets = () => { rules = {id: new Map(), class: new Map(), tag: new Map(), any: []}; order = 0; layers = []; all = []; sheetFor.sibling = false; sheetFor.attrs = null; };
export const allRules = () => all;

const strip = (s) => s.replace(/\/\*[^]*?\*\//g, '');
const blocks = (s) => {
  const o = []; let i = 0;
  while (i < s.length) {
    let d = 0, q = '', j = i;
    for (; j < s.length; j++) { const c = s[j]; if (c === '\\') { j++; continue; } if (q) { if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')') d--; else if (!d && (c === '{' || c === ';' || c === '}')) break; }
    const head = s.slice(i, j).trim();
    if (j >= s.length) { if (head) o.push([head, null]); break; }
    if (s[j] !== '{') { if (head) o.push([head, null]); i = j + 1; continue; }
    let e = j + 1, n = 1; q = '';
    for (; e < s.length; e++) { const c = s[e]; if (c === '\\') { e++; continue; } if (q) { if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '{') n++; else if (c === '}' && !--n) break; }
    o.push([head, s.slice(j + 1, e)]); i = e + 1;
  }
  return o;
};
const px = (s) => { const m = /^(-?[\d.]+)(px|em|rem)?$/.exec(s.trim()); return m ? +m[1] * (m[2] === 'em' || m[2] === 'rem' ? 16 : 1) : NaN; };
export const media = (q) => split(q, ',').some((one) => {
  let not = false, ok = true; const {w, h} = sheetFor.size; one = one.trim().toLowerCase();
  if (one.startsWith('not ')) { not = true; one = one.slice(4); }
  for (let t of one.split(/\s+and\s+/)) {
    t = t.trim().replace(/^only\s+/, '');
    if (t === 'all' || t === 'screen' || t === '') continue;
    if (!t.startsWith('(')) { ok = false; continue; }
    t = t.replace(/^\(+|\)+$/g, '').trim();
    const r = /^(width|height)\s*(<=|>=|<|>|=)\s*(\S+)$/.exec(t), r2 = /^(\S+)\s*(<=|<|>=|>)\s*(width|height)(?:\s*(<=|<|>=|>)\s*(\S+))?$/.exec(t), cmp = (a, o, b) => (o === '<=' ? a <= b : o === '>=' ? a >= b : o === '<' ? a < b : o === '>' ? a > b : a === b);
    if (r) { ok &&= cmp(r[1] === 'width' ? w : h, r[2], px(r[3])); continue; }
    if (r2) { const v = r2[3] === 'width' ? w : h; ok &&= cmp(px(r2[1]), r2[2], v) && (!r2[4] || cmp(v, r2[4], px(r2[5]))); continue; }
    const [k, v = ''] = t.split(':').map((x) => x.trim());
    ok &&= k === 'min-width' ? w >= px(v) : k === 'max-width' ? w <= px(v) : k === 'min-height' ? h >= px(v) : k === 'max-height' ? h <= px(v) : k === 'orientation' ? (v === 'landscape') === (w > h) : k === 'prefers-color-scheme' ? v === 'light' : k === 'prefers-reduced-motion' ? v === 'no-preference' : k === 'hover' || k === 'any-hover' ? v === 'none' ? false : true : k === 'pointer' ? v === 'fine' : false;
  }
  return ok !== not;
});
const layerOf = (n) => { let i = layers.indexOf(n); if (i < 0) { layers.push(n); i = layers.length - 1; } return i; };
const nest = (outer, inner) => (outer ? split(inner, ',').map((x) => (x.includes('&') ? x.replace(/&/g, `:is(${outer})`) : `:is(${outer}) ${x}`)).join(',') : inner);

// Adds a sheet. `base` is where its url()s count from.
export const addSheet = (text, base = '') => read(strip(text), '', null, base);
const read = (text, outer, layer, base) => {
  for (const [head, body] of blocks(text)) {
    if (body === null) {
      if (outer && head[0] !== '@') put(outer, head, layer, base);
      else if (/^@layer\s/.test(head)) for (const n of head.slice(7).split(',')) layerOf((layer ? layer + '.' : '') + n.trim());
      continue;
    }
    if (head[0] !== '@') { const sel = nest(outer, head); if (/[{]/.test(body)) read(body, sel, layer, base); else put(sel, body, layer, base); continue; }
    const at = /^@([-\w]+)\s*([^]*)$/.exec(head), name = at[1], arg = at[2].trim();
    if (name === 'media') { if (media(arg)) read(body, outer, layer, base); }
    else if (name === 'supports') { if (!/^not\b/.test(arg) && !/-moz-|-webkit-hyphens/.test(arg)) read(body, outer, layer, base); }
    else if (name === 'layer') { const n = (layer ? layer + '.' : '') + (arg || 'anonymous' + layers.length); layerOf(n); read(body, outer, n, base); }
    else if (name === 'container' || name === 'scope' || name === 'starting-style') { if (name === 'container') read(body, outer, layer, base); }
    else if (name === 'font-face') fontFaces.push({...Object.fromEntries(declarations(body)), base});
    else if (name === 'property') { const d = Object.fromEntries(declarations(body)); if (d['initial-value'] !== undefined) props.set(arg, d['initial-value']); }
    else if (/keyframes$/.test(name)) keyframes.set(arg.replace(/["']/g, ''), blocks(body).map(([k, v]) => [k, declarations(v ?? '')]));
  }
};
const put = (sel, body, layer, base) => {
  const decl = declarations(base ? body.replace(/url\(\s*(["']?)(?!data:|https?:|\/|#)([^"')]+)\1\s*\)/g, (_, q, u) => `url("${base}/${u}")`) : body);
  if (!decl.length) return;
  if (body.includes('--')) needsVars.on = true;
  if (body.includes('font')) noteFonts(plainBody(body));
  const plain = [], strong = [], vars = [];
  for (const [k, v] of decl) { const m = /\s*!\s*important\s*$/.exec(v), x = m ? v.slice(0, m.index) : v; if (k.startsWith('--')) vars.push([k, x]); else (m ? strong : plain).push(k + ':' + x); }
  const rank = layer === null ? 1e6 : layerOf(layer);
  for (const q of parseSelector(sel)) {
    if (q.never || !q.parts.length) continue;
    if (q.pseudo && q.pseudo !== 'before' && q.pseudo !== 'after') continue;
    const r = {q, rank, order: order++, plain: plain.join(';'), strong: strong.join(';'), vars, sel}, last = q.parts[0];
    all.push(r);
    const into = (m, k) => { let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(r); };
    if (last.id) into(rules.id, last.id); else if (last.classes.length) into(rules.class, last.classes[0]); else if (last.tag) into(rules.tag, last.tag.toLowerCase()); else rules.any.push(r);
  }
};

const plainBody = (s) => s.replace(/\s*!\s*important/g, '');

const NONE = {css: '', strong: '', vars: null, before: '', after: ''};
const known = new Map();
// Every rule that holds for an element, weakest first.
export const cascade = (el) => {
  if (!all.length) return NONE;
  const hit = [];
  const go = (l) => { if (l) for (const r of l) if (chain(el, r.q.parts, 0)) hit.push(r); };
  go(rules.any); go(rules.tag.get(el.localName));
  const id = el._attrs.get('id'); if (id) go(rules.id.get(id));
  const c = el._attrs.get('class'); if (c) for (const x of new Set(c.split(/\s+/))) if (x) go(rules.class.get(x));
  if (!hit.length) return NONE;
  hit.sort((a, b) => a.rank - b.rank || a.q.spec - b.q.spec || a.order - b.order);
  const key = hit.map((r) => r.order).join();
  let o = known.get(key);
  if (o) return o;
  o = {css: '', strong: '', vars: null, before: '', after: ''};
  for (const r of hit) {
    if (r.q.pseudo) { o[r.q.pseudo] += (o[r.q.pseudo] ? ';' : '') + r.plain + (r.strong ? ';' + r.strong : '') + (r.vars.length ? ';' + r.vars.map(([k, v]) => k + ':' + v).join(';') : ''); continue; }
    if (r.plain) o.css += (o.css ? ';' : '') + r.plain;
    if (r.vars.length) (o.vars ??= []).push(...r.vars);
  }
  // Among !important rules the order of layers turns round.
  for (const r of [...hit].sort((a, b) => b.rank - a.rank || a.q.spec - b.q.spec || a.order - b.order)) if (!r.q.pseudo && r.strong) o.strong += (o.strong ? ';' : '') + r.strong;
  if (o.css.length > 200) o.css = shorten(o.css);
  known.set(key, o);
  return o;
};
export const forget = () => known.clear();
// Drops what a later rule replaces, name by name.
const shorten = (css) => { const m = new Map(); for (const [k, v] of declarations(css)) { m.delete(k); m.set(k, v); } return Array.from(m, ([k, v]) => k + ':' + v).join(';'); };

// ---- custom properties and colours

export const needsVars = {on: false, colors: /calc\([-+*/.\d\spx()]+\)|oklch\(|oklab\(|color-mix\(|\blab\(|\blch\(|color\(|light-dark\(|hwb\(|env\(/, plain: (s) => plainColors(s), urls: (s) => s, file: (s) => s}; // `urls` and `file` are filled in by web.js

// Fills in every var(). A value that can't be filled in takes its whole declaration with it, as CSS has it.
export const resolveVars = (s, vars) => {
  if (!s.includes('var(')) return s.includes('--') && s.includes(':') ? dropCustom(s) : s;
  if (/(^|;)\s*[-\w]+\s*:/.test(s)) return declarations(s).filter(([k]) => !k.startsWith('--')).map(([k, v]) => [k, fill(v, vars, 0)]).filter(([, v]) => v !== null && v.trim() !== '').map(([k, v]) => k + ':' + v).join(';');
  return fill(s, vars, 0) ?? '';
};
const dropCustom = (s) => declarations(s).filter(([k]) => !k.startsWith('--')).map(([k, v]) => k + ':' + v).join(';');
const fill = (s, vars, deep) => {
  if (deep > 20) return null;
  for (let i = s.indexOf('var('); i >= 0; i = s.indexOf('var(', i)) {
    let d = 0, e = i + 3; for (; e < s.length; e++) { if (s[e] === '(') d++; else if (s[e] === ')' && !--d) break; }
    const inner = s.slice(i + 4, e), c = inner.indexOf(','), name = (c < 0 ? inner : inner.slice(0, c)).trim();
    let v = vars?.[name] ?? props.get(name);
    if (v === undefined || v === 'initial') { if (c < 0) return null; v = fill(inner.slice(c + 1).trim(), vars, deep + 1); if (v === null) return null; }
    else if (v.includes('var(')) { v = fill(v, vars, deep + 1); if (v === null) return null; }
    s = s.slice(0, i) + v + s.slice(e + 1);
  }
  return s;
};

const args = (s) => split(s.replace(/\s*\/\s*/, ' / '), ' ');
const num = (s, whole = 1) => (s === 'none' || s === undefined ? 0 : s.endsWith('%') ? (parseFloat(s) / 100) * whole : parseFloat(s));
const hue = (s) => (s === 'none' || s === undefined ? 0 : s.endsWith('turn') ? parseFloat(s) * 360 : s.endsWith('rad') ? (parseFloat(s) * 180) / Math.PI : parseFloat(s));
const gam = (x) => { const a = Math.abs(x); return a <= 0.0031308 ? 12.92 * x : Math.sign(x) * (1.055 * a ** (1 / 2.4) - 0.055); }, lin = (x) => { const a = Math.abs(x); return a <= 0.04045 ? x / 12.92 : Math.sign(x) * ((a + 0.055) / 1.055) ** 2.4; };
const labToRgb = (L, a, b) => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gam); };
const rgbToLab = ([r, g, b]) => { r = lin(r); g = lin(g); b = lin(b); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const cieToRgb = (L, a, b) => { const y = (L + 16) / 116, x = a / 500 + y, z = y - b / 200, f = (t) => (t ** 3 > 0.008856 ? t ** 3 : (116 * t - 16) / 903.3), X = f(x) * 0.96422, Y = L > 8 ? y ** 3 : L / 903.3, Z = f(z) * 0.82521; return [3.1338561 * X - 1.6168667 * Y - 0.4906146 * Z, -0.9787684 * X + 1.9161415 * Y + 0.033454 * Z, 0.0719453 * X - 0.2289914 * Y + 1.4052427 * Z].map(gam); };
const NAMED = {transparent: [0, 0, 0, 0], black: [0, 0, 0, 1], white: [1, 1, 1, 1], red: [1, 0, 0, 1], green: [0, 128 / 255, 0, 1], blue: [0, 0, 1, 1], yellow: [1, 1, 0, 1], cyan: [0, 1, 1, 1], magenta: [1, 0, 1, 1], gray: [128 / 255, 128 / 255, 128 / 255, 1], grey: [128 / 255, 128 / 255, 128 / 255, 1], orange: [1, 165 / 255, 0, 1], purple: [128 / 255, 0, 128 / 255, 1], pink: [1, 192 / 255, 203 / 255, 1]};
// Every name CSS has, added by web.js.
export const named = NAMED;
// Any CSS colour as red, green, blue and alpha from 0 to 1, or null.
export const toRgba = (s) => {
  s = s.trim();
  const low = s.toLowerCase();
  if (NAMED[low]) return NAMED[low];
  if (s[0] === '#') { let h = s.slice(1); if (h.length < 5) h = [...h].map((c) => c + c).join(''); const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255; return h.length === 6 || h.length === 8 ? [n(0), n(2), n(4), h.length === 8 ? n(6) : 1] : null; }
  const m = /^([-\w]+)\(([^]*)\)$/.exec(s); if (!m) return null;
  const f = m[1].toLowerCase();
  if (f === 'color-mix') return mix(m[2]);
  if (f === 'light-dark') return toRgba(split(m[2], ',')[0]);
  let p = m[2].includes(',') ? split(m[2], ',') : args(m[2]); const cut = p.indexOf('/'); let a = 1;
  if (cut >= 0) { a = num(p[cut + 1]); p = p.slice(0, cut); } else if (p.length === 4 && f !== 'color') a = num(p[3]);
  a = Math.min(1, Math.max(0, a));
  if (f === 'rgb' || f === 'rgba') return [num(p[0], 255) / 255, num(p[1], 255) / 255, num(p[2], 255) / 255, a];
  if (f === 'hsl' || f === 'hsla') { const h = ((hue(p[0]) % 360) + 360) % 360, S = num(p[1].endsWith('%') ? p[1] : p[1] + '%'), L = num(p[2].endsWith('%') ? p[2] : p[2] + '%'), k = (n) => (n + h / 30) % 12, q = S * Math.min(L, 1 - L), g = (n) => L - q * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return [g(0), g(8), g(4), a]; }
  if (f === 'hwb') { const w = num(p[1]), b = num(p[2]), c = toRgba(`hsl(${p[0]} 100% 50%)`); return w + b >= 1 ? [w / (w + b), w / (w + b), w / (w + b), a] : [...c.slice(0, 3).map((x) => x * (1 - w - b) + w), a]; }
  if (f === 'oklab') return [...labToRgb(num(p[0]), num(p[1], 0.4), num(p[2], 0.4)), a];
  if (f === 'oklch') { const c = num(p[1], 0.4), h = (hue(p[2]) * Math.PI) / 180; return [...labToRgb(num(p[0]), c * Math.cos(h), c * Math.sin(h)), a]; }
  if (f === 'lab') return [...cieToRgb(num(p[0], 100), num(p[1], 125), num(p[2], 125)), a];
  if (f === 'lch') { const c = num(p[1], 150), h = (hue(p[2]) * Math.PI) / 180; return [...cieToRgb(num(p[0], 100), c * Math.cos(h), c * Math.sin(h)), a]; }
  if (f === 'color') { const v = p.slice(1, 4).map((x) => num(x)); if (/linear/.test(p[0])) return [...v.map(gam), a]; if (p[0] === 'display-p3') { const [r, g, b] = v.map(lin); return [...[1.2249401763 * r - 0.2249401763 * g, -0.0420569547 * r + 1.0420569547 * g, -0.0196375546 * r - 0.0786360454 * g + 1.0982736 * b].map(gam), a]; } return [...v, a]; }
  return null;
};
const mix = (s) => {
  const p = split(s, ','), space = p[0].replace(/^in\s+/, '').trim(), one = (t) => { const m = /(-?[\d.]+)%\s*$|^\s*(-?[\d.]+)%/.exec(t); return [toRgba(t.replace(/\s*-?[\d.]+%\s*$|^\s*-?[\d.]+%\s*/, '')), m ? parseFloat(m[1] ?? m[2]) / 100 : null]; };
  let [a, pa] = one(p[1]), [b, pb] = one(p[2]); if (!a || !b) return null;
  if (pa === null && pb === null) pa = pb = 0.5; else if (pa === null) pa = 1 - pb; else if (pb === null) pb = 1 - pa;
  const sum = pa + pb || 1, k = Math.min(1, sum); pa /= sum; pb /= sum;
  const al = a[3] * pa + b[3] * pb; if (!al) return [0, 0, 0, 0];
  const lab = /^ok|^lab|^lch/.test(space), x = lab ? rgbToLab(a) : a, y = lab ? rgbToLab(b) : b, v = [0, 1, 2].map((i) => (x[i] * a[3] * pa + y[i] * b[3] * pb) / al);
  return [...(lab ? labToRgb(...v) : v), al * k];
};
export const rgbaText = ([r, g, b, a]) => { const c = (x) => Math.round(Math.min(1, Math.max(0, x)) * 255); return a >= 1 ? `rgb(${c(r)},${c(g)},${c(b)})` : `rgba(${c(r)},${c(g)},${c(b)},${+a.toFixed(4)})`; };
const turned = new Map();
// Writes the newer colours as rgb(), which is what the painter reads.
const plainColors = (s) => {
  let o = turned.get(s); if (o !== undefined) return o;
  o = s.replace(/env\([^)]*\)/g, '0px');
  // Sums of plain pixels are worked out here.
  o = o.replace(/calc\(((?:[-+*/.\d\s]|px|\((?:[-+*/.\d\s]|px)*\))+)\)/g, (m, e) => { let v; try { v = new Function(`return (${e.replace(/px/g, '')})`)(); } catch { return m; } return Number.isFinite(v) ? `${+v.toFixed(5)}${e.includes('px') ? 'px' : ''}` : m; });
  for (let guard = 0; guard < 200; guard++) {
    const m = /(oklch|oklab|color-mix|lab|lch|color|light-dark|hwb)\(/.exec(o); if (!m || (m.index && /[-\w]/.test(o[m.index - 1]))) break;
    let d = 0, e = m.index; for (; e < o.length; e++) { if (o[e] === '(') d++; else if (o[e] === ')' && !--d) break; }
    const c = toRgba(o.slice(m.index, e + 1));
    o = o.slice(0, m.index) + (c ? rgbaText(c) : 'transparent') + o.slice(e + 1);
  }
  if (turned.size > 5000) turned.clear();
  turned.set(s, o);
  return o;
};
export {split};
