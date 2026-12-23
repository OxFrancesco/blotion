4 CPUs, 16 GB of memory, at least 10 renders each, 0 failed, 0.0 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| effects | 19.07 (19.00 to 19.14) | 19.17 (19.11 to 19.28) | 132.01 (131.65 to 135.41) | 131.81 (131.50 to 132.60) | 6.91 (6.90 to 6.93) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| effects | 74.61 (74.36 to 74.78) | 74.12 (73.95 to 74.24) | 504.12 (503.25 to 512.71) | 503.56 (502.84 to 504.65) | 6.75 (6.74 to 6.77) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| effects | 390 (389 to 397) | 474 (474 to 475) | 1130 (1129 to 1131) | 1131 (1128 to 1132) | 2.90 (2.90 to 2.90) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| effects | 0.9223 | 47424 KB | 64125 KB | multi=True |
