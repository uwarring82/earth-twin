# Point Nemo

[Open the place](https://uwarring82.github.io/earth-twin/#place/point-nemo) · [data with sources and rights](../data/places/point-nemo.json)

Choose **Point Nemo** on the opening globe. Drag the simulated sea, use the arrow keys or choose a coast. Open the float, its profile, a patch of the ocean floor, an orbital vehicle or the image archive from the bottom strip. Use **Globe & UTC** or Escape to see the distance calculation, choose the 2002 or 2022 position and set the globe clock.

## Direct routes

Append these fragments to a built page. Add `/2002` to any exhibit route for the older solution. Routes identify the exhibit and solution. The globe clock, camera and cursor are local state. Unknown exhibit names or solution years return to the position comparison with a visible notice and restore the base Point Nemo address.

| Fragment | View |
| --- | --- |
| `#place/point-nemo` | Position comparison, UTC and coast guides |
| `#place/point-nemo/horizon` | Turn to a coast or face the Sun |
| `#place/point-nemo/float` | Inspect an APEX-style profiling float |
| `#place/point-nemo/profile` | Select a sampled level, zoom in on the upper ocean or export CSV |
| `#place/point-nemo/relief` | Inspect 9,801 NOAA depth cells and export JSON |
| `#place/point-nemo/atv` | Inspect the deployed Jules Verne ATV |
| `#place/point-nemo/deck`, `/approach`, `/orbit`, `/flight`, `/breakup`, `/reflections` | Six credited records under the same prefix |

The evening preset takes the UTC minute when the descending [solar centre](solar.md) is closest to 4° above the geometric horizon on the selected UTC date. The crossing can shift across midnight, leaving a UTC date with two descending crossings or none. **Globe UTC** uses the selected minute. The clock stays fixed during animation. The heading is geographic, clockwise from north. Labels indicate initial directions on a sphere. Ellipsoidal distances use the calculation below. With the earlier solution the same three modern coastline points have different distances.

The virtual eye is 2.8 m above the reference ocean. Thirteen sinusoidal components follow deep-water dispersion `ω² = g k`, with `g = 9.81 m/s²`. Spectrum, wave height, cloud field, star pattern, colours and illumination effects are illustrative. There are no local weather observations in this view. The separately dated globe cloud product is independent. Motion can be paused and starts paused under reduced motion.


## Two positions

The often quoted 48°52.6′S 123°23.6′W is Hrvoje Lukatela's 2002 result from the Digital Chart of the World. His 2022 result from OpenStreetMap coastlines, 49.0026°S 123.3919°W, lies about 14 km south and 13 km farther from land. [Lukatela’s account](https://www.lukatela.com/pointNemoRevisited/) dates these computations. [Guinness World Records](https://www.guinnessworldrecords.com/world-records/66641-remotest-spot-from-land) gives the widely quoted year 1992 for the first identification of Point Nemo.

## Reproduce the coast distances

Download [coastlines-split-4326.zip](https://osmdata.openstreetmap.de/data/coastlines.html) (about 930 MB, © OpenStreetMap contributors, ODbL) and unpack it outside this repository. With numpy installed:

```sh
python3 -P scripts/point_nemo_coasts.py /path/to/coastlines-split-4326/lines.shp
```

The run of 22 December 2026 used the file of 16 December (SHA-256 `e7f0a675f35299cd7aeef6a4f8a5f127721433e5da8cacf34bcb2e361e5ded32`). Segments within 2900 km of the area were compared on WGS 84. The search for the farthest point ended at -49.00258, -123.39186, 2701.066 km. A newer coastline file can give other figures.

On 23 December a second download supplied a newer coastline (931,177,226 bytes, SHA-256 `93ca340e614cf89386fd9160ed2e8dcaa3791714da86f886cfe79d876d68b207`). From 79,574,038 vertices the search retained 23,926 nearby segments and again returned −49.00258°, −123.39186° and 2,701.066 km at the printed precision. This checks the result on a second coastline snapshot. The 16 December bytes remain the original input.

`tests/point-nemo.test.cjs` checks the stored positions against the three stored coast points without that download. It does not show that no other coast is nearer; the script above does.

## Water beneath the float

The [archived US Argo profile](../data/raw/D5903961_125.nc) comes from float 5903961, cycle 125. The profile time is 1 April 2016, 21:34:18 UTC. The ARGOS fix at 21:42:16 UTC is about 4.0 km from the 2022 position and 13.0 km from the 2002 position. The file gives coordinates to 0.001° without an Argos accuracy class. The extract retains the computed geodesic distances for reproducibility.

The 7 min 58 s between the two timestamps cannot tell us how long the ascent took. [An example from a different deployment](https://bcodata.whoi.edu/CLIVAR_AEROSOL/CLIVAR_P02_2004ado.pdf#page=12) shows that the ascent from 2,000 dbar can take hours. The float can drift while rising. The file supplies only one profile time and one position for the 71 primary levels.

The [extract](../data/places/point-nemo-argo.json) contains all 71 levels of the primary sampling scheme. Use the delayed-mode adjusted series with QC flag 1 for pressure, temperature and practical salinity. The separate near-surface scheme is excluded. Sample pressure is the shared vertical axis. The depth estimate uses latitude and the UNESCO standard-ocean polynomial. Lines connect samples for display. The selected values always come from a single row. The nearly 2 km profile leaves roughly 1.55 km of water above the modelled bottom unsampled.

**Try it.** Find the reversal between 109.8 and 140.2 dbar. Temperature rises from 8.125 to 8.290 °C and practical salinity from 34.397 to 34.463. The file reports error estimates of 2.4 dbar, 0.002 °C and 0.01 respectively. The profile alone does not identify a cause.

These data were collected and made freely available by the International Argo Program and the national programs that contribute to it. Argo is part of the Global Ocean Observing System. Credit US Argo, Stephen Riser, NOAA AOML and Argo GDAC / Ifremer. [Dataset DOI](https://doi.org/10.17882/42182) · [Argo acknowledgement](https://argo.ucsd.edu/data/acknowledging-argo/) · [Profile file](https://data-argo.ifremer.fr/dac/aoml/5903961/profiles/D5903961_125.nc).

## Reading the seafloor

The [depth grid](../data/places/point-nemo-relief.json) contains 121 columns by 81 rows cut from the [NOAA NCEI ETOPO 2022 surface model](https://doi.org/10.25921/fd45-gt74). The north-west pixel has zero-based global column 3336 and row 8300. Centres are spaced one arc-minute apart. Depth is negative elevation, rounded to the nearest metre relative to EGM2008. This compilation provides no evidence of any particular object on the seafloor.

The local display approximates each cell by 1.219 km east–west and 1.854 km north–south. Triangles connect adjacent centres. Curves are interpolated every 50 m. The mesh rotates around a drawing datum of 3,550 m. Its cut edge has no geological interpretation. The true-scale switch changes the vertical factor from 45 to 1 without changing data. Tapping reports the nearest grid centre at the intersection. The 2D fallback shows north up. Both views and their shared colour scale use the minimum and maximum depths in the grid.

## From the instrument to the image

The [image register](../data/places/point-nemo-media.json) records source URLs, dates when known, processing, SHA-256 digests, credits and individual reuse terms for each embedded image. The CC BY 4.0 deck photograph by Jacques Grelet / Ifremer shows a different APEX on PIRATA FR22 in the Atlantic. The [float](https://argo.ucsd.edu/how-do-floats-work/) and [Jules Verne ATV](https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/ATV/ATV_configuration) are original illustrations. Each camera fits its subject separately. Component geometry, materials, livery, scale and orientation are illustrative. The docking face points towards the station during approach. The rear carries the main engines.

The 31 March 2008 rehearsal photographs show the ATV in orbit. The 29 September images record [atmospheric reentry over the South Pacific](https://www.nasa.gov/image-article/re-entry-of-jules-verne/). NASA’s [Orbital Debris Quarterly News 13(1)](https://orbitaldebris.jsc.nasa.gov/quarterly-news/pdfs/ODQNv13i1.pdf) gives the aircraft geometry on p. 3 and identifies three window reflections in Fig. 5 on p. 4. A luminous trail does not establish a seabed impact location. NASA’s 2022 ISS transition report and 2024 analysis concern a separate mission.

## Reproduction and checks

The normal build needs only the Python standard library. The field copy embeds the same code, models, images and data. A local [Three.js r170 module](../src/vendor/three.module.min.js) from Moon Twin is bundled under its [MIT licence](../src/vendor/three-license.md). Without WebGL 2 the compass, comparison photos, measurement plot, selectable 2D grid, downloads and source links remain available. Internet access is needed for external sources.

```sh
python3 scripts/build.py --point-nemo
python3 scripts/check.py
# Optional browser checks require Playwright and Chromium.
node scripts/check-nemo.cjs
# Rebuild from the pinned NetCDF with scipy and geographiclib installed.
python3 scripts/point_nemo_argo.py data/raw/D5903961_125.nc data/places/point-nemo.json > /tmp/argo.json
cmp /tmp/argo.json data/places/point-nemo-argo.json
# Fetch a single checksum-pinned compressed GeoTIFF tile from NOAA.
python3 scripts/point_nemo_relief.py > /tmp/relief.json
cmp /tmp/relief.json data/places/point-nemo-relief.json
```

On 23 December 2026 a fresh download of the NOAA tile reproduced the stored 121 × 81 grid byte for byte. The extract from the archived Argo profile also matched byte for byte.

[Offline tests](../tests/nemo-records.test.cjs) compare measurements and QC bytes against the original NetCDF, verify every pixel index and check the archive, routes and clock. [Browser checks](../scripts/check-nemo.cjs) exercise direct links, selection, context loss, a no-WebGL browser, CSV export and the return to UTC controls.

## Limits

Coastline data are uncertain, the Antarctic coast most. Depth, water temperature and current on the original globe card are gridded products. The separate Argo profile is a dated observation nearby. The current mean covers December 2011 to September 2014. No count of spacecraft brought down in the region is given.

Language models helped draft the records, data, views and checks. The position card and all 11 exhibits show their own review notices from `review_status` in the [place data](../data/places/point-nemo.json). Each comparison has a separate status in the [pair list](../data/twin-layers.json). Independent human review is pending. A completed review records the reviewer’s name and date.

## Paired observations with Moon Twin

The comparison menu works in every field note and archive view. Choose a question to open the corresponding Earth record here or the lunar record in a second tab. The [six pairs](../data/twin-layers.json) keep the sources, dates, locations and units of both records separate. The three themes group questions within this menu. Each pair identifies a visible passage in both records so the browser checks can confirm that visitors can find the evidence. Only the existing solar link carries UTC.

- **Human perception** compares captions and optical artefacts. A slider applies the lunar display functions to two isolated swatches. For relative input x from 0 to 1 they show x and log(1 + 100x) / log(101), respectively. The printed values are rounded to three decimal places. For the colour samples, [swatchCode](../src/twin-layers.mjs) applies the sRGB transfer function to each unrounded value before quantising it to an 8-bit CSS channel. At 5% input, the linear and logarithmic swatches use codes 63 and 167. At 50% the codes are 188 and 238. Screen luminance, adaptation and pupil response are uncalibrated. No image, observation or simulation state is modified.
- **Instruments and technique** compares the pressure-derived ocean profile with a soil probe, seafloor elevations with radar interpretation, and float positioning with a lunar laser return.
- **Names and culture** follows attributed stories about Captain Nemo, Jules Verne and the Jade Rabbit. These are interpretive connections. None locates an impact at Point Nemo.

The [source record](../data/twin-layers.source.json) pins the pair list and two Moon Twin modules by commit and Git blob. No code or project data load across sites. The [integrity check](../tests/twin-layers.test.cjs) verifies each local copy. With a full Moon Twin checkout, run `MOON_TWIN_DIR=../moon-twin node --test tests/twin-layers.test.cjs` to verify the remote records in that revision as well. When updating a pair, copy the three pinned inputs together and rerun the browser test.

Run `python3 scripts/build.py --paired` to build a field copy named `Earth-Twin-Point-Nemo.html` in dist. Put it beside `Moon-Twin-Mission-Gallery.html` from the Moon Twin gallery builder with its `--paired` option. Only the six comparison links change to sibling file paths. The original source documents and Apollo 11 sunlight link still open online.
