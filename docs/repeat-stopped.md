# ET-CM-5 · Stopped on the source metadata check

**19 December 2026.** The [registration](https://github.com/uwarring82/earth-twin/commit/f8c4b0376761735883f1977916587ecbdef8d36c) at 10:18:47 UTC preceded the [input run](https://github.com/uwarring82/earth-twin/actions/runs/50475456872) at 10:18:57–10:20:06 UTC. The [one-time job](https://github.com/uwarring82/earth-twin/blob/f88d2350ef0d1932c2253a43a8781a96882bc562/.github/workflows/cm5-inputs.yml) verified the registered code and passed the synthetic tests. All four collectors then failed on their first input scene on 3 January 2021.

| Origin UTC | Rejected slot UTC | Job log |
|---|---|---|
| 04:00 | 03:30 | [04](https://github.com/uwarring82/earth-twin/actions/runs/50475456872/job/155745903823) |
| 10:00 | 09:30 | [10](https://github.com/uwarring82/earth-twin/actions/runs/50475456872/job/155745903820) |
| 16:00 | 15:30 | [16](https://github.com/uwarring82/earth-twin/actions/runs/50475456872/job/155745903824) |
| 22:00 | 21:30 | [22](https://github.com/uwarring82/earth-twin/actions/runs/50475456872/job/155745903826) |

The [reader](../scripts/motion_acquire.py) stopped after validating scene times and before sampling BCM and DQF. Its combined check reported “Unexpected source grid, detector indices or flag definitions”. The logs cannot identify which field differed from the [anchor](../data/sky.json). It would be unjustified to infer a specific cause or to claim the scenes were physically unusable.

Under the [frozen protocol](repeat-protocol.md), metadata disagreement stops the comparison. The four source objects were accessed, no mask pair or forecast was emitted, and no verification listing or target was requested. There are **no performance results**. Keep the 2021 calendar closed. Do not waive the check, reinterpret this as a missing or empty scan, or combine this attempt with any other study. The earlier [ET-CM-4 coverage failure](replication-withheld.md) remains separate.
