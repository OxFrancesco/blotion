4 CPUs, 8 GB of memory, at least 10 renders each, 0 failed, 13.6 % of processor time at most taken by other machines.

**Seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| titles | 1.40 (1.22 to 2.14) | 1.69 (1.61 to 1.95) | 13.26 (12.57 to 13.62) | 7.70 (7.17 to 11.43) | 5.48 (4.53 to 6.84) |
| page | 1.52 (1.41 to 2.40) | 1.66 (1.58 to 2.41) | 11.32 (10.96 to 13.38) | 7.36 (6.29 to 9.31) | 4.85 (3.68 to 5.91) |
| footage | 11.41 (10.92 to 15.88) | 15.17 (14.58 to 19.42) | 45.83 (37.89 to 56.67) | 39.34 (36.14 to 56.77) | 3.45 (2.56 to 4.73) |
| credits | 3.72 (3.53 to 5.36) | 4.28 (3.90 to 4.79) | 21.38 (21.17 to 25.70) | 12.31 (11.51 to 20.42) | 3.31 (2.59 to 4.09) |
| dots | 4.97 (4.83 to 7.83) | 5.26 (5.07 to 8.52) | 11.97 (11.42 to 18.74) | 9.29 (8.16 to 16.39) | 1.87 (1.28 to 2.62) |
| effects | 13.50 (13.34 to 22.36) | 13.74 (13.30 to 23.30) | 91.44 (89.09 to 151.17) | 91.37 (89.38 to 151.85) | 6.77 (4.92 to 9.16) |
| slides | 10.77 (9.96 to 14.86) | 13.34 (12.83 to 14.48) | 62.46 (60.82 to 75.20) | 38.97 (33.52 to 47.51) | 3.62 (2.73 to 4.38) |

**Processor seconds** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| titles | 3.50 (3.27 to 3.86) | 3.23 (3.16 to 3.75) | 17.93 (16.39 to 19.94) | 17.95 (16.60 to 20.81) | 5.12 (4.80 to 5.42) |
| page | 4.43 (4.27 to 4.89) | 4.25 (4.14 to 4.90) | 17.71 (15.61 to 19.43) | 17.35 (15.50 to 18.94) | 3.92 (3.73 to 4.10) |
| footage | 39.01 (38.12 to 40.62) | 39.59 (38.76 to 41.77) | 103.80 (94.72 to 116.05) | 118.44 (110.35 to 136.24) | 3.04 (2.87 to 3.22) |
| credits | 9.86 (9.11 to 10.89) | 9.44 (9.11 to 10.44) | 33.33 (31.07 to 36.95) | 32.12 (30.27 to 33.74) | 3.26 (3.05 to 3.39) |
| dots | 17.19 (16.84 to 19.04) | 17.27 (16.69 to 17.62) | 26.42 (25.72 to 28.73) | 28.13 (26.34 to 31.25) | 1.64 (1.54 to 1.73) |
| effects | 52.21 (52.02 to 54.11) | 52.12 (51.45 to 52.71) | 340.02 (336.79 to 344.44) | 339.44 (337.02 to 347.89) | 6.50 (6.46 to 6.54) |
| slides | 26.20 (25.49 to 27.46) | 24.48 (23.51 to 25.92) | 96.00 (88.63 to 103.12) | 96.04 (88.97 to 104.70) | 3.66 (3.48 to 3.84) |

**Memory held at the peak** (middle, and least to most)

| Scene | Blotion | Blotion, more encoders | Remotion as it comes | Remotion, tuned | The faster Remotion, divided by Blotion |
|---|---|---|---|---|---|
| titles | 270 (270 to 270) | 363 (363 to 363) | 627 (624 to 633) | 782 (776 to 786) | 2.89 (2.88 to 2.90) |
| page | 368 (367 to 369) | 442 (441 to 446) | 649 (645 to 654) | 830 (823 to 837) | 2.26 (2.24 to 2.28) |
| footage | 496 (492 to 504) | 705 (699 to 713) | 1786 (1649 to 1826) | 2831 (2099 to 3133) | 5.71 (4.28 to 6.11) |
| credits | 270 (270 to 270) | 362 (362 to 362) | 630 (629 to 635) | 794 (787 to 802) | 2.94 (2.93 to 2.96) |
| dots | 262 (262 to 262) | 357 (357 to 358) | 771 (764 to 777) | 1097 (1071 to 1109) | 4.19 (4.13 to 4.20) |
| effects | 388 (387 to 389) | 475 (474 to 476) | 1180 (1176 to 1182) | 1180 (1177 to 1182) | 3.04 (3.03 to 3.04) |
| slides | 361 (360 to 361) | 451 (451 to 452) | 991 (971 to 1040) | 1480 (1454 to 1512) | 4.10 (4.06 to 4.14) |

**Least memory it finishes in** (MB)

| Scene | Blotion | Remotion at its best | Remotion, one page at a time |
|---|---|---|---|
| titles | 188 | 781 | 553 |
| page | 254 | 815 | 577 |
| footage | 359 | 3107 | 1428 |

**Same picture?** (SSIM between the two videos, 1 is identical, and file sizes)

| Scene | SSIM | Blotion | Remotion | Remotion's best settings |
|---|---|---|---|---|
| titles | 0.9980 | 202 KB | 104 KB | multi=True, concurrency=4, gl=egl |
| page | 0.9975 | 464 KB | 690 KB | multi=False, concurrency=4 |
| footage | 0.9894 | 69320 KB | 69928 KB | multi=True, tag=media, concurrency=3, gl=swiftshader |
| credits | 0.9976 | 1372 KB | 1423 KB | multi=True, concurrency=4, gl=swiftshader |
| dots | 0.9947 | 21162 KB | 22275 KB | multi=False, concurrency=4, gl=swiftshader |
| effects | 0.9294 | 47557 KB | 64183 KB | multi=False |
| slides | 0.9297 | 117250 KB | 114264 KB | multi=True, concurrency=4, gl=vulkan |

`mix` is left out here. Remotion's tuned video tag drew its backdrop smaller on this machine. The measurements are in the files called `mix-wrong-backdrop`.
