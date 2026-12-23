# Blotion against Remotion

How long a whole render takes, how much processor time it uses and how much memory it needs. The kernel measures it, not either program.

## Try to prove it wrong

```sh
bash bench/duel/prepare.sh                        # a clean Debian 13 or Ubuntu 24.04 machine
sudo python3 bench/duel/duel.py tune              # finds Remotion's fastest settings here
sudo python3 bench/duel/duel.py run --runs 10
sudo python3 bench/duel/duel.py least             # the least memory each one finishes in
sudo python3 bench/duel/duel.py report
```

Or fork the repository and run **Benchmark against Remotion** under Actions. It runs on GitHub's machines and attaches every single measurement.

## Results

`results/8-cores` has the run shown in the README graphic. `results/4-cores` and `results/16-cores` are the same cloud machine type in other sizes. `results/github` is the public run on GitHub's machines. `python3 lead.py` prints the table for all four runs, and `python3 graphic.py OUT_DIR RUNS.jsonl` draws the graphic.

The table excludes the Mixed video on the 4-core machine because Remotion's newer video tag drew its backdrop smaller, so the two sides did not render the same image. Those measurements stay in the `mix-wrong-backdrop` files. The scene was fixed before the GitHub run. On the 16-core machine, one of Remotion's 160 renders failed. No Blotion render failed.

## What makes it fair

- **Remotion is tuned first, Blotion isn't.** For each scene and machine, `tune` tries one or many Chrome processes, both video tags, four numbers of pages at once and five drawing backends, and keeps the fastest. Remotion then runs both ways, tuned and as it comes, and Blotion is compared with whichever was faster. Blotion runs with its defaults, and once more with `--encoders`, which trades memory for speed on videos that are quick to draw.
- **The same video.** Same size, frame rate, length, H.264 encoder, CRF 14 and `veryfast` preset. Every file must have the right number of frames or the run counts as failed. The report gives the likeness of the two pictures (SSIM, 1 is identical) and both file sizes.
- **Turns in a random order.** Each round renders every scene once with every side, shuffled again each time, so a slow minute on the machine can hit anyone.
- **Everything counts.** Each render runs in a control group of its own. Node, Chrome and all its children, or Blotion and its workers, are measured together. Remotion's bundle and Blotion's program are made beforehand and not counted. `setup.txt` says how long they take.
- **Nothing is left out.** `runs.jsonl` holds every run, failed ones too. Tables show the middle, the least and the most. The last column divides Remotion's middle by Blotion's, so above 1 Blotion needs less and below 1 it needs more. It has a 95 % interval from resampling the runs.

## What the memory columns mean

**Memory held** is what the processes keep for themselves (`anon` and `shmem` in `memory.stat`), looked at every 20 milliseconds. Files the kernel caches aren't in it, because it gives them back when asked. The raw data has the kernel's own `memory.peak` too, which includes them.

**Least memory** is the smallest limit, without swap, in which a scene still finishes twice in a row, to within 8 %. It says more than the first number, because both programs use more when there is more. Remotion also gets a try with one page at a time, its thriftiest way.

## The scenes

| Scene | What's in it |
|---|---|
| `titles` | Words and shapes that move. 12 s |
| `page` | A dashboard in HTML and CSS with moving cards and a chart. 10 s |
| `footage` | Full HD video with zooms and titles. 20 s |
| `mix` | Blurred backdrops, transitions, captions and sound, upright. 20 s |
| `credits` | A long page of text that scrolls. 20 s |
| `dots` | 1,200 small shapes that all move. 10 s |
| `effects` | Remotion's own picture effects. 5 s |
| `slides` | Ten pictures with slow zooms and fades. 60 s |

The first four are the older benchmark's scenes, or close to them. The other four were added to cover work it left out, including work where Blotion does less well. None was dropped.

## What it can't tell you

- Your video is another video. Something that Blotion draws slowly, or that Chrome's graphics card support draws fast, can turn the result round.
- No graphics card was used. Remotion can use one for some effects, and either can encode on one.
- It's a render from start to finish. Remotion's live editor, React and its libraries aren't part of it.
- Blotion's author made this benchmark. That's why all of it is here.
- Slides and effects score only 0.93 for likeness. Their test pictures are noise, where the smallest rounding difference counts everywhere. By eye they're the same.
