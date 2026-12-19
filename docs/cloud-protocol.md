# ET-CM-1 · Registered cloud-motion comparison

**Frozen design, 19 December 2026.** This historical holdout asks whether a single image translation improves a one-hour cloud mask prediction relative to persistence over a Chesapeake Bay window. The remote archive predates this experiment. Withholding refers to the order in which this project acquires and uses data. It cannot establish operational latency or prospective weather skill.

## Separation of stages

1. Publish this document, the [forecast and scoring code](../scripts/motion.cjs), [partitioned acquisition](../scripts/motion_acquire.py), [existing projection](../scripts/acquire_clouds.py), original grid anchor and [synthetic tests](../tests/motion-design.test.cjs) before requesting either archive partition. The original 1 January 2024 demonstration is outside the evaluation. No case, example pixel or parameter is chosen from the held-out days.
2. Retrieve **inputs only** for all dates. Use two scans per date. Commit the input archive and the complete 30- and 60-minute binary forecast maps, persistence maps, shifts, input digests and registration digests. Independently regenerate and check those bytes from that public commit. Do not query target listings or observations during this stage.
3. Only after that commitment, verify the pinned hashes and run the target partition on a separate checkout. Evaluate both leads against the first valid acquisition of the fixed targets. No update with the earlier target. Publish every date, including ties and losses. Preserve filenames, scan times and SHA-256 digests of source NetCDFs, masks, inputs, forecasts and targets. Record commit and workflow times as an audit trail. They do not prove nobody else has viewed a public archive.
4. A transport failure can be retried on the same partition with exactly the same selection and code. No replacement days, source products, shifts, thresholds or adjusted forecasts. Withhold the registered aggregate if any required scene, metadata check, eligible shift or coverage threshold fails. Report any such failure. A design change requires a new identifier and new untouched cases.

## Cases, registration and time

The 12 dates are **the 15th of each month of 2024**, January through December, with identical UTC cuts. This deterministic sample covers four seasons at a fixed time of day. It does not randomly sample weather or local solar time.

| Nominal UTC | Role | Lead |
|---|---|---|
| 15:30 | A, preceding mask | −30 min |
| 16:00 | B, forecast origin and persistence | 0 |
| 16:30 | Held-out Y₁ | +30 min, secondary |
| 17:00 | Held-out Y₂ | +60 min, primary |

Use NOAA [GOES-16 ABI Level 2 Clear Sky Mask](https://doi.org/10.7289/V5SF2TGP), CONUS Mode 6, product ABI-L2-ACMC in the NOAA public GOES-16 S3 archive. Restrict listing prefixes through the minute tens digit for each permitted slot. Select the lexicographically first matching file with scan start in the half-open five minutes beginning at the nominal UTC label. Require complete listings, key and scene start and end agreement to 0.1 s, and end after start but before nominal plus ten minutes. Preserve actual scan intervals. Report lead as the difference between scene start times. Use nominal integer lead factors without time adjustment. The clock describes a scan, not simultaneous ground truth or real-time delivery.

The [existing grid](sky.md) has 176 columns × 128 rows, 79° W to 73.5° W, 35° N to 39° N. At zero-based column x and row y, the centre is −79 + (x+0.5)/32 degrees east, 39 − (y+0.5)/32 degrees north. Project centres with the fixed GOES ellipsoid and nearest scan coordinates. Require identical projection, index digest and flag definitions to the earlier grid. Accept DQF zero with BCM zero (clear or probably clear) or one (cloudy or probably cloudy). Encode all other values as 9, missing. No spatial filling, cloud-height adjustment, smoothing or external winds.

## Estimator and forecasts

One translation per date. Search the 625 integer pairs dx, dy from −12 to +12 inclusive, with x eastward and y southward. At every destination x = 12…163 and y = 12…115 compare B(x,y) with A(x−dx,y−dy). Count mismatches over pairs with two valid classifications. Require at least 95% of the fixed 15,808 destinations, using unweighted counts, for each candidate to qualify.

Minimize the exact ratio of mismatches to valid pairs by integer cross multiplication. Break exact ties by smaller dx²+dy², then smaller signed dy, then smaller signed dx. Record zero motion, support, eligible candidate count and a boundary hit whenever either absolute component is 12. This is a displacement of the apparent pattern in grid cells per nominal 30 minutes. It cannot represent deformation, cloud formation, dissipation or physical wind shear.

Score the **same fixed interior** for both methods and leads. Columns 24…151 and rows 24…103 inclusive give 128 × 80 = 10,240 destinations per case. The surrounding input border permits any forecast displacement without wrapping, padding or extrapolation from outside the source.

- Persistence P(x,y) = B(x,y).
- Motion Mₖ(x,y) = B(x−k dx,y−k dy) for k = 1 or 2.

Missing inputs remain missing. Store all maps in north-to-south row order with x increasing within each row. Neither the motion estimate nor the prediction map sees Y₁ or Y₂.

## Primary endpoint

For each date and lead retain only destinations where **P, Mₖ and Yₖ are all valid**. Require at least 9,728 jointly valid destinations (95% by count) in each of the 24 date/lead cases. Each method uses that same set with weights w = cos(latitude in radians) to approximate spherical cell area. The daily loss is the sum of weights for wrong binary labels divided by the total valid weight. It is error against a satellite retrieval, not against independently observed clouds.

The primary contrast is **100 × mean over the 12 dates of (motion loss − persistence loss) at +60 minutes**, in percentage points. Negative favours motion. The +30 minute contrast is secondary. Report both mean losses and individual day losses. Average days equally, without pooling pixels across dates. Compute the contrast using the equivalent difference between the weighted fraction spoiled by motion and the weighted fraction corrected by motion. Both fractions use the entire joint support. Record the valid count, total weight, target cloud prevalence, both fractions and the contrast. For day counts only, a contrast within ±10⁻¹⁰ percentage points counts as a tie.

No parameter fitting to verification outcomes, exclusion based on cloud prevalence, alternative primary metric, subgroup selection, significance tests or independent-pixel confidence intervals. The date-to-date spread is descriptive. Counts of correct predictions in nearly uniform scenes can be high without useful motion information. Any subsequent model comparison must label these cases as previously seen.
