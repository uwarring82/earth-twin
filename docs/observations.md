# A winter day at Alamosa

How much direct sunlight reaches a horizontal surface when the Sun is low?
At 19:00 UTC on 1 January 2016, the Alamosa station reported 1,075.1 W/m²
normal to the beam. At the modelled elevation of 29.275°, only 525.7 W/m²
projects onto the horizontal plane. Add the measured diffuse 59.1 W/m² and
the sum is 584.8 W/m². A separate global measurement gives 579.1 W/m².
The signed difference is **−5.7 W/m²**.

## What was measured

[NOAA Global Monitoring Laboratory](https://gml.noaa.gov/grad/surfrad/)
operated a [mobile SURFRAD station near Alamosa, Colorado](https://cires.colorado.edu/api/files/sites/default/files/2022-09/CIRES_2015_Annual_Report_Final.pdf#page=131)
(CIRES 2015 Annual Report, printed p. 129). The
[2016 archive](https://gml.noaa.gov/aftp/data/radiation/surfrad/Alamosa_CO/2016/)
lists [slv16001.dat](https://gml.noaa.gov/aftp/data/radiation/surfrad/Alamosa_CO/2016/slv16001.dat).
Its version 1 header gives 37.70°, 105.92°, 2,317 m above mean sea level.
Colorado is west of Greenwich. We therefore use −105.92° east-positive.
Using +105.92° would put the Sun 60.5° below the horizon at the bright
19:00 record. The header coordinates limit site precision.

The [network file description](https://gml.noaa.gov/aftp/data/radiation/surfrad/bon/README_SURFRAD.txt)
documents the following convention. Each UTC label ends a one-minute mean
of one-second samples. The 00:00 record covers the preceding minute on
31 December 2015. The final label is 23:59. The archive's zenith angle is
computed for the midpoint. This uses the network convention for the mobile
deployment. The separate [mobile readme](https://gml.noaa.gov/aftp/data/radiation/surfrad/Alamosa_CO/README_mobile.txt)
was listed but its contents were unavailable for an additional check.

The [offline table](../data/observations.json) contains all 1,440 records,
one per UTC label, in chronological order. Field numbers below count from 1
in the source data lines after the two headers.

| Field | Source field | Meaning |
| --- | --- | --- |
| minuteUTC | 5, 6 | Hour × 60 + minute, UTC interval end |
| ghi, ghiFlag | 9, 10 | Global horizontal irradiance and QC |
| dni, dniFlag | 13, 14 | Direct normal irradiance and QC |
| dhi, dhiFlag | 15, 16 | Diffuse horizontal irradiance and QC |
| zenith | 8 | Source-calculated zenith angle in degrees, for diagnostics |

All three irradiances are in W/m². QC 0 passes the source checks. A positive
flag indicates a failed check. Missing values use −9999.9. All three flags
are zero throughout this snapshot, with no missing components. The table
retains small negative readings at night. NOAA documents thermopile offsets
from radiative cooling. These readings do not represent negative sunlight.

## Closure and sensitivity

For each record, let $h$ denote the [modelled geometric solar elevation](solar.md)
at UTC label minus 30 s. The [calculation](../src/closure.js) uses

$$r = \mathrm{GHI} - (\mathrm{DHI} + \mathrm{DNI}\sin h).$$

We require all three components present and finite, all three flags zero
and $h \ge 10^\circ$. This project cutoff limits sensitivity to refraction,
horizon obstructions and instrument response near grazing incidence. It excludes
996 records. The remaining 444 interval ends span 15:26–22:49 UTC inclusive.

| Solar geometry on the same 444 records | Mean $r$ | Mean $\lvert r\rvert$ | RMS $r$ |
| --- | ---: | ---: | ---: |
| Midpoint, nominal | −5.262 | 5.943 | 8.068 |
| Start, 30 s earlier | −5.257 | 5.597 | 7.548 |
| End, 30 s later | −5.264 | 6.470 | 8.624 |
| Archive zenith, via cosine | −6.035 | 6.324 | 8.583 |

All entries are W/m². Extra digits support regression testing. The smallest
RMS occurs with start-time geometry. We keep the documented midpoint to
avoid tuning the clock against this sample. The modelled zenith exceeds the
tabulated zenith by 0.049° on average (RMS difference 0.051°). Both angles
are calculations. Refraction, coordinate rounding and differing algorithms
can affect that comparison.

This is a consistency check on three channels and their projection.
It cannot establish absolute calibration or predict irradiance from the
Sun's position alone. Midpoint projection of a mean beam approximates the
mean projected beam. Other contributors include instrument offsets,
alignment, angular response and unmodelled atmospheric refraction. Site-specific
uncertainties and covariances are unknown. Consecutive minutes share conditions
and instrumentation. The RMS is descriptive for this single day.

## Reproduction and credit

Run from the project root using Node.js. Both commands work offline.

```sh
node scripts/obs-benchmark.cjs
node --test tests/observations.test.cjs
```

The [importer](../scripts/obs-import.cjs) uses a reviewed SHA-256 digest.
The [pvlib-python copy](https://github.com/pvlib/pvlib-python/blob/e975690b4817cf15063e7ee37cd5b192889f76cf/tests/data/surfrad-slv16001.dat)
provided the original bytes for extraction. On 18 December 2026 both headers
and all 1,440 data lines matched NOAA's text after stripping outer whitespace
per line. Raw mirror and normalized input hashes are in the table metadata.
For a fresh comparison with the provisional NOAA archive, run

```sh
curl -fsSL https://gml.noaa.gov/aftp/data/radiation/surfrad/Alamosa_CO/2016/slv16001.dat -o slv16001.dat
node scripts/obs-import.cjs slv16001.dat > reproduced.json
cmp reproduced.json data/observations.json
```

If NOAA revises its archive, review the difference before updating the snapshot.
The mirror URL in the metadata identifies the frozen alternative.

NOAA GML makes SURFRAD data available under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
The network requests credit and encourages consultation with the data providers
for scientific publications. Cite both network papers.

- J. A. Augustine, J. J. DeLuisi and C. N. Long (2000).
  [SURFRAD—A National Surface Radiation Budget Network for Atmospheric Research](https://journals.ametsoc.org/view/journals/bams/81/10/1520-0477_2000_081_2341_sansrb_2_3_co_2.xml).
  *Bulletin of the American Meteorological Society* **81**, 2341–2357.
- J. A. Augustine, G. B. Hodges, C. R. Cornwall, J. J. Michalsky and C. I. Medina (2005).
  [An Update on SURFRAD—The GCOS Surface Radiation Budget Network for the Continental United States](https://doi.org/10.1175/JTECH1806.1).
  *Journal of Atmospheric and Oceanic Technology* **22**, 1460–1472.
