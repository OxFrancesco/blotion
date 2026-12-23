# Space: lines, dust and a black hole

Chalk drawings in 3D, on a frame of Blotion. Metres, Z up. `teaching/examples/space` uses most of it.

Everything adds light to a `SpaceSheet`, one number a pixel. `lay` turns the light into chalk on the frame, `mask` into bytes for a mask of your own.

```rust
let s = teaching.SpaceSheet.new(1920, 1080)          // once
let ship = teaching.space_ship()                     // once

if f.custom([n.to_f64()]) { return }                 // the dry run stops here
s.clear()
let cam = teaching.space_cam(teaching.p3(0.0, -8.0, 1.5), teaching.p3(0.0, 0.0, 0.9), 35.0, 1920.0, 1080.0)
s.art(cam, ship, teaching.SpaceInk { thin: 0.9, drawn: p })
s.glow(9.0, 0.2)
s.lay(mut f, blotion.ink(0xe9ebe6), 1.0)
```

| For | Use |
|---|---|
| A camera | `space_cam(from, to, fov, w, h)`, `space_cam_of` for twelve numbers, `space_shot(json)?.cam(n)` for a camera file |
| Placing a shape | `cam.posed(space_pose().turn_z(20.0).scale(2.0).move_by(1.0, 0.0, 0.0))`. Pass the scale as `SpaceInk.wide` too |
| Your own drawing | `SpaceArt.new()`, `pen`, `begin`, `to`, `line`, `path`, `curve`, `net`, `ring`, `arc`, `sphere`, `arrow`, `axes`, `join` |
| Ready shapes | `space_wheel`, `space_ship`, `space_bridge`, `space_clock`, `space_plane`, `space_rocket`, `space_fire`, `space_smoke`, `space_star` |
| Shapes from four dimensions | `space_torus(lines, fine, fat)`, `space_cage(fine)`, then `.shadow(SpaceTurn { .. })` each frame |
| Drawing itself, crumbling | `SpaceInk.drawn`, `SpaceInk.gone` |
| Dust into a shape | `art.dust(count, spread, seed)` gives a cloud, `sheet.dust(cam, from, to, SpaceDust { p, about, .. })` moves it |
| Dust that does something else | `sheet.grains(cam, n, size, light, rest) { i => (now, before) }` |
| A solid body of dust | `SpaceBody.load("body.dust")?`, then `sheet.body(mut warm, cam, body, body.pose_at(frame), SpaceBodyLook { .. }) { i, p => (p, p, 1.0) }`. Near grains hide far ones, edges shine, bones carry it. The closure lets grains fly. `warm` is a second sheet for light of another colour |
| Powder lit by the room | `sheet.lay_lit(mut f, white, rgb, opacity)` |
| Things in front | `sheet.keep(mask)` |
| Water | Draw the same with `cam.mirrored(z).sized(0.25)` on a small sheet, then `sheet.water(mut small, seconds, shore, light)` |
| Solid chalk | `space_stick(mut f, cam, SpaceStick { a, b, r })`, straight on the frame. `SpaceSketch` draws one with lines, and `at(p)` says where the tip is |
| A wiped board | `sheet.smudge(..)`, `sheet.grit(k)` |
| A black hole | `SpaceHole.new()` once, then `sheet.hole(hole, SpaceHoleView { x, y, ring, tilt, .. })` |
| The hole as a drawing on a board | `sheet.hole(hole, space_hole_board(u, v, r, pixels_a_metre, turn, wind))`, then `sheet.mask()` |

## The black hole

Rays of light are traced past a mass that doesn't spin (Schwarzschild). A ray stays in a plane, and its path depends on one number, how far off centre it was aimed. So one table of paths, made once, serves every camera. The upper image, the ring below and the thin circle aren't drawn by hand: they're the same disc, seen again by light that went round.

What isn't physics: the disc's texture, its glow and its smoke. `beam` tones down how much brighter the near side is, `echo` the images behind the hole, and `bend: 0` turns the bending off.

## Speed

A 1080p frame on one core of an 8-core cloud machine: the black hole takes 115 to 150 ms, everything in it included. A frame with a body of 430,000 grains takes about 120 ms at 1080p and 65 ms at 960x540, with everything else in it. Lines and dust take 40 to 110 ms, and up to 200 ms when 200,000 grains fly at once.

## Limits

- Lines add up and don't hide each other. Sticks hide what was drawn before them, in the order you draw them.
- Behind the hole nothing is bent but its own disc. It doesn't bend stars or other pictures.
- Water is flat, and shows only what you draw into it.
