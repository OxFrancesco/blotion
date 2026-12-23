4 CPUs, 16 GB of memory, at least 10 renders each, 0 failed, 0.0 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| titles | 1.68 (1.63 to 1.76) | 1.70 (1.67 to 1.79) | 13.54 (13.40 to 13.94) | 8.72 (8.50 to 9.04) | 5.21 (5.10 to 5.29) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| titles | 4.65 (4.53 to 4.75) | 3.39 (3.32 to 3.58) | 21.77 (20.94 to 22.05) | 23.82 (22.97 to 24.11) | 5.12 (5.04 to 5.23) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| titles | 270 (270 to 270) | 362 (362 to 362) | 632 (630 to 636) | 777 (773 to 786) | 2.88 (2.87 to 2.88) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|
| titles | 184 | 788 | 534 |

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| titles | 0.9993 | 202 KB | 104 KB | multi=True, concurrency=4, gl=swiftshader |
