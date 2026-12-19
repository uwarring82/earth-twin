# Spatial cloud motion at Chesapeake Bay

**ET-CM-3 · 19 December 2026 · historical holdout**

Spatial motion had the lowest mean error at one hour. Its **0.174 percentage point advantage over rigid translation** depended on a few large gains. Rigid translation performed better on 14 of 23 dates. This evidence gives little reason to replace the simpler model as the default.

[Compare the maps](https://uwarring82.github.io/earth-twin/#spatial) · [Frozen protocol](spatial-protocol.md) · [Daily scores](../data/spatial-scores.json) · [Independent replay and handoff](spatial-handoff.md)

## How much did local motion change the error?

Error is the share of the common area where a forecast disagrees with the later GOES-16 binary cloud mask. Weights are proportional to cosine of latitude within a date. Each date contributes equally to the mean. Δ is spatial error minus the indicated benchmark in percentage points (pp). Negative differences favour spatial motion. The primary comparison was spatial versus rigid at 60 minutes.

| Lead | Spatial error | Rigid error | Persistence error | Δ vs rigid (pp) | Δ vs persistence (pp) |
|---|---:|---:|---:|---:|---:|
| **60 min** | **15.567%** | **15.741%** | **18.052%** | **−0.174** | −2.485 |
| 30 min | 11.226% | 11.255% | 13.545% | −0.029 | −2.319 |

The next table counts days from the spatial model's perspective. The last two columns give the mean share of the entire scored area where the spatial model corrected a benchmark error or introduced a new one. Differences are calculated before rounding.

| Lead | Benchmark | Wins | Ties | Losses | Corrected | Newly wrong |
|---|---|---:|---:|---:|---:|---:|
| 60 min | Rigid | 7 | 2 | 14 | 4.946% | 4.772% |
| 60 min | Persistence | 12 | 2 | 9 | 8.985% | 6.500% |
| 30 min | Rigid | 8 | 2 | 13 | 3.593% | 3.564% |
| 30 min | Persistence | 16 | 2 | 5 | 7.077% | 4.758% |

**How can the model lose on most dates yet have a lower mean?** On 20 October, local shifts cut the one-hour error by 4.282 pp relative to rigid motion. That date alone contributed 4.282 / 23 ≈ 0.186 pp of improvement to the mean, more than the net 0.174 pp. The largest deterioration was 3.568 pp on 5 December. On 5 November spatial motion beat persistence by 13.747 pp while losing to rigid translation by 1.854 pp. The two benchmarks answer different questions.

## What was measured?

The [NOAA GOES-16 ABI Clear Sky Mask](https://doi.org/10.7289/V5SF2TGP) includes probable classifications. We estimated apparent motion between the nominal 15:30 and 16:00 UTC scans. Persistence kept the second mask fixed. The original rigid benchmark moved the whole mask by one fitted displacement per 30 minutes. The spatial model fitted 12 overlapping patches with a penalty for departures from the global shift. It interpolated the vectors and traced each test cell upstream once or twice through the frozen field. Both forecasts were issued from the same origin. The 16:30 mask never updated the 17:00 forecast.

The predetermined dates were the 5th and 20th of every month in 2023. **20 March** had no matching 15:30 input or 17:00 target in the registered windows. Both leads were excluded for that date. There were 23 complete dates, exceeding the minimum of 20. The 92 retained scenes had start-to-start leads of exactly 1,800 and 3,600 seconds. All 10,240 interior cells passed the four-way validity mask on each date and lead. The 235,520 cell comparisons per lead include spatially correlated observations.

Five of 23 rigid shifts and 49 of 276 local shifts touched the ±12-cell search limit. No local fit required the global fallback. On the two tied dates, 20 February and 20 June, the one-hour target was uniformly cloudy and all three forecasts had zero error. Such scenes provide little discrimination.

These 23 dates represent one region and one nominal hour. The score inherits retrieval errors, parallax and timing within each scan. The model describes a changing image pattern. It cannot measure physical wind or model cloud formation and dissipation. No significance test was planned or performed. A historical holdout cannot establish real-time delivery or performance on future weather.

## All retained dates

The following table gives one-hour losses in percent and both signed contrasts at each lead in percentage points. The [machine-readable record](../data/spatial-scores.json) and **Export daily comparisons** in the [explorer](https://uwarring82.github.io/earth-twin/#spatial) also include individual 30-minute losses, target prevalence, support and corrected and newly wrong fractions.

| 2023 | Spatial 60 | Rigid 60 | Persistence 60 | Δ rigid 60 | Δ persistence 60 | Δ rigid 30 | Δ persistence 30 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 5 Jan | 8.990 | 7.819 | 7.819 | +1.171 | +1.171 | −0.115 | −0.115 |
| 20 Jan | 36.343 | 33.622 | 40.087 | +2.720 | −3.745 | +1.397 | −3.213 |
| 5 Feb | 4.961 | 4.530 | 3.447 | +0.431 | +1.514 | +0.090 | −0.336 |
| 20 Feb | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 |
| 5 Mar | 0.477 | 0.399 | 0.399 | +0.077 | +0.077 | +0.029 | +0.029 |
| 5 Apr | 23.583 | 27.724 | 34.191 | −4.141 | −10.608 | −1.802 | −6.346 |
| 20 Apr | 29.054 | 28.357 | 28.806 | +0.697 | +0.248 | −0.341 | −0.168 |
| 5 May | 23.494 | 23.252 | 23.252 | +0.242 | +0.242 | +0.625 | +0.625 |
| 20 May | 13.619 | 16.487 | 9.130 | −2.868 | +4.489 | −1.432 | −0.160 |
| 5 Jun | 10.523 | 13.155 | 13.155 | −2.632 | −2.632 | −1.387 | −1.387 |
| 20 Jun | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 |
| 5 Jul | 7.400 | 7.251 | 12.683 | +0.149 | −5.283 | +0.138 | −2.849 |
| 20 Jul | 26.886 | 25.740 | 31.182 | +1.146 | −4.296 | +0.094 | −3.037 |
| 5 Aug | 17.515 | 17.702 | 20.597 | −0.187 | −3.082 | +0.081 | −5.207 |
| 20 Aug | 7.358 | 6.746 | 6.746 | +0.612 | +0.612 | +0.420 | +0.420 |
| 5 Sep | 11.312 | 9.703 | 22.166 | +1.609 | −10.854 | +0.262 | −7.737 |
| 20 Sep | 15.535 | 14.389 | 14.389 | +1.146 | +1.146 | +1.451 | +1.451 |
| 5 Oct | 27.508 | 30.993 | 30.993 | −3.484 | −3.484 | −1.223 | −1.223 |
| 20 Oct | 23.653 | 27.935 | 25.822 | −4.282 | −2.169 | −2.045 | −4.521 |
| 5 Nov | 32.193 | 30.339 | 45.940 | +1.854 | −13.747 | +2.299 | −10.848 |
| 20 Nov | 24.265 | 24.248 | 32.739 | +0.017 | −8.474 | +0.402 | −9.102 |
| 5 Dec | 9.582 | 6.014 | 6.014 | +3.568 | +3.568 | +1.091 | +1.091 |
| 20 Dec | 3.790 | 5.634 | 5.634 | −1.845 | −1.845 | −0.700 | −0.700 |

## Public record of withholding

Times are UTC on 19 December 2026. The ordering below is documented by GitHub commit records and Actions runs. The source archive was public throughout.

| UTC | Evidence | Stage |
|---|---|---|
| 09:38:16 | [Registration b7a55f8](https://github.com/uwarring82/earth-twin/blob/b7a55f812b28b21078a720eb7663a63d67c8f517/docs/spatial-protocol.md) | Published the new calendar, estimator, two benchmarks, scorer, missing-data policy, independent implementation and synthetic tests. |
| 09:38:41–09:39:52 | [Input job](https://github.com/uwarring82/earth-twin/actions/runs/50471778303) | Acquired only the two earlier slots per date from the frozen revision. Recorded the March gap and computed all three forecasts. |
| 09:41:00 | [Public commitment c3c4da0](https://github.com/uwarring82/earth-twin/commit/c3c4da05d36423a5c49272fec621c238462ad920) | Published 23 input pairs, 23 rigid and 276 local fits, 46 spatial maps, 46 rigid maps and 23 persistence maps. Verified that the public tree held the expected bytes and contained no ET-CM-3 targets. |
| 09:41:15–09:41:56 | [Verification job](https://github.com/uwarring82/earth-twin/actions/runs/50472011624) | The [separate workflow](https://github.com/uwarring82/earth-twin/blob/90f68f00b4e0b3454a3ea99493f90a9956d666c9/.github/workflows/cm3-targets.yml) checked out the forecast commit, validated all digests and reproduced the forecasts with two implementations before requesting any target listing. It then acquired the later masks and scored both leads. |
| 09:42:23 | [Archive 189724d](https://github.com/uwarring82/earth-twin/commit/189724d802805233acd4f4b3371df9fb8098c90d) | Preserved target masks, all 46 paired cases, the exclusion and both summaries. |

The independent [Python implementation](../tests/spatial_reference.py) reproduced all fits, predictions, scores and summary contrasts from the archived masks. The audit checked scan labels, source identifiers, mask digests and registration hashes. Original NetCDF files and absent archive slots require a separate online source audit.
