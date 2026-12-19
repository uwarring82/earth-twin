# A closer look at the San Luis Valley

The [local elevation grid](../data/dem.json) covers the NOAA mobile radiometer coordinates, Great Sand Dunes and part of the Sangre de Cristo Range in Colorado. Start at the [instrument location](observations.md) and follow a line of latitude east. Heights rise sharply on leaving the valley floor. Zooming an interpolated global grid cannot recover these features.

## Compare the two grids at the same coordinate

The nearest [global ETOPO1 point](terrain.md) to the station also occurs in the local grid. That alignment lets us separate a change of position from a change of product.

| Source | Latitude, longitude | Reported height |
|---|---|---:|
| ETOPO1 sample | 37.75° N, 105.75° W | 2,298 m |
| SRTM sample at the same coordinate | 37.75° N, 105.75° W | 2,303 m |
| SRTM sample at the station label | 37.70° N, 105.92° W | 2,308 m |
| NOAA station header | 37.70° N, 105.92° W | 2,317 m |

The 19 m difference between the header and ETOPO1 splits arithmetically into +5 m from changing products at the shared coordinate, +5 m from moving across the SRTM grid and +9 m from replacing the local sample with the header. Each step subtracts one row from the next.

This is a numerical comparison only. SRTM elevations refer to the EGM96 geoid. ETOPO1 uses nominal sea level. The NOAA header describes height above mean sea level without a documented transformation to EGM96. ETOPO1 itself incorporates SRTM, so agreement cannot independently validate either product.

The header reports two decimal places. For a sensitivity check, consider a coordinate box extending 0.005° in each direction from the stated position. The 49 local posts inside or on the boundary span **2,307 to 2,317 m**. This hypothetical rounding interval gives neither a surveyed position nor a confidence interval. There is no correction to the solar model or the original instrument record.

## Resolution and uncertainty

The NASA Shuttle Radar Topography Mission flew in February 2000. Radar can respond to canopy and structures. Auxiliary elevation sources can fill missing retrievals. The ESA archive used here contains the height tile, so the acquisition time and radar contribution at each post remain uncertain. The separate [NASA source-count product](https://data.nasa.gov/dataset/nasa-shuttle-radar-topography-mission-global-1-arc-second-v003-e47e1) would help identify infill.

The source HGT file has 3,601 rows and 3,601 columns on a one-arcsecond WGS 84 grid. The [extractor](../scripts/acquire_dem.py) retains every sixth post along each axis inside the crop. No spatial averaging or height interpolation enters the file. The resulting spacing at Alamosa is about 147 m east–west and 185 m north–south. This is 300 times finer in angular spacing than the global 0.5° grid. Subsampling can miss a narrow ridge or dune and alias slopes. Metre quantization does not establish metre accuracy.

Number rows and columns from zero. For row $r$ and column $c$, the original HGT address is $(360 + 6r, 72 + 6c)$. The coordinate in degrees is $(37.90-r/600, -105.98+c/600)$. The northwest and southeast samples are 37.90° N, 105.98° W and 37.46° N, 105.32° W. There is no half-cell offset. All 397 × 265 samples are stored north to south and west to east, signed 16-bit integers converted from big-endian to little-endian and encoded as base64. The reserved missing value is −32,768. None of the 105,205 selected posts have that value. Sampled heights range from 2,276 to 4,269 m.

## Sources and reproduction

Credit NASA JPL (2013), [NASA Shuttle Radar Topography Mission Global 1 arc second](https://doi.org/10.5067/MEaSUREs/SRTM/SRTMGL1.003), NASA EOSDIS LP DAAC. Consult the [collection user guide, §2.1](https://lpdaac.usgs.gov/documents/179/SRTM_User_Guide_V3.pdf) for registration, encoding, vertical reference and void treatment. [LP DAAC confirms unrestricted reuse](https://forum.earthdata.nasa.gov/viewtopic.php?t=6107).

The collection DOI identifies the reference product. The actual input was the [ESA STEP archive](https://step.esa.int/auxdata/dem/SRTMGL1/N37W106.SRTMGL1.hgt.zip), listed in the [SRTMGL1 directory](https://step.esa.int/auxdata/dem/SRTMGL1/) at 10,684,460 bytes. The mirror name and dimensions identify the product family. Byte equality with the NASA V003 archive remains unverified. The grid metadata preserves SHA-256 digests of the ZIP, decompressed tile and cropped height bytes.

Run the offline checks and then, with a connection, repeat the extraction from the project root.

```sh
node --test tests/dem.test.cjs
python3 scripts/acquire_dem.py
```

The Python script accepts a local copy of the ZIP as an optional argument. It checks size, member name, dimensions, CRC and regional height bounds. If the extraction differs from the checked-in snapshot, it stops before writing. Retain the original when investigating upstream revisions.
