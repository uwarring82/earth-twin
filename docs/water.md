# Water surface at Sewells Point, Virginia

At **19:00 UTC on 1 January 2016**, NOAA station **8638610** recorded a water surface **0.354 m above NAVD88**. The quantity is local height relative to the North American Vertical Datum of 1988. It includes tidal and other influences. A single record cannot separate them. Negative heights indicate water below the reference surface.

The [24 observations](../data/water.json) cover the same UTC date as the [Alamosa irradiance record](observations.md). The stations are approximately 2,600 km apart. Coincident labels provide a common clock only. The solar record uses one-minute means ending on the displayed label. The water product gives hourly sample labels.

| UTC label | Water level in m NAVD88 | Sigma in m | I, L |
| --- | ---: | ---: | --- |
| 01:00 | −0.119 | 0.001 | 0, 0 |
| 07:00 | +0.470 | 0.005 | 0, 0 |
| 19:00 | +0.354 | 0.002 | 0, 0 |
| 23:00 | −0.093 | 0.002 | 0, 0 |

The lowest and highest **hourly samples** differ by 0.589 m. Extrema between samples remain unknown. No tide prediction, global sea level, depth, long-term trend or flooding inference follows. Do not combine these heights with an elevation grid without a local vertical reference transformation, compatible epoch, shoreline resolution and an uncertainty budget.

## Time, quality and location

The [CO-OPS product guide](https://api.tidesandcurrents.noaa.gov/api/prod/) identifies `hourly_height` as verified hourly water levels. The archive uses metric values in the NAVD frame with GMT labels. We display these as UTC to minute resolution. The [station datum sheet](https://tidesandcurrents.noaa.gov/datums.html?epoch=0&id=8638610&name=Sewells+&units=1) and [NOAA benchmark record](https://tidesandcurrents.noaa.gov/benchmarks/8638610.html) establish the NAVD88 tie. No shift to a tidal datum is applied.

The [National Data Buoy Center](https://www.ndbc.noaa.gov/station_page.php?station=swpv2) locates this [NOAA gauge](https://tidesandcurrents.noaa.gov/stationhome.html?id=8638610) at 36.943° N, 76.329° W. These rounded coordinates locate a marker. A survey-grade historical position is unavailable here.

The [flag dictionary](https://api.tidesandcurrents.noaa.gov/api/prod/responseHelp.html) defines I as inferred and L as exceeding an expected height limit. All 24 samples have I=L=0. Sigma captures the spread of the one-second samples used for that height. Absolute calibration, drift and datum uncertainty remain unknown.

[Water.at](../src/water.js) returns only the observation in the selected UTC hour. At 19:59 the 19:00 observation is 59 minutes old. At 20:00 the next value applies. Missing or flagged hours and dates outside the archive return null. An older sample never fills a gap. [Tests](../tests/water.test.cjs) verify all 1,440 minute selections, changed input, missing hours, flags and signed extrema.

## Provenance and reproduction

Credit the NOAA Center for Operational Oceanographic Products and Services (CO-OPS), 2018, *CO-OPS Water Level Data from the Coastal Tide Gauge and Great Lake Water Level Network of the United States and US Territories*, NOAA National Centers for Environmental Information, [doi:10.25921/dt9g-2p60](https://doi.org/10.25921/dt9g-2p60). Consulted 18 December 2026. This is the collection DOI. NOAA federal data are [public domain in the US](https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright). No warranty or endorsement is implied. This replay is unsuitable for navigation or safety decisions.

The raw numerical record came from a [pinned annual CSV](https://github.com/dossgollin-lab/climate-risk-management-reference/blob/470925321b546237c0f45ca17cf619fe458afdc1/notebooks/data/8638610/tidesandcurrents-8638610-2016-NAVD-GMT-metric.csv) whose [source note](https://github.com/dossgollin-lab/climate-risk-management-reference/blob/470925321b546237c0f45ca17cf619fe458afdc1/notebooks/data/8638610/README.md) identifies NOAA, station, datum, clock and interval. A [second teaching copy](https://github.com/CEVE-421-521/lab-02/blob/19a3668c9f6d8ff7d2f437712a0ccd94da07dedb/data/tidesandcurrents-8638610-2016-NAVD-GMT-metric.csv) contains the same 293,772 bytes. These copies may share a common origin. The original 0.2.0 archive preserves the status at extraction on 18 December 2026. A [direct NOAA comparison](gauges.md) on 19 December 2026 matched all 24 UTC labels, heights, sigma values and flag pairs. The retained JSON response and digest are under `comparison` in [gauges.json](../data/gauges.json). The original mirror bytes remain unchanged.

The extract embeds lines 1–25, including header and final LF, with SHA-256 for the excerpt and complete annual source. The offline test parses these exact bytes. Run from the project root.

```sh
node --test tests/water.test.cjs
```

With a network connection, reconstruct the extract and separately compare all timestamps, levels, sigma values and flags against NOAA.

```sh
work=$(mktemp -d)
curl -fsSL "$(node -p "require('./data/water.json').mirror")" -o "$work/annual.csv"
node scripts/water-import.cjs "$work/annual.csv" > "$work/derived.json"
cmp "$work/derived.json" data/water.json
curl -fsSL "$(node -p "require('./data/water.json').api_request")" -o "$work/day.csv"
node scripts/water-import.cjs --compare-day "$work/day.csv"
```

Investigate any mismatch, including datum changes or revised flags, before using a new archive revision. Retain the original day as a separate version.
