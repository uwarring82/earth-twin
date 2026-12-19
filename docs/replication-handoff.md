# Four-hour cloud replication handoff · Earth Twin 0.6.0 · 19 December 2026

**ET-CM-7 is complete.** Start with the [results and audit trail](replication-results.md) and [registered protocol](balanced-protocol.md). Treat all 48 scheduled 2023 dates, including incomplete dates, as seen. Keep the [ET-CM-3 comparison](spatial-results.md) separate. The [ET-TIDE-1 water-level study](verify-tides.md) remains independent, with verification opening on 1 February 2027 UTC.

## Preserve the three stopped studies

- [ET-CM-4](replication-withheld.md) has a public forecast commitment and a coverage record. Keep the 2022 sample unscored. Run `python3 scripts/replication_support.py` for the offline audit. The original 10 April failure must reproduce. Do not apply a later empty-frame rule to this sample.
- [ET-CM-5](repeat-stopped.md) stopped on the first input in each 2021 partition. No target access occurred. Preserve the metadata gate and the registration. The logs record a combined source metadata check. Do not recycle any calendar from these attempts.
- [ET-CM-6](multihour-stopped.md) stopped on input overlap in 2024. The archive retains all inputs and the seven completed prediction partitions. There are no targets or scores.

## Offline verification

From the repository root or the extracted [research package](https://uwarring82.github.io/earth-twin/Earth-Twin-0.6.0.zip), use Python 3.10+ and Node.js 22+. No network access or packages are needed for replay. To verify the published forecasts before opening the targets, use the following two commands. They read the original inputs and frozen forecasts without opening the ET-CM-7 target or result files.

```sh
node scripts/balanced.cjs verify-seal
python3 tests/balanced_reference.py --predictions
```

Expect 190 available forecast origins, 950 maps, 46 complete input dates and manifest SHA-256 `728789d91eace276c9a45d5fe71047f22728356533b0a723c00f6ee163cc675a`. The two independent calculations reproduce the rigid and spatial fits, all five maps per origin and input digests.

To replay the frozen verification, run the following. The JavaScript command checks byte equality of the regenerated score file. Python computes weighted errors directly, checks the calendar and compares all contrasts, counts and medians. The project checks repeat both replays, verify earlier experiments and test the interface and CSV. The last command builds the portable research package.

```sh
node scripts/balanced.cjs verify
python3 tests/balanced_reference.py
python3 scripts/check.py
python3 scripts/release.py
```

## How to read the archive

The [replication directory](https://github.com/uwarring82/earth-twin/tree/main/data/balanced) groups data by stage, nominal UTC origin and half-year. For example, `predictions-04-2.json` holds the 04:00 UTC origins from July through December. The [manifest](../data/balanced/manifest.json) binds all 16 input and forecast files and the frozen implementation. The [scores](../data/balanced/scores.json) bind the manifest and all eight target files. The [archive test](../tests/replication-archive.test.cjs) pins the original manifest and score digests.

- Inputs and targets each retain pairs of GOES-16 scan windows with source URLs, NetCDF digests, quality counts and the 176 × 128 mask. The source NetCDF files remain in NOAA's archive. An offline replay starts from the extracted masks. It cannot establish that the source files or archive availability have stayed unchanged.
- Predictions retain the 12 fitted local vectors, global fit and five 128 × 80 maps. Within each lead, `mask` is rigid and `spatial` is the local forecast. The persistence plane applies to both leads. At each origin the algorithms see only the preceding and latest input scans.
- Scores include each retained origin, the four-hour daily mean, the mean for each UTC hour and the overall result. CSV losses are fractions. Signed differences are spatial minus the benchmark in percentage points. The calendar rounds display values. Use the archive or export for numerical checks.
- The [input job definition](https://github.com/uwarring82/earth-twin/blob/2c0d34cdac609057d92873f780776a4b2ba090f8/.github/workflows/cm7-inputs.yml) and [target job definition](https://github.com/uwarring82/earth-twin/blob/211a06c8cab990163edbe4f8a55886dffc1363e2/.github/workflows/cm7-targets.yml) remain in history. Normal builds make no archive requests. For an independent source audit, fetch original objects in a separate directory, compare digests and repeat sampling with the pinned reader and dependencies. Keep the original archive intact.

## Review and next question

Open the [replication explorer](https://uwarring82.github.io/earth-twin/#replication). Inspect the primary spatial-minus-rigid comparison before changing lead or benchmark. Compare the 16:00 UTC row with the other hours. Switch calendar quarters, select a date and hour, inspect the common support and export both leads. The [earlier maps](https://uwarring82.github.io/earth-twin/#spatial) remain available for the separate 2023 sample.

For a new study, freeze a new identifier and unused calendar before requesting any listing. Keep both benchmarks. A defensible next question is whether the hour-specific contrasts recur on a second untouched calendar. Prespecify how the four hours will be compared and how missing or uninformative scenes will be reported. Retain the full original comparison regardless of any exploratory work. Use separate development data for any changes to the predictor. These historical checks do not establish prospective forecast skill.
