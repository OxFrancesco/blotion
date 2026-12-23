4 CPUs, 16 GB of memory, at least 10 renders each, 0 failed, 0.0 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| slides | 12.08 (11.99 to 12.13) | 13.16 (13.06 to 13.40) | 61.39 (61.06 to 61.79) | 41.91 (41.66 to 42.25) | 3.47 (3.46 to 3.49) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| slides | 32.73 (32.50 to 32.84) | 24.39 (24.22 to 24.88) | 114.48 (113.45 to 115.38) | 123.88 (123.07 to 124.89) | 3.79 (3.77 to 3.80) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| slides | 359 (358 to 360) | 447 (447 to 449) | 848 (827 to 866) | 1240 (1231 to 1288) | 3.45 (3.44 to 3.52) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| slides | 0.9280 | 117005 KB | 113832 KB | multi=True, concurrency=4, gl=swiftshader |
