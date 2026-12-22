# Blotion

A port of [Remotion](https://www.remotion.dev) to [Blood](https://github.com/anomalyco/blood). Make videos with code, where a frame is a function of its number. It rendered our test reel 13 times faster than Remotion, with no browser and no graphics card.

> Early and small: it ports Remotion's core idea and a few of its building blocks, not its whole API, and it doesn't run Remotion projects. Blood itself is pre-alpha, and Blotion is pinned to Blood 0.0.19.
>
> Unofficial. Blotion isn't affiliated with or endorsed by Remotion, and contains none of its code.

## Speed

The first 637 frames of a real 1080 × 1920, 60 fps reel: phone footage with zooms, rounded corners and animated titles. Both versions ran on the same 8-CPU cloud machine without a GPU, H.264 at CRF 14, preset `veryfast`.

| | Time, two runs | Frames per second |
|---|---|---|
| Blotion | 5.7 s and 5.6 s | 113 |
| Remotion 4.0.550, concurrency 4 | 75.7 s and 80.3 s | 8 |
| Remotion 4.0.550, concurrency 8 | 80.1 s and 103.2 s | 7 |

Remotion's bundling and its footage converted to a steady frame rate are not counted. The two videos look the same (SSIM 0.988). This is one footage-heavy video, so yours may differ. Remotion can also draw anything a browser can, and Blotion can't.

Why it's fast:

- **It works in the video's own colours.** Frames stay in YUV 4:2:0 from decoder to encoder, so nothing is converted and less is copied.
- **It draws things once.** A line of text becomes a mask before the first frame, then only moves.
- **It uses every core.** The video is cut into stretches that render side by side.

## Try it

You need Debian 13 on x86-64. Ubuntu 24.04 should work but hasn't been tested.

```sh
./setup.sh && export PATH="$HOME/.blood/bin:$PATH"
mkdir -p out
blood build titles.main -o out/titles
./blotion.sh render out/titles out/titles.mp4 -- /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
```

[`examples/titles`](examples/titles/main.blood) is words and shapes. [`examples/footage`](examples/footage/main.blood) zooms into a clip.

## Coming from Remotion

| Remotion | Blotion |
|---|---|
| `<Composition>` | `Reel` |
| `<Sequence>` | `Segment`, for stretches that follow each other |
| `useCurrentFrame()` | The frame number passed to your `draw` |
| `interpolate()` with `Easing.bezier()` | `track()` with `motion.Ease.Bezier` |
| `<OffthreadVideo>` | `Source` and `Frame.clip` |
| Text in a `<div>` | `Setter.set`, then `Frame.stamp` |
| `npx remotion render` | `./blotion.sh render` |

## How a video is written

Describe the video as segments, then draw any frame when asked:

```rust
fn draw(mut f: blotion.Frame, line: blotion.Stamp, n: u64) {
    let rise = blotion.track(n.to_f64(), [10.0, 50.0], [1.0, 0.0], out())
    f.clear(blotion.ink(0x111214))
    f.stamp(line, 240, 440, rise * line.h.to_f64(), blotion.ink(0xeeeff1))
}
```

| | |
|---|---|
| `track` | A value over time between keyframes, eased |
| `Frame.clip` | Footage placed anywhere, zoomed, cut to a box with round corners |
| `Frame.rect` | A filled box with round corners and opacity |
| `Setter.set`, `Frame.stamp` | A line of text, set once and then moved |
| `Reel`, `Reel.pump` | The segments, and the loop that feeds footage in and frames out |

`blotion.sh` calls your program twice: `info` for the segments, then `draw FROM TO` for each stretch. Options: `--jobs`, `--audio`, `--crf`, `--preset`, `--frames A-B`.

## Not there yet

Captions, masks, blend modes, blur, pictures, opacity on text and footage, sound mixing, transitions between segments and a live preview. Boxes and text land on even pixels.

## Tests

`blood test blotion`

## Licence

MIT. `setup.sh` downloads Blood and its `ui`, `motion` and `abi` packages, which are MIT too and aren't included here.
