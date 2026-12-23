# Blotion

A port of [Remotion](https://www.remotion.dev) to [Blood](https://github.com/anomalyco/blood). Make videos with code, where a frame is a function of its number, with no browser and no graphics card.

> Unofficial. Blotion isn't affiliated with or endorsed by Remotion, and contains none of its code. It doesn't run Remotion projects: you write the video in Blood. Blood is pre-alpha, and Blotion is pinned to version 0.0.19.

It has springs and easings, footage, sound, captions, transitions, shapes and paths, text, gradients, blur, masks, blend modes, 3D tilts, motion blur, effects and a live preview. **[PORTING.md](PORTING.md) lists Remotion's whole API** and says for each part whether it's ported, planned or not possible without a browser.

## Speed

Three videos, each rendered three times by each side, taking turns on the same 8-CPU cloud machine without a graphics card. Measured on 23 December 2026.

| Seconds, three runs | Blotion | Remotion 4.0.550, concurrency 8 | Remotion, concurrency 4 | Middle run, against Remotion's faster setting |
|---|---|---|---|---|
| **Phone footage**: a real reel with zooms, round corners and titles. 637 frames, 1080 × 1920 | 4.5, 4.9, 4.7 | 27.1, 29.2, 29.7 | 33.9, 37.4, 40.0 | **6 times faster** |
| **Mixed**: blurred backdrops, shadows, transitions, captions and sound. 600 frames, 1080 × 1920 | 6.5, 6.6, 6.6 | 44.0, 46.3, 39.8 | 55.7, 54.7, 71.2 | **7 times faster** |
| **Titles**: words and shapes. 360 frames, 1920 × 1080 | 0.65, 0.68, 0.63 | 6.3, 7.0, 5.2 | 8.1, 7.7, 8.8 | **10 times faster** |

The videos look alike: SSIM is 0.991, 0.992 and 0.998, where 1 is identical. Blotion's files are larger: by 5 %, 3 % and 175 %. For the titles that's 287 KB against 105 KB, about half of it from cutting the video into more pieces.

Both wrote H.264 at CRF 14 with the `veryfast` preset. Building the program and Remotion's bundle aren't counted. The mixed and titles scenes are in [`bench`](bench/run.sh), so you can repeat them. The footage is private. Your video may differ, and Remotion can draw anything a browser can.

An earlier version of this page said 13 times faster. Remotion was much slower in that first test (76 to 103 seconds) than in this one, and we don't know why. These figures replace it.

## Try it

You need Debian 13 on x86-64. Setup takes under a minute.

```sh
./setup.sh && export PATH="$HOME/.blood/bin:$PATH"
./blotion.sh render titles.main out/titles.mp4 -- /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
./blotion.sh studio titles.main -- /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
```

| Example | Shows |
|---|---|
| [`titles`](examples/titles/main.blood) | Words and shapes |
| [`footage`](examples/footage/main.blood) | A clip, zoomed and cut to a round frame, with its sound |
| [`overlay`](examples/overlay/main.blood) | A see-through name tag that takes props |
| [`gallery`](examples/gallery/main.blood) | One page for each kind of thing it draws |
| [`bench/mix`](bench/mix/main.blood) | Blurred backdrops, transitions, captions and a volume curve, with [the same scene in Remotion](bench/remotion/src/index.jsx) |
| [`bench/lottie`](bench/lottie/match.sh) | Small Lottie files for every feature the player has, scored against lottie-web |

## How a video is written

Prepare what doesn't change, ask for frames, and draw each one:

```rust
let c = blotion.cli()?
let type = blotion.Setter.new()
let bold = type.font("Inter-600.ttf")?
let title = type.set("Hello", blotion.Font { slot: bold, size: 120.0 }, 150.0, 0.0)?

let j = c.start(blotion.Video { w: 1080, h: 1920, fps: 30, frames: 90 })?
let f = j.frame()
while j.next(mut f)? is .Some(n) {
    let t = n.to_f64()
    f.video("clip.mp4", t / 30.0, blotion.place(0, 0, 1080, 1920), blotion.Look {})?
    f.stamp(title, 80.0, 400.0, blotion.ink(0xffffff), blotion.Look { opacity: blotion.Spring { damping: 200.0 }.at(t, 30.0) })
    f.sound("music.mp3", t / 30.0, blotion.Sound { volume: 0.5 })
}
```

| Remotion | Blotion |
|---|---|
| `<Composition>` | `Video` |
| `useCurrentFrame()` | The number from `Job.next` |
| `interpolate()`, `spring()` | `track`, `Spring.at` |
| `<Sequence>`, `<TransitionSeries>` | `sequence`, `Series` |
| `<OffthreadVideo>`, `<Audio>`, `<Img>` | `Frame.video`, `Frame.sound`, `Frame.picture` |
| `<Lottie>` | `Lottie.load`, then `Frame.lottie` |
| Text in a `<div>` | `Setter.set`, then `Frame.stamp` |
| Styles | `Look`: opacity, round corners, clipping, transform, blend mode |
| A wrapper with its own opacity or filter | `Frame.open`, draw, `Frame.close` |
| `npx remotion render`, `still`, `studio` | `./blotion.sh render`, `still`, `studio` |

Run a built program without arguments to see every option. `./blotion.sh font "Inter" 600` downloads a font from Google Fonts.

## Blotion-Teaching

[`teaching`](teaching/README.md) is a package for explainers. It has chalk that writes by itself, with a stick, dust and a wiper, on a board it draws or on your own pictures of one.

```sh
./blotion.sh render board.main out/board.mp4
```

## Why it's fast

- **One process does everything.** Footage is decoded, drawn on and encoded in the same memory, through ffmpeg's own libraries. There's no browser, and no screenshots or pipes.
- **It works in the video's own colours.** Frames stay in YUV 4:2:0 from decoder to encoder, so nothing is converted.
- **A dry run comes first.** Your code runs once for every frame without drawing. That finds the cuts, the sounds and the frames that repeat, which are drawn once.
- **It uses every core.** The program copies itself after setup, and each copy renders whole stretches of the video.
- **It draws things once.** A line of text becomes a mask, then only moves.

What's left is mostly H.264. In the footage and mixed videos, 86 to 92 % of the processor time goes into decoding and encoding, and 4 to 10 % into Blotion's own drawing. Going much faster means changing the output, for example `--preset ultrafast` for larger files.

## Tests

`blood test blotion`. Springs, easings, paths, shapes and captions are checked against numbers recorded from Remotion 4.0.550.

## Licence

MIT. `setup.sh` downloads Blood and its `svg`, `xml`, `color`, `image` and `noise` packages, which are MIT too and aren't included here. Programs you build use your system's ffmpeg, which on Debian includes parts under the GPL, such as x264. That matters if you hand out the built program, not for the videos you make.
