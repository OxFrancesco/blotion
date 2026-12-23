4 CPUs, 15 GB of memory, at least 10 renders each, 0 failed, 0.0 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| credits | 3.68 (3.63 to 3.71) | 3.63 (3.56 to 3.67) | 21.05 (20.79 to 21.13) | 11.57 (11.44 to 11.79) | 3.15 (3.11 to 3.20) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| credits | 10.79 (10.64 to 10.93) | 9.21 (9.04 to 9.38) | 31.83 (30.77 to 33.07) | 33.45 (32.77 to 34.67) | 3.10 (3.05 to 3.19) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| credits | 275 (275 to 275) | 367 (367 to 367) | 639 (629 to 645) | 788 (781 to 792) | 2.87 (2.86 to 2.88) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| credits | 0.9874 | 1372 KB | 2759 KB | multi=True, concurrency=4, gl=vulkan |
