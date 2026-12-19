# Earth Twin handoff · 19 December 2026

**Start with the [0.7.0 live globe and Explorer notes](entrance.md).** The root URL shows Earth at device UTC. Existing study links have independent clocks. [Build revision](https://uwarring82.github.io/earth-twin/revision.txt) and [package hashes](https://uwarring82.github.io/earth-twin/SHA256SUMS) identify the public build.

The [0.6.0 four-hour replication handoff](replication-handoff.md) covers ET-CM-7. The [0.5.0 spatial motion handoff](spatial-handoff.md) preserves the earlier single-hour comparison. The [0.4.0 cloud-motion handoff](cloud-handoff.md) covers the earlier rigid comparison. The historical comparison against persistence is complete. See also the [0.3.0 field handoff](field-handoff.md). The local terrain crop, four-gauge day, direct 2016 verification and initial GOES sequence are complete. [ET-TIDE-1](verify-tides.md) is waiting for verified observations. The notes below preserve the earlier research plan.

The first milestone is a public instrument with one frozen measurement, a global geometry kernel and an illustrated surface. It leaves Moon Twin and Earth Phases unchanged. The Moon Twin link passes the displayed UTC to the Apollo 11 observer. It does not imply a common ephemeris or identical rendering.

## Historical plan · 0.2.0

The first public milestone is commit [4705c98](https://github.com/uwarring82/earth-twin/commit/4705c98dac3ec98447a73fee99b2244004204ded). The next contribution adds grid and gauge inspection. The deployed revision is written to [revision.txt](https://uwarring82.github.io/earth-twin/revision.txt) at build time. Confirm the remote branch point before starting new work.

- **Topography.** The offline relief layer uses a traceable half-degree ETOPO1 derivative. The next terrain increment should add a local satellite elevation tile with product version, datum, processing flags and surveyed control points, preferably at a station. Keep the low-resolution comparison available. [Source and registration](terrain.md).
- **Water.** Repeat the official NOAA CO-OPS API query and compare levels, time, flags and sigma with the preserved hourly extract. The two matching mirrors may have a shared lineage. Preserve the archive if any value changes. [Comparison recipe](water.md).
- **Clouds.** The Terra MODIS month is identified by the mirror documentation. The retired NASA endpoint prevented direct byte confirmation. Seek the corresponding original product or a separately archived scene with its own time and quality metadata. No same-day cloud field is available here. [Spatial diagnostic and limitations](clouds.md).
- **Interface.** Pure sampling is separate from display. Globe colours use interpolation. Profile CSV uses unsmoothed grid values. To verify the visual rendering, test 0 m contour, slope shading, gaps at 89.5° N, the 180° seam, and hours where the gauge reading differs from the selected minute. Verify that neither static map alters the solar kernel or the original radiometric result.

## First follow-up on irradiance

Confirm the mobile-specific timing, orientation and calibration records at Alamosa. Check the [station guide](observations.md) and [ET-001](first-light.md) before acquiring a test day. Write and freeze the comparison plan before inspecting new residuals. Preserve this record, including failed comparisons and negative nighttime offsets. Avoid fitting any correction to the displayed day. A comparison that cannot be reproduced from the source metadata stays exploratory.

## Longer direction

1. Transfer to a second network or hemisphere. Give each station its own identifier, coordinate reference, horizon survey, elevation datum, sensor heights, calibration history, sampling interval and quality dictionary. Use explicit missing values and distinguish archive revision time from measurement time.
2. Add a terrain tile and register local horizon measurements to the same point. Use a quantified angular uncertainty and compare predicted and observed obstruction events. Keep land texture separate from elevation and reflectance.
3. Ingest a dated weather or radiation feed as a replayable snapshot with source age, units, gaps, rights and fallback state. Only after prospective issue times, untouched observations and a persistence baseline are frozen should a forecast be scored.
4. Exchange a versioned UTC and observer description with [Moon Twin](https://github.com/uwarring82/moon-twin) and [Earth Phases](https://github.com/uwarring82/earth-phases). Distinguish Earth observation time, lunar reception time and light travel. Add a knowledge query that resolves a displayed number to its source row, transform and stated limits. Preserve a readable fallback for each observation.

## Contribution checks

Run the offline checks in the README from a clean copy. Keep catalogue IDs stable and add a new evidence entry for any new physical claim. Document source rights before adding files. Recompute the output inventory during packaging. A new measurement needs an acquisition record and a reproducible extraction. For visual work verify the mobile and desktop cases and check that shading cannot change the measured values. GitHub Actions runs the checks and deploys a passing main branch to GitHub Pages. Release licensing and archival deposit remain open decisions.
