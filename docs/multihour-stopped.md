# ET-CM-6 · Stopped during the rigid motion fit

**19 December 2026.** The 2024 replication stopped before verification. A partly missing input at the 3 October 22:00 UTC origin failed the [registered](multihour-protocol.md) overlap requirement. No complete forecast manifest was sealed, no target listing or observation was requested, and **there are no performance results**.

## Input coverage

The [input archive](https://github.com/uwarring82/earth-twin/tree/dcd9fc1e0eb9518980a89ef685042846e9490e62/data/multihour) contains 191 of 192 scheduled pairs across 48 dates and four UTC hours. The [3 December 09:30 UTC slot](../data/multihour/inputs-10-2.json) had no matching scan for the 10:00 origin. That gap would exclude the entire date, leaving 47 dates with all four input pairs available. The protocol requires both a minimum of 36 complete input dates and successful fits for all available pairs.

Only one of the 382 archived masks contained missing cells. The [3 October 21:30 UTC scan](../data/multihour/inputs-22-2.json) started at 21:31:17.1 UTC and had 19,986 missing cells out of 22,528. Its 2,542 valid cells precluded the [empty-scan exception](repeat-protocol.md). The origin scan starting at 22:01:17.1 UTC was fully valid.

The rigid fit requires at least 95% overlap over 15,808 fitting positions, or 15,018 valid pairs. Across all 625 allowed integer shifts the maximum was **2,130 pairs (13.47%)**. The [22:00 job](https://github.com/uwarring82/earth-twin/actions/runs/50475772940/job/155746810598) stopped with `Insufficient previous/origin overlap`. The protocol allows no replacement scene or exclusion for this partial scan. The 2024 calendar is closed.

## Audit trail

The [registration](https://github.com/uwarring82/earth-twin/commit/f87d809252805c28cb03054f4983ae2ca30a3636) at 10:21:38 UTC preceded the [input run](https://github.com/uwarring82/earth-twin/actions/runs/50475772940) at 10:22:12–10:24:49 UTC. The [one-time workflow](https://github.com/uwarring82/earth-twin/blob/c864f1f15cfa75081f53021659bfc7ee1e981cdb/.github/workflows/cm6-inputs.yml) produced eight input files and seven prediction files. The [forecast script](../scripts/multihour.cjs) writes a partition only after every fit in it succeeds. The July–December 22:00 prediction file was therefore never written. The seven saved partitions contain 167 origins and 835 maps.

The [offline test](../tests/multihour-stopped.test.cjs) pins SHA-256 digests for the 15 archived files, checks the input gaps and saved map counts, reproduces the failure and independently counts overlap without scoring. Run it from the repository root.

```sh
node --test tests/multihour-stopped.test.cjs
```
