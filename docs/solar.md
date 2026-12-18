# Where is the Sun?

Earth Twin calculates the direction to the Sun’s centre. At Alamosa on
1 January 2016, the minute labelled **19:00 UTC** has midpoint **18:59:30 UTC**.
At that midpoint the model gives **29.275°** above an ideal horizontal plane
and **177.986°** clockwise from north. The time label matters. Evaluating the
end of that minute instead shifts the azimuth by about 0.13°.

## Coordinate contract

[The solar kernel](../src/solar.js) accepts Unix milliseconds from 2000-01-01
00:00 UTC through the end of 2030. The domain bounds the comparison study.
JavaScript time has no separate label for a leap second. Each day spans
86,400 model seconds. Angles are in degrees.

- `Solar.at(utcMs)` returns `lat`, the solar declination, and `lon`, the east
  longitude in [−180°, 180°) where the Sun transits the meridian. Together
  these identify the subsolar point by the direction of its surface normal.
- `Solar.local(sun, lat, lon)` takes geodetic latitude and east longitude
  (north and east positive, ±90° and ±180° inclusive). It returns geometric
  altitude `alt` and azimuth `az` measured clockwise from true north in
  [0°, 360°). Azimuth is null at the geographic poles or if the horizontal
  projection of the unit direction is shorter than 10⁻¹², including the
  zenith and nadir. Nearby azimuths are ill-conditioned.
- Both functions reject nonfinite or out-of-domain coordinates and times
  with a RangeError. UTC labels already converted from local time must not
  be shifted again.

The [US Naval Observatory solar approximation](https://aa.usno.navy.mil/faq/sun_approx)
gives the Sun’s ecliptic longitude including a low-order aberration correction.
We set ecliptic latitude to zero and rotate by the mean obliquity of date.
We subtract [Greenwich mean sidereal angle](https://aa.usno.navy.mil/faq/GAST)
from right ascension to obtain subsolar longitude. Both terms omit nutation.
We use the continuous linear GMST expression in days since JD 2451545.0,
taking UTC as UT1 throughout.

For a site at longitude λ, solar hour angle is λ minus subsolar longitude.
Project the solar unit vector onto east, north and up. Altitude is the angle
between this vector and its horizontal projection. Its sign follows the up
component. The azimuth uses `atan2(east, north)`. This implements the
[USNO horizon transformation](https://aa.usno.navy.mil/faq/alt_az) with
quadrant handling and explicit singularities.

## Independent calculation

[The frozen comparison](../data/solar-benchmarks.json) uses the NREL Solar
Position Algorithm (SPA) through [pvlib 0.13.1](https://github.com/pvlib/pvlib-python/blob/v0.13.1/pvlib/spa.py).
SPA evaluates a different orbital series and includes nutation. We use its
geocentric right ascension, declination and apparent sidereal time, then pass
the geocentric angles into its horizon transformation. Both models adopt
parallel rays, a level horizon and UT1 equal to the UTC input. SPA uses a
constant TT − UT1 of 69 s for reproducibility across dates. No historical or
forecast Earth orientation data enter either calculation.

The sweep samples every five hours over the supported interval. The step
advances through all 24 UTC clock hours. For each epoch we measure the
great-circle angle between the two Earth-fixed solar directions.

| Statistic | Result |
| --- | ---: |
| Sampled epochs | 54,351 |
| Root mean square separation | 0.00324739° |
| Largest sampled separation | 0.00859140° |
| Time of that separation | 2026-04-10 06:00 UTC |

The point table contains 18 examples and 72 signed residuals. Each residual
is Earth Twin minus SPA, with longitude and azimuth wrapped to [−180°, 180°).
The sweep maximum is included as a regression case selected **after**
examining the sweep. The table stores extra digits to detect changes.

| Alamosa UTC on 2016-01-01 | Δ declination | Δ subsolar longitude | Δ altitude | Δ azimuth |
| --- | ---: | ---: | ---: | ---: |
| 15:00:00 | −0.00224° | +0.00090° | −0.00218° | +0.00098° |
| 18:59:30 | −0.00225° | +0.00092° | −0.00227° | −0.00089° |
| 23:00:00 | −0.00225° | +0.00092° | −0.00107° | −0.00218° |

Two direct published checks guard against misreading the reference API.

- [Reda & Andreas, NREL/TP-560-34302, revised 2008, Table A5.1](https://docs.nlr.gov/docs/fy08osti/34302.pdf)
  specifies 2003-10-17 12:30:30 UTC−7 at 39.742476° N, 105.1786° W and
  ΔT = 67 s. The test compares geocentric declination and hour angle.
  The published zenith includes parallax and refraction and is excluded.
- [USNO Celestial Navigation, API v4.0.1](https://aa.usno.navy.mil/api/celnav?date=2021-8-30&time=16:11&coords=36.8508,-75.2859)
  supplies the Sun’s almanac fields for 2021-08-30 16:11 UT1 at 36.8508° N,
  75.2859° W. We compare declination, negative Greenwich hour angle, altitude
  and azimuth using the [uncorrected fields](https://aa.usno.navy.mil/data/api).

## Error budget and scope

The results describe agreement between models at sampled UTC values.
They give no statistical confidence interval or continuous-time error bound.
The calculation shares the reference’s time approximation and horizon
geometry. Solar direction alone cannot test a radiometer or predict weather.

- A one-second rotation-time offset moves subsolar longitude by about 0.0042°.
  For the distinction between UTC and UT1 see [USNO](https://aa.usno.navy.mil/faq/UT.html).
  Errors in a visitor’s clock propagate separately.
- Geocentric parallel rays neglect solar parallax, about 0.0024° at the
  horizon (SPA equation for horizontal parallax). We omit atmospheric
  refraction, local relief, horizon dip, the finite solar disc and occultations.
  The zero-altitude contour is a geometric terminator. It cannot determine
  visibility or the observed first and last light.
- Site uncertainty, timestamp convention and averaging can dominate a
  point comparison. For scale, at 1,000 W m⁻² of direct normal irradiance a
  0.01° altitude change alters its horizontal projection by at most
  0.175 W m⁻², using the sine derivative bound. This sensitivity excludes
  sensor, cloud and sampling errors.

## Reproduce

Run `node --test tests/solar.test.cjs` offline to replay the point residuals,
the two publications and the geometry checks. A 0.02° per-component
regression threshold guards the selected nonsingular examples. The stricter
1.1 × 10⁻⁸° check tests agreement with stored residuals after rounding.

To rerun the full sweep, use Node, Python and NumPy (tested with Node 24.24.0,
Python 3.12.16 and NumPy 2.3.5). Download the single pinned
[pvlib source file](https://raw.githubusercontent.com/pvlib/pvlib-python/v0.13.1/pvlib/spa.py)
to a temporary directory. The script checks SHA-256 before loading it.
No pvlib code ships with Earth Twin. From the project root run

```sh
python3 scripts/verify-solar.py /path/to/spa.py
```

The script exits unsuccessfully on a changed result. Use `--write` only
when intentionally updating the reference record, then review the changes.
The input links and check values were consulted on 18 December 2026.
