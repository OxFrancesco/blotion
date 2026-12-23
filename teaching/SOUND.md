# Sound

All of it is made by code: no samples and no recordings. The same seed always gives the same sound. A `SoundTape` is a stretch of stereo sound at 48,000 samples a second. Everything adds itself to a tape, and tapes are added to other tapes.

```rust
let t = teaching.SoundTape.new(12.0)
t.chalk(teaching.sound_handwriting("A line", 0.6, 2.8, 0.6, 0.3, 0.2, 7), teaching.SoundChalk {}, 0.8, 7)
t.piano(teaching.SoundNote { at: 5.6, key: 65.0, long: 3.0, loud: 0.5 })
let hall = t.reverb(teaching.SoundRoom { seconds: 2.4 })
t.add(hall, 0.0, 0.4)
let _ = t.master(-14.0, -1.0)
std.sys.Fs.write("out.wav", t.wav(24))?
```

A whole example is in [`examples/sound`](examples/sound/main.blood). It makes 12 seconds in 0.3 seconds on one processor.

| File | What's in it |
|---|---|
| `sound.blood` | The tape: add, place, shape, cut, reverse. WAV files. Seeds |
| `sound_filter.blood` | Filters, moving filters, echo, reverb |
| `sound_level.blood` | Loudness (EBU R 128), true peak, limiter, `master` |
| `sound_notes.blood` | `piano`, `strings`, `voices`, `music_box`, `bell`, `pluck`, `drone`, `deep`, `glass` |
| `sound_score.blood` | A list of notes for named players, rendered on every processor at once |
| `sound_chalk.blood` | `chalk`, `chalk_knock`, `chalk_drop`, `wipe`, `dust`, and handwriting to go with words |
| `sound_place.blood` | `room`, `tick`, `sparrow`, `yard`, `pass`, `planks`, `wind`, `water`, `gull`, `horn`, `gears`, `hole` |

## Chalk that follows the pen

A `SoundStroke` is one line drawn without lifting: points of (seconds, x, y), in metres. `SoundTape.chalk` taps where it lands, then scratches louder and brighter the faster it moves. Any drawing works if you give it the points of its strokes.

If you only have words, `sound_handwriting` makes up strokes between two moments, and `sound_paced_writing` follows beats, such as "letter 3 starts at 3.02".

## Levels

`loud` goes from 0 to 1 and is steep: 0.3 is quiet, 0.7 is loud. Mix first, then call `master` once. It brings the whole tape to a loudness and holds the peaks, which it finds between samples too. ffmpeg's `ebur128` measures the same numbers.
