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

// React in it.
const log = [], box = document.createElement('div'), root = createRoot(box);
const Test = ({n}) => { const [v, set] = useState(1), ref = useRef(null); useLayoutEffect(() => { log.push(`layout ${ref.current.tagName}`); }, []); useEffect(() => { set(n * 2); return () => log.push('gone'); }, [n]); return React.createElement('b', {ref, className: 'x', style: {width: 10, opacity: 0.5}}, `${v}`); };
flushSync(() => root.render(React.createElement(Test, {n: 4}))); __native.jobs(); while (__web.tick(0)) {} is('effects', box.innerHTML, '<b class="x" style="width:10px;opacity:0.5">8</b>'); flushSync(() => root.unmount()); is('layout effect and cleanup', log.join(), 'layout B,gone');

// Around the page.
is('currency', new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(1234.5), '$1,234.50'); is('compact', new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1}).format(1264000), '1.3M'); is('German', (1234567.891).toLocaleString('de-DE'), '1.234.567,891'); is('percent', (0.256).toLocaleString('en-US', {style: 'percent'}), '26%');
is('date', new Date(Date.UTC(2026, 11, 23)).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}), '23 décembre 2026'); is('graphemes', [...new Intl.Segmenter('en').segment('a👨‍👩‍👧é')].length, 3);
is('URL', new URL('../b.png?x=1#y', 'https://a.com/one/two/').href, 'https://a.com/one/b.png?x=1#y'); is('base64', atob(btoa('Blotion')), 'Blotion'); is('text', new TextDecoder().decode(new TextEncoder().encode('Hé 👋')), 'Hé 👋'); is('clone', structuredClone({a: [1, new Date(5)]}).a[1].getTime(), 5);
const cv = document.createElement('canvas'); cv.width = 20; cv.height = 10; const c = cv.getContext('2d'); c.fillStyle = '#ff0000'; c.fillRect(0, 0, 10, 10); is('canvas pixels', [...c.getImageData(4, 4, 1, 1).data], [255, 0, 0, 255], 0.02); is('canvas empty', c.getImageData(15, 5, 1, 1).data[3], 0);
// Sizes come from Blotion's layout.
const m = document.createElement('div'); m.style.cssText = 'position:absolute;left:30px;top:40px;width:200px;padding:10px;transform:scale(2)'; m.innerHTML = '<div style="height:50px"></div>'; document.body.appendChild(m); const r = m.getBoundingClientRect(); is('boxes', [r.width, r.height, m.offsetWidth, m.offsetHeight], [400, 140, 200, 70]); m.remove();

if (bad.length) throw new Error(`${bad.length} of ${good + bad.length} checks failed\n${bad.join('\n')}`);
console.log(`${good} checks passed`);
R.registerRoot(() => React.createElement(R.Still, {id: 'Suite', component: () => null, width: 64, height: 64}));
