# What's ported

Remotion's public API, package by package, and what Blotion has for it. Listed from the documentation at remotion.dev on 23 December 2026 (Remotion 4.0.550). Update this file in the same commit as the feature.

- **Ported**: works and is tested or shown in an example.
- **Partly**: works, with the limits in the note.
- **Planned**: possible, not done.
- **No**: needs a browser, React or JavaScript, which Blood doesn't have. The note gives the nearest thing.
- **Not needed**: solves a problem Blotion doesn't have.

"Tested against Remotion" means the unit tests hold numbers recorded from Remotion 4.0.550.

## The big difference

Remotion shows a web page in Chrome for every frame. Blotion has no browser and no React: a program is written in Blood. You can write a frame as HTML and CSS, which Blotion's own engine lays out and paints, or draw it with functions. JavaScript libraries don't run.

"Scored" means a tool in `bench` draws the same thing with Remotion and with Blotion and compares the pictures. A score is SSIM: 1 is identical, and 0.98 is hard to see.

| Scored against Remotion 4.0.550 | Cases at 0.98 or better | Mean |
|---|---|---|
| HTML and CSS pages, against Chrome | 35 of 35 | 0.997 |
| Lottie, against lottie-web | 85 of 85 | 0.997 |
| Transitions | 72 of 76 | 0.989 |
| Colour effects | 65 of 72 | 0.971 |
| Shape, blur, edge and 3D effects | 85 of 110 | 0.954 |
| Pattern effects | 49 of 79 | 0.930 |

Most of what falls short is noise. Paper, contour lines, white noise, shatter, snow, rain, film burn and the like have Remotion's options and close to its look, but the specks fall in other places. The rest is lost to colour at half resolution, which any H.264 file loses too.

## `remotion`: timing

| Remotion | Status | Blotion |
|---|---|---|
| `useCurrentFrame()` | Ported | The number `Job.next` gives you |
| `useVideoConfig()` | Ported | `Job.video` |
| `interpolate()` | Ported | `interpolate`, or `track` when both ends are clamped. `track_all` for several numbers, `track_each` for an easing per span, `track_text` for CSS values such as `"0px 10%"`, `track_scale` for `perceptual-scale`, `posterize`. Tested against Remotion |
| `interpolateColors()` | Ported | `track_rgb`, `mix_rgb`. Tested against Remotion. Colours are 0xRRGGBB, transparency is separate |
| `Easing` | Ported | `ease(.Cubic).out()` and so on, `bezier`. All curves tested against Remotion |
| `Easing.spring()` | Ported | `spring_ease`. Tested against Remotion. No `allowTail` |
| `spring()`, `measureSpring()` | Ported | `Spring.at`, `Spring.settles`. Tested against Remotion, with delay, reverse and fixed length |
| `random()` | Ported | `random`, `random_of`. The same numbers as Remotion for the same seed |
| `<Sequence>` | Ported | `sequence` |
| `<Series>` | Ported | `Series` |
| `<Loop>` | Ported | `repeat` |
| `<Freeze>` | Ported | `freeze` |
| `<Marker>`, `<Folder>`, `<Track>` | No | Studio organisation. Use functions and packages |

## `remotion`: compositions and media

| Remotion | Status | Blotion |
|---|---|---|
| `<Composition>`, `<Still>` | Ported | `Video`, and the `still` command. `Cli.start_one` holds several videos in one program, picked with `--comp` |
| `calculateMetadata()` | Ported | Work out `Video` from props before `Cli.start` |
| `getInputProps()`, `defaultProps`, `schema` | Ported | `--props`, read into your own type with `std.json.decode` |
| `registerRoot()`, `VERSION`, `getRemotionEnvironment()` | Not needed | |
| `<AbsoluteFill>` | Ported | Works in `Frame.html`. `Frame.open` and `Frame.close` for a group of drawings |
| `<OffthreadVideo>`, `<Html5Video>`, `<Video>` | Ported | `Frame.video`, any file at any second. Rotated phone video, BT.601, full range, 10-bit, ProRes and transparent WebM are handled |
| `trimBefore`, `playbackRate`, `loop`, `crop…`, `objectFit` | Ported | Work out the second, `Look.inside`, `Place.fit` |
| `toneMapped` (HDR) | Ported | PQ and HLG footage is brought into BT.709 by itself. Colours are fuller than Remotion's, which came out grey in our test |
| `<Audio>`, `volume` for each frame | Ported | `Frame.sound` with `Sound` |
| `preservePitch`, `toneFrequency` | Ported | Speed keeps the pitch. `pitch(2.0)` as a `Sound.filter` raises it an octave |
| `<Img>`, `<CanvasImage>` | Ported | `Pic.load` and `Frame.picture`: PNG, JPEG, WebP, BMP, QOI, and SVG with `Frame.svg`. `Pic.open` for anything else ffmpeg reads, such as AVIF |
| `<AnimatedImage>` | Ported | GIF and animated WebP through `Frame.video`. Animated AVIF should work the same way but hasn't been tested |
| `<Solid>` | Ported | `Frame.rect` |
| `<Artifact>` | Ported | `Frame.artifact` |
| `<IFrame>`, `<HtmlInCanvas>` | No | |
| `staticFile()`, `getStaticFiles()`, `watchStaticFile()` | Not needed | Paths are paths |
| `delayRender()`, `continueRender()`, `cancelRender()`, `useBufferState()`, `prefetch()` | Not needed | Nothing loads in the background. Fail with `Refused` to stop |
| `createEffect()` | Ported | `Frame.bend` for moving pixels, or draw into `Frame.px` after `Frame.custom` |
| `useCurrentScale()`, `usePixelDensity()`, `InteractivitySchema` | No | |

## HTML and CSS

`f.html(mut web, "<div style='…'>…</div>")?` draws a page over the frame, and `Frame.html_in` in a box of it. Keep one `Web` for the whole video and name the fonts it may use with `Web.font`. Styles can be written as in CSS or as in React (`backgroundColor`). `html_text` makes any text safe to put in. `Web.measure` gives the size of a block before it's drawn.

| CSS | Status | Notes |
|---|---|---|
| Block, inline and inline-block layout, margins that join, padding, borders, `calc()`, `%`, `em`, `rem`, `vw`, `vh` | Ported | `box-sizing` is `border-box`, as in Remotion |
| Flexbox | Ported | Grow, shrink, basis, wrap, gaps, order, all alignments, auto margins, baseline |
| Grid | Partly | Columns and rows in px, %, `fr`, `auto` and `repeat()`, gaps and spans. No named areas or placement by line number |
| `position`, `inset`, `z-index` | Partly | Children of elements that make no layer of their own are ordered with that element |
| Text | Ported | Wrapping, mixed styles in one line, `text-align`, `white-space`, `line-height`, `letter-spacing`, `text-transform`, underline, `vertical-align`, stroke, shadows, gradient text. Falls back to another font or a colour emoji where a font has no letter |
| Backgrounds | Ported | Colours, pictures (`cover`, `contain`, sizes, tiles) and `linear-`, `radial-`, `conic-` and `repeating-` gradients, several at once |
| `border-radius`, `box-shadow`, `outline`, `overflow: hidden`, `opacity`, `object-fit` | Ported | Borders are always solid lines |
| `transform`, `transform-origin`, `perspective` | Ported | 2D and 3D. No `preserve-3d`: each element is flat |
| `filter`, `backdrop-filter`, `mix-blend-mode`, `clip-path`, `mask-image` | Ported | All 17 blend modes. `mask-size` and `mask-position` aren't read |
| `<img>`, `<video at="1.5">`, `<svg>` | Ported | `at` is the second of the video to show |
| `<style>` | Partly | Tags, `.class`, `#id` and `*`, one at a time. No nested selectors |
| CSS animations and transitions, media queries, variables, floats, tables, columns, Tailwind, SCSS | No | Work out values for each frame, as Remotion asks you to |
| SVG | Ported | Every shape, `g`, `use`, `symbol`, text with `tspan`, gradients, masks, clip paths, dashes, `pathLength`, blurs and drop shadows. No patterns, markers or text on a path |

The same things exist as functions, which are a little quicker: `Look`, `Matrix`, `Tone`, `Frame.frost`, `shadow`, `linear_gradient`, `Frame.mask` and so on.

Colour is kept at half resolution both ways, as in the finished H.264 file. Thin coloured lines on a coloured background are softer than in Remotion's PNG stills, and the same in its videos.

## Packages for drawing

| Remotion | Status | Blotion |
|---|---|---|
| `shapes`: rect, circle, ellipse, triangle, star, polygon, pie, heart, arrow, callout, spark | Ported | `shape.blood`. Sizes tested against Remotion. Rounded corners work on any list of points with `rounded` |
| `paths`: `parsePath`, `serializeInstructions`, `normalizePath`, `reduceInstructions` | Ported | `Path.parse` always gives absolute steps, `Path.to_d` |
| `paths`: `getLength`, `getPointAtLength`, `getTangentAtLength`, `getBoundingBox`, `getSubpaths` | Ported | `length`, `along`, `bounds`, `pieces`. Tested against Remotion |
| `paths`: `evolvePath`, `cutPath`, `interpolatePath`, `interpolatePaths`, `warpPath`, `scalePath`, `translatePath`, `resetPath`, `centerPath`, `reversePath` | Ported | `evolve`, `part`, `blend`, `warp`, `scale`, `move_by`, `reset`, `center`, `reverse` |
| `paths`: `getInstructionIndexAtLength`, `extendViewBox` | Ported | `command_at`, tested against Remotion. `extendViewBox` is `overflow: visible`, or `Place.zoom` |
| `transitions`: `TransitionSeries`, overlays, `linearTiming`, `springTiming` | Ported | `Series.transition`, `Series.overlay`, `Timing` |
| `transitions`: fade, slide, wipe, flip, clock wipe, iris, cube, none | Ported | `Transition` |
| `transitions`: dissolve, crosswarp, ripple, linear blur, zoom blur, zoom in-out, push cut, blur slide, swap, cross-zoom, dreamy zoom, book flip, film burn | Ported | `Transition`, with the same options and defaults. `Frame.transition_named` takes Remotion's names and options as JSON. Built from [GL Transitions](https://github.com/gl-transitions/gl-transitions) (MIT) and from measurements. Film burn and one moment of dissolve have speckles in other places |
| Custom presentations | Ported | Draw both scenes and mix them as you like |
| `transitions`: audio transitions | Ported | Change `Sound.volume` with the scene's progress |
| `noise` | Ported | `Noise2D`, `Noise3D`, `Noise4D`. The same numbers as Remotion. `wander` is a quicker one with its own |
| `motion-blur`: `<CameraMotionBlur>` | Ported | `Frame.expose`, `Exposure.add`, `Exposure.develop` |
| `motion-blur`: `<Trail>` | Ported | Draw earlier moments first, fainter |
| `effects`: all 90 or so | Ported | `Sheet.effect(name, options)` takes Remotion's names, options and defaults, on what's been drawn so far: `let s = f.sheet(); s.effect("halftone", o); f.lay_sheet(s)`. Scores are above. Quicker versions of the common ones, with their own maths, are `Frame.tone`, `Frame.blur`, `Frame.grain`, `Frame.vignette` and others in `effect.blood` |
| `luts` | Partly | `Lut.parse` reads any `.cube` file. The 12 ready-made looks are Remotion's own files and aren't included |
| `light-leaks`, `starburst` | Ported | `Frame.light_leak`, `starburst` |
| `rough-notation` | Ported | `rough` for all seven marks. The lines wobble in their own way |
| `rounded-text-box` | Ported | `text_box` |
| `animation-utils`: `makeTransform`, `interpolateStyles` | Ported | `Matrix`, `track_text` |
| `gif` | Ported | GIFs play through `Frame.video` |
| `animated-emoji` | Ported | `./blotion.sh emoji 🔥 fire.json` fetches it as a Lottie file. `Setter.emoji` draws still ones from a font |
| `lottie`: `<Lottie>`, `getLottieMetadata` | Partly | `Lottie.load` or `Lottie.parse`, `Frame.lottie`, `Lottie.metadata`. Its own player, scored against lottie-web by `bench/lottie`. `playbackRate`, `direction` and `loop` are in `Lottie.play` and pick the frames Remotion picks. Remotion shows one of the file's frames on every frame of the video, whatever its frame rate: pass `frame / fps` of the Lottie for that. `assetsPath` is `Lottie.assets`, and text needs its font from `Lottie.font` unless the file holds the letters. For a changing speed, work out the seconds yourself. Not there: expressions other than a plain `loopOut()`, offset paths, perspective, slots and layer styles |
| `three`, `rive`, `skia`, `gsap`, `maps`, `mac-cursors` | No | JavaScript and WebGL libraries. Render 3D elsewhere, such as in Blender, and bring in the frames as video |

## Text, captions and sound

| Remotion | Status | Blotion |
|---|---|---|
| `layout-utils`: `measureText`, `fitText`, `fillTextBox`, `fitTextOnNLines` | Ported | `Setter.width`, `fit`, `wrap`, `fit_lines` |
| `google-fonts`, `fonts` | Ported | `./blotion.sh font "Inter" 600`, then `Setter.font`. Variable fonts work, with `Font.weight` |
| Font fallback inside a line, emoji inside text | Ported | In `Frame.html`. `Setter` uses one font for each line |
| Right-to-left and complex scripts | Partly | HarfBuzz shapes them. Lines that mix directions aren't reordered |
| `captions`: `Caption`, `createTikTokStyleCaptions`, `parseSrt`, `parseVtt`, `serializeSrt`, `serializeVtt` | Ported | `caption.blood`, reading and writing the same JSON. Tested against Remotion |
| Showing captions | Ported | `Setter.captions` and `Frame.captions`: word highlight, plate, outline, shadow, pop. Remotion leaves this to you |
| `openai-whisper`, `elevenlabs` | Ported | `captions_from_words` |
| `install-whisper-cpp`, `whisper-web`, `whisper-webgpu` | Ported | `./blotion.sh whisper talk.wav talk.json` builds whisper.cpp the first time and writes captions with word times |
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
| `--video-bitrate`, `--gop`, `--max-rate`, `--buffer-size`, `--prores-profile`, `--sample-rate`, `--enforce-audio-track`, `--image-sequence-pattern` | Ported | Same names. `--encoder-options` takes anything else, in ffmpeg's own words |
| `--width`, `--height`, `--fps`, `--duration` | Ported | They replace what the program says, which reads them back from `Job.video` |
| `--separate-audio-to`, `--number-of-gif-loops`, `--metadata`, `--color-space` | Ported | BT.709, BT.601 or BT.2020 numbers. The colours seen stay the same |
| `--hardware-acceleration` | Partly | Tries NVIDIA, Intel and AMD encoders and falls back. Written without a card at hand: only the fallback has been tested |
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
