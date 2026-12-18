# A morning deficit at Alamosa

**Research note ET-001 · 18 December 2026 · exploratory analysis of 1 January 2016 UTC**

We used one complete, readily reproducible instrument record to test the chain from UTC to geometry to measured irradiance. Selection was pragmatic. Any hypothesis about morning or afternoon effects arose after viewing the record.

## What changes at nearly the same elevation?

Subtract diffuse irradiance and the horizontal projection of direct irradiance from the measured global horizontal irradiance. Negative values mean the global channel read lower than the reconstructed sum. The two buttons in **Irradiance lab** pick the most negative qualifying morning difference and the afternoon sample nearest its elevation.

| UTC end | Midpoint elevation | Azimuth | Measured | Reconstructed | Difference | With archive zenith |
|---|---:|---:|---:|---:|---:|---:|
| 16:35 | 19.496° | 142.91° | 365.4 | 381.84 | −16.44 | −17.16 |
| 21:40 | 19.543° | 217.05° | 379.6 | 379.77 | −0.17 | −1.09 |

All irradiances and differences are in W m⁻². Extra digits permit numerical checks. Instrument uncertainty remains unquantified. The [station record](observations.md) describes the channels and clock. The [solar model](solar.md) defines the horizon and orientation.

## Is this just one cherry-picked pair?

Apply the same quality mask and split at geometric azimuth 180° for this northern site and date. Morning spans UTC labels 15:26–19:07, afternoon 19:08–22:49. These halves have 222 eligible minutes each. Their mean differences are −10.506 and −0.018 W m⁻². Restricting both to 15° ≤ h < 20° gives **−15.579 and +0.308 W m⁻²** with 39 minutes on each side. The band was also selected after inspection. Sequential samples share atmospheric conditions and instruments. They cannot be treated as independent experimental replicates.

The zenith field in the source is calculated. Substitution on the fixed mask changes any single difference by at most 1.305 W m⁻², so it leaves most of this contrast intact. Replacing the midpoint by the start or end changes the daily RMS from 8.068 to 7.548 or 8.624 W m⁻². These sensitivity calculations provide no justification for tuning the clock. Averaging the incident beam before projection neglects within-minute covariance of beam intensity and projection. Refraction, local obstructions, instrument alignment, angular response and source timing remain unresolved.

## What would discriminate explanations?

Before looking at additional dates, freeze the station, sampling rules, solar-elevation bins, handling of missing data and comparison statistic. Compare paired morning and afternoon daily band means on other dates. Retain the signed difference and record both sample counts. Check instrument logs, exposure and horizon by azimuth. Compare a second station under the same procedure. Report dates with no usable pairs. If using a clear-sky filter, fix it independently of this residual. Replication would establish repeatability under those conditions. Identifying a specific cause would still need supporting evidence.

## Reproduction and review

Run `node scripts/contrast.cjs` and `node scripts/obs-benchmark.cjs` from the source root. The [raw input](../data/raw/slv16001.dat) is the pinned copy specified in [the extraction record](../data/observations.json). A separate computational review reproduced the retained count, mean and RMS independently and checked the two selected samples. No human peer review, trusted timestamp, preregistration or DOI is claimed.
