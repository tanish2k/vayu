# Geometry and attribution

The release includes the prepared geometry. A normal web build does not need medical data or Python.

## Lung surfaces and airways

`lobes.gz` adapts Jakob Wasserthal’s [TotalSegmentator dataset v3.0.0](https://doi.org/10.5281/zenodo.22688904), University Hospital Basel, 2026. The data carry a [CC BY 4.0 licence](https://creativecommons.org/licenses/by/4.0/). See [Wasserthal et al., Radiology: Artificial Intelligence (2023)](https://doi.org/10.1148/ryai.230024).

We used the five lobe labels from `s0315`. We regularized the surfaces, fitted them to the seated player, simplified the meshes and traced the fissures. We grew a synthetic branching tree and made a compact binary asset. The file contains geometry for an instrument interface. It has no CT intensity data. The lung labels do not identify a musician.

To reproduce this asset from the repository root, use Python 3.12 and the following commands.

```sh
uv pip install numpy==2.5.5 scipy==1.18.1 nibabel==5.5.0 trimesh==5.2.5 fast-simplification==0.2.0 scikit-image==0.26.0
python vayu/tools/pleura.py
node vayu/tools/lab.mjs bronchi
node vayu/tools/lab.mjs volume --sweep
```

The script reads a checked 350,718-byte range from the public archive with curl. It caches intermediate arrays under `lab/cache/vayu/atlas`. Use a fresh cache after changing the segmentation or decimation steps. See [The player in glass](../../docs/Glass.md) for assumptions and measurement limits.

## Player and room

`figure.gz` and `anatomy.json` use a reshaped, fitted and posed figure from the [MPFB2 library](https://github.com/makehumancommunity/mpfb2/blob/3dd4b202ab5c2f1ac47e391d89302e0258ca3803/LICENSE.md) under CC0. See `vayu/tools/atelier.py`.

The room uses [CC0 maps from Poly Haven](https://polyhaven.com/license). Authors and direct links for the materials are in [the credits](../book/pages.ts).
