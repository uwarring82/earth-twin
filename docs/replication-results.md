# ET-CM-7 · Four-hour cloud-motion replication

**19 December 2026 · Chesapeake Bay · Historical holdout**

**Spatial motion again had the lowest mean one-hour error.** On 42 complete dates, the mean error was **12.524% for spatial motion, 12.792% for rigid translation and 14.413% for persistence**. The registered spatial minus rigid difference was **−0.268 percentage points**. Spatial motion won on 25 dates, tied on one and lost on 16.

The day-level median difference against rigid translation was −0.112 pp. Spatial motion reduced mean error in all four UTC groups, with the largest reduction at 10:00 (0.587 pp). At that hour the daily counts were exactly balanced with 17 wins, 8 ties and 17 losses. The mean reflects the size of the changes. At the original 16:00 hour, the advantage was 0.072 pp. The hourly median was zero at 04:00, 10:00 and 16:00 UTC.

Against persistence, spatial motion reduced one-hour error by 1.889 pp and won on 35 of 42 dates. The smaller gain over rigid translation is the relevant test of whether a varying motion field adds value. It is descriptive evidence for these dates and gives no guarantee of improvement at a particular hour or on a new day.

[Interactive comparison and CSV](https://uwarring82.github.io/earth-twin/#replication) · [Registered protocol](https://github.com/uwarring82/earth-twin/blob/8f9574b99ae3fa3ccb675e3611ec7dca38e790dc/docs/balanced-protocol.md) · [Score archive](../data/balanced/scores.json) · [Reproduction handoff](replication-handoff.md)

## What was measured

We used the [NOAA GOES-16 ABI Clear Sky Mask](https://doi.org/10.7289/V5SF2TGP) over the same Chesapeake Bay grid as [ET-CM-3](spatial-results.md). Persistence repeats the origin mask. Rigid translation moves the whole mask by a single fitted displacement. Spatial motion fits 12 overlapping patches with the original penalty toward the rigid shift and interpolates their displacements. Both motion models use the same pair of scans nominally 30 minutes apart. The +30 minute target never updates the one-hour forecast.

Error is the share of the common test area disagreeing with a later binary satellite classification, weighted by cosine of cell-centre latitude. Each day contributes the mean of four equally weighted origins. The primary endpoint is spatial minus rigid error at 60 minutes. Negative Δ in percentage points (pp) favours spatial motion. Comparisons with persistence and the 30-minute results are secondary. Differences are computed before rounding.

| UTC origin | Lead (min) | Spatial | Rigid | Persistence | Δ rigid (pp) | Δ pers. (pp) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 60 | 12.524% | 12.792% | 14.413% | −0.268 | −1.889 |
| 04:00 | 60 | 13.157% | 13.197% | 14.848% | −0.041 | −1.691 |
| 10:00 | 60 | 14.031% | 14.619% | 16.050% | −0.587 | −2.018 |
| 16:00 | 60 | 11.923% | 11.995% | 14.035% | −0.072 | −2.112 |
| 22:00 | 60 | 10.984% | 11.356% | 12.718% | −0.373 | −1.734 |
| All | 30 | 9.581% | 9.819% | 11.105% | −0.238 | −1.525 |
| 04:00 | 30 | 10.029% | 10.176% | 11.677% | −0.147 | −1.648 |
| 10:00 | 30 | 10.892% | 11.270% | 12.381% | −0.378 | −1.488 |
| 16:00 | 30 | 9.099% | 9.333% | 11.018% | −0.234 | −1.919 |
| 22:00 | 30 | 8.303% | 8.495% | 9.346% | −0.193 | −1.044 |

## Day-level robustness

Win, tie and loss counts are from the spatial predictor’s perspective. The overall median is taken over four-hour daily means. Each hourly median is taken over the same dates at that hour. Corrected and newly wrong fractions refer to the full weighted area scored.

### Rigid translation as benchmark

| UTC origin | Lead (min) | Mean Δ (pp) | Median Δ (pp) | Wins / ties / losses | Corrected | Newly wrong |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 60 | −0.268 | −0.112 | 25 / 1 / 16 | 4.158% | 3.890% |
| 04:00 | 60 | −0.041 | 0.000 | 17 / 8 / 17 | 4.108% | 4.067% |
| 10:00 | 60 | −0.587 | 0.000 | 17 / 8 / 17 | 4.925% | 4.338% |
| 16:00 | 60 | −0.072 | 0.000 | 17 / 11 / 14 | 3.981% | 3.908% |
| 22:00 | 60 | −0.373 | −0.010 | 23 / 7 / 12 | 3.619% | 3.246% |
| All | 30 | −0.238 | −0.175 | 25 / 1 / 16 | 3.159% | 2.921% |
| 04:00 | 30 | −0.147 | −0.000002 | 21 / 8 / 13 | 3.089% | 2.942% |
| 10:00 | 30 | −0.378 | −0.004 | 21 / 8 / 13 | 3.705% | 3.327% |
| 16:00 | 30 | −0.234 | 0.000 | 19 / 11 / 12 | 3.147% | 2.913% |
| 22:00 | 30 | −0.193 | 0.000 | 18 / 9 / 15 | 2.697% | 2.504% |

### Persistence as benchmark

| UTC origin | Lead (min) | Mean Δ (pp) | Median Δ (pp) | Wins / ties / losses | Corrected | Newly wrong |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 60 | −1.889 | −1.288 | 35 / 1 / 6 | 6.701% | 4.812% |
| 04:00 | 60 | −1.691 | −0.180 | 23 / 8 / 11 | 6.939% | 5.248% |
| 10:00 | 60 | −2.018 | −1.318 | 24 / 6 / 12 | 7.022% | 5.003% |
| 16:00 | 60 | −2.112 | −0.255 | 25 / 7 / 10 | 7.024% | 4.912% |
| 22:00 | 60 | −1.734 | −0.717 | 26 / 5 / 11 | 5.819% | 4.085% |
| All | 30 | −1.525 | −1.111 | 36 / 1 / 5 | 5.246% | 3.721% |
| 04:00 | 30 | −1.648 | −0.341 | 26 / 8 / 8 | 5.606% | 3.958% |
| 10:00 | 30 | −1.488 | −0.536 | 25 / 6 / 11 | 5.460% | 3.972% |
| 16:00 | 30 | −1.919 | −0.563 | 30 / 8 / 4 | 5.644% | 3.725% |
| 22:00 | 30 | −1.044 | −0.155 | 25 / 5 / 12 | 4.274% | 3.230% |

## Calendar, coverage and fit diagnostics

We scheduled the 3rd, 10th, 17th and 24th of each month in 2023 at 04:00, 10:00, 16:00 and 22:00 UTC. These dates are disjoint from the 5th and 20th calendar of ET-CM-3. Of 192 origins, 190 had complete input pairs. We published 950 forecast maps before verification. There were 188 complete target pairs. The first absent scan or any unclassified cell on a 176 × 128 extracted frame excluded the whole date at every hour and lead. The same 42 dates contributed to each comparison, above the minimum of 36.

| Excluded date | Origin UTC | Partition | First unavailable slot UTC | Reason |
|---|---|---|---|---|
| 2023-04-10 | 04:00 | targets | 05:00 | Incomplete grid |
| 2023-05-03 | 16:00 | inputs | 16:00 | Absent key |
| 2023-06-10 | 10:00 | targets | 11:00 | Absent key |
| 2023-06-24 | 10:00 | targets | 11:00 | Absent key |
| 2023-09-03 | 04:00 | targets | 05:00 | Incomplete grid |
| 2023-09-10 | 22:00 | inputs | 22:00 | Absent key |

Both incomplete 05:00 scans had zero classified cells across the entire extracted grid. All 336 retained cases (168 origins at two leads) had 10,240 of 10,240 valid test cells. The observed cloudy share ranged from 2.269% to 100.000%. Elapsed time between scan starts was 1800–1800.9 s for +30 minutes and 3600–3601.5 s for +60 minutes. The [archive](../data/balanced/scores.json) and CSV retain every case, including prevalence and joint support.

Among the 168 retained origins, 40 rigid and 446 of 2,016 local fits touched the ±12-cell search boundary. Local fits used the rigid fallback 0 times. Across all 190 published origins including incomplete dates, the corresponding counts were 40 rigid boundary hits, 449 local boundary hits and 0 fallbacks. A boundary hit can indicate a constrained estimate. Apparent image motion also captures changing cloud structure, retrieval changes and projection effects.

## What the replication can establish

The original mean advantage was 0.174 pp on 23 dates at 16:00 UTC. Here the primary mean spans four hours. The separately registered 16:00 row provides the closest comparison. These calendar samples share a year, region and satellite. Some dates are only two days apart across studies. Weather can persist across dates. The four daily forecasts are correlated, and a requirement for complete classification may select particular conditions. Day and night retrievals can differ. This is a descriptive replication on held-out historical observations. We made no significance test or estimate of real-time performance.

## Acquisition order

GitHub timestamps below are UTC on 19 December 2026. They document the project's sequence of access to a public historical archive.

| UTC | Evidence |
|---|---|
| 10:27:28 | Registration [8f9574b](https://github.com/uwarring82/earth-twin/commit/8f9574b99ae3fa3ccb675e3611ec7dca38e790dc) fixed the calendar, coverage, models, scoring, tests and summary rules before the first listing. |
| 10:27:40–10:30:11 | [Input run](https://github.com/uwarring82/earth-twin/actions/runs/50476255062) acquired earlier pairs and generated the maps on that registration. |
| 10:31:08 | Forecast commitment [c3fe8c7](https://github.com/uwarring82/earth-twin/commit/c3fe8c7f0a327c5a697663450c7653bbf3791f20) included the [manifest](../data/balanced/manifest.json), input pairs and forecasts, with no verification files. |
| 10:31:19–10:37:06 | [Target run](https://github.com/uwarring82/earth-twin/actions/runs/50476587587) verified the public forecast revision and reproduced the forecasts using JavaScript and Python before collecting any targets. |
| 10:38:16 | Archive [7adff52](https://github.com/uwarring82/earth-twin/commit/7adff528e65806bd70a9754320d5907947a5cede) saved the first verification data and paired scores. |

The [verification gate](https://github.com/uwarring82/earth-twin/actions/runs/50476587587/job/155749262716) finished at 10:32:14 UTC. The earliest target reader started at 10:32:28. A file transfer ended prematurely in the [04:00 job](https://github.com/uwarring82/earth-twin/actions/runs/50476587587/job/155749519998) after 66 complete source objects. No paired archive files were written for that hour. Under the [registered retry rule](replication-protocol.md), only the [04:00 job](https://github.com/uwarring82/earth-twin/actions/runs/50476587587/job/155750180836) ran again, on the same revision. All 66 nominal slots, object keys and source digests and both logged exclusions matched. The other three artifacts kept their original IDs and digests. On 10 April and 3 September the incomplete second scan meant that the archive retained only that frame of each pair. The two 04:30 source records remain in the logs. The [paired log extracts](../data/balanced/transfer.json) and [regression test](../tests/replication-archive.test.cjs) preserve the comparison.

The [JavaScript replay](../scripts/balanced.cjs) checks the stored bytes. The [independent Python calculation](../tests/balanced_reference.py) regenerates maps, losses, medians, counts and means from the extracted classifications. Manifest SHA-256 is `728789d91eace276c9a45d5fe71047f22728356533b0a723c00f6ee163cc675a`. Score SHA-256 is `6e78653eb50d1974cb301313a69337282c0894e2bbb1f0c07c789dee13f55963`.

### Earlier registrations in this replication

| Calendar | Outcome |
|---|---|
| [ET-CM-4 · 2022](replication-withheld.md) | Retrieved targets. Zero joint support for an eligible forecast withheld the entire comparison. |
| [ET-CM-5 · 2021](repeat-stopped.md) | Metadata check failed on the first input in all four hours. No targets requested. |
| [ET-CM-6 · 2024](multihour-stopped.md) | Partial input coverage prevented a rigid fit. No targets requested. |

All three remain closed without performance estimates. ET-CM-7 used a new, stricter full-grid eligibility rule announced before its acquisition. None of those earlier dates or masks enters this score.
