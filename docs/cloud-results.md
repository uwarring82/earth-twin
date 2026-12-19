# Does moving the last cloud mask beat keeping it fixed?

**ET-CM-2 · Chesapeake Bay · historical holdout · 19 December 2026**

At one hour, translating the cloud pattern reduced mean disagreement with GOES-16 by **1.015 percentage points** over 11 dates. The largest gain was 6.922 points on 8 November. The largest loss was 8.078 points on 8 June. The mean advantage conceals substantial variation across dates.

[Inspect the three maps](https://uwarring82.github.io/earth-twin/#motion) · [Registered design](cloud-protocol.md) · [Repeat and missing-data rules](cloud-protocol-2.md) · [All scores](../data/motion-scores.json) · [Reproduction and handoff](cloud-handoff.md)

## Comparison with persistence

Each entry is a mean over dates. Error is the cosine-latitude-weighted share of common valid cells where the forecast differs from the later satellite classification. Δ is motion error minus persistence error in percentage points. Negative values favour motion. The last two columns give the shares of the **entire** weighted grid where moving the mask fixed an error or introduced one, respectively.

| Lead | Motion | Persistence | Δ (pp) | Motion better / tied / worse | Corrected | Newly wrong |
|---|---:|---:|---:|---:|---:|---:|
| **60 min, primary** | **15.053%** | **16.068%** | **−1.015** | **5 / 4 / 2** | 7.414% | 6.399% |
| 30 min, secondary | 10.897% | 12.668% | −1.771 | 5 / 4 / 2 | 6.197% | 4.425% |

The inputs were the nominal 15:30 and 16:00 UTC [GOES-16 ABI clear sky masks](https://doi.org/10.7289/V5SF2TGP). A search over 625 integer shifts found the best match from the earlier to the later mask. We moved the 16:00 mask by that shift once for 16:30 and twice for 17:00. Both predictions used only the two inputs. Persistence copied the 16:00 mask at both leads. No forecast was updated at 16:30. The scan starts were 1,800 s and 3,600 s apart from the origin, except for 3,600.1 s at the longer lead in March.

All 12 dates had both target scans. **8 January** had no matching 16:00 input in the registered window, so both leads were excluded. The 11 remaining dates exceeded the minimum of ten. Both methods scored on the same 10,240 of 10,240 interior cells in every case, giving 112,640 valid cells per lead. Each date has equal weight. The spatial samples are correlated and provide no basis for treating 112,640 cells as independent trials.

## Every paired date

Shifts are grid cells per nominal 30 minutes. Positive x points east and positive y south. Each error column is a percentage. Differences are computed before rounding.

| Date in 2024 | (x, y) | Motion 60 | Fixed 60 | Δ 60 (pp) | Motion 30 | Fixed 30 | Δ 30 (pp) |
|---|---:|---:|---:|---:|---:|---:|---:|
| 8 Feb | (12, 7) | 33.870 | 40.609 | −6.738 | 19.127 | 24.510 | −5.384 |
| 8 Mar | (2, -3) | 11.615 | 12.367 | −0.752 | 10.262 | 10.741 | −0.479 |
| 8 Apr | (0, 0) | 2.502 | 2.502 | 0.000 | 3.080 | 3.080 | 0.000 |
| 8 May | (12, 2) | 29.730 | 35.027 | −5.296 | 17.930 | 27.750 | −9.821 |
| 8 Jun | (12, 9) | 23.480 | 15.402 | +8.078 | 18.574 | 16.083 | +2.491 |
| 8 Jul | (7, 0) | 12.671 | 11.439 | +1.231 | 10.104 | 9.899 | +0.206 |
| 8 Aug | (0, 0) | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 |
| 8 Sep | (12, -8) | 6.647 | 7.412 | −0.765 | 4.512 | 6.471 | −1.959 |
| 8 Oct | (0, 0) | 5.860 | 5.860 | 0.000 | 4.920 | 4.920 | 0.000 |
| 8 Nov | (9, 1) | 28.483 | 35.405 | −6.922 | 22.976 | 27.514 | −4.538 |
| 8 Dec | (0, 0) | 10.721 | 10.721 | 0.000 | 8.380 | 8.380 | 0.000 |

The four ties all came from a fitted shift of zero, so the maps coincide. On 8 August all scored cells were classified cloudy and both losses were zero. Four fits reached the eastern search limit of 12 cells. One of them produced the largest loss. A boundary hit alone does not establish that a larger translation would help.

The score measures agreement with a binary retrieval that includes probable classifications. It inherits retrieval uncertainty, scan timing and cloud parallax. One rigid translation cannot represent formation, dissipation, deformation or different motions at different heights. These cases cover one region and one nominal hour on a fixed calendar. The study cannot establish prospective skill or quantify delivery latency. No significance test was registered or performed.

## What was frozen and when

All times below are UTC on 19 December 2026. GitHub commit records and Actions runs document project order. They are an audit trail for a public historical archive. They cannot establish that the source scenes were unavailable to others.

| UTC | Public record | Outcome |
|---|---|---|
| 09:19:47 | [ET-CM-1 design and code](https://github.com/uwarring82/earth-twin/blob/4a5908d3aa25d74c458544de6aca5cc03a8a8d74/docs/cloud-protocol.md) | Required complete coverage on the 15th of each month. |
| 09:20:11–09:20:37 | [First input run](https://github.com/uwarring82/earth-twin/actions/runs/50470080290) | Read the January pair. No matching 15 February 15:30 scan. ET-CM-1 ended without target access or a score. |
| 09:22:53 | [ET-CM-2 registration](https://github.com/uwarring82/earth-twin/blob/d71a9ca36409d97473a5663addd226e316f3a7f9/docs/cloud-protocol-2.md) | Moved every date seven days earlier before inspecting the new sample. Defined absence, pairing and minimum coverage. Kept the estimator, comparator, region, leads and scoring rules. |
| 09:23:09–09:23:33 | [Input run](https://github.com/uwarring82/earth-twin/actions/runs/50470358779) | Acquired 11 complete pairs and recorded the January gap. |
| 09:23:52 | [Forecast commitment](https://github.com/uwarring82/earth-twin/commit/d9c5bc7d3fa93a0ffa920d08e7cb3e64233ec258) | Published the inputs, shifts, 22 motion maps and 11 persistence maps before requesting targets. |
| 09:24:16–09:24:46 | [Target run](https://github.com/uwarring82/earth-twin/actions/runs/50470458428) | [Pinned checkout and checks](https://github.com/uwarring82/earth-twin/blob/8956101e7a94d21e038ba87941eba66a91947ac6/.github/workflows/cm2-targets.yml) verified hashes and independently regenerated forecasts before retrieving any targets. Acquired both leads for 12 dates and scored all eligible pairs. |
| 09:25:14 | [Verification archive](https://github.com/uwarring82/earth-twin/commit/e8095a24083c19346ccbb0f038b11180c02f9358) | Preserved target masks, metadata, exclusions, daily results and both aggregates. |

The [independent Python calculation](../tests/motion_reference.py) reproduced all 11 fitted shifts, all 33 prediction maps and the 22 paired comparisons, including both summaries. The check starts from the extracted masks. It does not independently validate the satellite retrieval or the original projection.
