# Seafloor relief and depth contours

At 64× the city lights finish fading and the globe can draw **isobaths**,
lines of equal seafloor elevation. A label of −200 m means 200 m below
the grid's vertical reference. Open the information panel to check the
source at the centre, the approximate grid spacing and the contour
intervals. Leave the globe still while the depth grid loads.

| Live view | What to look for |
| --- | --- |
| [Mariana Trench, 192×](https://uwarring82.github.io/earth-twin/#live/11.35/142.25/192) | Compare the spacing of the contours on the walls and floor of the trench. |
| [Mid-Atlantic Ridge, 256×](https://uwarring82.github.io/earth-twin/#live/36.23/-33.9/256) | Follow the parallel ridges and valleys. |
| [West of Es Vedrà, Ibiza, 1,536×](https://uwarring82.github.io/earth-twin/#live/38.866533/1.18/1536) | Compare the EMODnet seabed with the separate [Ibiza land survey](ibiza.md). |

## What the numbers mean

**The spacing of the displayed grid can be much finer than the survey.**
For example, the NOAA mosaic lists a 15 arc-second source at
[0.5° N, 120° W](https://uwarring82.github.io/earth-twin/#live/0.5/-120/3072).
At the equator this is about 464 m. At maximum zoom one test viewport
received an export sampled about every 19 m. Interpolation supplied the
intermediate values. A 5 m contour interval says how far apart the lines
are vertically, without establishing 5 m depth accuracy.

In a 1,100 × 750 CSS pixel browser check on 31 December 2026, the
Mariana view gave about −10,300 m at the centre with a 200 m interval.
The Ibiza view gave about −98 m with 5 m depth contours and 50 m land
contours. These are centre samples. Local extrema may lie elsewhere.
The viewport changes the requested grid and can change the centre
sample and contour interval. The online services can also change.

## Sources and credits

Both services were accessed on 31 December 2026.

- **NOAA National Centers for Environmental Information (NCEI)** supplies
  the [Global DEM Mosaic](https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer).
  It includes [ETOPO 2022, 15 Arc-Second Global Relief Model](https://doi.org/10.25921/fd45-gt74)
  and regional data of various ages and resolutions. The service's
  [Identify operation](https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/identify)
  lists candidate rasters at a position. For instance, our check near
  Hawaiʻi at 21° N, 157.84° W returned coastal models and multibeam data
  alongside ETOPO. The globe reports the mosaic provider. The survey
  behind an individual pixel can remain uncertain. See the [NOAA product notes](https://www.ncei.noaa.gov/products/etopo-global-relief-model)
  and individual provider records for credits and reuse conditions.
- **EMODnet Bathymetry Consortium (2024)** provides the
  [Digital Terrain Model for the European Seas](https://doi.org/10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1)
  under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  We use the [mean depth layer](https://www.emodnet-bathymetry.eu/internal_html/which-information-layers/19)
  referenced to Lowest Astronomical Tide (LAT). Its 1/16 arc-minute
  sampling corresponds to about 116 m north–south and 116 cos(latitude)
  metres east–west, about 90 m at Ibiza. Earth Twin reprojects and
  resamples this grid, shades the relief and derives labelled contours.

The inputs can include interpolated or indirectly estimated depths.
Regional NOAA grids can use different vertical datums from LAT and from
the adjoining land. Earth Twin applies no datum transformation and no
correction for the current tide. Apparent steps at a coverage boundary
may reflect these differences. Use the display for exploration only.
It is unsuitable for navigation, depth clearance or inundation studies.

## Request and rendering path

1. The [terrain planner](../src/live-terrain.js) considers bathymetry
   from logical level 6 after the view settles. The bundled 0.5° ETOPO1
   grid helps schedule requests. Mixed views can load land and sea in
   parallel. Deep-water views can skip land tiles after the returned
   field confirms that every sample is below −20 m. A missing or
   near-sea-level terrain patch can trigger another coverage check.
2. For windows entirely inside 36° W–43° E and 15° N–90° N, spanning at
   most 0.55° on each axis, the [EMODnet reader](../src/live-emodnet.js)
   first requests the native `emodnet__mean` coverage via
   [WCS 2.0.1](https://ows.emodnet-bathymetry.eu/wcs?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCapabilities).
   This rectangle limits requests and includes areas without coverage.
   The reader checks grid bounds, spacing and row lengths. An unavailable,
   invalid or entirely dry response falls back to NOAA.
3. For other windows the [NOAA reader](../src/live-noaa.js) requests
   a north-up Web Mercator export up to 768 samples per axis. At the
   antimeridian it joins two exports with the same pixel spacing.
   The single band contains little-endian Float32 metres followed by
   a validity mask. Masked cells remain gaps.
4. The [ocean layer](../src/live-ocean.js) maps each grid to the
   [terrain window](terrain-streaming.md). Bilinear interpolation needs
   four valid nonpositive neighbours. Only negative elevations can enter
   the depth layer. Land masks and the local Ibiza survey take priority.
   At mixed edges the shading fades to the background while the depth
   values and gaps stay intact. A fixed north-west light shows slopes
   even on the night side.
   The [contour renderer](../src/live-contours.js) traces land and ocean
   separately, emphasizing every fifth line. Lines stop at gaps and
   pause during gestures. Flat water views may have no labelled lines.

The browser caches up to four depth windows in memory and cancels
superseded requests. The provider receives the requested geographic
extent. Requests omit credentials and referrers. If both services fail,
the underlying relief remains available without the new isobaths.
Beyond the Web Mercator limit of about ±85.05°, the globe retains its
bundled map. The live grids are separate from the archived research
records and are excluded from the downloadable field package.
