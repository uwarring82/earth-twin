# Spatial cloud-motion handoff · Earth Twin 0.5.0 · 19 December 2026

The [four-hour replication](replication-handoff.md) follows this study and preserves its results separately.

**ET-CM-3 is complete.** The [results and acquisition chronology](spatial-results.md) describe all 23 retained dates and the March exclusion. Preserve the [protocol](spatial-protocol.md), the [public predictions](https://github.com/uwarring82/earth-twin/commit/c3c4da05d36423a5c49272fec621c238462ad920) and the [first verification archive](https://github.com/uwarring82/earth-twin/commit/189724d802805233acd4f4b3371df9fb8098c90d). All 24 requested dates are now considered seen. Do not treat them as fresh holdouts.

## Reproduce the comparison offline

Use Node.js 22+ and Python 3.10+ from the project root or extracted [research package](https://uwarring82.github.io/earth-twin/Earth-Twin-0.5.0.zip). No network access or packages are required. The first two commands use only the inputs, the frozen files and the committed forecasts. Next, verify scores in both implementations. The last two commands check and package the entire observatory.

```sh
node scripts/spatial.cjs verify-seal
python3 tests/spatial_reference.py --predictions
node scripts/spatial.cjs verify
python3 tests/spatial_reference.py
python3 scripts/check.py
python3 scripts/release.py
```

Expect 115 forecast maps. At 60 minutes the signed differences are −0.173904316 pp against rigid translation and −2.484937332 pp against persistence. At 30 minutes they are −0.029042321 pp and −2.318933473 pp, respectively. Check the original file hashes in the [archive test](../tests/spatial-archive.test.cjs), which also verifies all 471,040 displayed cell comparisons and all 46 exported rows.

| File | Contents |
|---|---|
| [Inputs](../data/spatial-inputs.json) | Earlier masks, scan intervals, original NOAA object URLs, digests and quality counts. |
| [Predictions](../data/spatial-predictions.json) | Registration and input digests, fit vectors, local support and all forecast masks. The field named mask in each lead is rigid. The spatial field is the local forecast. Persistence is shared across leads. |
| [Targets](../data/spatial-targets.json) | Later masks and provenance in the same grid and coding. |
| [Scores](../data/spatial-scores.json) | Common support, lead intervals, losses as fractions and signed differences in percentage points. |

The [input](https://github.com/uwarring82/earth-twin/blob/170a0f716ac9d06bed7c9bb395ce34aedc9b5897/.github/workflows/cm3-inputs.yml) and [target](https://github.com/uwarring82/earth-twin/blob/90f68f00b4e0b3454a3ea99493f90a9956d666c9/.github/workflows/cm3-targets.yml) jobs are preserved in history. Normal checks read the committed data. For an independent source audit, fetch original objects into a separate directory, verify NetCDF digests and reproject them using the [scene reader](../scripts/motion_acquire.py) and [partition wrapper](../scripts/spatial_acquire.py). Preserve existing bytes and record any source revision.

## Review and next question

In the [spatial explorer](https://uwarring82.github.io/earth-twin/#spatial), compare 20 October and 5 December at 60 minutes. Select 5 November and change the benchmark to see why the comparison changes sign. Switch off error colours to inspect raw masks. Arrows always represent one nominal 30-minute step. Use a map click or the arrow keys to inspect a common cell. The [earlier rigid experiment](cloud-handoff.md) retains its own 2024 dates and results.

The primary mean narrowly favoured local motion, yet rigid translation won twice as many dates. Keep both predictors available. A useful next test would replicate the **unchanged** three methods on an independent calendar with more dates and several UTC hours. Define the date and hour weighting, pairing and minimum coverage before any access. If measuring robustness, preregister a day-level statistic alongside the mean. Keep development examples separate and publish the prediction maps before accessing targets. An operational test would also need source delivery timestamps and real issue deadlines.

[ET-TIDE-1](verify-tides.md) remains independent. Verification opens on **1 February 2027 UTC**. The spatial experiment does not obtain verifying tide observations.
