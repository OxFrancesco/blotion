4 CPUs, 16 GB of memory, at least 10 renders each, 0 failed, 0.0 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| footage | 13.84 (13.74 to 14.08) | 17.27 (17.20 to 17.74) | 50.45 (49.86 to 52.62) | 50.73 (50.04 to 51.78) | 3.64 (3.59 to 3.69) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| footage | 51.11 (50.66 to 51.71) | 48.97 (48.85 to 50.41) | 134.07 (133.30 to 140.30) | 133.85 (133.48 to 139.67) | 2.62 (2.61 to 2.67) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| footage | 490 (487 to 493) | 698 (692 to 701) | 1779 (1760 to 1833) | 1780 (1766 to 1824) | 3.63 (3.62 to 3.68) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|
| footage | 362 | 1888 | 1481 |

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| footage | 0.9787 | 70293 KB | 70328 KB | multi=True, tag=media, gl=vulkan |
