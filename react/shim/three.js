// @remotion/three: a <ThreeCanvas> that draws once for every frame of the video, over @react-three/fiber (MIT) from the project.
// Written from its documentation. Three.js itself runs unchanged, on the WebGL of ../js/gl.js.
import React, {createElement as h, useLayoutEffect, useMemo, useState} from 'react';
import {Canvas, useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {bridge, continueRender, delayRender, useCurrentFrame, useVideoConfig} from './remotion.js';

const W = globalThis.__web;
// Fiber keeps a tree of its own, which React's contexts don't reach. They are handed over.
const Again = () => {
  const {advance: go} = useThree(), f = useCurrentFrame(), {fps} = useVideoConfig();
  useLayoutEffect(() => {
    const wait = delayRender('the 3D scene is drawn');
    // After everything on this frame has taken its place.
    W.later(() => { go(f / fps, true); continueRender(wait); }, 0);
  });
  return null;
};
export const ThreeCanvas = ({children, width, height, style, onCreated, camera, gl, ...p}) => {
  const Bridge = bridge(), v = useVideoConfig(), w = width ?? v.width, z = height ?? v.height;
  const [wait] = useState(() => delayRender('<ThreeCanvas> starts'));
  if (typeof w !== 'number' || typeof z !== 'number') throw new Error('<ThreeCanvas> needs a "width" and a "height"');
  return h('div', {style: {width: w, height: z, ...style}}, h(Canvas, {...p, camera, gl: {preserveDrawingBuffer: true, antialias: true, ...gl}, frameloop: 'never', dpr: 1, resize: {scroll: false, debounce: 0, offsetSize: true}, style: {width: w, height: z}, onCreated: (s) => { onCreated?.(s); continueRender(wait); }}, h(Bridge, null, h(React.Suspense, {fallback: null}, children), h(Again))));
};
// The picture of a video as a texture, at the second that's on.
export const useOffthreadVideoTexture = ({src, playbackRate = 1, trimBefore = 0, startFrom, toneMapped}) => {
  const f = useCurrentFrame(), {fps} = useVideoConfig(), at = ((trimBefore || startFrom || 0) + f * playbackRate) / fps; void toneMapped;
  return useMemo(() => { const v = document.createElement('video'); v._t = at; v._attrs.set('src', src); const {px, w, h: z} = W.pixelsOf(v), t = new THREE.DataTexture(new Uint8Array(px), w, z, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.flipY = true; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }, [src, at]);
};
export const useVideoTexture = (ref) => { const [t] = useState(() => new THREE.Texture()); useLayoutEffect(() => { const v = ref.current; if (!v) return; const {px, w, h: z} = W.pixelsOf(v); t.image = {data: new Uint8Array(px), width: w, height: z}; t.isDataTexture = true; t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }); return t; };
