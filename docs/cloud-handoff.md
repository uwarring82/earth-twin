# Cloud-motion handoff · Earth Twin 0.4.0 · 19 December 2026

**ET-CM-2 is complete.** Start with the [dated results and public chronology](cloud-results.md), [original design](cloud-protocol.md) and [registered repeat](cloud-protocol-2.md). ET-CM-1 remains closed without a score following the missing February input. Preserve both records. All ET-CM-2 target dates, including 8 January, have been seen.

## Reproduce the result offline

Use Node.js 22+ and Python 3.10+ from the repository root or extracted research package. The first pair of commands needs only the input partition and committed predictions. The next pair checks the results. The final two commands include the wider project checks and rebuild the portable archive.

```sh
node scripts/holdout.cjs verify-seal
python3 tests/motion_reference.py --predictions
node scripts/holdout.cjs verify
python3 tests/motion_reference.py
python3 scripts/check.py
python3 scripts/release.py
```

The [input masks](../data/motion-inputs.json) and [target masks](../data/motion-targets.json) retain 22 and 24 scenes respectively. They include file identifiers, source and mask digests, quality counts, scan windows and the projection. The original NetCDF files remain in NOAA's archive. The [scene reader](../scripts/motion_acquire.py) and [availability wrapper](../scripts/holdout_acquire.py) implement extraction. The single-use [input](https://github.com/uwarring82/earth-twin/blob/143798200ef52cc8b374c41e169898bb93dbf5d3/.github/workflows/cm2-inputs.yml) and [verification](https://github.com/uwarring82/earth-twin/blob/8956101e7a94d21e038ba87941eba66a91947ac6/.github/workflows/cm2-targets.yml) workflows remain accessible in history. Normal checks read only the archived files. Any later source audit should use a separate directory and record revisions without replacing the original files.

- [Predictions](../data/motion-predictions.json) bind the registration and input bytes to each map. The SHA-256 at [commit d9c5bc7](https://github.com/uwarring82/earth-twin/commit/d9c5bc7d3fa93a0ffa920d08e7cb3e64233ec258) is `fb2e5d82d634570a3c4fa2553adb166e6ae87f92e3620805be1f9984c0478c6f`.
- [Scores](../data/motion-scores.json) bind the predictions and targets to each result. Expected mean differences are −1.014974908 pp at 60 minutes and −1.771304205 pp at 30 minutes. The [Python reference](../tests/motion_reference.py) checks the fitted shifts, masks and scores independently of the JavaScript implementation.
- In the [explorer](https://uwarring82.github.io/earth-twin/#motion), compare 8 June with 8 November at 60 minutes. Check the August tie. Change lead, turn off the error colours and use the same probe across all three maps. **Export both leads** includes all 22 rows. Errors are fractions in the CSV and percentages on screen. Δ uses percentage points in both. The [display test](../tests/motion-panel.test.cjs) checks every reconstructed cell against the committed maps.

## Follow-up

The experiment proposed below is now complete. See the [ET-CM-3 handoff](spatial-handoff.md) and [results](spatial-results.md).

Four estimates reached the eastward search limit. A useful next question is whether spatially varying motion improves on a single translation when parts of the scene move differently. Evaluate such a change on synthetic or explicitly designated development scenes first. Keep the current method and persistence as comparators. Register a new identifier, untouched dates, search limits, a common interior large enough for all shifts, missing-data policy and primary contrast before acquisition. Publish the maps before target access. Report all retained days and preserve failures. If the goal is operational forecasting, separately record actual data availability and issue times before the target observations.

[ET-TIDE-1](verify-tides.md) remains separate. Verification opens on **1 February 2027 UTC**. The cloud workflow does not acquire any verifying water levels.
