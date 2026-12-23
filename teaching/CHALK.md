# Chalk

Chalk writing for Blotion-Teaching. See [`examples/board`](examples/board/main.blood) for a whole video: a title, a diagram, a tally and a wiper, with no picture files.


Everything is in metres on the board: `u` to the right and `v` down from its top left corner. A **view** says how the board gets onto the picture. Chalk is drawn at the size it's seen, so it's as sharp close up as it is from far away.

```rust
let hand = teaching.ChalkHand.school()
let title = teaching.ChalkLines.written(hand, "What is light?", 0.5, 0.5, 0.3, 1)   // baseline at (0.5, 0.5), capitals 30 cm high, seed 1
title.last(3.0)                                                                     // take three seconds
let mask = teaching.ChalkMask.new(1920, 1080)                                       // make it once, use it for every frame

// For each frame, at second t:
let view = teaching.ChalkView.flat(100.0, 80.0, 420.0, 6.0)                         // the board's corner at (100, 80), 420 pixels a metre
if !f.custom([t]) {
    mask.clear()
    mask.draw(title, teaching.ChalkLook { width: 0.013 }, view, t)
    mask.dust(title, view, t, teaching.ChalkDust.of(0.3, 1))
    mask.stick(view, title.pen(t), teaching.ChalkStick { thick: 0.013, long: 0.08 }, 0.0)
    mask.show_ink(mut f, blotion.ink(0xf0ece0))
}
```

| To | Use |
|---|---|
| Write | `ChalkLines.text`, `written`, `ChalkHand.width`, `fit` |
| Draw | `line`, `arrow`, `rect`, `circle`, `oval`, `tally`, `scribble`, `swirl`, `path` with any `blotion.Path`, `dashed` |
| Draw a picture you have | `ChalkTrace.load("drawing.json")?.lines(...)`, made by [`tools/trace.py`](tools/trace.py). Lines keep their thick and thin parts. `ChalkLines.moved` bends or turns them |
| Follow the ground or a corner | `ribbon(path, look, camera, from, to)` with `ChalkRail` points in space, each with the way out of its surface |
| Let things stand in front | `keep(mask)` |
| Make it look like a close-up | `ChalkLook { tooth: 1.0, grain: 0.0003 }`: chalk sticks only where the board stands high enough for the pressure. `ChalkPoint.press` is how hard the hand presses there, `wide` how wide the line is |
| Leave crumbs | `speck` puts one grain on the board |
| Set the pace | `last(seconds)`, or `paced([(letter, second), ...])`. Without them the hand is quick on straights and slow in curves, and lifts between strokes |
| Follow the chalk | `pen(t)`: where it is, how far from the board, and which way it's going |
| Put it on the picture | `ChalkView.flat` for a zoom, `ChalkView.board` or `wall` for a 3x4 camera. `ChalkCamera.load` reads a camera file |
| Draw chalk | `ChalkMask.draw`, `draw_part`, with a `ChalkLook`: width, pressure, grain, roughness, dust, the faint second line |
| Add the stick and dust | `stick`, `dust`, `burst` |
| Clean | `wipe` along a path, `wiper` for the block itself, `fall` to let everything drop as dust |

Draw things in the order they happen: what's wiped or falls first, then `wipe` or `fall`, then what's written later.

**With pictures of a real or 3D board**, use two that match: `plate`, the empty board, and `white`, the same view with the board as white as thick chalk. `mask.show` turns one into the other where there's chalk, so it picks up the light and shadow of the room:

```rust
f.picture(plate, at, blotion.Look {})
let white = f.open_solid()
white.picture(white_plate, at, blotion.Look {})
mask.show(mut f, move white)
```

`chalk_sun(white, view, u, v)` says how sunny a point is, so the stick only throws a shadow in sunlight. `ChalkBoard` makes both pictures from nothing.

**From a script.** `ChalkScript.load("writing.json")` reads what's written where, when and how large. `shot.draw(mut mask, view, t, sun)` draws all of it: the writing, dust, stick and wiper. The format is at the top of [`chalk_script.blood`](chalk_script.blood).

## The handwriting

The letters are our own, a slanted school hand drawn for this package under its MIT licence. It has A to Z, a to z, digits, and common signs and arrows, but no accents yet. They're lines of text in [`chalk_hand.blood`](chalk_hand.blood), and `ChalkHand.parse` reads another hand in the same form.

## Tests

`blood test teaching`
