# ET-CM-4 · Verification withheld for insufficient common coverage

**19 December 2026.** The 10 April 2022 forecast issued from the nominal 04:00 UTC origin had **zero of 10,240 valid test cells at +60 minutes**. The [frozen protocol](replication-protocol.md) required at least 9,728 for every retained origin and lead. The coverage requirement failed. ET-CM-4 therefore has no registered performance estimate for any model, hour or lead. No comparison can be drawn from it.

## Availability and coverage

The study scheduled four UTC origins on 48 dates in 2022. The archive yielded 191 complete input pairs, enough to commit 955 forecast maps. Of 192 scheduled verification pairs, 189 were complete. Four absent slots affected three dates. Each date with any absent slot was excluded from both leads at all four hours as specified in advance.

| Date | Origin UTC | First missing slot in each affected partition |
|---|---|---|
| 24 May 2022 | 16:00 | 15:30 input and 16:30 target |
| 3 September 2022 | 10:00 | 11:00 target |
| 24 December 2022 | 10:00 | 11:00 target |

The resulting **45 complete dates** exceeded the minimum of 36. They contributed 360 scheduled checks of the common mask across satellite, spatial motion, rigid translation and persistence. In 359 cases all 10,240 cells were valid. The remaining case failed the coverage requirement.

The [10 April scene](https://noaa-goes16.s3.amazonaws.com/ABI-L2-ACMC/2022/100/05/OR_ABI-L2-ACMC-M6_G16_s20221000501171_e20221000503544_c20221000505037.nc) existed and ran from 05:01:17.1 to 05:03:54.4 UTC. All 22,528 samples in the Chesapeake extraction had the reader's masked quality value −1, encoded as missing class 9. This includes every interior cell. The [reader](../scripts/acquire_clouds.py) fills masked quality values with −1. The stored count alone does not establish a physical cause. The protocol permits exclusion for an absent matching scan. It requires withholding when a retrieved scene yields insufficient joint coverage. Deleting 10 April or substituting a neighbouring scan would change the design.

A second all-missing 05:00 extraction occurred on 3 September. That date was already ineligible because its 11:00 scan was absent. Its coverage remains visible in the [support record](../data/replication/support.json). All 48 dates must be treated as previously seen in subsequent studies.

## Public chronology

Times below are UTC on 19 December 2026. The GitHub records describe the project's acquisition order for a public historical archive.

| UTC | Event |
|---|---|
| 10:07:05 | [Registration 1039f80](https://github.com/uwarring82/earth-twin/commit/1039f806d7b3634e757e847f48d0a273ebe75ad2) fixed the calendar, unchanged models, weighting and withholding rules before acquisition. |
| 10:07:43–10:09:55 | [Input run](https://github.com/uwarring82/earth-twin/actions/runs/50474409512) acquired the earlier masks and generated the forecasts. |
| 10:10:49 | [Forecast commitment 5973e9b](https://github.com/uwarring82/earth-twin/commit/5973e9b5f1dfb39972772587a3df8c615c17023a) preserved the registration, input and prediction digests in the [manifest](../data/replication/manifest.json). |
| 10:11:07–10:13:40 | [Target run](https://github.com/uwarring82/earth-twin/actions/runs/50474729322) used a [separate workflow](https://github.com/uwarring82/earth-twin/blob/d5ec8d9bce1a0dd6d760665222fba56fec96e51f/.github/workflows/cm4-targets.yml) that verified the pinned forecast revision with JavaScript and Python before collecting the verification pairs. |

## Offline audit

From the repository root or extracted research package, run the [coverage audit](../scripts/replication_support.py) with Python 3.10 or later.

```sh
python3 scripts/replication_support.py
```

This post-acquisition audit verifies the pinned manifest, frozen source files, the eight files in each data partition and the saved coverage record. It checks mask validity without calculating errors. A null count means that an input or target pair was absent. A zero count means both pairs existed and shared no valid cells. The audit requires the original zero-support failure and refuses any ET-CM-4 scores file.

Preserve the frozen design, all partitions and this withheld result. A new replication requires a separately registered design and untouched dates. Do not pool any part of ET-CM-4 with a later comparison.
