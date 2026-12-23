# Blotion-Teaching: maths on a stage

For explainers like those people make with [Manim](https://www.manim.community). You put things on a stage, say what happens to them, and any frame can be drawn by itself.

> Written from Manim Community's documentation and behaviour. It contains none of its code, doesn't run its scenes, and isn't affiliated with it.

```rust
let s = teaching.Stage.new(1920, 1080, 30)
s.maths_font("latinmodern-math.otf")?

let eq = s.write(s.tex("a^2 + b^2 = c^2", 72.0)?)
s.play(1.0)
s.rewrite(eq, s.tex("a^2 = c^2 - b^2", 72.0)?)
s.play(1.5)
s.wait(1.0)

let j = c.start(s.video("pythagoras"))?
let f = j.frame()
while j.next(mut f)? is .Some(n) { s.draw(mut f, n) }
```

## How it works

- **Units.** The stage is 8 units high and (0, 0) is its middle. x runs right and y runs up. Font size 48 is normal and lines are 4 hundredths of a unit thick, all as in Manim.
- **Things** are values. `circle(1.0).fill(BLUE, 0.5).next_to(box, RIGHT, 0.3)` gives a new thing and changes nothing else.
- **The script.** `create`, `write`, `fade_in` and the like put a thing on the stage and return its number. Everything asked for since the last `play` happens together. `play_lagged` lets each start a little after the one before, `play_in_turn` one after another.
- **What was asked last** can be tuned: `eased`, `during`, `lagged`, `arc`.
- **Numbers that change** are trackers. `draw_live` hands you their values in every frame, and `swap` puts a new shape in place of an old one. Blood can't store functions, so this happens in one place instead of on each thing.

```rust
let x = s.tracker(0.0)
let line = s.add(a.tangent(0.0, 3.0, { v => v * v }))
s.count_to(x, 2.0)
s.play(3.0)
// ...
s.draw_live(mut f, n, { l => let v = l.value(x); l.swap(line, a.tangent(v, 3.0, { v => v * v })) })
```

Two frames with the same trackers, camera and script position count as the same picture and are drawn once. So let everything that moves follow a tracker, not the frame number.

## Examples

```sh
sudo apt-get install -y fonts-lmodern fonts-inter fonts-jetbrains-mono
./blotion.sh render lessons.main out/pythagoras.mp4 --comp pythagoras
```

| `--comp` | Shows |
|---|---|
| [`pythagoras`](examples/pythagoras.blood) | Triangles that move and leave a² and b² where c² was |
| [`derivative`](examples/derivative.blood) | A line through two points that turns into the tangent, with a number that follows |
| [`next_word`](examples/next_word.blood) | How a neural network guesses the next word. Its numbers are made up |
| [`sheet`](examples/sheet.blood) | Formulas, shapes, graphs, code, a table and a chart |

## Speed

The same 12.5 seconds in both: a formula written and turned into another, axes, a graph, a tangent that runs along it, and 24 squares that come in and become circles. 375 frames at 1920 × 1080, 30 frames a second, on an 8-CPU cloud machine without a graphics card. 23 December 2026, Manim Community 0.22.1.

| Seconds, three runs | Time | Processor time |
|---|---|---|
| Blotion | 0.82, 0.79, 1.09 | 4.0, 4.0, 3.9 |
| Blotion, one worker | 3.98, 4.01, 4.19 | 3.7, 3.6, 3.7 |
| Manim, Cairo renderer | 5.24, 4.81, 5.29 | 10.3, 10.5, 10.4 |

**6 times faster on all cores, 1.3 times with one worker.** The videos look alike: SSIM is 0.991, where 1 is identical. Blotion's file is about twice as large, as it aims for higher quality. Manim's formulas came from its cache, so LaTeX isn't counted, nor is building the Blotion program. Manim's time includes starting Python, of which importing Manim takes 0.6 seconds, so in a longer video the gap would be a little smaller. Repeat it with [`bench/run.sh`](bench/run.sh).

Drawing takes about 4 milliseconds of one core for a frame of this scene. Most of the rest is H.264. What stands still is drawn once and copied. A camera move draws everything again in every frame, to keep it sharp.

## From Manim to here

| Manim | Here |
|---|---|
| `Scene`, `self.play`, `self.wait` | `Stage`, `play`, `wait` |
| `AnimationGroup`, `LaggedStart`, `Succession` | `play`, `play_lagged`, `play_in_turn` |
| `run_time`, `rate_func`, `lag_ratio`, `path_arc` | The seconds in `play`, `eased`, `lagged`, `arc` |
| `Create`, `Write`, `DrawBorderThenFill`, `Uncreate`, `Unwrite` | `create`, `write`, `uncreate` |
| `FadeIn`, `FadeOut`, with `shift` or `target_position` | `fade_in`, `fade_out`, `fly_in` |
| `GrowFromCenter`, `ShrinkToCenter` | `grow`, `shrink` |
| `Transform`, `.animate`, `ApplyMatrix` | `become` with any new thing, or `move_by`, `move_to`, `scale`, `paint`, `dim` |
| `TransformFromCopy` | `copy_to`, `copy_from` |
| `TransformMatchingTex`, `TransformMatchingShapes` | `rewrite` |
| `Rotate`, `MoveAlongPath` | `turn`, `turn_around`, `move_along` |
| `Indicate`, `Circumscribe`, `Flash`, `Wiggle`, `ShowPassingFlash` | `indicate`, `indicate_words`, `circumscribe`, `flash`, `wiggle`, `pass` |
| `ValueTracker`, `always_redraw`, updaters | `tracker`, `count_to`, `draw_live` |
| `MovingCameraScene`, fixed objects | `look`, `look_at`, `look_back`, `pin` |
| `set_z_index` | `layer` |
| `MathTex`, `Tex` | `tex`, with `\text{}` for words |
| `set_color_by_tex`, `get_part_by_tex` | `paint_words`, `words`, `find` |
| `Text`, `Paragraph`, `Code`, `DecimalNumber` | `text`, `text_lines`, `code` or `code_block`, `digits` |
| `Circle`, `Square`, `Rectangle`, `RoundedRectangle`, `Ellipse`, `Dot`, `Line`, `Polygon`, `Triangle`, `RegularPolygon`, `Star`, `Arc`, `Sector`, `Annulus` | `circle`, `square`, `rectangle`, `rounded`, `ellipse`, `dot`, `line`, `polygon`, `regular`, `star`, `arc`, `sector`, `ring` |
| `Arrow`, `DoubleArrow`, `CurvedArrow`, `Vector`, `DashedLine` | `arrow`, `double_arrow`, `curved_arrow`, `arrow` from `CENTER`, `Thing.dashed` |
| `Brace`, `BraceBetweenPoints`, `Angle`, `RightAngle` | `brace`, `brace_between`, `angle_mark`, `right_angle` |
| `SurroundingRectangle`, `BackgroundRectangle`, `Underline`, `Cross` | `surround`, `plate`, `underline`, `cross_out` |
| `VGroup`, `arrange`, `arrange_in_grid`, `next_to`, `align_to`, `to_edge`, `to_corner` | `group`, `arrange` or `arrange_by`, `arrange_grid`, `next_to`, `align`, `to_edge`. `row` keeps letters on one line |
| `set_fill`, `set_stroke`, `set_color`, `set_color_by_gradient` | `fill`, `stroke`, `paint`, `gradient` |
| `Axes`, `NumberPlane`, `NumberLine`, `c2p`, `p2c` | `axes` with `lines`, `grid`, `numbers` and `names`, `number_line`, `at`, `back` |
| `plot`, `ParametricFunction`, `get_area`, `get_riemann_rectangles`, `TangentLine`, `get_secant_slope_group` | `plot`, `curve`, `area`, `area_between`, `bars`, `tangent`, `secant` |
| `TracedPath`, `point_from_proportion` | `Thing.trace`, `Thing.along` |
| `BarChart`, `Table`, `apply_matrix`, `apply_function` | `bar_chart`, `table`, `Thing.matrix`, `Thing.warp` |

### Formulas

`tex` reads LaTeX itself, with no TeX installation, and sets it by TeX's rules with the measures in the font's OpenType MATH table. Any font with that table works, such as Latin Modern Math or STIX Two Math. The tests compare twelve formulas with pdfTeX's sizes: widths are within 3 %, heights within a tenth of the font size.

It knows fractions, `\binom`, roots, indices, primes, sums, integrals and limits with bounds, Greek, `\left` and `\right`, `\big` to `\Bigg`, accents, `\overline`, `\underbrace`, `\overset`, `\text`, `\color`, `\textcolor`, `\boxed`, `\not`, the faces from `\mathbb` to `\mathtt`, about 200 signs, and the environments `matrix` and its relatives, `cases`, `aligned`, `gathered`, `split` and `array`. Anything else is refused with the reason.

## What's missing

- 3D scenes, surfaces and cameras that tilt.
- Graph theory (`Graph`), vector fields, stream lines, polar and complex planes, logarithmic axes, boolean shapes, SVG and image things. Pictures and SVG can be drawn on the frame with Blotion itself.
- `\newcommand`, `\over`, `\middle`, `\substack`, lines inside `array`, TikZ and LaTeX packages. Kerning in the corners of letters (the font's `MathKernInfo`) is left out, so some indices sit a little further away than in LuaTeX.
- Gradients inside one shape. `gradient` colours part by part.
- Line ends and corners are always round.
- A `turn` and another change of the same thing in one `play`: the one that starts later wins. Moves, sizes and colours do combine.
- `code` knows keywords, numbers, strings, comments and calls. It doesn't parse a language.
- Sections, interactive scenes, voiceovers and plugins.
