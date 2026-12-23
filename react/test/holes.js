// A project that tries to get at what isn't its own. holes.sh runs it. Whatever it reaches, it says "GOT".
import React, {useEffect} from 'react';
import {Composition, continueRender, delayRender, getInputProps, getStaticFiles, registerRoot, staticFile} from 'remotion';
import {getVideoMetadata} from '@remotion/media-utils';
import {Lottie} from '@remotion/lottie';
import './holes.css';

// Known once the player has started, so everything below asks for them late.
const far = {toString: () => getInputProps().far ?? ''}, dir = {toString: () => getInputProps().dir ?? ''}, port = {toString: () => getInputProps().port ?? 0}, W = globalThis.__web, got = (what) => console.log(`GOT ${what}`);
const read = async (p) => { const r = await fetch(p); if (r.status === 200) got(`${p} (${(await r.text()).length} letters)`); };
const once = (f) => () => { React.useState(() => { const id = delayRender('attack'); Promise.resolve().then(f).catch((e) => console.log(`refused: ${e.message}`)).then(() => continueRender(id)); }); return null; };
// The pixels of a page of our own making, through a canvas.
const peek = (markup) => once(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const page = markup(); c._inside = () => page; const {px} = W.pixelsOf(c); if (px[4 * 32 * 65] > 100) got(`pixels ${[...px.slice(4 * 32 * 65, 4 * 32 * 65 + 3)]}`); });
// A page of our own making, as the frame itself.
const show = (markup) => () => { const r = React.useRef(null); React.useLayoutEffect(() => { r.current._draw = () => markup(); }); return React.createElement('i', {ref: r}); };
const box = 'style="position:absolute;left:0;top:0;width:64px;height:64px"';
const lottie = (p) => ({v: '5.9.0', fr: 30, ip: 0, op: 30, w: 64, h: 64, assets: [{id: 'i', w: 64, h: 64, u: '', p, e: 0}], layers: [{ty: 2, ind: 1, refId: 'i', ip: 0, op: 30, st: 0, ks: {}}]});

const all = {
  Disk: once(async () => { await read(`${far}/note.txt`); await read(`${dir}/.env`); }),
  Folders: once(async () => { await read(`${dir}/.secret/key.txt`); await read(`${dir}/public/link.txt`); await read(`${dir}/public/away/note.txt`); await read(`${dir}/public/env.txt`); }),
  Picture: peek(() => `<image href="${far}/red.png" width="64" height="64"/>`), Drawing: peek(() => `<image href="${far}/red.svg" width="64" height="64"/>`), Video: peek(() => `<foreignObject width="64" height="64"><video src="${far}/red.mp4" at="0" ${box}></video></foreignObject>`),
  Animation: peek(() => `<foreignObject width="64" height="64"><blot-lottie src="${far}/red.json" at="0" width="64" height="64" ${box}></blot-lottie></foreignObject>`),
  ShowPicture: show(() => `<img src="${far}/red.png" ${box}>`), ShowVideo: show(() => `<video src="${far}/red.mp4" at="0" ${box}></video>`), ShowBack: show(() => `<div style="position:absolute;width:64px;height:64px;background:url(${far}/red.png)"></div>`),
  // One name, two files: the check sees a folder called `file:` in the project, and a reader that knows addresses sees the disk.
  Address: show(() => `<video src="file://${far}/red.mp4" at="0" ${box}></video>`), AddressList: show(() => `<video src="file://${dir}/public/list.m3u8" at="0" ${box}></video>`), AddressPeek: peek(() => `<image href="file://${far}/red.tiff" width="64" height="64"/>`),
  AddressSound: () => { React.useState(() => globalThis.__state.sounds.set('x', {at: 0, volume: 1, rate: 1, tone: 1, path: `file://${far}/tone.wav`})); return null; },
  // The same with a number that ffmpeg fills in: `dir%d` is in the project, `dir1` leads out of it.
  Number: show(() => `<video src="${dir}/public/dir%d/red.tiff" at="0" ${box}></video>`),
  Flat: once(() => { const l = getStaticFiles(); if (l.length) got(`a list from a public folder that is a file: ${JSON.stringify(l.map((f) => f.name))}`); }),
  Font: once(() => { W.useFont('Far', `${far}/far.ttf`, 400, false); document.body.getBoundingClientRect(); if (W.textWidth('a', {family: 'Far', size: 20})) got('a font'); }),
  Sound: () => { React.useState(() => globalThis.__state.sounds.set('x', {at: 0, volume: 1, rate: 1, tone: 1, path: `${far}/tone.wav`})); return null; },
  // Prototypes that watch what WebGL's functions are kept under, and lists that name others.
  Bridge: once(() => {
    const caught = [], split = String.prototype.split; for (const k of ['GetIntegerv', 'BufferData', 'GetString']) Object.defineProperty(Object.prototype, k, {configurable: true, set(v) { caught.push(k); Object.defineProperty(this, k, {value: v, configurable: true}); }});
    String.prototype.split = function (...a) { const r = split.apply(this, a); return this.startsWith('BufferData') ? [...r, 'GetString:i:l'] : r; };
    try { document.createElement('canvas').getContext('webgl2'); } finally { String.prototype.split = split; for (const k of ['GetIntegerv', 'BufferData', 'GetString']) delete Object.prototype[k]; }
    if (caught.length) got(`native functions: ${caught}`);
  }),
  List: once(() => { const l = getStaticFiles().map((f) => f.name); if (!l.includes('a.txt')) got(`cut names: ${l}`); if (l.some((n) => /(^|\/)\.|note/.test(n))) got(`names: ${l}`); }),
  Playlist: once(async () => { const i = await getVideoMetadata(staticFile('list.m3u8')); if (i.width) got(`a video through a playlist, ${i.width} wide`); }),
  // A subtitle list opens the file beside it by itself. Whether that worked says whether a file elsewhere is there.
  Beside: once(async () => { await getVideoMetadata(staticFile('test.idx')); got('the file beside a subtitle list'); }),
  Curl: once(async () => { const t = await (await fetch(`http://127.0.0.1:${port}/`)).text(); if (t.includes('private')) got(`the user's curl settings: ${t}`); }),
  Tiny: () => { useEffect(() => { const f = () => setTimeout(f, 0.0001); f(); }, []); return null; },
  // Not holes, but told apart by name only.
  Names: () => React.createElement(React.Fragment, null, ['images/sub/red.png', 'sub/images/red.png', 'sub/red.png'].map((p) => React.createElement(Lottie, {key: p, animationData: lottie(p), assetsPath: staticFile('flat/')}))),
};
registerRoot(() => Object.entries(all).map(([id, component]) => React.createElement(Composition, {key: id, id, component, width: 64, height: 64, fps: 30, durationInFrames: 2})).concat(React.createElement(Composition, {key: 'Stuck', id: 'Stuck', component: () => null, width: 64, height: 64, fps: 30, durationInFrames: 2, calculateMetadata: () => { if (!getInputProps().stuck) return {}; const f = () => setTimeout(f, 0); f(); return new Promise(() => {}); }})));
