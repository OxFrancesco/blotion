4 CPUs, 16 GB of memory, at least 10 renders each, 0 failed, 0.0 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| dots | 8.11 (8.07 to 8.15) | 8.14 (8.11 to 8.32) | 13.90 (13.77 to 13.99) | 12.17 (12.09 to 12.26) | 1.50 (1.49 to 1.50) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| dots | 29.81 (29.66 to 29.97) | 28.98 (28.70 to 29.25) | 37.81 (37.49 to 38.25) | 41.61 (41.47 to 41.80) | 1.40 (1.39 to 1.40) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| dots | 261 (261 to 261) | 357 (357 to 357) | 771 (767 to 776) | 1073 (1045 to 1081) | 4.11 (4.03 to 4.13) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| dots | 0.9936 | 21162 KB | 22275 KB | multi=True, concurrency=4, gl=swiftshader |
