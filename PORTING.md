# What's ported

Remotion's public API, package by package, and what Blotion has for it. Listed from the documentation at remotion.dev on 23 December 2026 (Remotion 4.0.550). Update this file in the same commit as the feature.

- **Ported**: works and is tested or shown in an example.
- **Partly**: works, with the limits in the note.
- **Planned**: possible, not done.
- **No**: needs a browser, React or JavaScript, which Blood doesn't have. The note gives the nearest thing.
- **Not needed**: solves a problem Blotion doesn't have.

"Tested against Remotion" means the unit tests hold numbers recorded from Remotion 4.0.550.

## The big difference

Remotion shows a web page for every frame, so any React, HTML or CSS works. Blotion draws with its own functions. There's no layout engine, no stylesheet and no DOM, and you place things by coordinates. Most of the CSS that videos use has a function here. The rest doesn't exist.

## `remotion`: timing

| Remotion | Status | Blotion |
|---|---|---|
| `useCurrentFrame()` | Ported | The number `Job.next` gives you |
| `useVideoConfig()` | Ported | `Job.video` |
| `interpolate()` | Ported | `interpolate`, or `track` when both ends are clamped. Tested against Remotion. Numbers only: strings and tuples are separate calls |
| `interpolateColors()` | Ported | `track_rgb`, `mix_rgb`. Tested against Remotion. Colours are 0xRRGGBB, transparency is separate |
| `Easing` | Ported | `ease(.Cubic).out()` and so on, `bezier`. All curves tested against Remotion |
| `Easing.spring()` | Partly | Use `Spring.at` for the value |
| `spring()`, `measureSpring()` | Ported | `Spring.at`, `Spring.settles`. Tested against Remotion, with delay, reverse and fixed length |
| `random()` | Ported | `random`. Steady for the same seed, but not the same numbers as Remotion |
| `<Sequence>` | Ported | `sequence` |
| `<Series>` | Ported | `Series` |
| `<Loop>` | Ported | `repeat` |
| `<Freeze>` | Ported | `freeze` |
| `<Marker>`, `<Folder>`, `<Track>` | No | Studio organisation. Use functions and packages |

## `remotion`: compositions and media

| Remotion | Status | Blotion |
|---|---|---|
| `<Composition>`, `<Still>` | Ported | `Video`, and the `still` command. One program is one video. `--comp` reaches the program as `Cli.comp`, for programs that hold several |
| `calculateMetadata()` | Ported | Work out `Video` from props before `Cli.start` |
| `getInputProps()`, `defaultProps`, `schema` | Ported | `--props`, read into your own type with `std.json.decode` |
| `registerRoot()`, `VERSION`, `getRemotionEnvironment()` | Not needed | |
| `<AbsoluteFill>` | Ported | `Frame.open` and `Frame.close` for a group |
| `<OffthreadVideo>`, `<Html5Video>`, `<Video>` | Ported | `Frame.video`, any file at any second. Rotated phone video, BT.601, full range, 10-bit, ProRes and transparent WebM are handled |
| `trimBefore`, `playbackRate`, `loop`, `crop…`, `objectFit` | Ported | Work out the second, `Look.inside`, `Place.fit` |
| `toneMapped` (HDR) | Planned | HDR footage comes out flat |
| `<Audio>`, `volume` for each frame | Ported | `Frame.sound` with `Sound` |
| `preservePitch`, `toneFrequency` | Partly | Speed keeps the pitch. Other pitches need an ffmpeg `filter` in `Sound` |
| `<Img>`, `<CanvasImage>` | Ported | `Pic.load` and `Frame.picture`: PNG, JPEG, WebP, BMP, QOI, and SVG with `Pic.svg` |
| `<AnimatedImage>` | Partly | GIFs through `Frame.video`. Animated WebP and AVIF aren't read |
| `<Solid>` | Ported | `Frame.rect` |
| `<Artifact>` | Planned | A program can write its own files |
| `<IFrame>`, `<HtmlInCanvas>` | No | |
| `staticFile()`, `getStaticFiles()`, `watchStaticFile()` | Not needed | Paths are paths |
| `delayRender()`, `continueRender()`, `cancelRender()`, `useBufferState()`, `prefetch()` | Not needed | Nothing loads in the background. Fail with `Refused` to stop |
| `createEffect()` | Ported | `Frame.bend` for moving pixels, or draw into `Frame.px` after `Frame.custom` |
| `useCurrentScale()`, `usePixelDensity()`, `InteractivitySchema` | No | |

## CSS that videos use

| CSS | Status | Blotion |
|---|---|---|
| `opacity`, `border-radius`, `overflow: hidden` | Ported | `Look` |
| `transform`, `perspective`, `transform-origin` | Ported | `Matrix`: move, scale, turn, skew, tilt, around |
| `filter` | Ported | `Tone` for colour, `Frame.blur` |
| `backdrop-filter: blur` | Ported | `Frame.frost` |
| `box-shadow`, `drop-shadow`, `text-shadow` | Ported | `shadow`, `Stamp.blur` |
| `mix-blend-mode` | Ported | `Blend`, all 17 |
| `linear-`, `radial-`, `conic-gradient` | Ported | `linear_gradient`, `radial_gradient`, `conic_gradient` |
| `mask-image`, `clip-path`, `background-clip: text` | Ported | `Frame.mask`, `Frame.reveal`, `Stamp.paint` |
| `-webkit-text-stroke`, `letter-spacing`, `line-height`, `text-align` | Ported | `Setter.letters` and `Path.stroke`, `Font.tracking`, `Setter.block` |
| Mixed styles inside one line of text | Planned | Set the pieces and place them |
| Flexbox, grid, stylesheets, Tailwind, SCSS | No | |

Colour is kept at half resolution both ways, as in the finished H.264 file. Thin coloured lines on a coloured background are softer than in Remotion's PNG stills, and the same in its videos.

## Packages for drawing

| Remotion | Status | Blotion |
|---|---|---|
| `shapes`: rect, circle, ellipse, triangle, star, polygon, pie, heart, arrow, callout, spark | Ported | `shape.blood`. Sizes tested against Remotion. Rounded corners work on any list of points with `rounded` |
| `paths`: `parsePath`, `serializeInstructions`, `normalizePath`, `reduceInstructions` | Ported | `Path.parse` always gives absolute steps, `Path.to_d` |
| `paths`: `getLength`, `getPointAtLength`, `getTangentAtLength`, `getBoundingBox`, `getSubpaths` | Ported | `length`, `along`, `bounds`, `pieces`. Tested against Remotion |
| `paths`: `evolvePath`, `cutPath`, `interpolatePath`, `warpPath`, `scalePath`, `translatePath`, `resetPath`, `centerPath`, `reversePath` | Ported | `evolve`, `part`, `blend`, `warp`, `scale`, `move_by`, `reset`, `center`, `reverse` |
| `paths`: `interpolatePaths`, `getInstructionIndexAtLength`, `extendViewBox` | Planned | |
| `transitions`: `TransitionSeries`, overlays, `linearTiming`, `springTiming` | Ported | `Series.transition`, `Series.overlay`, `Timing` |
| `transitions`: fade, slide, wipe, flip, clock wipe, iris, cube, none | Ported | `Transition` |
| `transitions`: dissolve, crosswarp, ripple, linear blur, zoom blur, zoom in-out, push cut, blur slide, swap, cross-zoom, dreamy zoom, book flip, film burn | Partly | The same idea in its own version. They don't match Remotion's shaders pixel by pixel |
| Custom presentations | Ported | Draw both scenes and mix them as you like |
| `transitions`: audio transitions | Ported | Change `Sound.volume` with the scene's progress |
| `noise` | Ported | `wander` for 2 and 3 dimensions. Different numbers for the same seed. No 4D |
| `motion-blur`: `<CameraMotionBlur>` | Ported | `Frame.expose`, `Exposure.add`, `Exposure.develop` |
| `motion-blur`: `<Trail>` | Ported | Draw earlier moments first, fainter |
| `effects`: blur, brightness, contrast, saturation, hue, invert, grayscale, tint, exposure, duotone, pixelate, chromatic aberration, vignette, noise, scanlines, halftone, wave, barrel distortion, fisheye, mirror, tile, turbulent displace, glow, progressive blur, colour key, curves, levels, LUT, drop shadow, evolve, linear gradient, starburst, light leak | Partly | `effect.blood` and `tone.blood`. Same idea, own maths |
| `effects`: the other 50 or so, such as burlap, page turn, snow, shatter | Planned | |
| `luts` | Partly | `Lut.parse` reads any `.cube` file. The 12 ready-made looks aren't included |
| `light-leaks`, `starburst` | Ported | `Frame.light_leak`, `starburst` |
| `rough-notation` | Ported | `rough` for all seven marks. The lines wobble in their own way |
| `rounded-text-box` | Ported | `text_box` |
| `animation-utils`: `makeTransform`, `interpolateStyles` | Ported | `Matrix`. There are no style strings to interpolate |
| `gif` | Ported | GIFs play through `Frame.video` |
| `animated-emoji` | Partly | `Setter.emoji` draws still emoji from a font. Animated ones are videos you download |
| `lottie`: `<Lottie>`, `getLottieMetadata` | Partly | `Lottie.load` or `Lottie.parse`, `Frame.lottie`, `Lottie.metadata`. Its own player, scored against lottie-web by `bench/lottie`. `playbackRate`, `direction` and `loop` are in `Lottie.play` and pick the frames Remotion picks. Remotion shows one of the file's frames on every frame of the video, whatever its frame rate: pass `frame / fps` of the Lottie for that. `assetsPath` is `Lottie.assets`, and text needs its font from `Lottie.font` unless the file holds the letters. For a changing speed, work out the seconds yourself. Not there: expressions other than a plain `loopOut()`, offset paths, perspective, slots and layer styles |
| `three`, `rive`, `skia`, `gsap`, `maps`, `mac-cursors` | No | JavaScript and WebGL libraries. Render 3D elsewhere, such as in Blender, and bring in the frames as video |

## Text, captions and sound

| Remotion | Status | Blotion |
|---|---|---|
| `layout-utils`: `measureText`, `fitText`, `fillTextBox`, `fitTextOnNLines` | Ported | `Setter.width`, `fit`, `wrap`, `fit_lines` |
| `google-fonts`, `fonts` | Ported | `./blotion.sh font "Inter" 600`, then `Setter.font`. Variable fonts work, with `Font.weight` |
| Font fallback inside a line, emoji inside text | Planned | One font for each line |
| Right-to-left and complex scripts | Partly | HarfBuzz shapes them. Lines that mix directions aren't reordered |
| `captions`: `Caption`, `createTikTokStyleCaptions`, `parseSrt`, `parseVtt`, `serializeSrt`, `serializeVtt` | Ported | `caption.blood`, reading and writing the same JSON. Tested against Remotion |
| Showing captions | Ported | `Setter.captions` and `Frame.captions`: word highlight, plate, outline, shadow, pop. Remotion leaves this to you |
| `openai-whisper`, `elevenlabs` | Ported | `captions_from_words` |
| `install-whisper-cpp`, `whisper-web`, `whisper-webgpu` | Planned | Transcribe with any tool that gives word times |
| `media-utils`: `getAudioData`, `visualizeAudio`, `visualizeAudioWaveform`, `getWaveformPortion`, `createSmoothSvgPath` | Ported | `load_sound`, `spectrum`, `wave`, `waveform`, `smooth`. The spectrum has its own scale |
| `media-utils`: `getVideoMetadata`, `getImageDimensions`, `getAudioDurationInSeconds` | Ported | `Frame.video_info`, `Pic.w` and `Pic.h`, the length of `load_sound` |
| `renderer`: `getSilentParts` | Ported | `silences` |
| `sfx` | Not needed | Any sound file works |

## Rendering

| Remotion | Status | Blotion |
|---|---|---|
| `render`, `still`, `compositions`, `benchmark` | Ported | `./blotion.sh render`, `still`, `info`, `benchmark` |
| `--sequence`, `--image-format`, `--jpeg-quality` | Ported | `sequence FOLDER`, PNG, JPEG or WebP |
| `--codec` | Ported | H.264, H.265, VP8, VP9, AV1, ProRes, GIF, and WAV, MP3, M4A or FLAC for sound alone |
| Transparent video | Ported | `--transparent` with WebM, ProRes 4444, PNG or WebP |
| `--frames`, `--every-nth-frame`, `--scale`, `--crf`, `--x264-preset`, `--pixel-format`, `--muted`, `--audio-codec`, `--audio-bitrate`, `--concurrency`, `--props` | Ported | Same names. `--scale` above 1 enlarges, it doesn't draw sharper |
| `--video-bitrate`, `--gop`, `--max-rate`, `--buffer-size` | Ported | `--encoder-options`, in ffmpeg's own words |
| `--width`, `--height`, `--fps`, `--duration` | Planned | Take them as props |
| `--separate-audio-to`, `--number-of-gif-loops`, `--metadata`, `--color-space` | Planned | Output is BT.709 |
| `--hardware-acceleration` | Planned | `--codec h264_nvenc` reaches ffmpeg but hasn't been tested |
| Browser flags, `--gl`, `--timeout`, bundling | Not needed | |
| `renderMedia()`, `renderStill()`, `selectComposition()` from Node | No | Run the program |
| `makeCancelSignal()` | Ported | Stop the program: workers end with it |
| `lambda`, `cloudrun`, `vercel` | No | A program is one file. `--frames` renders a part on any Linux machine |
| `web-renderer`, `player`, `browser-bundler`, `electron` | No | |

## Studio

| Remotion | Status | Blotion |
|---|---|---|
| Preview with play, scrub and keys | Ported | `./blotion.sh studio`, with sound. Space plays, arrows step, Shift steps a second |
| Reload on save | Ported | Rebuilds in a few seconds |
| Timeline, visual editing, props form, render button, `studio` API, `sdk`, `codemods`, `elements`, `canvas-capture`, `opentimeline` | No | Tools for editing React code |

## Not part of Blotion

`webcodecs`, `media-parser`, `mediabunny`, `video-matting`, `preload`, `zod-types`, `eslint-plugin`, the templates, the Editor Starter, the Recorder and the Timeline are products and helpers around Remotion.
