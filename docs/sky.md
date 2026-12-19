# Chesapeake cloud masks from GOES-16

The regional sequence samples seven CONUS scans on **1 January 2024**. A pixel answers a narrow question. Did the GOES-16 Advanced Baseline Imager cloud algorithm classify the selected sightline as clear or cloudy during that scan? Clear does not guarantee unobstructed sunshine at ground level. Neither category measures optical depth, rain rate, cloud height or the amount of water present.

## Two places to compare

The map cell containing the historical Sewells Point coordinates (36.943° N, 76.329° W) is classified as cloudy in all seven scenes. A second cell, centred at 36.234375° N, 75.390625° W, is cloudy in the 15 UTC scan, clear in the 16, 17 and 18 UTC scans, then cloudy in the 19, 20 and 21 UTC scans. This site was chosen after viewing the record to illustrate change. The three clear samples cannot establish continuous clearing between scans.

## Time and quality

Each frame is the first archived Mode 6 scan starting in the specified UTC hour, selected by file name before opening its mask. The source normally samples CONUS every five minutes. These seven frames omit the intervening scans. The [archive](../data/sky.json) records the acquisition start and end from each NetCDF file. A CONUS scan takes time, so individual pixels do not all have the same timestamp. A tide gauge reading on the hour may predate the scan. Use the same-hour pairing for exploration only. The observations cannot establish a relationship between tide and cloud.

The 15 UTC scan ran from 15:01:17.3 to 15:03:54.6 UTC. All seven scans have the same within-hour offsets. Every frame has 22,528 samples passing the quality filter. The cloudy sample count falls from 20,357 at 15 UTC to 19,460 at 17 UTC and rises to 21,706 at 21 UTC. These changes describe a single day.

The extractor reads the binary cloud mask (`BCM`) and data quality flag (`DQF`). Codes in each row-major mask have the following meanings.

| Code | Source rule | Interpretation |
|---|---|---|
| 0 | BCM = 0 and DQF = 0 | Clear or probably clear |
| 1 | BCM = 1 and DQF = 0 | Cloudy or probably cloudy |
| 9 | Missing or invalid BCM, missing DQF or DQF ≠ 0 | Excluded |

The [NOAA Enterprise Cloud Mask transition note](https://www.noaasis.noaa.gov/pdf/ps-pvr/goes-16/ABI/Clear%20Sky%20Mask/Provisional/GOES-16_17_ABI_L2_CloudMask_Provisional_ReadMe_ECMupgrade.pdf) defines DQF = 0 as good quality. A masked DQF contributes to bin −1 in its histogram. [NOAA's quality assessment](https://www.ospo.noaa.gov/operations/goes/product-quality-overview/ps-pvr/goes-16/ABI/Clear%20Sky%20Mask/Full/GOES-16_ABI_L2_Cloud_Mask_Full_README.pdf) identifies uncertainties near twilight and possible false cloud over fresh snow. DQF filtering cannot remove every misclassification. No cloud parallax correction is applied. A high cloud can appear displaced from the ground directly beneath it.

## Geographic registration

The map spans 79° W to 73.5° W and 35° N to 39° N. The northwest corner denotes the outer edge. Row zero lies on the north side and column zero on the west. The 176 × 128 output grid uses centres at longitude −79 + (column + ½)/32 and latitude 39 − (row + ½)/32 degrees. At 37° N this spacing is about 2.8 km east to west and 3.5 km north to south. NOAA specifies 2 km nominal source resolution on the ABI fixed grid. The projected footprint varies with viewing angle.

The [extractor](../scripts/acquire_clouds.py) transforms each centre to the satellite's scan angles using the NetCDF ellipsoid, height, central longitude and x sweep in [PROJ geos](https://proj.org/en/stable/operations/projections/geos.html). Each angle selects its closest unpacked native axis coordinate. A tie selects the larger array index. There is no spatial averaging or interpolation between classes. Sampling can miss small features or select the same pixel twice. The count of cloudy samples divided by valid samples describes this grid and scan only. It is not area-weighted. Keep it separate from the [March 2026 MODIS monthly fraction](clouds.md).

The [offline tests](../tests/sky.test.cjs) implement separate ellipsoidal line-of-sight equations following [NOAA’s fixed-grid geometry](https://www.star.nesdis.noaa.gov/goesr/documents/ATBDs/Enterprise/ATBD_Enterprise_Cloud_and_Moisture_Imagery_Product_v4_2021-01-13.pdf#page=56). They compare the digest of all selected zero-based row and column pairs, encoded as little-endian 32-bit unsigned integers in output traversal order. This checks registration against the stored projection. It does not independently validate satellite pointing or cloud detection.

## Reproduce and cite

From the repository root, run `node --test tests/sky.test.cjs` offline. To repeat acquisition in a clean Python 3.12 environment with network access, run

```sh
python3 -m pip install numpy==2.2.6 netCDF4==1.7.2 pyproj==3.7.1
python3 scripts/acquire_clouds.py
```

Each frame identifies its S3 object and records SHA-256 for the full input NetCDF and the extracted ASCII mask. The extractor reads seven primary files from the NOAA public GOES-16 bucket. It refuses to overwrite a different pinned result. Check source revisions, available object listings, library versions and processing before accepting a change.

Credit GOES-R Algorithm Working Group and GOES-R Series Program (2018), *NOAA GOES-R Series Advanced Baseline Imager (ABI) Level 2 Clear Sky Mask*, GOES-16 CONUS ABI-L2-ACMC, Chesapeake subset, 1 January 2024, 15–21 UTC, NOAA NCEI, [doi:10.7289/V5SF2TGP](https://doi.org/10.7289/V5SF2TGP). Accessed 19 December 2026. The DOI identifies the collection. [NOAA data usage guidance](https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright) applies. Earth Twin processed this subset independently. NOAA has not endorsed this display.
