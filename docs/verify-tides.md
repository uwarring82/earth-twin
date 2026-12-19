# ET-TIDE-1 · Manual verification handoff

The [prospective protocol](forecast.md) is frozen. Keep that document and its [collector](../scripts/freeze_tides.py) byte-for-byte unchanged. No verification data were retrieved for this release. The comparison concerns NOAA’s astronomical tide predictions versus constant persistence, both evaluated against observed heights. It cannot establish general forecast skill or inform navigation.

## Audit trail

| Event on 19 December 2026 | UTC | Evidence |
|---|---|---|
| Protocol committed | 08:59:04 | [603e5e9](https://github.com/uwarring82/earth-twin/commit/603e5e9c08b07cc3e7534bb305f8ce48eab61739) |
| Baselines issued | 08:59:18 | [Actions run 50468092529](https://github.com/uwarring82/earth-twin/actions/runs/50468092529) |
| Forecast archived | 08:59:46 | [f26cde0](https://github.com/uwarring82/earth-twin/commit/f26cde077245aac5530a817a585c14b59d1c8621) |

The latest available preliminary Sewells Point measurement was **+0.444 m NAVD88** at 08:48 UTC, 678 seconds old at issuance. Its one-second sample standard deviation was 0.008 m and the four fields in the NOAA flag string were zero. The frozen astronomical predictions run from 00:00 through 23:00 UTC on 20 December 2026 at hourly spacing. Lead times span 15 h 00 min 42 s to 38 h 00 min 42 s.

The [archived JSON](../data/forecast.json) SHA-256 digest is `0a173208153b7f06e01e1a6af7f9095fa9c51fbbfd3ddf2e387ab74bf029c295`. The [scorer](../scripts/score_tides.py) pins that digest. The archive embeds both NOAA responses, with separate digests. The issue time is the runner timestamp of the last retrieval. The public commits provide an independent record of sequence. Neither is a trusted timestamping service.

## Before scoring

Run these offline checks from the repository root with Python 3.10+ and Node.js 22+.

```sh
python3 scripts/freeze_tides.py --verify
node --test tests/forecast.test.cjs
```

The tests use synthetic targets for arithmetic and missing-data checks. The archived forecast test checks the actual issued file. No test queries NOAA. If the hashes disagree, recover the original issue record and investigate before scoring.

## On or after 1 February 2027 UTC

1. Check the repository for earlier attempts. If an accepted score exists, preserve it as primary and stop. Record the scorer commit, execution date and operator in a dated note.
2. From the repository root run `python3 scripts/score_tides.py` once. The command needs network access to NOAA. There is no timer, issue-time override or fallback to preliminary data. The UTC clock gate precedes all network calls.
3. Preserve the generated `verify-tide-YYYYMMDDTHHMMSSZ.json` in the repository with the note, even if the status is `withheld`. The script refuses to overwrite an existing attempt of the same name. A network failure may have only an error message. A successful response includes the raw record. If the [verified hourly product](https://api.tidesandcurrents.noaa.gov/api/prod/) is unavailable or fails the protocol, document the reason and wait for an eligible release. Keep all earlier attempts.
4. For the first `accepted` record, check all 24 timestamps, station, datum, flags and sigma independently against the raw body. Recompute the two error series in metres as prediction minus observation. The primary difference is the sum of absolute tide errors minus the sum of absolute persistence errors, divided by 24. The saved numerator and denominator preserve this contrast without rounding. Negative favours tide, positive favours persistence. Confirm the reported means and RMS values. Publish the outcome even if unfavourable. Document subsequent revisions separately.

The verification cutoff leaves a month after the end of December for NOAA's monthly checks. Availability remains uncertain. Each baseline receives the same 24 verified targets. Replacing a flagged hour, shifting the clock to align extrema or removing a bias would constitute a different experiment.
