# The two Earth maps

**Attribution for screenshots and redistribution**

[**Solar System Scope / INOVE**](https://www.solarsystemscope.com/textures/),
*Earth Day Map* and *Earth Night Map*, based on NASA imagery. [Earth Phases
contributors](https://github.com/uwarring82/earth-phases/tree/7f38f25037d149b95012e8ecac6f89cb37383838)
downsampled both maps and retained the red channel for night lights.
Earth Twin projects and relights the maps.
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
Preserve this credit and describe any further changes. No endorsement is implied.

## What the colours mean

These static composites locate a scene in the world. The provider blends several
sources, including NASA Blue Marble imagery, adjusts colour and shows a relatively
green, low-snow Earth. The imagery has no single known observation time.
It cannot establish the snow cover, cloud fraction, vegetation or lighting at a
selected UTC. Night lights are an illustrative intensity mask. Neither raster
supplies calibrated radiance, reflectance, height, horizon or meteorological data.
A solar calculation stays the same when either image is hidden.

The maps use a 3072 × 1536 equirectangular grid. Fractional horizontal position
is 0.5 + east longitude / 360 and fractional vertical position is
0.5 − north latitude / 180, in degrees. The antimeridian is the wrap seam.
A grid interval is 0.1171875°. This number describes sampling only.
Absolute registration uncertainty is unknown. A coarse orientation check at
the Paris and Tokyo city centres, central Pacific, Sahara, Amazon and Antarctica
placed the bright night pixels, water, vegetation, sand and ice as expected.
It does not establish a positional error bound.

## Trace and reproduce

We retrieved both WebP blobs through GitHub on 18 December 2026 and checked
their SHA-256 values against the [pinned Earth Phases inventory](https://github.com/uwarring82/earth-phases/blob/7f38f25037d149b95012e8ecac6f89cb37383838/docs/SHA256SUMS).
The files are unchanged apart from their names.
[Upstream input hashes](https://github.com/uwarring82/earth-phases/blob/7f38f25037d149b95012e8ecac6f89cb37383838/tools/inputs.py)
describe the 8K JPEGs, which we did not reacquire.
[Upstream conversion](https://github.com/uwarring82/earth-phases/blob/7f38f25037d149b95012e8ecac6f89cb37383838/tools/live_maps.py)
uses Lanczos resampling and lossy WebP quality 88, method 6.
The [manifest](../data/maps.json) distinguishes those reported input hashes
from the two actual source files pinned here.

Run `python3 scripts/check_maps.py` from the project root for the offline audit.
To reproduce the acquisition in a **fresh** output folder, use the two
`url` fields of the manifest or the Git commands below. The final command
also checks the bundled files against the pinned Git objects.

```sh
work=$(mktemp -d)
git clone --filter=blob:none --no-checkout https://github.com/uwarring82/earth-phases.git "$work/earth-phases"
rev=7f38f25037d149b95012e8ecac6f89cb37383838
for period in day night
do
  git -C "$work/earth-phases" show "$rev:docs/assets/live/${period}map.webp" > "$work/map-$period.webp"
  cmp "data/map-$period.webp" "$work/map-$period.webp" || exit 1
done
python3 scripts/check_maps.py --earth-phases "$work/earth-phases"
```
