// A small page for React to build in: elements, text, styles and events, with no browser behind them.
// It can write itself down as markup, which is what Blotion draws. Every element keeps its own markup until something in it changes,
// so a frame costs what moved, not what's on the page.
import {matchOne, matches, parseSelector, sheetFor, cascade, needsVars, resolveVars} from './css.js';

const HTML = 'http://www.w3.org/1999/xhtml', SVG = 'http://www.w3.org/2000/svg';
const esc = (s) => (/[&<>]/.test(s) ? s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : s);
const escAttr = (s) => (/[&<>"]/.test(s) ? esc(s).replace(/"/g, '&quot;') : s);

export class Event {
  constructor(type, o = {}) { this.type = type; Object.assign(this, o); this.defaultPrevented = false; this.timeStamp = performance.now(); }
  preventDefault() { this.defaultPrevented = true; } stopPropagation() { this.stopped = true; } stopImmediatePropagation() { this.stopped = true; }
}
export class EventTarget {
  addEventListener(t, f) { if (!f) return; const m = (this._on ??= new Map()); let l = m.get(t); if (!l) m.set(t, (l = [])); if (!l.includes(f)) l.push(f); }
  removeEventListener(t, f) { const l = this._on?.get(t); const i = l ? l.indexOf(f) : -1; if (i >= 0) l.splice(i, 1); }
  dispatchEvent(e) { e.target ??= this; e.currentTarget = this; const h = this['on' + e.type]; if (typeof h === 'function') h.call(this, e); for (const f of [...(this._on?.get(e.type) ?? [])]) typeof f === 'function' ? f.call(this, e) : f.handleEvent(e); if (e.bubbles && !e.stopped && this.parentNode) this.parentNode.dispatchEvent(e); return !e.defaultPrevented; }
}

// What's kept as text goes stale upwards. An element without text of its own has none above it either, so this stops early.
const stale = (n) => { while (n && n._html !== null) { n._html = null; n = n.parentNode; } };
// Styles from style sheets go stale downwards.
const restyle = (n) => { stale(n); down(n); };
const down = (n) => { for (let c = n; c; c = c === n ? null : c.nextSibling) { if (c.nodeType === 1) { c._css = null; c._vars = null; c._html = null; for (let k = c.firstChild; k; k = k.nextSibling) if (k.nodeType === 1) down(k); } } };

export class Node extends EventTarget {
  constructor(doc) { super(); this.ownerDocument = doc; this.parentNode = null; this.firstChild = this.lastChild = this.nextSibling = this.previousSibling = null; this._html = null; }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
  get childNodes() { const o = []; for (let c = this.firstChild; c; c = c.nextSibling) o.push(c); o.item = (i) => o[i] ?? null; return o; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n.nodeType === 9; }
  getRootNode() { let n = this; while (n.parentNode) n = n.parentNode; return n; }
  hasChildNodes() { return !!this.firstChild; }
  appendChild(n) { return this.insertBefore(n, null); }
  insertBefore(n, ref) {
    if (n.nodeType === 11) { for (const c of n.childNodes) this.insertBefore(c, ref); return n; }
    if (n === ref) return n;
    if (n.parentNode) n.parentNode.removeChild(n);
    const p = ref ? ref.previousSibling : this.lastChild;
    n.parentNode = this; n.previousSibling = p; n.nextSibling = ref ?? null;
    if (p) p.nextSibling = n; else this.firstChild = n;
    if (ref) ref.previousSibling = n; else this.lastChild = n;
    this._raw = undefined;
    stale(this);
    if (n.nodeType === 1) { if (sheetFor.sibling) down(this); else down(n); this.ownerDocument?._arrived?.(n); }
    return n;
  }
  removeChild(n) {
    if (n.parentNode !== this) throw new Error('NotFoundError: the node to be removed is not a child of this node');
    if (n.previousSibling) n.previousSibling.nextSibling = n.nextSibling; else this.firstChild = n.nextSibling;
    if (n.nextSibling) n.nextSibling.previousSibling = n.previousSibling; else this.lastChild = n.previousSibling;
    n.parentNode = n.nextSibling = n.previousSibling = null;
    stale(this);
    if (sheetFor.sibling) down(this);
    if (n.nodeType === 1) this.ownerDocument?._left?.(n);
    return n;
  }
  replaceChild(a, b) { this.insertBefore(a, b); this.removeChild(b); return b; }
  contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
  compareDocumentPosition(o) { if (o === this) return 0; if (this.contains(o)) return 20; if (o.contains(this)) return 10; const path = (n) => { const r = []; while (n) { r.unshift(n); n = n.parentNode; } return r; }; const a = path(this), b = path(o); let i = 0; while (a[i] === b[i]) i++; for (let c = a[i]; c; c = c.nextSibling) if (c === b[i]) return 4; return 2; }
  get textContent() { let s = ''; for (let c = this.firstChild; c; c = c.nextSibling) if (c.nodeType !== 8) s += c.textContent; return s; }
  set textContent(v) {
    v = v == null ? '' : String(v);
    const f = this.firstChild;
    if (f && f === this.lastChild && f.nodeType === 3 && v) { f.data = v; return; }
    while (this.firstChild) this.removeChild(this.firstChild);
    this._raw = undefined;
    if (v) this.appendChild(this.ownerDocument.createTextNode(v)); else stale(this);
  }
  normalize() {}
  cloneNode(deep) {
    let n;
    if (this.nodeType === 3) return this.ownerDocument.createTextNode(this.data);
    if (this.nodeType === 8) return this.ownerDocument.createComment(this.data);
    if (this.nodeType === 11) n = this.ownerDocument.createDocumentFragment();
    else { n = this.ownerDocument.createElementNS(this.namespaceURI, this.localName); for (const [k, v] of this._attrs) n._attrs.set(k, v); if (this._style) n.style.cssText = this._style.cssText; n._raw = this._raw; }
    if (deep) for (let c = this.firstChild; c; c = c.nextSibling) n.appendChild(c.cloneNode(true));
    return n;
  }
}
Node.ELEMENT_NODE = 1; Node.TEXT_NODE = 3; Node.COMMENT_NODE = 8; Node.DOCUMENT_NODE = 9; Node.DOCUMENT_FRAGMENT_NODE = 11;

export class Text extends Node {
  constructor(doc, s) { super(doc); this._s = String(s); }
  get nodeType() { return 3; } get nodeName() { return '#text'; }
  get data() { return this._s; } set data(v) { v = String(v ?? ''); if (v !== this._s) { this._s = v; stale(this); if (this.parentNode?.localName === 'style') this.ownerDocument?._styled(this.parentNode); } }
  get nodeValue() { return this._s; } set nodeValue(v) { this.data = v; }
  get textContent() { return this._s; } set textContent(v) { this.data = v; }
  get length() { return this._s.length; }
}
export class Comment extends Node {
  constructor(doc, s) { super(doc); this._s = String(s); this._html = ''; }
  get nodeType() { return 8; } get nodeName() { return '#comment'; }
  get data() { return this._s; } set data(v) { this._s = String(v); } get nodeValue() { return this._s; } set nodeValue(v) { this._s = String(v); }
  get textContent() { return this._s; }
}

const kebabs = new Map();
export const kebab = (s) => { let k = kebabs.get(s); if (k === undefined) { k = s.startsWith('--') ? s : s === 'cssFloat' ? 'float' : s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()).replace(/^(webkit|moz|ms)-/, '-$1-'); kebabs.set(s, k); } return k; };

// The names of styles, so that `style.opacity = 1` can be noticed without a Proxy, which would be slow here.
const NAMES = 'accent-color align-content align-items align-self all animation animation-delay animation-direction animation-duration animation-fill-mode animation-iteration-count animation-name animation-play-state animation-timing-function appearance aspect-ratio backdrop-filter backface-visibility background background-attachment background-blend-mode background-clip background-color background-image background-origin background-position background-position-x background-position-y background-repeat background-size block-size border border-block border-block-end border-block-start border-bottom border-bottom-color border-bottom-left-radius border-bottom-right-radius border-bottom-style border-bottom-width border-collapse border-color border-image border-image-outset border-image-repeat border-image-slice border-image-source border-image-width border-inline border-inline-end border-inline-start border-left border-left-color border-left-style border-left-width border-radius border-right border-right-color border-right-style border-right-width border-spacing border-style border-top border-top-color border-top-left-radius border-top-right-radius border-top-style border-top-width border-width bottom box-decoration-break box-shadow box-sizing break-after break-before break-inside caption-side caret-color clear clip clip-path clip-rule color color-scheme column-count column-fill column-gap column-rule column-rule-color column-rule-style column-rule-width column-span column-width columns contain content content-visibility counter-increment counter-reset cursor cx cy d direction display dominant-baseline empty-cells fill fill-opacity fill-rule filter flex flex-basis flex-direction flex-flow flex-grow flex-shrink flex-wrap float flood-color flood-opacity font font-family font-feature-settings font-kerning font-optical-sizing font-size font-stretch font-style font-synthesis font-variant font-variant-caps font-variant-ligatures font-variant-numeric font-variation-settings font-weight gap grid grid-area grid-auto-columns grid-auto-flow grid-auto-rows grid-column grid-column-end grid-column-gap grid-column-start grid-gap grid-row grid-row-end grid-row-gap grid-row-start grid-template grid-template-areas grid-template-columns grid-template-rows height hyphens image-rendering inline-size inset inset-block inset-block-end inset-block-start inset-inline inset-inline-end inset-inline-start isolation justify-content justify-items justify-self left letter-spacing lighting-color line-break line-height list-style list-style-image list-style-position list-style-type margin margin-block margin-block-end margin-block-start margin-bottom margin-inline margin-inline-end margin-inline-start margin-left margin-right margin-top marker marker-end marker-mid marker-start mask mask-clip mask-composite mask-image mask-mode mask-origin mask-position mask-repeat mask-size mask-type max-block-size max-height max-inline-size max-width min-block-size min-height min-inline-size min-width mix-blend-mode object-fit object-position offset offset-distance offset-path offset-rotate opacity order orphans outline outline-color outline-offset outline-style outline-width overflow overflow-wrap overflow-x overflow-y padding padding-block padding-block-end padding-block-start padding-bottom padding-inline padding-inline-end padding-inline-start padding-left padding-right padding-top paint-order perspective perspective-origin place-content place-items place-self pointer-events position quotes r resize right rotate row-gap rx ry scale scroll-behavior shape-image-threshold shape-margin shape-outside shape-rendering stop-color stop-opacity stroke stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-width tab-size table-layout text-align text-align-last text-anchor text-decoration text-decoration-color text-decoration-line text-decoration-style text-decoration-thickness text-indent text-orientation text-overflow text-rendering text-shadow text-size-adjust text-transform text-underline-offset text-underline-position text-wrap top touch-action transform transform-box transform-origin transform-style transition transition-delay transition-duration transition-property transition-timing-function translate unicode-bidi user-select vector-effect vertical-align view-transition-name visibility white-space widows width will-change word-break word-spacing word-wrap writing-mode x y z-index zoom'.split(' ');
const PREFIXED = 'animation appearance backdrop-filter background-clip box-orient box-reflect box-shadow filter font-smoothing line-clamp mask mask-clip mask-composite mask-image mask-position mask-repeat mask-size text-fill-color text-size-adjust text-stroke text-stroke-color text-stroke-width transform transform-origin user-select'.split(' ');

// Every font family that styles name, so the ones this computer has can be brought in.
export const families = new Set();
const FONT = /(?:^|;)\s*font(?:-family)?:([^;]+)/g;
export const noteFonts = (css) => { for (const m of css.matchAll(FONT)) if (!m[1].includes('var(')) families.add(m[1].trim()); };

export class Style {
  constructor(el) { this._el = el; this._v = new Map(); this._t = null; }
  _changed() { this._t = null; if (this._el) stale(this._el); }
  setProperty(n, v, important) {
    if (v == null || v === '') return void this.removeProperty(n);
    v = String(v); if (important) v += ' !important';
    if (this._v.get(n) === v) return;
    this._v.set(n, v);
    if (n === 'font-family' || n === 'font') families.add(v);
    if (v.includes('var(')) needsVars.on = true;
    if (n.startsWith('--') && this._el) { needsVars.on = true; restyle(this._el); }
    this._changed();
  }
  removeProperty(n) { const o = this._v.get(n); if (o !== undefined) { this._v.delete(n); if (n.startsWith('--') && this._el) restyle(this._el); this._changed(); } return o ?? ''; }
  getPropertyValue(n) { return this._v.get(n) ?? ''; }
  getPropertyPriority() { return ''; }
  get cssText() { return this._t ??= Array.from(this._v, ([k, v]) => k + ':' + v).join(';'); }
  set cssText(s) { this._v.clear(); for (const [k, v] of declarations(s)) { this._v.set(k, v); if (k.startsWith('--') || v.includes('var(')) needsVars.on = true; } noteFonts(s); if (this._el) restyle(this._el); this._changed(); }
  get length() { return this._v.size; }
  item(i) { return [...this._v.keys()][i] ?? ''; }
}
const access = (js, css) => Object.defineProperty(Style.prototype, js, {configurable: true, enumerable: true, get() { return this._v.get(css) ?? ''; }, set(v) { this.setProperty(css, v); }});
const camel = (s) => s.replace(/-(.)/g, (_, c) => c.toUpperCase());
for (const n of NAMES) { access(camel(n), n); if (n.includes('-')) access(n, n); }
for (const n of PREFIXED) { const c = camel('-' + n); access('Webkit' + c.slice(0), '-webkit-' + n); access('webkit' + c, '-webkit-' + n); }
access('cssFloat', 'float');

// `name: value` pairs, minding quotes and brackets.
export const declarations = (s) => {
  const o = []; let depth = 0, q = '', from = 0;
  const add = (t) => { const i = t.indexOf(':'); if (i > 0) { const k = t.slice(0, i).trim(), v = t.slice(i + 1).trim(); if (k && v) o.push([k.startsWith('--') ? k : kebab(k), v]); } };
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') depth++; else if (c === ')') depth--; else if (c === ';' && depth <= 0) { add(s.slice(from, i)); from = i + 1; } }
  add(s.slice(from));
  return o;
};

const VOID = new Set(['br', 'img', 'hr', 'input', 'meta', 'link', 'source', 'wbr', 'col', 'area', 'base', 'embed', 'track']);
const NOT_SHOWN = new Set(['script', 'template', 'noscript', 'title', 'meta', 'link', 'head', 'style', 'source', 'track']);

export class Element extends Node {
  constructor(doc, name, ns = HTML) { super(doc); this.localName = name; this.namespaceURI = ns; this._attrs = new Map(); this._css = null; this._vars = null; }
  get nodeType() { return 1; }
  get tagName() { return this.namespaceURI === HTML ? this.localName.toUpperCase() : this.localName; }
  get nodeName() { return this.tagName; }
  get style() { return this._style ??= new Style(this); } set style(v) { this.style.cssText = String(v); }
  get id() { return this._attrs.get('id') ?? ''; } set id(v) { this.setAttribute('id', v); }
  get className() { return this._attrs.get('class') ?? ''; } set className(v) { this.setAttribute('class', v); }
  get classList() {
    const all = () => this.className.split(/\s+/).filter(Boolean), put = (l) => this.setAttribute('class', l.join(' '));
    return {add: (...c) => put([...new Set([...all(), ...c])]), remove: (...c) => put(all().filter((x) => !c.includes(x))), contains: (c) => all().includes(c), toggle: (c, on) => { const has = all().includes(c), to = on ?? !has; if (to !== has) put(to ? [...all(), c] : all().filter((x) => x !== c)); return to; }, replace: (a, b) => put(all().map((x) => (x === a ? b : x))), get length() { return all().length; }, item: (i) => all()[i] ?? null, forEach: (f) => all().forEach(f), [Symbol.iterator]: () => all()[Symbol.iterator](), toString: () => this.className};
  }
  get dataset() { const el = this; return new Proxy({}, {get: (_, k) => el._attrs.get('data-' + kebab(String(k))), set: (_, k, v) => (el.setAttribute('data-' + kebab(String(k)), v), true), has: (_, k) => el._attrs.has('data-' + kebab(String(k)))}); }
  get attributes() { return Array.from(this._attrs, ([name, value]) => ({name, value, specified: true})); }
  getAttributeNames() { return [...this._attrs.keys()]; }
  getAttribute(n) { return n === 'style' ? (this._style?.cssText || null) : this._attrs.get(n) ?? null; }
  hasAttribute(n) { return n === 'style' ? !!this._style?.length : this._attrs.has(n); }
  setAttribute(n, v) {
    v = String(v);
    if (n === 'style') { this.style.cssText = v; return; }
    const old = this._attrs.get(n);
    if (old === v) return;
    this._attrs.set(n, v);
    if (n === 'font-family') families.add(v);
    this._changed(n);
  }
  _changed(n) { if (n === 'class' || n === 'id' || sheetFor.attrs?.has(n)) { if (sheetFor.sibling && this.parentNode?.nodeType === 1) restyle(this.parentNode); else restyle(this); } else stale(this); if (n === 'src' || n === 'href' || n === 'xlink:href') this._source?.(); }
  removeAttribute(n) { if (n === 'style') { if (this._style) this._style.cssText = ''; } else if (this._attrs.delete(n)) this._changed(n); }
  toggleAttribute(n, on) { const to = on ?? !this._attrs.has(n); if (to) this.setAttribute(n, ''); else this.removeAttribute(n); return to; }
  setAttributeNS(_, n, v) { this.setAttribute(n, v); } getAttributeNS(_, n) { return this.getAttribute(n); } removeAttributeNS(_, n) { this.removeAttribute(n); } hasAttributeNS(_, n) { return this.hasAttribute(n); }
  get children() { const o = []; for (let c = this.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) o.push(c); o.item = (i) => o[i] ?? null; return o; }
  get childElementCount() { return this.children.length; }
  get firstElementChild() { let c = this.firstChild; while (c && c.nodeType !== 1) c = c.nextSibling; return c; }
  get lastElementChild() { let c = this.lastChild; while (c && c.nodeType !== 1) c = c.previousSibling; return c; }
  get nextElementSibling() { let c = this.nextSibling; while (c && c.nodeType !== 1) c = c.nextSibling; return c; }
  get previousElementSibling() { let c = this.previousSibling; while (c && c.nodeType !== 1) c = c.previousSibling; return c; }
  append(...l) { for (const n of l) this.appendChild(n instanceof Node ? n : this.ownerDocument.createTextNode(n)); }
  prepend(...l) { const f = this.firstChild; for (const n of l) this.insertBefore(n instanceof Node ? n : this.ownerDocument.createTextNode(n), f); }
  before(...l) { for (const n of l) this.parentNode.insertBefore(n instanceof Node ? n : this.ownerDocument.createTextNode(n), this); }
  after(...l) { const r = this.nextSibling; for (const n of l) this.parentNode.insertBefore(n instanceof Node ? n : this.ownerDocument.createTextNode(n), r); }
  replaceChildren(...l) { while (this.firstChild) this.removeChild(this.firstChild); this.append(...l); }
  replaceWith(...l) { this.before(...l); this.remove(); }
  remove() { this.parentNode?.removeChild(this); }
  insertAdjacentElement(w, n) { if (w === 'beforebegin') this.before(n); else if (w === 'afterbegin') this.prepend(n); else if (w === 'beforeend') this.append(n); else this.after(n); return n; }
  insertAdjacentHTML(w, h) { for (const n of parseMarkup(this.ownerDocument, h, this.namespaceURI)) this.insertAdjacentElement(w, n); }
  matches(s) { return matches(this, parseSelector(s)); }
  closest(s) { const q = parseSelector(s); for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (matches(n, q)) return n; return null; }
  querySelectorAll(s) { return pick(this, s, false); } querySelector(s) { return pick(this, s, true)[0] ?? null; }
  getElementsByTagName(t) { return pick(this, t, false); } getElementsByClassName(c) { return pick(this, c.trim().split(/\s+/).map((x) => '.' + x).join(''), false); }
  get innerHTML() { let s = ''; for (let c = this.firstChild; c; c = c.nextSibling) s += c.nodeType === 3 ? esc(c.data) : c.nodeType === 1 ? c.outerHTML : ''; return s; }
  set innerHTML(v) { while (this.firstChild) this.removeChild(this.firstChild); for (const n of parseMarkup(this.ownerDocument, String(v ?? ''), this.namespaceURI)) this.appendChild(n); if (this.localName === 'style') this.ownerDocument._styled(this); }
  get outerHTML() { const a = Array.from(this._attrs, ([k, v]) => ` ${k}="${escAttr(v)}"`).join(''), s = this._style?.cssText; return `<${this.localName}${a}${s ? ` style="${escAttr(s)}"` : ''}>${VOID.has(this.localName) ? '' : this.innerHTML + `</${this.localName}>`}`; }
  get innerText() { return this.textContent; } set innerText(v) { this.textContent = v; }
  get hidden() { return this._attrs.has('hidden'); } set hidden(v) { this.toggleAttribute('hidden', !!v); }
  get title() { return this.getAttribute('title') ?? ''; } set title(v) { this.setAttribute('title', v); }
  // Sizes come from Blotion's own layout, asked for only when a script wants them.
  getBoundingClientRect() { const [x, y, w, h] = this.ownerDocument._boxOf(this); return {x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON() { return this; }}; }
  getClientRects() { return [this.getBoundingClientRect()]; }
  get offsetWidth() { return Math.round(this.ownerDocument._boxOf(this, true)[2]); } get offsetHeight() { return Math.round(this.ownerDocument._boxOf(this, true)[3]); }
  get offsetLeft() { const p = this.offsetParent, a = this.ownerDocument._boxOf(this, true), b = p ? this.ownerDocument._boxOf(p, true) : [0, 0]; return Math.round(a[0] - b[0]); }
  get offsetTop() { const p = this.offsetParent, a = this.ownerDocument._boxOf(this, true), b = p ? this.ownerDocument._boxOf(p, true) : [0, 0]; return Math.round(a[1] - b[1]); }
  get offsetParent() { let n = this.parentNode; while (n?.nodeType === 1 && n.localName !== 'body' && !/relative|absolute|fixed/.test(n._look().position ?? '')) n = n.parentNode; return n?.nodeType === 1 ? n : null; }
  get clientWidth() { return this.offsetWidth; } get clientHeight() { return this.offsetHeight; }
  get scrollWidth() { return this.offsetWidth; } get scrollHeight() { return this.offsetHeight; }
  get scrollTop() { return 0; } set scrollTop(v) {} get scrollLeft() { return 0; } set scrollLeft(v) {}
  scrollTo() {} scrollIntoView() {} focus() {} blur() {} click() { this.dispatchEvent(new Event('click', {bubbles: true})); }
  animate() { return {cancel() {}, finish() {}, play() {}, pause() {}, finished: Promise.resolve(), addEventListener() {}, removeEventListener() {}, currentTime: 0}; }
  getAnimations() { return []; } attachShadow() { const r = this.ownerDocument.createElement('div'); this.appendChild(r); return r; }
  setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return false; }

  // The styles that hold for this element, as an object: sheets first, then its own.
  _look() { const o = {}; const t = this._cascaded(); for (const [k, v] of declarations(t.css)) o[k] = v; if (this._style) for (const [k, v] of this._style._v) o[k] = v; if (t.strong) for (const [k, v] of declarations(t.strong)) o[k] = v; return o; }
  _cascaded() { return this._css ??= cascade(this); }
  // Custom properties in force here, or null when there are none.
  _custom() {
    if (this._vars) return this._vars;
    const up = this.parentNode?.nodeType === 1 ? this.parentNode._custom() : {}; let own = null;
    const raw = Object.create(up), put = (k, v) => { raw[k] = v; own = raw; };
    const c = this._cascaded(); if (c.vars) for (const [k, v] of c.vars) put(k, v);
    if (this._style) for (const [k, v] of this._style._v) if (k.startsWith('--')) put(k, v);
    if (!own) return (this._vars = up);
    // All of them first: one may lean on another that's set further on.
    own = Object.create(up); for (const k of Object.keys(raw)) { const v = resolveVars(raw[k], raw); if (v !== '') own[k] = v; }
    return (this._vars = own);
  }

  // This element as markup for Blotion.
  _write() {
    if (this._html !== null) return this._html;
    const tag = this.localName;
    if (NOT_SHOWN.has(tag) || (this.namespaceURI === HTML && this._attrs.has('hidden'))) return (this._html = '');
    const c = this._cascaded();
    let css = c.css;
    if (this._style && this._style._v.size) { const own = this._style.cssText; css = css ? css + ';' + own : own; if (c.strong) css += ';' + c.strong; }
    else if (c.strong) css = css ? css + ';' + c.strong : c.strong;
    if (needsVars.on && css.includes('--')) { css = resolveVars(css, this._custom()); if (css.includes('font')) noteFonts(css); }
    if (needsVars.colors.test(css)) css = needsVars.plain(css);
    if (css.includes('url(')) css = needsVars.urls(css);
    // A drawing sized in letters, as icon sets do: 1em is this element's own size.
    let em = false; if (tag === 'svg') for (const k of ['height', 'width']) { const v = this._attrs.get(k); if (v && /[\d.](em|rem|vw|vh|%)$/.test(v)) { em = true; css = `${k}:${v}${css ? ';' + css : ''}`; } }
    const own = this._draw?.(css);
    if (own !== undefined) return (this._html = own);
    let s = '<' + tag;
    const link = tag === 'image' ? this._attrs.get('href') ?? this._attrs.get('xlink:href') : undefined;
    if (link !== undefined) s += ' href="' + escAttr(needsVars.file(link)) + '"';
    for (const [k, v] of this._attrs) if (!(link !== undefined && (k === 'href' || k === 'xlink:href')) && !(em && (k === 'width' || k === 'height')) && k !== 'class' && !k.startsWith('data-') && !k.startsWith('aria-')) s += ' ' + k + '="' + escAttr(needsVars.on && v.includes('var(') ? resolveVars(v, this._custom()) : v) + '"';
    if (css) s += ' style="' + escAttr(css) + '"';
    if (VOID.has(tag)) return (this._html = s + '>');
    s += '>';
    if (c.before) s += pseudo(this, c.before);
    for (let k = this.firstChild; k; k = k.nextSibling) s += k.nodeType === 1 ? (k._html ?? k._write()) : k.nodeType === 3 ? (k._html ??= esc(k._s)) : '';
    if (c.after) s += pseudo(this, c.after);
    return (this._html = s + '</' + tag + '>');
  }
}
const pseudo = (el, css) => {
  if (needsVars.on && css.includes('--')) css = resolveVars(css, el._custom());
  if (needsVars.colors.test(css)) css = needsVars.plain(css);
  const m = /(?:^|;)\s*content:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|attr\([^)]*\)|[^;]*)/.exec(css);
  if (!m || m[1] === 'none' || m[1] === 'normal') return '';
  let t = m[1];
  if (t.startsWith('attr(')) t = el.getAttribute(t.slice(5, -1).trim()) ?? '';
  else t = t.replace(/^["']|["']$/g, '').replace(/\\([0-9a-fA-F]{1,6}) ?/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, '$1');
  return `<blot-p style="${escAttr(css.replace(m[0], ''))}">${esc(t)}</blot-p>`;
};

const pick = (root, s, one) => {
  const q = parseSelector(s), o = [];
  const go = (n) => { for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) { if (matches(c, q)) { o.push(c); if (one) return true; } if (go(c)) return true; } };
  go(root);
  o.item = (i) => o[i] ?? null;
  return o;
};

const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', mdash: '—', ndash: '–', hellip: '…', copy: '©', times: '×', reg: '®', trade: '™', rarr: '→', larr: '←', bull: '•', middot: '·', euro: '€', pound: '£', deg: '°', laquo: '«', raquo: '»'};
const unesc = (s) => (s.includes('&') ? s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e] ?? m)) : s);

// Reads markup, for innerHTML and DOMParser. Forgiving, like a browser.
export const parseMarkup = (doc, s, ns = HTML) => {
  const root = {kids: []}, open = [root]; let i = 0;
  const top = () => open[open.length - 1];
  const add = (n) => { const t = top(); if (t === root) root.kids.push(n); else t.appendChild(n); };
  while (i < s.length) {
    if (s[i] !== '<' || !/[a-zA-Z/!?]/.test(s[i + 1] ?? '')) { let e = s.indexOf('<', i + 1); if (e < 0) e = s.length; add(doc.createTextNode(unesc(s.slice(i, e)))); i = e; continue; }
    if (s.startsWith('<!--', i)) { const e = s.indexOf('-->', i); i = e < 0 ? s.length : e + 3; continue; }
    if (s.startsWith('<![CDATA[', i)) { const e = s.indexOf(']]>', i), z = e < 0 ? s.length : e; add(doc.createTextNode(s.slice(i + 9, z))); i = z + 3; continue; }
    if (s[i + 1] === '!' || s[i + 1] === '?') { const e = s.indexOf('>', i); i = e < 0 ? s.length : e + 1; continue; }
    let e = i + 1, q = ''; while (e < s.length && (q || s[e] !== '>')) { if (q) { if (s[e] === q) q = ''; } else if (s[e] === '"' || s[e] === "'") q = s[e]; e++; }
    let t = s.slice(i + 1, e); i = e + 1;
    if (t[0] === '/') { const n = t.slice(1).trim().toLowerCase(); for (let k = open.length - 1; k > 0; k--) if (open[k].localName.toLowerCase() === n) { open.length = k; break; } continue; }
    const shut = t.endsWith('/'); if (shut) t = t.slice(0, -1);
    const m = /^[^\s]+/.exec(t)[0], up = top(), space = m.toLowerCase() === 'svg' ? SVG : up === root ? ns : up.localName === 'foreignObject' ? HTML : up.namespaceURI;
    const el = doc.createElementNS(space, space === HTML ? m.toLowerCase() : m);
    for (const a of t.slice(m.length).matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g)) el.setAttribute(a[1], unesc(a[2] ?? a[3] ?? a[4] ?? ''));
    add(el);
    if (el.localName === 'style' || el.localName === 'script') { const z = s.toLowerCase().indexOf(`</${el.localName}`, i), k = z < 0 ? s.length : z; if (k > i) el.appendChild(doc.createTextNode(s.slice(i, k))); i = s.indexOf('>', k) + 1 || s.length; continue; }
    if (!shut && !VOID.has(el.localName)) open.push(el);
  }
  return root.kids;
};

export class HTMLElement extends Element {}
export class SVGElement extends Element {
  constructor(doc, name) { super(doc, name, SVG); }
  get ownerSVGElement() { let n = this.parentNode; while (n && n.localName !== 'svg') n = n.parentNode; return n; }
  get viewBox() { const v = (this.getAttribute('viewBox') ?? '0 0 0 0').split(/[\s,]+/).map(Number); return {baseVal: {x: v[0], y: v[1], width: v[2], height: v[3]}}; }
  // Set by web.js, which has the path maths.
  getTotalLength() { return SVGElement.paths.length(this); }
  getPointAtLength(l) { return SVGElement.paths.at(this, l); }
  getBBox() { return SVGElement.paths.box(this); }
  createSVGPoint() { return {x: 0, y: 0, matrixTransform() { return this; }}; }
  getScreenCTM() { return {a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse() { return this; }}; } getCTM() { return this.getScreenCTM(); }
  getComputedTextLength() { return SVGElement.paths.text(this); }
}

export class Document extends Node {
  constructor(make) {
    super(null); this._make = make; this.ownerDocument = null;
    this.documentElement = this.createElement('html'); this.head = this.createElement('head'); this.body = this.createElement('body');
    this.appendChild(this.documentElement); this.documentElement.appendChild(this.head); this.documentElement.appendChild(this.body);
    this.readyState = 'complete'; this.visibilityState = 'visible'; this.hidden = false; this.activeElement = this.body; this.title = ''; this.cookie = ''; this.referrer = ''; this.compatMode = 'CSS1Compat'; this.characterSet = 'UTF-8'; this.styleSheets = [];
  }
  get nodeType() { return 9; } get nodeName() { return '#document'; }
  createElement(n) { n = String(n).toLowerCase(); const e = new (this._make[n] ?? HTMLElement)(this, n); return e; }
  createElementNS(ns, n) { return ns === SVG ? new SVGElement(this, n) : ns && ns !== HTML ? new Element(this, n, ns) : this.createElement(n); }
  createTextNode(s) { return new Text(this, s); } createComment(s) { return new Comment(this, s); }
  createDocumentFragment() { return new Fragment(this); }
  createEvent() { const e = new Event(''); e.initEvent = (t) => { e.type = t; }; return e; }
  createRange() { const doc = this; return {setStart() {}, setEnd() {}, selectNodeContents(n) { this.n = n; }, selectNode(n) { this.n = n; }, getBoundingClientRect() { return this.n?.getBoundingClientRect?.() ?? {x: 0, y: 0, left: 0, top: 0, width: 0, height: 0}; }, getClientRects() { return []; }, createContextualFragment(h) { const f = doc.createDocumentFragment(); for (const n of parseMarkup(doc, h)) f.appendChild(n); return f; }}; }
  createTreeWalker(root, what = -1) { const l = []; const go = (n) => { for (let c = n.firstChild; c; c = c.nextSibling) { if (what === -1 || (what & (1 << (c.nodeType - 1)))) l.push(c); go(c); } }; go(root); let i = -1; return {currentNode: root, nextNode() { return (this.currentNode = l[++i] ?? null); }}; }
  getElementById(id) { return pick(this, '#' + CSS.escape(id), true)[0] ?? null; }
  querySelectorAll(s) { return pick(this, s, false); } querySelector(s) { return pick(this, s, true)[0] ?? null; }
  getElementsByTagName(t) { return pick(this, t, false); } getElementsByClassName(c) { return pick(this, '.' + c, false); }
  importNode(n, d) { return n.cloneNode(d); } adoptNode(n) { return n; } hasFocus() { return true; } getSelection() { return null; } execCommand() { return false; } elementFromPoint() { return null; }
  _styled() {} _boxOf() { return [0, 0, 0, 0]; }
}
export class Fragment extends Node { get nodeType() { return 11; } get nodeName() { return '#document-fragment'; } get children() { return this.childNodes.filter((n) => n.nodeType === 1); } querySelector(s) { return pick(this, s, true)[0] ?? null; } querySelectorAll(s) { return pick(this, s, false); } append(...l) { for (const n of l) this.appendChild(n instanceof Node ? n : this.ownerDocument.createTextNode(n)); } }
export {stale, restyle, esc, escAttr, matchOne};
