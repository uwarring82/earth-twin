# ET-CM-3 · Does spatially varying motion improve one-hour cloud prediction?

**Registration · 19 December 2026 · historical holdout.** The forecast is a binary mask of apparent cloud at Chesapeake Bay. We compare a field of local displacements with the [existing single translation](cloud-protocol.md) and with persistence. All choices below apply before requesting any new satellite archive listing, input or target. Development uses synthetic examples. The earlier [ET-CM-2 study](cloud-results.md) motivated the question. None of its dates enters this evaluation.

## Cases and acquisition

Use the **5th and 20th of every month in 2023**, in calendar order, 24 dates. This calendar spans the seasons at a fixed UTC hour, on a separate year from the previous study. It is a deterministic historical sample. The study cannot establish prospective skill or product latency.

| Nominal UTC | Role |
|---|---|
| 15:30 | A, preceding mask |
| 16:00 | B, forecast origin |
| 16:30 | Y₁, secondary verification |
| 17:00 | Y₂, primary verification |

Use [NOAA GOES-16 ABI Clear Sky Mask](https://doi.org/10.7289/V5SF2TGP), ABI-L2-ACMC Mode 6 CONUS. Apply the [original scene reader](../scripts/motion_acquire.py) and [sampling code](../scripts/acquire_clouds.py) unchanged. List only the prefix through the tens digit of the minute for each slot. Require a complete listing. Select the lexicographically first matching key with scan start in the half-open five minutes beginning at the listed UTC time. Require matching scene and key times to 0.1 s, with end after start and before nominal plus ten minutes. Preserve actual start, end, object URL and SHA-256 for each retained scan. Report lead in seconds between actual scene starts. Use nominal lead factors, with no adjustment for timing within scans.

The [reference grid](../data/sky.json) fixes projection, sampling index digest and flag definitions. The 176 × 128 output uses zero-based x eastward and y southward. Cell centres in degrees east and north are −79 + (x+0.5)/32 and 39 − (y+0.5)/32. Use the nearest scan samples, keeping DQF zero with BCM zero (clear or probably clear) or one (cloudy or probably cloudy). All other samples are missing, encoded as 9. There is no spatial filling, cloud-height correction or external wind input.

## Freeze and separation

1. Publish this document, the [algorithm and scorer](../scripts/spatial.cjs), [acquisition wrapper](../scripts/spatial_acquire.py), [independent calculation](../tests/spatial_reference.py) and offline tests before acquiring either partition. Keep previous experiments unchanged.
2. On that exact revision acquire only A and B. Generate and publish **all** available input pairs, the global and local fits, persistence and both leads of both motion forecasts with input and registration hashes. Do not query any target listing before publishing this commitment.
3. On a separate checkout pinned to the forecast commit, check the frozen hashes and regenerate all forecasts both in JavaScript and independently in Python before the first target query. Retrieve Y₁ and Y₂ for the full calendar. Never update a forecast with Y₁. Evaluate the first valid acquisition, record every result including losses, ties and gaps, and keep the original forecasts. GitHub commits and run times document project order, without proving that the public archive was inaccessible to others.
4. Within each partition visit both slots in order. An absent matching key in a complete listing excludes that date from the partition at the first missing slot. Record it. Use the intersection of dates across both partitions for both leads and all three models. No substitutes or exclusions based on outcomes, cloud prevalence or motion. Require **at least 20** input pairs to open verification and at least 20 complete dates to score. This is an availability floor. It supplies no power guarantee.
5. Retry only transport or runner interruptions with identical revision and selection. Preserve any completed partition. Invalid metadata, truncated listings, commitment discrepancies, insufficient global fit support, or any verification coverage failure withhold the aggregate. Report failures. Any change to the design needs a new identifier and new cases. Do not tune on these dates.

## Three deterministic predictors

All fit comparisons use the mismatch fraction between B(x,y) and A(x−dx,y−dy) on valid pairs. Search every integer dx and dy in [−12,12] grid cells per nominal 30 minutes. Require at least 95% valid pairs by count for each eligible candidate. All discrete comparisons use exact integer arithmetic. A boundary hit means either absolute component equals 12.

**Persistence** returns B(x,y) unchanged at both leads.

**Rigid translation** uses the unchanged [ET-CM-1 estimator](../scripts/motion.cjs) on x = 12…163, y = 12…115. Minimize mismatch fraction, then squared displacement, then signed dy, then signed dx. Call this vector G. At lead k = 1 or 2 sample B at (x,y) − kG.

**Spatial motion** fits 12 local vectors in three rows. Node coordinates are in grid edge units. The x positions are 40, 72, 104 and 136, and y positions are 32, 64 and 96. For a node (cx,cy), use the 40 × 40 cells with cx−20 ≤ x < cx+20, cy−20 ≤ y < cy+20. Neighbouring patches overlap by eight cells. For each eligible displacement v with at least 1,520 valid pairs, minimize

```text
mismatches / valid pairs + squared_distance(v,G) / 6400
```

This fixed penalty favours the global solution when local evidence is weak. An eight-cell departure costs one percentage point of local disagreement. Break exact ties by smaller squared distance to G, then smaller squared displacement, smaller signed dy and smaller signed dx. If no shift qualifies, use G at that node and flag the fallback with null local support and mismatch counts. Report the nodes, supports, boundary flags and fallbacks.

Evaluate the field at the destination cell centre (x+0.5,y+0.5), clamped componentwise to the node rectangle. Interpolate each component bilinearly and round to the nearest integer, with exact halves away from zero. Subtract this vector from the destination to find the upstream cell. For 30 minutes sample B there. For 60 minutes evaluate the **same frozen field** at that upstream cell and subtract again before sampling B. This models steady apparent motion and permits different trajectories in different parts of the scene. The field cannot identify physical wind, vertical structure, cloud formation or dissipation.

## Endpoints and support

Use the fixed 128 × 80 interior, x = 24…151 and y = 24…103. Both steps remain inside the input grid even at the search limits. Never wrap, pad or impute. For each date and lead use **one joint mask** requiring valid spatial, rigid, persistence and satellite values. At least 9,728 of 10,240 cells must qualify in every included comparison. Weight each valid cell by cosine of its latitude in radians. Daily loss is the fraction of total valid weight misclassified against the satellite retrieval. Average dates equally.

The **primary contrast** is 100 × mean(spatial loss − rigid loss) at **60 minutes**, in percentage points. The other prespecified comparisons are spatial minus persistence at 60 minutes and spatial minus each benchmark at 30 minutes. A negative contrast favours spatial motion. Only call the spatial model better on average than both at the primary lead if both 60-minute contrasts are negative. Report all mean and daily errors and contrasts even if they disagree. Compute each contrast as 100 times the difference between fractions newly wrong and corrected relative to that comparator on the full joint support. Report each fraction and the daily win, tie and loss counts, treating absolute differences ≤ 10⁻¹⁰ pp as ties for counts.

Report support, target prevalence, missing dates and boundary hits. Do not pool pixels as independent trials, calculate significance, select subgroups or switch lead or comparator after inspection. These are descriptive estimates on the retained dates only. Retrieval error, scan timing, parallax, incomplete archive coverage and the fixed hour limit interpretation.
