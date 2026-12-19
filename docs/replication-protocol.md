# ET-CM-4 · Replicating the three cloud forecasts across UTC hours

**Registration · 19 December 2026 · historical holdout.** Does spatially varying motion again reduce mean one-hour disagreement with GOES-16 relative to rigid translation? The [earlier result](spatial-results.md) was small and depended on a few dates. This replication changes the sample and adds prespecified summaries. The three models, domain, scan selection, lead times and per-origin loss remain fixed.

## Unchanged forecasts

Use the [ET-CM-3 specification](spatial-protocol.md) and its exact implementation at [Earth Twin 0.5.0](https://github.com/uwarring82/earth-twin/tree/7fa8c6fef1a4f69012799650482b4ba1a920182d). The [replication code](../scripts/replication.cjs) calls the original functions directly. The following SHA-256 values bind the two model and loss files.

| File | SHA-256 |
|---|---|
| [Rigid, persistence, transport and paired loss](../scripts/motion.cjs) | df73965e2da0e71df19626cac0da19ccd45d6c3af30496af135d896e32d68754 |
| [Local fit, advection, three-model forecast and joint evaluation](../scripts/spatial.cjs) | f7db82dca2e36fb251d2b247a215d59addd5f92b16d59bf40b7c3c766ad04a42 |

- **Persistence** copies the last mask at both leads.
- **Rigid translation** fits one integer displacement over the whole fitting interior. It moves the last mask by that vector once or twice.
- **Spatial motion** fits the same twelve 40 × 40 patches at the same nodes. The penalty remains squared departure from the rigid displacement divided by 6,400. Retain the rigid fallback, exact tie rules, clamped bilinear interpolation, half-away rounding and two successive upstream steps for an hour. All shifts remain bounded by ±12 cells per axis per 30 minutes. Use no other hour, date, verification scan or external wind in a forecast.

## Calendar fixed before archive access

Use **3, 10, 17 and 24 of each month of 2022**, in calendar order, on the same Chesapeake Bay grid. This year is separate from all previous Earth Twin cloud evaluation dates. Use four origins six hours apart including the original 16:00 UTC. This gives 48 scheduled dates, 192 origins and 384 origin–lead comparisons. These are fresh historical cases for the project. They are not prospective observations.

| Forecast origin UTC | Earlier input A | Last input B | Secondary +30 min | Primary +60 min |
|---|---|---|---|---|
| 04:00 | 03:30 | 04:00 | 04:30 | 05:00 |
| 10:00 | 09:30 | 10:00 | 10:30 | 11:00 |
| 16:00 | 15:30 | 16:00 | 16:30 | 17:00 |
| 22:00 | 21:30 | 22:00 | 22:30 | 23:00 |

Use NOAA [GOES-16 ABI Clear Sky Mask](https://doi.org/10.7289/V5SF2TGP), ABI-L2-ACMC Mode 6 CONUS. The [partition wrapper](../scripts/replication_acquire.py) uses the [existing scene reader](../scripts/motion_acquire.py) and [sampling code](../scripts/acquire_clouds.py). List the prefix through the tens digit of the minute for each slot. All 768 prefixes are distinct. Select the lexicographically first matching key with scan start in the five-minute interval beginning at the listed UTC time, excluding its right endpoint. Require a complete listing, agreement between scene and key times to 0.1 s, and end after start but before nominal plus ten minutes. Use nominal lead factors and report actual elapsed seconds between scene starts.

Keep [grid anchor](../data/sky.json), projection, sampling index digest and flag definitions unchanged. Preserve source URL, scan interval, quality counts, file and mask digests for every retained scene. On the 176 × 128 output grid at 1/32 degree, keep DQF zero with BCM zero (clear or probably clear) or one (cloudy or probably cloudy). Encode all other values as 9, missing. No filling or parallax correction.

## Order of operations and eligibility

1. Publish this document, the calendar, acquisition, aggregation, independent calculation and offline tests before requesting any 2022 scan or listing. Only synthetic masks and prior project material may be used for development.
2. On the exact registration revision, collect A and B only. At each hour predict from every available pair, even on dates with a gap at another hour. Preserve the two input masks, fits, persistence and both leads of both motion models. Publish the entire input and prediction archive with a SHA-256 manifest covering the frozen files and all input and prediction files before requesting any verification listing.
3. On a separate checkout pinned to the forecast commit, verify the manifest and reproduce the forecasts with JavaScript and an [independent Python calculation](../tests/replication_reference.py) before target access. Then collect both scheduled verification slots for all 192 origins, including dates with known input gaps. Do not update the longer forecast with the earlier target. Score the first valid acquisition. Retain all targets, gaps and paired scores. Record commit and workflow times as evidence of project order. Public archives are accessible to others.
4. In each phase at each origin, visit the two slots in time order. Only absence of a matching key in a complete listing constitutes a gap. Record the first absent slot and discard that partial pair. **Any gap removes the entire date** from both leads and all four hours, keeping each hour on the same set of days. No nearby replacements, model-dependent exclusions or weather-based selection. At least **36 of 48 dates** must have all four input pairs to open verification and at least 36 dates must have all eight pairs to score. This 75% availability floor is not a power calculation.
5. The files are grouped by origin and half-year for transfer. They do not define additional samples. A transport or runner interruption may be retried on the affected partition with the identical selection and frozen code. Preserve completed files. Truncated listings, metadata mismatches, failure to obtain an eligible rigid fit, commitment discrepancies, insufficient dates or insufficient joint verification support withhold the aggregate. Report failures without relaxing any threshold. Any redesign needs a new identifier and new cases.

## Endpoints and robustness

For each retained date, hour and lead, use the fixed 128 × 80 test interior (zero-based columns 24…151 and rows 24…103) and one joint set of valid satellite, spatial, rigid and persistence cells. Require at least 9,728 of 10,240 by count. Use cosine of cell-centre latitude as weight within the case. Each model's error is the weighted fraction of that common set disagreeing with GOES. Compute spatial minus benchmark, in percentage points, as 100 times the difference between fractions newly wrong and corrected on the entire joint support. Negative differences favour spatial motion.

**Primary endpoint** is the mean spatial minus rigid contrast at 60 minutes. First average the four hours equally on each date, then average the retained dates equally. Keep full precision before rounding. The earlier direction replicates descriptively if the primary mean is negative. A mean advantage over both benchmarks requires negative contrasts against both at 60 minutes. Report spatial minus persistence at 60 minutes and both contrasts at 30 minutes as secondary outcomes.

For each contrast report the median of the four-hour daily means and counts of days improved, tied and worse. Use the middle sorted value or the arithmetic mean of the two middle values. Use ±10⁻¹⁰ pp as the tie band for counts only. Also report the means, median differences and counts for each of the four UTC hours separately across the same dates, including the original 16:00 hour. Report per-case results, support, cloud prevalence, exclusions, boundary hits and fallbacks. Always show both leads and both comparators regardless of direction.

The replication concerns a fixed calendar in one region. Treat dates as the summary units. Neither pixels nor four observations within a day are independent trials. No significance tests, tuning, additional subgroup selection, pooling with earlier studies or endpoint changes. Day and night retrieval conditions, archive gaps, cloud evolution and scene timing limit interpretation. These historical comparisons cannot establish operational latency or prospective weather skill.
