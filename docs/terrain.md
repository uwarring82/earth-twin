# Global relief from radar, altimetry and surveys

At the Alamosa radiometer, 37.70° N, 105.92° W, the nearest half-degree grid point is 37.75° N, 105.75° W. Its height is **2,298 m**. The instrument file reports **2,317 m** at the station. These are different positions and spatial scales. Their 19 m difference cannot serve as a site accuracy estimate. The station comparison keeps the station metadata.

## What contributes to the grid?

The [offline grid](../data/terrain.json) contains 259,200 signed heights extracted from a 2019 copy of the NOAA ETOPO1 relief model. It includes land and ocean floor. NOAA’s [technical report, Tables 4 and 5](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO1/docs/ETOPO1.pdf) documents contributors including

- Radar topography from NASA’s Shuttle Radar Topography Mission, flown in February 2000.
- Antarctic satellite radar altimetry, airborne radar surveys and maps.
- Ship soundings and estimated seafloor relief. In some ocean regions, sea-surface altimetry constrains gravity anomalies that are related to bathymetry using soundings. This is an indirect estimate of ocean depth.

This multi-epoch product has no single acquisition time. The frozen derivative does not identify the specific source, age, uncertainty or processing history for each cell. It also lacks a verified ice-surface versus bedrock label. NOAA lists ETOPO1 as a [deprecated predecessor of ETOPO 2022](https://www.ncei.noaa.gov/products/etopo-global-relief-model). We chose the legacy derivative because the small grid, its generating recipe and its exact bytes can all be cited and replayed.

## What does a height mean?

The horizontal reference is WGS 84 geographic, longitude positive east. Heights are metres relative to nominal sea level, positive up. NOAA’s [datum and usage notes](https://www.ngdc.noaa.gov/mgg/global/dem_faq.html) state that many constituent grids retained their original vertical datums. Do not equate this zero with a tide-gauge datum or the sea surface at a selected time. Negative relief can also occur on land. The sign of a cell cannot establish coastal extent, water level, flood exposure or navigable depth.

The original ETOPO1 product has one arc-minute spacing. **This copy has 30 arc-minute spacing**, about 56 km in latitude. No assurance is available about the historical web service’s resampling kernel. Heights are neither verified area means nor fine-scale survey values. Coastal and mountainous cells can differ strongly from a local measurement. Integer encoding preserves the source values without implying metre-scale accuracy.

## Coordinate and display contract

The longitude axis runs from −179.75° to +179.75° and the latitude axis from +89.75° to −89.75° in the repacked grid. We verified all 720 longitude and 360 latitude values in the source object. The [upstream help file](https://github.com/dankelley/oce/blob/927a1bbdbd9e13ddaf07c920cae6bc4a8452e5e1/man/topoWorld.Rd) contains inconsistent axis labels and an eastern limit of 129.75°. The embedded numeric coordinate arrays and matrix dimensions take precedence here.

The [sampling module](../src/terrain.js) offers three queries.

| Query | Meaning |
|---|---|
| `sample(lat,lon)` | Signed height at the nearest grid coordinate. Ties go east and south. |
| `cell(lat,lon)` | The same height with its actual cell-centre latitude and longitude. |
| `smooth(lat,lon)` | Bilinear blend for display, wrapping across the antimeridian and clamping latitude beyond the outer row centres. This blend can span land and water. |

Both −180° and +180° identify the same seam. The source has no polar nodes. The two exact poles, non-finite inputs and coordinates outside the geographic bounds yield null. East and south refer to the regular angular grid, independent of geodesic distance. A screen colour need not match a sampled cell height if the display uses interpolation, shadowing or clouds.

## Provenance and reproduction

Cite NOAA NCEI and C. Amante and B. W. Eakins (2009), *ETOPO1 1 Arc-Minute Global Relief Model: Procedures, Data Sources and Analysis*, NOAA Technical Memorandum NESDIS NGDC-24, [doi:10.7289/V5C8276M](https://doi.org/10.7289/V5C8276M). NOAA identifies ETOPO1 as public domain and requests attribution. Source metadata and the mirror were inspected on 18 December 2026.

The numerical values come from the [oce topoWorld object](https://github.com/dankelley/oce/blob/927a1bbdbd9e13ddaf07c920cae6bc4a8452e5e1/data/topoWorld.rda) and its [documented ETOPO1 service request](https://github.com/dankelley/oce/blob/927a1bbdbd9e13ddaf07c920cae6bc4a8452e5e1/create_data/topoWorld/create_topoWorld.R). We ship the extracted NOAA numerical grid. The R package, scripts and serialized object are excluded. The historical server response has not been independently recovered.

The [Python extractor](../scripts/terrain-import.py) requires only the standard library. It checks SHA-256 before unpacking fixed XDR offsets, checks both axes and matrix dimensions, reverses latitude row order, converts the exact integer values to signed little-endian 16-bit integers and stores the bytes as base64. The SHA-256 of those 518,400 bytes is `3b786a51ce6b863eaa410059fe4eb1d93a8f4bd2dfd7f20ddbd0924949e7b45e`. Any different input requires a new extraction review.

Run the offline checks from the project root.

```sh
node --test tests/terrain.test.cjs
```

To repeat acquisition and conversion in a temporary directory, run

```sh
work=$(mktemp -d)
curl -fLsS https://raw.githubusercontent.com/dankelley/oce/927a1bbdbd9e13ddaf07c920cae6bc4a8452e5e1/data/topoWorld.rda -o "$work/topoWorld.rda"
python3 scripts/terrain-import.py "$work/topoWorld.rda" > "$work/terrain.json"
cmp "$work/terrain.json" data/terrain.json
```

The [tests](../tests/terrain.test.cjs) reproduce every height at its registered centre, verify both extrema, check the seam and the Alamosa example, and exercise invalid inputs. Those are data integrity and sampling checks. Establishing physical accuracy would require independent elevation references with matched spatial support and vertical datums.
