# Regional studies and first forecast comparison · 19 December 2026

Start at [Field sites](https://uwarring82.github.io/earth-twin/#chesapeake). Check [revision.txt](https://uwarring82.github.io/earth-twin/revision.txt) against the current main branch before editing. The [previous release](https://github.com/uwarring82/earth-twin/tree/9055bc9cfd76e90121520a9d50f2f25449a95cb5) is the comparison point for the original explorer and irradiance lab.

## One pending prospective result

The [Sewells Point protocol](forecast.md) was committed before [issuance](https://github.com/uwarring82/earth-twin/actions/runs/50468092529). The [public record](https://github.com/uwarring82/earth-twin/commit/f26cde077245aac5530a817a585c14b59d1c8621) fixes the predictions for 20 December 2026. Preserve the protocol, collector and forecast file exactly. The temporary issuance workflow is retired. No automatic scoring is scheduled.

**On or after 1 February 2027 UTC**, follow the [manual verification handoff](verify-tides.md). Require all 24 verified hourly heights. Record each attempt, preserve the first eligible outcome even if unfavourable, and keep the forecast archive unchanged. Add the verification as a separate entity with its own source hashes. Until then the public status remains pending.

## Evidence acquired

- The [first run](https://github.com/uwarring82/earth-twin/actions/runs/50467873742) extracted the [radar grid](dem.md) and [satellite masks](sky.md). A fifth gauge rejected the requested height datum. No values were silently converted.
- The [successful repeat](https://github.com/uwarring82/earth-twin/actions/runs/50468005833) preserved that rejection and four complete records. Both satellite outputs reproduced byte for byte. Every timestamp, level, sigma and flag pair for the earlier Sewells Point day matched NOAA. See the [gauge note](gauges.md).
- [Natural Earth](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-coastline/) provides public-domain coastline strokes at 1:10 million. The [extractor](../scripts/acquire_coast.py) keeps segments touching the map rectangle by bounding box, preserves breaks, and rounds longitude and latitude to four decimal places. The map clips the ends. Coastline precision is insufficient for gauge registration. The north-up rectangular projection uses a fixed local aspect ratio near 37° N.
- The sample count over the cloud grid is not area weighted. Output cell centres map to the nearest detector coordinates. The independent ellipsoid calculation checks all 22,528 selected indices. It cannot test radiometric calibration or classify clouds independently. The seven scans provide 28 station pairings and leave 68 hourly gauge observations unpaired.
- The SRTM sample at the station label is 2,308 m. The 49 samples inside a hypothetical rounding box around that label span 2,307 to 2,317 m. Obtain surveyed station coordinates, instrument height, horizon measurements, datum transformations and per-post provenance before using this grid for quantitative obstruction or irradiance work.

## Reproduction and review

Run the repository checks offline from the project root.

```sh
python3 scripts/check.py
python3 scripts/release.py
```

The acquisition workflow is manual. For a fresh network check, run **Reproduce regional observations** on a reviewed branch. Python 3.12 and pinned dependencies are listed in the [workflow](../.github/workflows/acquire.yml). It isolates tracked files before retrieval, requires exact cloud, terrain and coastline bytes, and compares NOAA responses and derived data after removing acquisition timestamps only. Investigate any revision in a separate directory and preserve prior bytes. The manual workflow does not modify the repository.

During review switch from 17 UTC to 19 UTC at the offshore example, then select an hour outside 15–21 UTC. The mask must be unavailable. Verify that changing the offshore probe never moves the water gauge. Check all three terrain reference points and both shading states. Compare the original 19 UTC Alamosa reading of 579.1 W/m². Verify phone layouts and exported values. A future adapter should preserve the original feed, acquisition time, observation time, quality flags and age. Keep the 2024 replay available when introducing a new date.

A useful next experiment before tide scoring is to freeze a cloud persistence benchmark for a separate, untouched day. Define the region, source, scan selection, lead times, joint validity mask, geographic weights, competing predictor and score before acquiring target masks. Keep the illustrative offshore cell out of tuning and report missing coverage. The legacy March 2026 monthly MODIS attribution remains mirror-based.
