// A project that checks itself: ./run.sh runs it in Blotion's own engine. The numbers in expected.json were recorded from Remotion 4.0.550 by record.mjs.
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import * as R from 'remotion';
import * as P from '@remotion/paths';
import * as S from '@remotion/shapes';
import * as Noise from '@remotion/noise';
import * as C from '@remotion/captions';
import * as U from '@remotion/animation-utils';
import * as M from '@remotion/media-utils';
import {N} from '../js/native.js';
import {calls} from './calls.js';
import expected from './expected.json';

let good = 0; const bad = [];
const near = (a, b, t = 1e-3) => { if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= t * Math.max(1, Math.abs(b)); if (typeof a === 'string' && typeof b === 'string') { if (a === b) return true; const n = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi, x = a.match(n) ?? [], y = b.match(n) ?? []; return x.length === y.length && a.replace(n, '#').replace(/\s+/g, '') === b.replace(n, '#').replace(/\s+/g, '') && x.every((v, i) => near(+v, +y[i], t)); } if (a && b && typeof a === 'object' && typeof b === 'object') return Object.keys(b).every((k) => near(a[k], b[k], t)); return a === b || (a == null && b == null); };
const is = (name, a, b, t) => { if (near(a, b, t)) good++; else bad.push(`${name}: got ${JSON.stringify(a)?.slice(0, 300)}, not ${JSON.stringify(b)?.slice(0, 300)}`); };

const all = {...M, ...U, ...C, ...Noise, ...S, ...P, ...R}, seen = {};
for (const [name, args] of calls(R.Easing)) { const i = (seen[name] = (seen[name] ?? -1) + 1); let v; try { v = all[name](...args); } catch (e) { v = {error: e.message}; } is(`${name} #${i}`, v, expected[name][i], /visualize|Waveform/.test(name) ? 0.01 : /AtLength/.test(name) ? 0.005 : undefined); }

// The page.
const el = document.createElement('div'); document.body.appendChild(el);
el.innerHTML = '<ul class="a"><li>One</li><li id="two" data-x="1">Two &amp; more</li></ul><p style="color: red">Text<br>here</p>';
is('querySelector', el.querySelector('ul.a > li:nth-child(2)').textContent, 'Two & more'); is('closest', el.querySelector('#two').closest('ul').className, 'a'); is('attribute selector', el.querySelectorAll('[data-x="1"], p').length, 2); is('innerHTML', el.querySelector('p').outerHTML, '<p style="color:red">Text<br>here</p>');
el.querySelector('p').style.fontSize = '20px'; is('style', el.querySelector('p').style.cssText, 'color:red;font-size:20px'); el.remove();
const st = document.createElement('style'); st.textContent = ':root{--c:#123456;--d:calc(2px * 3)} @layer base{.box{color:blue}} .box{color:var(--c);width:var(--d)} @media (max-width:10px){.box{color:lime}} .box.hot{color:oklch(62.8% .2577 29.23)!important}'; document.head.appendChild(st);
const b = document.createElement('div'); b.className = 'box'; document.body.appendChild(b); is('cascade and variables', getComputedStyle(b).color, 'rgb(18, 52, 86)'); b.className = 'box hot'; is('important and oklch', getComputedStyle(b).color, 'rgb(255, 0, 0)', 0.02); b.remove(); st.remove();

const await_ = (p) => { let r; p.then((v) => { r = v; }, (e) => { r = `${e}`; }); for (let i = 0; i < 5; i++) N.jobs(); return r; };

// React in it.
const log = [], box = document.createElement('div'), root = createRoot(box);
const Test = ({n}) => { const [v, set] = useState(1), ref = useRef(null); useLayoutEffect(() => { log.push(`layout ${ref.current.tagName}`); }, []); useEffect(() => { set(n * 2); return () => log.push('gone'); }, [n]); return React.createElement('b', {ref, className: 'x', style: {width: 10, opacity: 0.5}}, `${v}`); };
flushSync(() => root.render(React.createElement(Test, {n: 4}))); N.jobs(); while (__web.tick(0)) {} is('effects', box.innerHTML, '<b class="x" style="width:10px;opacity:0.5">8</b>'); flushSync(() => root.unmount()); is('layout effect and cleanup', log.join(), 'layout B,gone');

// Around the page.
is('currency', new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(1234.5), '$1,234.50'); is('compact', new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1}).format(1264000), '1.3M'); is('German', (1234567.891).toLocaleString('de-DE'), '1.234.567,891'); is('percent', (0.256).toLocaleString('en-US', {style: 'percent'}), '26%');
is('date', new Date(Date.UTC(2026, 11, 23)).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}), '23 décembre 2026'); is('graphemes', [...new Intl.Segmenter('en').segment('a👨‍👩‍👧é')].length, 3);
is('URL', new URL('../b.png?x=1#y', 'https://a.com/one/two/').href, 'https://a.com/one/b.png?x=1#y'); is('base64', atob(btoa('Blotion')), 'Blotion'); is('text', new TextDecoder().decode(new TextEncoder().encode('Hé 👋')), 'Hé 👋'); is('clone', structuredClone({a: [1, new Date(5)]}).a[1].getTime(), 5);
const cv = document.createElement('canvas'); cv.width = 20; cv.height = 10; const c = cv.getContext('2d'); c.fillStyle = '#ff0000'; c.fillRect(0, 0, 10, 10); is('canvas pixels', [...c.getImageData(4, 4, 1, 1).data], [255, 0, 0, 255], 0.02); is('canvas empty', c.getImageData(15, 5, 1, 1).data[3], 0);
// Sizes come from Blotion's layout.
const m = document.createElement('div'); m.style.cssText = 'position:absolute;left:30px;top:40px;width:200px;padding:10px;transform:scale(2)'; m.innerHTML = '<div style="height:50px"></div>'; document.body.appendChild(m); const r = m.getBoundingClientRect(); is('boxes', [r.width, r.height, m.offsetWidth, m.offsetHeight], [400, 140, 200, 70]); m.remove();

// What a project's code can reach. "Reads and writes" go through the same functions a leak would give it.
const cache = __web.place.cache, dir = __web.place.dir, text = new TextEncoder().encode('x');
is('the native half is out of sight', [typeof __native, Object.values(globalThis).includes(N), Object.values(__web).includes(N)], ['undefined', false, false]); is('no programs', [N.run, N.evalScript, typeof std, typeof os], [undefined, undefined, 'undefined', 'undefined']);
is('reads its own files', N.readText(`${dir}/suite.js`).length > 1000, true);
for (const p of ['/etc/passwd', `${dir}/../../../../../../../../../../../etc/passwd`, `${dir}-else/a`, 'suite.js', `${dir}/.env`, `${cache}/../../../../.git/config`]) is(`reading ${p}`, [N.readText(p), N.readBytes(p), N.exists(p), N.probe(p), N.pixels(p)], [null, null, 0, null, null]);
is('fetch stays inside', await_(fetch('file:///etc/passwd').then((r) => r.status)), 404);
is('writes in the cache', [N.writeBytes(`${cache}/a.txt`, text), N.readText(`${cache}/a.txt`)], [true, 'x']);
for (const p of [`${dir}/a.txt`, `${cache}/../a.txt`, `${cache}/a/b.txt`, `${cache}/.a`, '/tmp/a.txt', `${cache}/a b`]) is(`writing ${p}`, [N.writeBytes(p, text), N.writeQoi(p, new Uint8Array(4), 1, 1), N.fetch('https://example.com/', p, [])], [false, false, false]);
is('links lead to what can be read', [N.link('/etc/passwd', `${cache}/link-a`), N.link(`${dir}/suite.js`, `${cache}/b`), N.link(`${dir}/suite.js`, `${cache}/link-b`), N.readText(`${cache}/link-b`)?.length > 1000], [false, false, true, true]);
is('only web addresses', ['file:///etc/passwd', '-K/etc/passwd', 'ftp://a/b', '/etc/passwd'].map((u) => N.fetch(u, `${cache}/c`, [])), [false, false, false, false]); is('headers are headers', [['@/etc/passwd: x'], ['@/etc/passwd'], ['a: b\r\nc: d'], ['']].map((l) => N.fetch('http://127.0.0.1:9/', `${cache}/c`, l)), [false, false, false, false]);
is('a call with nothing in it does no harm', [() => N.fetch(), () => N.link(), () => N.writeBytes(), () => N.writeQoi(), () => N.fetch('http://127.0.0.1:9/', `${cache}/c`)].map((f) => { try { return f(); } catch (e) { return e instanceof Error ? false : e; } }), [false, false, false, false, false]);
is('what isn\'t memory leaves no error behind', [null, undefined, {}, 5].map((v) => { const a = N.writeBytes(`${cache}/c`, v); return [a, N.fetch('ftp://a/', `${cache}/c`, [])]; }), [[false, false], [false, false], [false, false], [false, false]]);
// WebGL gets real memory or nothing: no made-up views, and nothing that a later argument has taken away.
{ const gl = document.createElement('canvas').getContext('webgl2'), T = gl.ARRAY_BUFFER, size = (...a) => { gl.bindBuffer(T, gl.createBuffer()); let e = ''; try { gl.bufferData(T, ...a); } catch (x) { e = 'threw '; } const n = gl.getBufferParameter(T, gl.BUFFER_SIZE); return e ? e + n : n; }, away = new Uint8Array(4096), last = new Uint8Array(4096);
  is('real memory', [size(new Uint8Array(8), gl.STATIC_DRAW), size(new ArrayBuffer(8), gl.STATIC_DRAW), size(new DataView(new ArrayBuffer(16), 4, 8), gl.STATIC_DRAW), size(new Float32Array(0), gl.STATIC_DRAW), size(12, gl.STATIC_DRAW)], [8, 8, 8, 0, 12]);
  is('made-up memory', [size({byteLength: 4}, gl.STATIC_DRAW), size({byteLength: 4, buffer: new ArrayBuffer(8), byteOffset: -1048576}, gl.STATIC_DRAW), size({byteLength: 4, buffer: new ArrayBuffer(8), byteOffset: 1e9}, gl.STATIC_DRAW), size({byteLength: 4, buffer: {}, byteOffset: 0}, gl.STATIC_DRAW)], [0, 0, 0, 0]);
  is('memory taken away half-way', size(away, {valueOf() { away.buffer.transfer(); return gl.STATIC_DRAW; }}), 'threw 0');
  is('pixels taken away half-way', (() => { try { return N.writeQoi(`${cache}/px-gone.qoi`, last, {valueOf() { last.buffer.transfer(); return 32; }}, 32); } catch (e) { return false; } })(), false);
  is('an error in an argument comes through', (() => { try { gl.clear({valueOf() { throw new Error('mine'); }}); } catch (e) { return e.message; } })(), 'mine'); }
is('an error in a header comes through', (() => { try { N.fetch('http://127.0.0.1:9/', `${cache}/c`, [{toString() { throw new Error('mine'); }}]); } catch (e) { return e.message; } })(), 'mine');
is('fonts are found by name', [/\.(ttf|otf|ttc|pfb)$/i.test(N.fontMatch('sans-serif', 80, false).split('\n')[0]), N.fontMatch('--help', 80, false)?.includes('usage')], [true, false]);

if (bad.length) throw new Error(`${bad.length} of ${good + bad.length} checks failed\n${bad.join('\n')}`);
console.log(`${good} checks passed`);
R.registerRoot(() => React.createElement(R.Still, {id: 'Suite', component: () => null, width: 64, height: 64}));
