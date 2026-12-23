4 CPUs, 16 GB of memory, at least 10 renders each, 0 failed, 0.0 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| mix | 9.83 (9.33 to 10.15) | 12.51 (12.18 to 12.85) | 129.41 (124.94 to 134.87) | 88.77 (85.81 to 92.04) | 9.03 (8.75 to 9.32) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| mix | 34.10 (32.49 to 34.98) | 31.71 (30.80 to 32.67) | 219.54 (214.46 to 228.34) | 332.32 (323.43 to 345.37) | 9.75 (9.48 to 10.12) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| mix | 472 (468 to 480) | 638 (630 to 644) | 1889 (1798 to 1964) | 6132 (6049 to 6315) | 13.00 (12.88 to 13.24) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|
| mix | 329 | 6354 | 5493 |

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| mix | 0.9881 | 30355 KB | 29014 KB | multi=True, tag=offthread, concurrency=4 |
