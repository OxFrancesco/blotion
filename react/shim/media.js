// The packages around text, sound and other people's formats: captions, layout-utils, media-utils, fonts, google-fonts, gif, lottie and a few small ones.
// Written from their documentation.
import React, {createElement as h, useEffect, useMemo, useState} from 'react';
import {AbsoluteFill, AnimatedImage, continueRender, delayRender, interpolate, random, staticFile, useCurrentFrame, useVideoConfig, withEffects} from './remotion.js';
import {parsePath, translatePath} from './paths.js';
import {N} from '../js/native.js';

const W = globalThis.__web;

// ---- captions

export const createTikTokStyleCaptions = ({captions, combineTokensWithinMilliseconds: within}) => {
  const pages = []; let end = 0;
  for (const c of captions) {
    const last = pages[pages.length - 1];
    if (!last || (c.text.startsWith(' ') && end - last.startMs > within)) { if (last) last.durationMs = c.startMs - last.startMs; const text = c.text.trimStart(); pages.push({text, startMs: c.startMs, tokens: [{text, fromMs: c.startMs, toMs: c.endMs}], durationMs: c.endMs - c.startMs}); }
    else { last.text += c.text; last.tokens.push({text: c.text, fromMs: c.startMs, toMs: c.endMs}); last.durationMs = c.endMs - last.startMs; }
    end = c.endMs;
  }
  return {pages};
};
const readTime = (s) => Math.round(s.trim().replace(',', '.').split(':').reduce((a, b) => a * 60 + Number(b), 0) * 1000), writeTime = (ms, dot) => { const t = Math.round(ms), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(t / 3600000))}:${p(Math.floor(t / 60000) % 60)}:${p(Math.floor(t / 1000) % 60)}${dot}${p(t % 1000, 3)}`; };
const readSubs = (s) => { const captions = []; for (const b of s.replace(/\r/g, '').split(/\n\n+/)) { const l = b.split('\n'), i = l.findIndex((x) => x.includes('-->')); if (i < 0) continue; const [a, z] = l[i].split('-->'), startMs = readTime(a), endMs = readTime(z.trim().split(/\s/)[0]); captions.push({text: l.slice(i + 1).join('\n').trim(), startMs, endMs, confidence: 1, timestampMs: (startMs + endMs) / 2}); } return {captions}; };
export const parseSrt = ({input}) => readSubs(input), parseVtt = ({input}) => readSubs(input);
export const serializeSrt = ({lines}) => lines.filter((l) => l.length).map((l, i) => `${i + 1}\n${writeTime(l[0].startMs, ',')} --> ${writeTime(l[l.length - 1].endMs, ',')}\n${l.map((c) => c.text).join('')}`).join('\n\n');
export const serializeVtt = ({lines}) => `WEBVTT\n\n${lines.filter((l) => l.length).map((l) => `${writeTime(l[0].startMs, '.')} --> ${writeTime(l[l.length - 1].endMs, '.')}\n${l.map((c) => c.text).join('')}`).join('\n\n')}\n`;
export const ensureMaxCharactersPerLine = ({captions, maxCharsPerLine}) => { const segments = []; let l = [], n = 0; for (const c of captions) { if (l.length && n + c.text.length > maxCharsPerLine) { segments.push(l); l = []; n = 0; } l.push(c); n += c.text.length; } if (l.length) segments.push(l); return {segments}; };
export const openAiWhisperApiToCaptions = ({transcription}) => ({captions: (transcription.words ?? []).map((w, i) => ({text: (i ? ' ' : '') + w.word.trim(), startMs: w.start * 1000, endMs: w.end * 1000, timestampMs: ((w.start + w.end) / 2) * 1000, confidence: null}))});
export const elevenLabsTranscriptToCaptions = ({transcript}) => ({captions: (transcript.words ?? []).filter((w) => w.type !== 'spacing').map((w, i) => ({text: (i ? ' ' : '') + w.text.trim(), startMs: w.start * 1000, endMs: w.end * 1000, timestampMs: ((w.start + w.end) / 2) * 1000, confidence: null}))});

// ---- layout-utils

const px = (v, size) => (typeof v === 'number' ? v : /em$/.test(v ?? '') ? parseFloat(v) * size : parseFloat(v ?? 0) || 0);
const look = (o) => ({family: o.fontFamily, size: px(o.fontSize, 16), weight: o.fontWeight ?? 400, italic: o.additionalStyles?.fontStyle === 'italic', tracking: px(o.letterSpacing, px(o.fontSize, 16))});
const cased = (t, how) => (how === 'uppercase' ? t.toUpperCase() : how === 'lowercase' ? t.toLowerCase() : how === 'capitalize' ? t.replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : t);
// Remotion measures inside the page, so a line height set on the whole page counts.
const inherited = () => { const v = document.body._look()['line-height'] ?? document.documentElement._look()['line-height']; if (v === undefined || v === 'normal') return undefined; const r = v.includes('var(') ? getComputedStyle(document.body).lineHeight : v; return /^[\d.]+$/.test(r) ? +r : r; };
export const measureText = (o) => {
  const k = look(o), lines = cased(String(o.text), o.textTransform).split('\n'), b = W.fontBox(k.family, k.size, k.weight, k.italic), up = Math.round(b.up), down = Math.round(b.down), lh = o.additionalStyles?.lineHeight ?? inherited(), high = lh !== undefined && lh !== 'normal' ? (typeof lh === 'number' ? lh * k.size : px(lh, k.size)) : up + down + Math.round(Math.max(0, b.line - b.up - b.down));
  return {width: Math.max(...lines.map((t) => W.textWidth(t, k))), height: high * lines.length};
};
export const fitText = ({withinWidth, ...o}) => { const at = 100, w = measureText({...o, fontSize: at, letterSpacing: o.letterSpacing}).width; return {fontSize: w ? (withinWidth / w) * at : at}; };
export const fillTextBox = ({maxBoxWidth, maxLines}) => { const lines = [[]]; return {add: (o) => { const now = lines[lines.length - 1], wide = (l) => l.reduce((a, w) => a + measureText(w).width, 0), text = now.length ? o.text : o.text.trimStart(), w = {...o, text}; if (wide([...now.slice(), {...w, text: text.trimEnd()}]) > maxBoxWidth && now.length) { if (lines.length === maxLines) return {exceedsBox: true, newLine: false}; lines.push([{...o, text: o.text.trimStart()}]); return {exceedsBox: false, newLine: true}; } now.push(w); return {exceedsBox: false, newLine: false}; }}; };
export const fitTextOnNLines = ({text, maxLines, maxBoxWidth, maxFontSize = Infinity, ...o}) => { const words = text.split(/\s+/).filter(Boolean), at = (s) => { const l = []; let now = ''; for (const w of words) { const t = now ? `${now} ${w}` : w; if (now && measureText({...o, text: t, fontSize: s}).width > maxBoxWidth) { l.push(now); now = w; } else now = t; } if (now) l.push(now); return l.length <= maxLines && l.every((x) => measureText({...o, text: x, fontSize: s}).width <= maxBoxWidth) ? l : null; }; let lo = 0.1, hi = Math.min(maxFontSize, 2000), best = at(hi); if (best) return {fontSize: hi, lines: best}; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, l = at(m); if (l) { best = l; lo = m; } else hi = m; } return {fontSize: lo, lines: best ?? [text]}; };

// ---- fonts

export const loadFont = async (o) => { const f = new FontFace(o.family, `url(${o.url})`, {weight: o.weight, style: o.style}); await f.load(); document.fonts.add(f); };
// A font from Google. The file is fetched the first time it's asked for, and kept.
export const googleFont = (family, name) => {
  const get = (style = 'normal', o = {}) => {
    const it = style === 'italic', want = o.weights?.length ? [...new Set(o.weights.map(String))].sort((a, b) => a - b) : null;
    const url = (w) => `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}${it ? (w ? `:ital,wght@${w.map((x) => `1,${x}`).join(';')}` : ':ital@1') : w ? `:wght@${w.join(';')}` : ''}`;
    // Told nothing about the browser, Google gives plain TrueType, a file for each weight.
    const sheet = (w) => { const p = W.fileOf(url(w)); return p ? N.readText(p) : null; };
    let css = sheet(want ?? [100, 200, 300, 400, 500, 600, 700, 800, 900]);
    if (!css && !want) for (const w of [[300, 400, 500, 600, 700], [400, 500, 600, 700], [400, 700], null]) if ((css = sheet(w))) break;
    if (!css) throw new Error(`Google Fonts has no ${family} in ${want ? `weight ${want.join(', ')}` : 'that style'}, or this computer is offline`);
    const fonts = {[style]: {}};
    for (const m of css.matchAll(/@font-face\s*{([^}]*)}/g)) { const w = /font-weight:\s*(\d+)/.exec(m[1])?.[1] ?? '400', u = /url\(([^)]+)\)/.exec(m[1])[1], p = W.fileOf(u); if (!p) throw new Error(`cannot fetch ${family} ${w}`); W.useFont(family, p, +w, it); fonts[style][w] = {latin: u}; }
    return {fontFamily: family, fonts, unicodeRanges: {}, waitUntilDone: async () => {}};
  };
  return {loadFont: get, fontFamily: family, getInfo: () => ({fontFamily: family, importName: name, version: '', url: '', unicodeRanges: {}, fonts: {}, subsets: ['latin']})};
};
export const getAvailableFonts = () => [];

// ---- media-utils

const info = (src) => { const i = W.probe(src); if (!i) throw new Error(`cannot read ${src}`); return i; };
export const getVideoMetadata = async (src) => { const i = info(src); return {durationInSeconds: i.videoDuration ?? i.duration, width: i.width, height: i.height, aspectRatio: i.width / i.height, isRemote: /^https?:/.test(src)}; };
export const getAudioDurationInSeconds = async (src) => info(src).audioDuration ?? info(src).duration; export const getAudioDuration = getAudioDurationInSeconds;
export const getImageDimensions = async (src) => { const s = W.pictureSize(W.fileOf(src)); if (!s) throw new Error(`cannot read picture ${src}`); return {width: s[0], height: s[1]}; };
const heard = new Map();
const audioOf = (src, rate = 48000) => { const p = W.fileOf(src); if (!p) throw new Error(`cannot read sound ${src}`); let d = heard.get(p); if (!d) { const all = new Float32Array(N.sound(p, rate)), n = all.length / 2, a = new Float32Array(n), b = new Float32Array(n), one = info(src).channels === 1; for (let i = 0; i < n; i++) { a[i] = all[i * 2]; b[i] = all[i * 2 + 1]; } d = {channelWaveforms: one ? [a] : [a, b], sampleRate: rate, durationInSeconds: n / rate, numberOfChannels: one ? 1 : 2, resultId: String(random(p)), isRemote: /^https?:/.test(src)}; heard.set(p, d); } return d; };
export const getAudioData = async (src, o = {}) => audioOf(src, o.sampleRate);
export const useAudioData = (src) => { if (!src) throw new TypeError("useAudioData requires a 'src' parameter"); return useMemo(() => audioOf(src), [src]); };
export const useWindowedAudioData = ({src}) => { const audioData = useAudioData(src); return {audioData, dataOffsetInSeconds: 0}; };
const fft = (re, im) => { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } } for (let l = 2; l <= n; l <<= 1) { const a = (-2 * Math.PI) / l, m = l >> 1; for (let k = 0; k < m; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += l) { const j = i + m, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } } };
const peaks = new Map();
// How loud each range of pitches is around a frame. Measured on what Remotion gives for single clicks and pure tones: a plain window as long
// as twice the number of samples, against the loudest moment of the sound, then three rounds of averaging with both neighbours. The ends stay.
const levels = ({audioData: d, frame, fps, numberOfSamples: n, dataOffsetInSeconds = 0}) => {
  const wave = d.channelWaveforms[0], at = Math.floor((frame / fps - dataOffsetInSeconds) * d.sampleRate), re = new Float64Array(n * 2), im = new Float64Array(n * 2);
  for (let i = 0; i < n * 2; i++) re[i] = wave[at - n + i] ?? 0;
  fft(re, im);
  let top = peaks.get(d.resultId); if (top === undefined) { top = 0; for (let i = 0; i < wave.length; i++) { const v = Math.abs(wave[i]); if (v > top) top = v; } peaks.set(d.resultId, (top ||= 1)); }
  let o = Array.from({length: n}, (_, k) => Math.hypot(re[k], im[k]) / n / top);
  for (let t = 0; t < 3; t++) o = o.map((v, k) => (k === 0 || k === n - 1 ? v : (o[k - 1] + v + o[k + 1]) / 3));
  return o;
};
export const visualizeAudio = ({smoothing = true, ...o}) => { if (o.numberOfSamples & (o.numberOfSamples - 1)) throw new TypeError(`numberOfSamples has to be a power of two, not ${o.numberOfSamples}`); if (!smoothing) return levels(o); const l = [-1, 0, 1].map((d) => levels({...o, frame: o.frame + d})); return l[1].map((_, i) => (l[0][i] + l[1][i] + l[2][i]) / 3); };
export const getWaveformPortion = ({audioData: d, startTimeInSeconds: a, durationInSeconds: s, numberOfSamples: n, channel = 0, outputRange = 'zero-to-one', normalize = true, dataOffsetInSeconds = 0}) => { const w = d.channelWaveforms[channel] ?? d.channelWaveforms[0], from = Math.floor((a - dataOffsetInSeconds) * d.sampleRate), size = Math.floor((s * d.sampleRate) / n), o = []; for (let i = 0; i < n; i++) { let t = 0; for (let k = 0; k < size; k++) { const v = w[from + i * size + k] ?? 0; t += Math.abs(v); } o.push(size ? t / size : 0); } const top = Math.max(...o.map(Math.abs)); return o.map((v, index) => ({index, amplitude: (normalize && top ? v / top : v) * (outputRange === 'zero-to-one' || index % 2 ? 1 : -1)})); };
export const visualizeAudioWaveform = ({audioData, frame, fps, windowInSeconds: s, numberOfSamples, channel = 0, normalize = false, dataOffsetInSeconds}) => { const at = frame / fps, from = at - s / 2; return getWaveformPortion({audioData, startTimeInSeconds: from, durationInSeconds: s, numberOfSamples, channel, outputRange: 'minus-one-to-one', normalize, dataOffsetInSeconds}).map((x) => x.amplitude); };
export const createSmoothSvgPath = ({points: p}) => p.reduce((o, q, i) => { if (!i) return `M ${q.x},${q.y}`; const a = p[i - 2] ?? p[i - 1], b = p[i - 1], d = p[i + 1] ?? q, ctl = (c, u, v, back) => { const l = Math.hypot(v.x - u.x, v.y - u.y) * 0.2, t = Math.atan2(v.y - u.y, v.x - u.x) + (back ? Math.PI : 0); return [c.x + Math.cos(t) * l, c.y + Math.sin(t) * l]; }; const s = ctl(b, a, q), e = ctl(q, b, d, true); return `${o} C ${s[0]},${s[1]} ${e[0]},${e[1]} ${q.x},${q.y}`; }, '');
export const audioBufferToDataUrl = () => { throw new Error('audioBufferToDataUrl() needs a browser'); };

// ---- gif, lottie, emoji

export const Gif = React.forwardRef(({src, width, height, fit = 'fill', playbackRate = 1, loopBehavior = 'loop', style, onLoad, ...p}, ref) => h(AnimatedImage, {ref, src, width, height, fit, playbackRate, loopBehavior, style, ...p}));
export const getGifDurationInSeconds = async (src) => { const i = info(src); return i.duration || i.videoDuration || 0; }; export const preloadGif = () => ({waitUntilDone: async () => {}, free() {}});

// The animation as a file. Pictures that aren't in it are looked for in `assetsPath`, by their bare name, as lottie-web does, or the way the
// file writes them. Without that folder they're looked for from the public one.
const files = new WeakMap();
const withPictures = (d, from) => {
  if (!d.assets?.some((a) => a.p && !a.e && !/^data:/.test(a.p))) return d;
  const base = from ? from.replace(/\/*$/, '/') : '', find = (a) => { const long = (a.u ?? '') + a.p; for (const n of [...(from ? [a.p.includes('images/') ? a.p.split('/')[1] : a.p] : []), long]) { const p = W.fileOf(base + n); if (p) return p; } throw new Error(from ? `cannot read ${long}, a picture of a Lottie, in ${from}` : `a Lottie needs the picture ${long}: give its folder as assetsPath`); };
  return {...d, assets: d.assets.map((a) => (a.p && !a.e && !/^data:/.test(a.p) ? {...a, u: '', p: find(a)} : a))};
};
const lottieFile = (d, from = '') => { let all = files.get(d); if (!all) files.set(d, (all = new Map())); let p = all.get(from); if (!p) { const s = JSON.stringify(withPictures(d, from)); let a = 5381; for (let i = 0; i < s.length; i++) a = (Math.imul(a, 33) ^ s.charCodeAt(i)) >>> 0; p = `${W.place.cache}/lottie-${a}-${s.length}.json`; if (!N.exists(p)) N.writeBytes(p, new TextEncoder().encode(s)); all.set(from, p); } return p; };
export const getLottieMetadata = (d) => (d?.w && d?.fr ? {height: d.h, width: d.w, fps: d.fr, durationInFrames: Math.floor(d.op - d.ip), durationInSeconds: (d.op - d.ip) / d.fr} : null);
export const Lottie = ({animationData, className, direction = 'forward', loop = false, playbackRate = 1, style, onAnimationLoaded, assetsPath, preserveAspectRatio}) => {
  const f = useCurrentFrame(); if (typeof animationData !== 'object' || !animationData) throw new Error(`animationData should be provided as an object, not ${typeof animationData}`);
  // Remotion shows one of the file's frames on every frame of the video.
  // As wide as its box, and as high as its shape makes it unless the style says otherwise.
  return h('div', {className, style}, h('blot-lottie', {src: lottieFile(animationData, assetsPath), at: f / animationData.fr, rate: playbackRate, direction, loop: String(!!loop), width: animationData.w, height: animationData.h, style: {display: 'block', width: '100%', ...(style?.height !== undefined ? {height: '100%'} : {aspectRatio: `${animationData.w} / ${animationData.h}`})}}));
};
export const getAvailableEmojis = () => [];
export const AnimatedEmoji = ({emoji, playbackRate = 1, scale = '1', style, ...p}) => { const code = /^[0-9a-f_]+$/i.test(emoji) ? emoji : [...emoji].map((c) => c.codePointAt(0)).filter((c) => c !== 0xfe0f).map((c) => c.toString(16)).join('_'), path = W.fileOf(`https://fonts.gstatic.com/s/e/notoemoji/latest/${code}/lottie.json`); if (!path) throw new Error(`there is no animated emoji called ${emoji}`); const d = useMemo(() => JSON.parse(N.readText(path)), [path]); return h(Lottie, {animationData: d, loop: true, playbackRate, style, ...p}); };

// ---- small ones

export const preloadAudio = () => () => {}, preloadVideo = preloadAudio, preloadImage = preloadAudio, preloadFont = preloadAudio, resolveRedirect = async (u) => u;
export const createRoundedTextBox = ({textMeasurements: m, textAlign = 'left', horizontalPadding: pad = 0, borderRadius: r = 0}) => {
  const ws = m.map((x) => x.width + 2 * pad), a = textAlign === 'center' ? 0.5 : textAlign === 'right' ? 1 : 0, side = Math.max(a, 1 - a);
  for (let t = 0; t < ws.length; t++) for (let i = 1; i < ws.length; i++) if (Math.abs(ws[i] - ws[i - 1]) * side < 2 * r) ws[i] = ws[i - 1] = Math.max(ws[i], ws[i - 1]);
  const most = Math.max(...ws), p = []; let y = 0; const ys = m.map((x) => { const o = [y, y + x.height]; y += x.height; return o; });
  ws.forEach((w, i) => { const x = (most - w) * a + w; p.push([x, ys[i][0]], [x, ys[i][1]]); }); for (let i = ws.length - 1; i >= 0; i--) { const x = (most - ws[i]) * a; p.push([x, ys[i][1]], [x, ys[i][0]]); }
  const q = p.filter((c, i) => { const b = p[(i + p.length - 1) % p.length]; return Math.hypot(c[0] - b[0], c[1] - b[1]) > 0.001; }).filter((c, i, l) => { const b = l[(i + l.length - 1) % l.length], d = l[(i + 1) % l.length]; return Math.abs((c[0] - b[0]) * (d[1] - c[1]) - (c[1] - b[1]) * (d[0] - c[0])) > 0.001; });
  let d = ''; const k = 1 - 0.5522847498307936; q.forEach((c, i) => { const b = q[(i + q.length - 1) % q.length], e = q[(i + 1) % q.length], la = Math.hypot(b[0] - c[0], b[1] - c[1]), lb = Math.hypot(e[0] - c[0], e[1] - c[1]), s = Math.min(r, la / 2, lb / 2), ax = ((b[0] - c[0]) / la) * s, ay = ((b[1] - c[1]) / la) * s, bx = ((e[0] - c[0]) / lb) * s, by = ((e[1] - c[1]) / lb) * s; d += `${i ? 'L' : 'M'} ${c[0] + ax} ${c[1] + ay} C ${c[0] + ax * k} ${c[1] + ay * k} ${c[0] + bx * k} ${c[1] + by * k} ${c[0] + bx} ${c[1] + by} `; }); d += 'Z';
  return {d, boundingBox: {x1: 0, y1: 0, x2: most, y2: y, width: most, height: y, viewBox: `0 0 ${most} ${y}`}, instructions: parsePath(d)};
};
// What an effect is until Blotion draws it: its name and options.
export const effect = (name) => (options = {}) => ({name, options});
const Filled = (name) => ({width, height, style, ...o}) => withEffects([{name, options: o}], h(AbsoluteFill, {style: {...(width ? {width} : {}), ...(height ? {height} : {}), ...style}}));
export const Starburst = Filled('starburst');
export const LightLeak = ({durationInFrames, seed = 0, hueShift = 0, style, ...p}) => { const f = useCurrentFrame(), c = useVideoConfig(), n = durationInFrames ?? c.durationInFrames; return withEffects([{name: 'light-leak', options: {progress: f / Math.max(1, n - 1), seed, hueShift}}], h(AbsoluteFill, {style, ...p})); };
void useEffect; void useState; void continueRender; void delayRender; void interpolate; void staticFile; void translatePath;
