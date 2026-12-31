# Ibiza at 10 m

[Slide between Earth Twin and Skyline](https://uwarring82.github.io/earth-twin/ibiza/).
Select a cell to compare its ground mean, surface mean, model input and
rounded plate height. The arrow keys move the divider or the selected
cell when its control has focus. Compare the [whole island](https://uwarring82.github.io/earth-twin/#live/38.97/1.417/270),
[sa Talaia](https://uwarring82.github.io/earth-twin/#live/38.911/1.27366/3072)
and [Es Vedrà](https://uwarring82.github.io/earth-twin/#live/38.866533/1.200208/3072)
under current illumination on the globe.

The globe now loads [seafloor elevations and isobaths](ocean-relief.md)
separately around the islands. The Skyline comparison below continues
to use the original land grids and coast mask. It excludes seabed depths.

## What changes at the coast?

Start with the full, projected coastline of the main island in the
[Skyline snapshot](https://github.com/open-brick-atlas/ibiza-skyline/tree/2e28aeb967c5eed8ea95ee5ba8654bae76360a0b/insel).
It has 11,162 ring coordinates and encloses 568.771 km², including the
salt ponds. Measure the intersection of each representation with that
polygon and divide by their union. Polygonizing the occupied grid
squares before intersecting avoids using another raster as truth.

| Representation | Area (km²) | Overlap |
| --- | ---: | ---: |
| Previous Natural Earth outline at 1∶10 million | 612.827 | 90.38% |
| Skyline, 400 m, at least half the cell on land | 568.160 | 97.35% |
| 30 m trial, cell centre on land | 568.795 | 99.70% |
| Earth Twin, 10 m, cell centre on land | 568.770 | 99.90% |

The three grids use the same OSM polygon, so their scores measure how
well each grid preserves that shape. They cannot establish its survey
accuracy. The 30 m trial uses the same northwest origin and extends
the last row and column over water. The trial only tests the coast.
The 10 m inset includes Ibiza, sa Conillera, Es Vedrà and Tagomago.
Skyline omits smaller islands such as Es Vedranell and the inset follows
that choice. Water levels, shoreline change and seabed relief are outside
this comparison.

## What a stud represents

Each 400 m stud contains 40 × 40 cells in the new grid. For each of
Skyline’s 3,564 land studs, average only the 10 m centres inside the four
polygons, before encoding for display. Compare these means with the
published Copernicus GLO-30 means from Skyline, each rounded to 0.1 m.
Weight each stud equally. Surface minus ground averages **+1.64 m**.
The mean absolute difference is **1.90 m**, the root mean square
difference is 3.24 m and the 95th percentile of absolute differences is
5.3 m. These are differences between products. The surface model can
include vegetation and buildings. Grid placement, filtering near cliffs,
survey dates and vertical references also differ. No vertical datum
correction was applied. A small average can conceal large local differences.

| Cell in the comparison | Ground mean | Surface mean | Highest 10 m sample | Model input | 1× build |
| --- | ---: | ---: | ---: | ---: | ---: |
| sa Talaia, column 25 row 61 | 441.2 m | 446.4 m | 476.0 m | 475 m | 480 m |
| Es Vedrà, column 9 row 73 | 212.2 m | 146.3 m | 381.7 m | 382 m | 320 m |

Skyline floors negative cell means at zero and substitutes two
[published summit heights](https://github.com/open-brick-atlas/ibiza-skyline/blob/2e28aeb967c5eed8ea95ee5ba8654bae76360a0b/insel/daten/gipfel.json).
The comparison rounds those model inputs to the nearest whole plate,
half steps up. At 1×, 2.5× and 5× the steps are 160, 64 and 32 m.
Their mean absolute differences from the matched ground means are
40.3, 16.1 and 8.3 m. This isolates terrain before foundations, buildings
and decorative adjustments. Vertical exaggeration preserves the stud
footprint and changes the number of available height levels.

## Grid and display

The [input register](../data/ibiza/sources.json) lists 25 IGN WCS tiles
in ETRS89 / UTM 30N (EPSG:25830), with bounds, requests and SHA-256.
The source is a ground model interpolated from classified PNOA LiDAR.
IGN warns that returns on water are sparse. Orthometric heights arrive
in whole metres. GDAL averages the joined 5 m grid onto a 4,480 × 3,520
grid at 10 m in WGS 84 / UTM 31N (EPSG:32631). Its northwest edge is
340,450 m east, 4,332,500 m north. Applying a separate land mask retains
low ground even at negative elevation. The grid interval gives neither
a vertical accuracy nor a guarantee that every 10 m feature is resolved.

The hosted globe loads only intersecting, integrity-checked tiles after
navigation settles with the centre near Ibiza at 80× or closer. The
standalone HTML embeds all 16 tiles. The browser decodes horizontal
differences with a 0.5 m height step and a separate water code. It
projects Web Mercator samples into UTM, interpolates ground heights
within the mask, and shades the slopes. The centre readout uses the
nearest 10 m cell, rounded to the metre. The displayed spacing is the
coarser of the source and mosaic spacings. The XYZ level can reach 14
in the inset. The local layer contains no depth measurements. Where
available, the separate global tiles can still contribute sea shading.
A missing or invalid inset falls back to the [regional globe](entrance.md).

## Reproduce

From the repository root, use Python 3 with GDAL/OGR and NumPy for
the optional acquisition. The recorded build used GDAL 3.10.3, NumPy
2.2.4 and zlib 1.3.1. The input downloads total about 200 MB.
The normal build and tests use the archived grids without GDAL.

```sh
python3 scripts/ibiza.py --download --ign /tmp/ibiza-inputs
node --test tests/live-ibiza.test.cjs
python3 scripts/build.py --hosted
python3 -m http.server 8000 --directory dist
```

Open the root or the `ibiza/` path on the local server. To reproduce
offline, supply the saved WCS directory with `--ign`, the pinned
`insel/daten` directory with `--skyline` and the World Atlas JSON file
with `--world-atlas`. The [script](../scripts/ibiza.py) checks every
source digest before use. A changed upstream response requires review.

## Credits and reuse

- Obra derivada de MDT05-cob1 2008-2015 CC-BY 4.0 scne.es.
  [IGN product](https://www.idee.es/csw-codsi-idee/srv/api/records/spaignMDT05) ·
  [WCS](https://www.idee.es/csw-codsi-idee/srv/api/records/spaignwcs_mdt) ·
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Coast and land masks © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
  via [Geofabrik](https://download.geofabrik.de/europe/spain/islas-baleares.html),
  28 December 2026. Derived OSM data remain under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  The [machine-readable data](https://github.com/uwarring82/earth-twin/tree/main/data/ibiza) include the full rings and
  stud masks in [comparison.json](../data/ibiza/comparison.json) and the
  10 m mask in the nonzero codes of the [registered tiles](../data/ibiza/manifest.json).
- Adapted stud grid, summit choices and plate rules from Eivissa ·
  [Open Brick Atlas](https://github.com/open-brick-atlas/ibiza-skyline) / uwarring82 ·
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)
  surface means produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
- The previous main island outline comes from Natural Earth via
  [World Atlas 2.0.2](https://github.com/topojson/world-atlas/blob/master/LICENSE).
