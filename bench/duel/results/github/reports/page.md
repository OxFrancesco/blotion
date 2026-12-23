4 CPUs, 16 GB of memory, at least 10 renders each, 0 failed, 0.0 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| page | 1.88 (1.86 to 1.94) | 2.00 (1.95 to 2.05) | 11.54 (11.45 to 11.59) | 8.23 (8.08 to 8.59) | 4.38 (4.31 to 4.45) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| page | 6.39 (6.36 to 6.51) | 5.73 (5.67 to 5.80) | 20.18 (19.86 to 20.45) | 22.11 (21.99 to 22.32) | 3.46 (3.44 to 3.49) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| page | 367 (366 to 368) | 443 (441 to 445) | 658 (649 to 658) | 824 (819 to 827) | 2.24 (2.24 to 2.25) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|
| page | 258 | 827 | 561 |

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| page | 0.9965 | 464 KB | 690 KB | multi=True, concurrency=4, gl=vulkan |
