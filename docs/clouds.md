# Cloud fraction from Terra MODIS

**March 2026 · fixed monthly composite · 1° grid**

[Cloud fraction](https://science.nasa.gov/earth/earth-observatory/global-maps/cloud-fraction/) describes the share of an area identified as cloudy on average over a month. The [NASA Scientific Visualization Studio](https://svs.gsfc.nasa.gov/30384/) identifies NASA Earth Observations product MODAL2_M_CLD_FR as a monthly Terra MODIS product. Credit the MODIS Atmosphere Science Team at NASA Goddard Space Flight Center and NASA Earth Observations (NEO).

At the coordinates of the Alamosa station, the 1° cell centred at 37.5° N, 105.5° W carries **0.421**. The cell just south of 48° N containing the Freiburg preset carries **0.559**. These values apply to March 2026 regardless of the explorer clock. They cannot establish the sky at a particular minute, explain the 2016 Alamosa irradiance differences, or specify an optical depth, a forecast probability or a radiative correction.

## What we recovered

NASA [retired NEO in September 2026](https://science.nasa.gov/earth/nasa-earth-observations-neo/). The import uses an [archived CSV](https://github.com/JDerekLomas/amoc/blob/da386b70a7c44bfbc77c8e05bfd0be4cbffc443a/earth-data/cloud_fraction.csv) from JDerekLomas/amoc, retrieved on 18 December 2026. Its [acquisition notes](https://github.com/JDerekLomas/amoc/blob/da386b70a7c44bfbc77c8e05bfd0be4cbffc443a/earth-data/README.md) identify scene 2046969, March 2026, downloaded 24 April 2026. We use the full CSV rather than the downstream model remap. Period, scene and acquisition date depend on those notes. The CSV has no embedded timestamp, and a direct byte comparison against the original NASA endpoint was unavailable.

The [NASA science data licence policy](https://science.data.nasa.gov/about/license) assigns CC0 to unrestricted NASA-led mission data by default. The numeric NASA data carry no restrictive notice. This assessment concerns the observations alone. No third-party model code, graphics or narrative are bundled.

## Registration, values and gaps

The global array has 180 rows and 360 columns in geographic coordinates. The first cell is centred at 89.5° N, 179.5° W. Each subsequent row is 1° farther south and each column 1° farther east. The [lookup](../src/clouds.js) chooses the containing cell, with ties going south and east. Both antimeridian labels refer to column zero. At an exact pole there is no unique longitude.

- Of 64,800 cells, 64,079 are populated. Both outermost latitude bands and one cell centred at 88.5° S, 179.5° E have no observation. A missing value remains unknown. The 21 explicit zeros and 1,395 ones remain distinct from the 721 gaps.
- The [bundle](../data/clouds.json) stores all 255 reported numeric levels exactly. Each Base64-decoded byte indexes that table. Code 255 represents the CSV sentinel 99999.0. This preserves the source precision without implying equivalent accuracy. The source supplies no per-cell uncertainty, sample counts, cloud retrieval flags or exact observation times.
- Numeric inspection uses the source cell. The optional bilinear display function wraps in longitude and falls back to the source cell whenever a contributing neighbour is missing. It never fills a gap.
- As a regression check, the cosine-latitude-weighted mean over populated cells is 0.713597. This describes the archived geographic grid. There is no correction for orbital or retrieval sampling.

## Reproduce

The importer can reconstruct the exact source even if the mirror becomes unavailable. Run these commands from the project root.

```sh
node --test tests/clouds.test.cjs
node scripts/clouds-import.cjs --restore > /tmp/earth-twin-clouds.csv
node scripts/clouds-import.cjs /tmp/earth-twin-clouds.csv > /tmp/earth-twin-clouds.json
cmp data/clouds.json /tmp/earth-twin-clouds.json
```

The [importer](../scripts/clouds-import.cjs) verifies the SHA-256 digest of the 381,170 CSV bytes. The [tests](../tests/clouds.test.cjs) also verify the Git object hash, all 64,800 cell centres, orientation examples, boundaries and missing-data behaviour. To check a fresh retrieval, run the importer on [the raw file at the pinned commit](https://raw.githubusercontent.com/JDerekLomas/amoc/da386b70a7c44bfbc77c8e05bfd0be4cbffc443a/earth-data/cloud_fraction.csv).

An additional [orientation diagnostic](../scripts/clouds-orientation.py) compares valid cell values with the mean encoded RGB values in 2 × 2 blocks of the [reference preview](https://raw.githubusercontent.com/JDerekLomas/amoc/da386b70a7c44bfbc77c8e05bfd0be4cbffc443a/earth-data/images/cloud_fraction.png) from the same mirror. Download the PNG and run `python3 scripts/clouds-orientation.py /path/to/cloud_fraction.png` with NumPy and Pillow. Pearson correlations are 0.978893 for the adopted layout, 0.228959 for south up, 0.354320 for an east-west flip and 0.326474 for a 180° offset. This checks prominent layout errors against a related image. It cannot verify the month independently, establish absolute registration accuracy or validate the retrieval against ground observations.

## Future time-dependent coverage

The [Earth Phases infrared overlay](https://github.com/uwarring82/earth-phases/blob/7f38f25037d149b95012e8ecac6f89cb37383838/docs/live-clouds.mjs) derives display opacity from a dated 10.8 µm composite. It is a different observable. A future adapter should preserve the infrared product identity, valid time, age and missing-pixel mask separately. The fixed monthly fraction should never silently substitute for a failed real-time feed.
