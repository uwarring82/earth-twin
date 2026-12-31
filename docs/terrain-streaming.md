# Terrain on demand and labelled contours

Try the [Alps as the lights disappear](https://uwarring82.github.io/earth-twin/#live/47.265/11.38/64),
[Freiburg at maximum zoom](https://uwarring82.github.io/earth-twin/#live/47.99/7.85/3072)
or [sa Talaia at night or by day](https://uwarring82.github.io/earth-twin/#live/38.911/1.27366/3072).
Time follows the device clock. Open the information panel to check the
current centre sample, provider, grid spacing and contour interval.

## Coverage and limitations

[Mapterhorn Terrain](https://mapterhorn.com/) combines a nominal 30 m global
land layer with regional sources, including surveys at 10 m or finer.
[Source list and licences](https://mapterhorn.com/attribution/).
The [coverage index](../data/terrain-coverage.json) describes which sources
overlap a tile. A mixed tile may contain a small patch of detailed terrain.
The index cannot identify the original survey at a single pixel. Online
tiles may be revised independently of the bundled index. A blank index
entry can still return valid elevations.

Surface models can include buildings and trees. Bare-earth surveys and
surface models can differ in epoch, vertical reference and treatment of
water. Source boundaries can produce steps. The [Ibiza inset](ibiza.md)
retains its own 10 m ground grid and coast mask. These layers are for
visual comparison. The archived scientific analyses use their own inputs.

The tile grid ends at ±85.05113°. The polar caps retain the bundled NOAA
ETOPO 2022 rendering. The 30 m land specification does not apply to
bathymetry. The [seafloor layer](ocean-relief.md) reads regional and
global depth grids from EMODnet and NOAA on demand. An open ocean view
can skip the land tiles. In the absence of a depth grid, [Mapzen](https://github.com/tilezen/joerd/blob/master/docs/data-sources.md)
uses much coarser ocean data. Flat water in the land product has no
measured depth. The renderer falls back to Mapzen for missing or wholly
zero tiles and suppresses a land tile's height readout on mapped water.
Coastal tint outside Ibiza uses the generalized outline described in the
[entrance notes](entrance.md). Small islands can be lost.

## How much storage?

For a uniform, equal-area grid with one signed 16-bit value per sample,
the estimate in bytes is 2 × area in m² / spacing². Assume 148.94 million
km² of land and 510.072 million km² in total. Units below are decimal.

| Coverage | Finest grid only | With successive half-width, half-height overviews |
| --- | ---: | ---: |
| Land at 30 m | 331 GB | 441 GB |
| Land at 30 m with every fine-source cell at 10 m | 698 GB | 931 GB |
| Land at 10 m | 2.98 TB | 3.97 TB |
| Whole surface at 30 m, hypothetical | 1.13 TB | 1.51 TB |
| Whole surface at 10 m, hypothetical | 10.2 TB | 13.6 TB |

Each 10 m replacement uses nine times as many samples as the same area
at 30 m. Replacing fraction *f* of land gives approximately 331 + 2,648*f*
GB. Overviews multiply the total by about 4/3. Float32 doubles it. These
figures omit compression, empty cells, masks, seams and projection costs.

For the mixed scenario the [importer](../scripts/terrain-coverage.py)
sums the spherical area of every z12 cell listing any source at 10 m
or finer. The area of a cell in a row is the surface area times the
difference in sines of its latitude boundaries divided by 2 × 4,096.
The result is 20.64 million km² across 878,431 cells. Counting all of
each cell as fine land overstates mixed and coastal coverage. This is
a storage scenario. Surveyed land area remains uncertain.

The [upstream archive catalogue](https://download.mapterhorn.com/download_urls.json)
at v0.0.13 lists 355.58 GB for the planet archive through z12 and
9.93 TB in total including 458 regional archives reaching up to z18.
Those compressed archives include much finer grids than the globe uses.
GitHub Pages hosts none of them.

## Requests and memory

The [planner](../src/live-terrain.js) waits 180 ms for a settled view
at 4× or closer. It bounds the orthographic footprint in Web Mercator
and selects a level that fits at most 30 windows of 256 × 256 samples,
at most 2,048 samples per axis. Longitude wraps. Up to five workers
load the centre first. Changing views aborts pending tile requests.
The decoded cache holds at most 48 windows (12 MiB of Float32 heights).
The mosaic and its shading each use up to 7.5 MiB. Source images,
temporary arrays, the coverage lookup (4 MiB expanded on demand),
contour geometry and canvas/GPU buffers are additional.

- At logical levels 4–7, and as a fallback, the browser reads 256 px PNGs from
  `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`.
- At logical levels 8–14, the [loader](../src/live-tiles.js) requests
  512 px lossless WebP [terrain tiles](https://mapterhorn.com/data-access/)
  from `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` at one lower XYZ
  level. Up to four windows share a single download. A z12 Mapterhorn
  pixel spans about 19.1 cos(latitude) metres, and z13 halves that spacing.
  The panel reports the delivered tile level and spacing. Resampling does
  not improve the original observations.
- The planner considers z13 Mapterhorn where the archive and source hints
  indicate finer coverage and the planet grid is coarser than 10 m. At a
  boundary a missing child can use a bilinearly interpolated z12 parent.
  If index decompression is unavailable, the regional archive list still
  limits requests. A wide viewport or lower zoom may select a coarser level.

Viewed XYZ coordinates are visible to tile providers. No credentials,
referrers or device location are sent with the requests. Service availability
is best effort. The bundled globe remains available without the network.
The downloadable field package also includes the full Ibiza inset.

### Example transfers at 3,072×

On 30 December 2026 we counted unique WebPs for a fresh view and summed
the byte length of each complete response body. The sizes exclude HTTP
headers, page assets, coast outlines and cloud data. A cached view can
use less. A taller viewport relative to the globe can require more tiles.

| Centre | Viewport in CSS px | XYZ z | Columns | Rows | Tiles | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Freiburg, 47.99° N 7.85° E | 1,100 × 750 | 13 | 4273–4275 | 2847–2848 | 6 | 590,660 |
| Freiburg, same centre | 390 × 844 | 13 | 4273–4275 | 2846–2849 | 12 | 1,200,750 |
| Brazil, 18.2° S 52.3° W | 1,100 × 750 | 12 | 1452–1453 | 2258 | 2 | 174,360 |

To repeat the desktop Freiburg measurement, run the command below and
sum the six lengths. The upstream files can change. Some responses
omit the Content-Length header, so summing headers alone undercounts
the transferred data.

```sh
curl -fsSL -o /dev/null -w '%{size_download}\n' \
  'https://tiles.mapterhorn.com/13/[4273-4275]/[2847-2848].webp'
```

## From lights to contours

At 64× the [city-light blend](entrance.md) reaches zero. The
[contour renderer](../src/live-contours.js) then samples loaded land
heights and seafloor elevations separately through the inverse camera projection. It uses bilinear
interpolation and marching squares with a bilinear saddle test. The lines
stop at missing cells, the coast or patch edges. Each interval follows the
visible relief and typical screen slope, with a minimum of 5, 10 or 25 m
depending on zoom level. Every fifth contour is emphasized. Long,
well-separated sections receive labels in metres. Flat views may have
no contours. Broad views can span multiple vertical datums.

The overlay pauses while moving, fades in after settling and can be
disabled in the information panel. It uses a shared screen overlay in
WebGL and Canvas, with separate day and night inks. No vector tiles are
downloaded. This is a cartographic aid, unsuitable for surveying, flood
prediction or navigation.

## Reproducing the source hints

With NumPy and pmtiles 3.8.2, run
`python3 scripts/terrain-coverage.py --download /tmp/mapterhorn`.
The importer checks three upstream hashes before rebuilding the 2-bit
lookup and archive byte counts. If the provider has published a newer
catalogue, use the matching snapshots or review the new inputs before
changing those hashes. Normal builds use the checked-in JSON. The
[distribution format](https://github.com/mapterhorn/mapterhorn/blob/main/distribution/README.md)
and [source credits](https://mapterhorn.com/attribution/) belong to Mapterhorn.

Relief produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and
© Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS
by the European Union and ESA; all rights reserved.
