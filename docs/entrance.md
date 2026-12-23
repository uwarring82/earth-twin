# Earth Twin 0.7.0 · Live globe and Explorer · 19 December 2026

[Earth Twin](https://uwarring82.github.io/earth-twin/) opens on the globe at
the current UTC. Tap once and select **Explorer** to open the
[research views](https://uwarring82.github.io/earth-twin/#solar). Select the
**Earth Twin** wordmark to return. Existing links to studies and station
times open those views directly.

Run `python3 scripts/build.py` and open `dist/index.html`
with no fragment or with `#live` for the same entrance locally.

## What visitors see

The whole Earth and a UTC clock occupy the opening view. A single tap
anywhere on the canvas reveals the controls after the 320 ms double-tap
window. A second single tap dismisses them. They also fade four seconds
after the last control interaction. A drag or pinch clears them immediately.
Tab or Enter on the globe reveals the same controls. They stay available
while a keyboard user has focus on a button or link. Escape dismisses them.

The **Point Nemo** link opens the [sea-level explorer](point-nemo.md) in English. Its **Globe & UTC** button leads to the position comparison. Point Nemo also appears in the label catalogue.

### Browser language

The [language selector](../src/live-language.js) reads the browser's ordered
preferences locally. It selects the first supported language, including
regional variants of English, German, Spanish and French. Chinese language
tags use Simplified Chinese (`zh-Hans`). If no language matches, English
is used. The [entrance text](../data/live-strings.json), coordinates,
accessibility labels and terrain names update on a browser language change
without moving the camera. All translations ship in the page. UTC and ISO
dates keep their original format. The research explorer, reference titles
and licence text retain their original language.

## What moves

- The [controller](../src/entrance.js) samples the device wall clock in UTC on
  entry, every second while visible, on page return and on visibility changes.
  It passes the same instant to the time label and [solar model](solar.md).
  There is no time slider, simulation speed or automatic camera spin. Device
  clock error propagates directly. The validated 2000–2030 range still applies.
- The initial north-up camera is offset from the subsolar meridian to show
  night and day together. This is a chosen Earth-fixed view, independent of
  device location and the lunar observer in Earth Phases. The projected
  light dot product gives the local sine of solar elevation. The display
  softens the transition symmetrically over ±1/48 in this quantity.
- [Satellite imagery](live-weather.md) carries a separate nominal UTC.
  The cloud icon toggles it. A slash means disabled and an exclamation
  mark means unavailable. The information panel shows its full timestamp.
  Cloud opacity falls smoothly from 1 at 1.3× to 0 at 3×. The mountain
  icon returns to orbit above the same centre. These zoom levels express
  visual magnification only. No cloud base or camera altitude is inferred.
- [Touch navigation](../src/live-gestures.js) tracks a geographic point under
  a fingertip or pinch midpoint. It rebases when the number of fingers
  changes. Near a pole or outside the disc the north-up constraint may have
  no continuous inverse. Relative displacement takes over there. Double tap
  and wheel zoom about the pointed location. The controls and keyboard
  offer centre zoom, arrows and Home. The zoom limit is 6×, reduced from
  12× to limit visible magnification of the fixed-resolution surface.

### Geological names

The [labels](../src/live-labels.js) use the same spherical projection as
the texture. Their opacity rises between 2.1× and 3.15× and falls near
the screen edge and the limb. At most two names appear at a time. Ocean
and night labels use pale ink. No cities, countries or borders are labelled.

The [catalogue](../data/live-names.json) spans all seven continents and
five oceans, with 51 features on land and 42 undersea. Each entry supplies
a reference, latitude and longitude in degrees, a clockwise text angle,
an ocean flag for contrast and five display names. Translations are editorial
and may differ from local or official names. The display measures the actual
text in each language, including wrapped lines, and reserves space for the
controls. The anchors and text angles are design choices. They carry no
claim about boundaries, centroids or strike.

The initial eleven entries are listed below. The expansion draws on the
following sources.

- [Natural Earth Physical Labels](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-physical-labels/)
  provides geographic context for 41 additional land features. The anchors
  were selected inside the 1:10m region polygons (v5.0.0). The
  [regions ZIP](https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_geography_regions_polys.zip)
  had SHA-256 `cb7b9db200284ed1551f20eacc7f3333e9b5f311c19f7cb2670694529f688682`.
- The [USGS rift map](https://pubs.usgs.gov/of/1990/0176/report.pdf#page=6)
  locates the Rio Grande Rift.
- The [IHO-IOC GEBCO Gazetteer of Undersea Feature Names, www.gebco.net](https://www.gebco.net/data-products/undersea-feature-names)
  provides the other 40 undersea names and geometry. Per-feature references
  retain the service layer and feature identifier. The webpage does not
  contact the gazetteer during use.

The tests compare each anchor against the sign of the [ETOPO1 grid](terrain.md).
This catches misplaced land and ocean labels but cannot validate the name of
a feature. Some real land depressions lie below sea level, so future entries
may require a more specific check.

| Feature and reference | Latitude | Longitude |
|---|---:|---:|
| [Zagros Mountains](https://science.nasa.gov/earth/earth-observatory/ridges-and-valleys-of-the-zagros-mountains-150811/) | 30° N | 52° E |
| [Himalaya](https://science.nasa.gov/earth/earth-observatory/dhaulagiri-himalaya-1376/) | 28.5° N | 84° E |
| [Afar Depression](https://science.nasa.gov/earth/earth-observatory/curiosities-of-the-danakil-depression-84239/) | 13° N | 41° E |
| [East African Rift](https://www.usgs.gov/publications/seismicity-earth-1900-2013-east-african-rift) | 0° | 36° E |
| [Alps](https://science.nasa.gov/earth/earth-observatory/a-clear-view-of-the-alps-48845/) | 46.5° N | 10° E |
| [Andes](https://science.nasa.gov/earth/earth-observatory/altiplano-south-america-1152/) | 20° S | 68° W |
| [Basin and Range](https://www.usgs.gov/publications/basin-and-range-province-utah-nevada-and-california) | 39° N | 116° W |
| [Mid-Atlantic Ridge](https://repository.library.noaa.gov/view/noaa/61174/noaa_61174_DS1.pdf) | 36.23° N | 33.90° W |
| [Mariana Trench](https://www.pmel.noaa.gov/pubs/PDF/dzia4367/dzia4367.pdf) | 11.35° N | 142.25° E |
| [Great Dividing Range](https://science.nasa.gov/earth/earth-observatory/australia-shaded-relief-and-colored-height-5100/) | 30° S | 151.5° E |
| [Transantarctic Mountains](https://science.nasa.gov/earth/earth-observatory/byrd-glacier-antarctica-6212/) | 80° S | 157° E |

## Colour and surface

[Earth Phases finish III](https://github.com/uwarring82/earth-phases/blob/7f38f25037d149b95012e8ecac6f89cb37383838/docs/live-render.mjs)
provides the silver-to-gold pigment, deep blue night and warm city lights.
The [renderer](../src/live-earth.js) adds a terrain-dependent gain to land,
water and the night background. Terrain relief is cartographic hillshade
on a sphere. It never changes the solar angle or casts geometric shadows.
The camera, atmosphere, brightness and colours have no radiometric calibration.
No lunar occultations are modelled.

Day and night composites are by [Solar System Scope / INOVE](https://www.solarsystemscope.com/textures/),
based on NASA imagery, resized by Earth Phases and reprojected, recoloured
and relit by Earth Twin under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
See [map provenance](map.md). The [bundled notice](../src/entrance.html)
preserves the MIT licence for the adapted Earth Phases software, copyright
2026 Earth Phases contributors.

### Topography and bathymetry

NOAA National Centers for Environmental Information (2022),
[ETOPO 2022 15 Arc-Second Global Relief Model](https://doi.org/10.25921/fd45-gt74),
accessed 19 December 2026 via [OceanWatch](https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_60s.html).
We used the **60 arc-second ice-surface derivative** of that model.
The two [OPeNDAP requests and checksums](../data/live-relief.json) sample every
fifth cell centre of each axis. They give 4,320 × 2,160 signed EGM2008
heights in metres at 5 arcminute spacing. The [builder](../scripts/live-relief.cjs)
checks both hashes, every axis coordinate, array size and range, reorders
0–360° longitude to −180–180° and places north at the top.

For display, combine elevation-dependent contrast with an exaggerated
northwest gradient calculated from four neighbours in grid units. Apply
longitude wrap and clamp the outer latitude rows. Lanczos downsampling to
3,072 × 1,536 aligns this gain with the colour maps. A lossy grayscale WebP
keeps the added download to about 1.15 MB. Both WebGL and the software
renderer use bilinear filtering on the surface, wrapping at the date line
and clamping at the poles. This smooths block edges without adding detail.
The source stride can alias terrain. Sampling, rescaling and compression
limit the resolution. The information panel reports the **separate
[ETOPO1 grid](terrain.md)** at its
native 0.5° spacing. No measurement is read back from a colour.

To reproduce the texture in a temporary directory, install Sharp 0.35.6
(libwebp 1.6.0) there and run the following from the repository root.
Routine builds use the frozen WebP and require no extra dependencies.

```sh
work=$(mktemp -d)
npm install --prefix "$work" sharp@0.35.6
base='https://oceanwatch.pifsc.noaa.gov/erddap/griddap/ETOPO_2022_v1_60s.dods?z'
curl -gfLsS "${base}[2:5:2699][2:5:21599]" -o "$work/south.dods"
curl -gfLsS "${base}[2702:5:10799][2:5:21599]" -o "$work/north.dods"
NODE_PATH="$work/node_modules" node scripts/live-relief.cjs "$work/south.dods" "$work/north.dods" "$work/map-relief.webp"
cmp "$work/map-relief.webp" data/map-relief.webp
```

## Verification and next review

Run `python3 scripts/check.py` and `python3 scripts/build.py`. With Playwright
and Chromium available, run `node scripts/check-entrance.cjs` and repeat with
`SOFTWARE=1`. Set `CHROMIUM_PATH` to an installed executable if needed. The
offline browser check uses a synthetic infrared fixture. It covers UTC year
rollover, cloud expiry after suspension, the four-second timeout, two contacts
followed by one, the return pinch, double tap, the zoom cap, label visibility,
keyboard access, tablet sizing and research links. Run
`node scripts/check-languages.cjs` to check regional browser settings,
English fallback, 360 × 800 and 1024 × 768 layouts, language changes
during exploration and the return from an English research view. It runs
offline and accepts the same browser and software renderer settings.

During design review we also opened the actual 09:00 UTC EUMETSAT image
in Chromium and Firefox. The 390 × 844 phone and 1024 × 768 tablet checks
use emulation. Physical iOS gesture feel and performance still need review.
Useful design decisions for that pass are the preferred starting hemisphere
and how far to pinch before the last clouds disappear. Retain the distinct
clocks and the dated fallback policy when changing either.
