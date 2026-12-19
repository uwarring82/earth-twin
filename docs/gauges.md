# Water surface heights in the lower Chesapeake Bay

The [January 2024 archive](../data/gauges.json) samples an estuary over a single UTC day. Each height describes the water surface at one instrument, in metres above or below the North American Vertical Datum of 1988 (NAVD88). A negative value means the surface was below this reference.

## Spatial and temporal coverage

On 1 January 2024 all four stations supplied all 24 hourly samples. All 96 passed the acceptance rule below. Values in the table are metres relative to NAVD88. The station links open NOAA datum sheets.

| Station | Hourly sample low | Hourly sample high | At 19:00 UTC |
|---|---:|---:|---:|
| [Sewells Point](https://tidesandcurrents.noaa.gov/datums.html?id=8638610) | −0.274 | +0.425 | +0.358 |
| [Kiptopeke](https://tidesandcurrents.noaa.gov/datums.html?id=8632200) | −0.321 | +0.379 | +0.248 |
| [Yorktown USCG Training Center](https://tidesandcurrents.noaa.gov/datums.html?id=8637689) | −0.272 | +0.414 | +0.377 |
| [Windmill Point](https://tidesandcurrents.noaa.gov/datums.html?id=8636580) | −0.197 | +0.268 | +0.266 |

Compare the four traces from 17:00 to 20:00 UTC. Kiptopeke reaches its highest observed sample at 17:00, Sewells Point and Yorktown at 18:00 and Windmill Point at 20:00. This ordering of sampled maxima is directly observable. It is insufficient to infer a wave travel time.

The fifth request, for [Chesapeake Bay Bridge Tunnel](https://tidesandcurrents.noaa.gov/datums.html?id=8638863), returned HTTP 400. The archived response lists supported references and omits NAVD. The published station sheet also has no NAVD88 value. We retained the response under `excluded`. Substituting mean lower low water at just this site would mix vertical references.

## Query and interpretation

The [NOAA CO-OPS API](https://api.tidesandcurrents.noaa.gov/api/prod/) supplies verified hourly heights under `product=hourly_height`. Every request used `datum=NAVD`, `units=metric`, `time_zone=gmt`, and the same UTC day for begin and end. We interpret the GMT labels as UTC at hourly precision. Positions are API metadata for locating the stations. They carry no guarantee of surveyed instrument positions in 2024.

NOAA's [flag dictionary](https://api.tidesandcurrents.noaa.gov/api/prod/responseHelp.html) defines the first hourly flag as inferred and the second as outside expected height limits. The extractor retains both in that order. To qualify, a sample must have a finite height, a nonnegative finite sigma and both flags zero. Sigma describes the spread of one-second samples used for that reading. Datum transfer, instrument bias and drift contribute uncertainties that are absent from this measure.

Each UTC hour has its own slot. A missing row yields a null height and a false validity marker. A flagged value remains available in the archive for audit. The extractor rejects contradictory station IDs, duplicate or off-hour labels, unknown flag encodings and implausible magnitudes. Its 20 m bound is a format check for this Virginia subset. The sample time and the later archive retrieval time are stored separately. An hourly point has no implied temporal support extending to the next reading.

Water level combines tidal and other influences. These measurements do not identify their separate contributions. Hourly sampling can miss extrema. A shared datum permits reporting each station's height on a common scale. Spatial interpolation across a coastline or inference of currents would require much more information. Never subtract the global relief, SRTM or local tidal datum from these values to infer depth. The satellite cloud scenes and gauges sample different physical quantities at different times, even on a shared calendar day. They cannot establish a causal relationship.

## Cross-check of the original 2016 record

On 19 December 2026 the [acquisition run](https://github.com/uwarring82/earth-twin/actions/runs/50468005833) retrieved the Sewells Point record for 1 January 2016 from NOAA CO-OPS. All 24 timestamp labels, heights, sigma values and pairs of flags agreed exactly at the published precision with the original [hourly CSV excerpt](water.md). The extractor checked the station code and rejected coordinate differences above 0.001° per axis against the archived marker. This is a coarse check of station identity. The comparison confirms faithful data transfer. The two sources ultimately describe the same instrument, so agreement tells us nothing about its absolute accuracy.

## Reproduction and credit

Credit NOAA Center for Operational Oceanographic Products and Services, [CO-OPS Water Level Data](https://doi.org/10.25921/dt9g-2p60). This DOI identifies the collection. [NOAA's public domain guidance](https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright) covers federal data in the United States. NOAA has not endorsed this analysis. The replay is unsuitable for navigation or flood warnings.

The [extractor](../scripts/acquire_gauges.py) records the exact request URL, response text, SHA-256 digest and UTC retrieval timestamp for each station. The [tests](../tests/gauges.test.cjs) independently parse the responses, including the earlier record, and check offline reconstruction. Run these commands in the repository root.

```sh
node --test tests/gauges.test.cjs
work=$(mktemp -d)
python3 scripts/acquire_gauges.py --replay data/gauges.json --output "$work/replay.json"
cmp data/gauges.json "$work/replay.json"
```

For a new acquisition use `python3 scripts/acquire_gauges.py --output "$work/fresh.json"`. A new retrieval timestamp is expected. Compare the station IDs, metadata, accepted and excluded hours, values and flags before considering any update. Preserve earlier versions if NOAA revises the series.
