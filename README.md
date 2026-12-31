# Earth Twin 0.13.0 · Telescope view from a fixed observer

**[Live globe](https://uwarring82.github.io/earth-twin/)** · **[Point Nemo](https://uwarring82.github.io/earth-twin/#place/point-nemo/horizon)** · **[Earth Twin Explorer](https://uwarring82.github.io/earth-twin/#solar)** · **[Four-hour replication](https://uwarring82.github.io/earth-twin/#replication)** · **[Compare three cloud forecasts](https://uwarring82.github.io/earth-twin/#spatial)** · [Research package](https://uwarring82.github.io/earth-twin/Earth-Twin-0.13.0.zip) · [Build revision](https://uwarring82.github.io/earth-twin/revision.txt) · [File checksums](https://uwarring82.github.io/earth-twin/SHA256SUMS)

## Live globe

[Open the live globe](https://uwarring82.github.io/earth-twin/), tap once and choose **Explorer**. Select **Earth Twin** in the Explorer header to return to the globe. Links to individual studies open them directly.

The entrance opens on Earth and a UTC clock in **III · Gold on graphite** from Earth Phases. Drag to turn Earth. Pinch or double tap to zoom up to 3,072×. The coarse city lights fade gradually between 4× and 64×. Clouds fade away between 1.3× and 3×. At close range, up to two faint names identify geological features.

Explore the [Mariana Trench](https://uwarring82.github.io/earth-twin/#live/11.35/142.25/192), [Mid-Atlantic Ridge](https://uwarring82.github.io/earth-twin/#live/36.23/-33.9/256) or [seabed off Ibiza](https://uwarring82.github.io/earth-twin/#live/38.866533/1.18/1536). Blue contours connect equal depths, labelled in signed metres. Each view loads a [depth grid](docs/ocean-relief.md) from NOAA NCEI or, for close-ups in European waters, EMODnet Bathymetry. Survey resolution and vertical reference vary. Unsuitable for navigation.

[Compare Ibiza with Skyline](https://uwarring82.github.io/earth-twin/ibiza/) by sliding between 10 m terrain and 400 m studs. Check how a headland changes with grid size, or select a summit to compare ground height, surface height and whole plates. [Open Ibiza](https://uwarring82.github.io/earth-twin/#live/38.97/1.417/270), [sa Talaia](https://uwarring82.github.io/earth-twin/#live/38.911/1.27366/3072) or [Es Vedrà](https://uwarring82.github.io/earth-twin/#live/38.866533/1.200208/3072) on the globe. [Data and methods](docs/ibiza.md) cover four islands and explain why a 10 m grid does not establish 10 m accuracy.

Try [Freiburg at 3,072×](https://uwarring82.github.io/earth-twin/#live/47.99/7.85/3072), [Innsbruck at 1,536×](https://uwarring82.github.io/earth-twin/#live/47.265/11.38/1536) or [the Alps at 64×](https://uwarring82.github.io/earth-twin/#live/46.5/10/64). Pause to load finer relief. At 64×, labelled land and depth contours appear as the lights finish fading. Tap **ⓘ** to see the interval, turn off the lines or check the source and grid spacing under the centre.

[Mapterhorn](https://mapterhorn.com/attribution/) combines a nominal 30 m global land surface with finer regional surveys, many at 10 m or better. The browser requests tiles only for the current view. Oceans, polar caps and gaps have coarser coverage. The bundled globe and field copy of Ibiza work offline. See [coverage, storage estimates and contour methods](docs/terrain-streaming.md).

The [catalogue](data/live-names.json) includes 51 features on land and 42 undersea. Labels, controls and globe details automatically use the first supported browser language from English, German, French, Spanish and Simplified Chinese. English is the fallback. The research explorer remains in English.

Tap once to reveal the controls. They fade after four seconds of inactivity. The globe symbol resets the view. The information button shows the date, subsolar point, view centre and sources.

Other pages can borrow this surface. The [telescope module](docs/scope.md) holds an observer fixed, rolls the picture and magnifies a window inside the disc, down to the same terrain tiles, seafloor grids and contours. [Earth Phases](https://uwarring82.github.io/earth-phases/live.html) uses it to look at Earth from the Apollo 11 landing site. A telescope cannot turn the globe: places near the limb stay foreshortened and the far side stays out of reach.

Illumination follows the device UTC each second, including on return from the background. The independent [infrared layer](docs/live-weather.md) requires a connection. With no valid EUMETSAT image, only the surface is shown. [Entrance design and reproduction](docs/entrance.md) documents the ETOPO 2022 topography and seafloor shading. The entrance never drives the research clocks.

## Point Nemo

Choose **Point Nemo** on the globe to stand above a simulated ocean. Turn towards the three nearest coasts. The **Globe & UTC** button returns to the [position comparison](https://uwarring82.github.io/earth-twin/#place/point-nemo) and its time controls.

- **Float** opens an APEX illustration. Select its sensor to follow 71 measured temperature and salinity pairs near the point. Look for a temperature reversal in the upper 200 dbar.
- **Seafloor** lets you sample the NOAA relief grid beneath either published position and the float fix. Compare true vertical scale with 45× exaggeration.
- **ATV** links the docking port of Jules Verne to a photograph taken from the space station. The **Archive** includes an aircraft view of the breakup and a frame with three window reflections. The reentry was a regional event. No wreck is placed at Point Nemo.

In the Point Nemo notes, choose **Compare with a landing site**. Six questions connect individual records to Moon Twin. Try the brightness control, compare the Argo profile with a probe in lunar soil, or follow the stories behind Jules Verne and Yutu-2. The [pair list](data/twin-layers.json) and [source pins](data/twin-layers.source.json) are local.

**Review status.** Language models helped draft the Point Nemo notes and all six comparison texts. Independent human review is pending. Each record and comparison shows its own status.

The [hosted site](docs/hosted.md) loads the Point Nemo records and field study data on demand. For offline use, open `dist/index.html` in the extracted research package. It includes the globe, studies and exhibits. Build with `python3 scripts/build.py --point-nemo` for a self-contained `dist/Earth-Twin-Point-Nemo.html` that starts at sea level. The [field guide](docs/point-nemo.md) covers direct routes, sources, checks and paired offline visits to Moon Twin.

## Research explorer

Rotate the globe, pick a location and inspect the evidence behind each value. The explorer distinguishes a solar calculation, direct measurements, compiled relief and a monthly satellite retrieval. Each layer retains its own clock, spatial support and vertical reference.

## Four-hour cloud replication · ET-CM-7

**Spatial motion again had the lowest mean one-hour error.** On 42 complete dates, the mean error was **12.524% for spatial motion, 12.792% for rigid translation and 14.413% for persistence**. The registered spatial minus rigid difference was **−0.268 percentage points**. Spatial motion won on 25 dates, tied on one and lost on 16.

The same three models ran at 04:00, 10:00, 16:00 and 22:00 UTC on separate 2023 dates. We [registered the complete-coverage rule](https://github.com/uwarring82/earth-twin/commit/8f9574b99ae3fa3ccb675e3611ec7dca38e790dc) before acquisition and [published all 950 maps](https://github.com/uwarring82/earth-twin/commit/c3fe8c7f0a327c5a697663450c7653bbf3791f20) before opening the targets. The [results](docs/replication-results.md) include all hours and both leads. The [handoff](docs/replication-handoff.md) preserves the three earlier stops. This historical comparison applies to fully classified scenes in one region.

## Spatial cloud motion · ET-CM-3

Does a different shift in each part of the scene improve one-hour cloud prediction? Across 23 previously unused dates in 2023, mean error against the withheld GOES-16 mask was **15.567% for spatial motion, 15.741% for rigid translation and 18.052% for persistence**. Local motion beat rigid translation on seven dates, tied on two and lost on fourteen. A few large gains determined the small mean advantage. This was a historical test.

We [froze the protocol](https://github.com/uwarring82/earth-twin/blob/b7a55f812b28b21078a720eb7663a63d67c8f517/docs/spatial-protocol.md) before acquisition and [published 115 forecast maps](https://github.com/uwarring82/earth-twin/commit/c3c4da05d36423a5c49272fec621c238462ad920) before retrieving the targets. See the [complete results](docs/spatial-results.md) and [reproduction handoff](docs/spatial-handoff.md).

## Rigid cloud motion · ET-CM-2

Does shifting the last cloud mask improve a one-hour forecast over keeping it fixed? On 11 held-out dates at Chesapeake Bay, mean disagreement with GOES-16 was **15.053% with motion and 16.068% with persistence**. Moving the mask helped on five dates, tied on four and hurt on two. The 30-minute comparison was secondary. This historical test leaves real-time performance open.

A missing February input stopped ET-CM-1 before target access. We [registered ET-CM-2 on new dates](docs/cloud-protocol-2.md) and [published all forecasts](https://github.com/uwarring82/earth-twin/commit/d9c5bc7d3fa93a0ffa920d08e7cb3e64233ec258) before retrieving target masks. The January input gap excluded both leads under that rule. See the [full results](docs/cloud-results.md) and [dedicated handoff](docs/cloud-handoff.md).

## Field sites

| Open a study | Try this | Evidence |
|---|---|---|
| [Chesapeake Bay](https://uwarring82.github.io/earth-twin/#chesapeake) | Select **Try offshore** at 17 UTC, then 19 UTC. Compare the hourly highs at Kiptopeke and Windmill Point. | [Seven GOES-16 scans](docs/sky.md) and [96 verified hourly water levels](docs/gauges.md) on 1 January 2024. |
| [San Luis Valley](https://uwarring82.github.io/earth-twin/#valley) | Move the profile east from the radiometer. Switch between the station and the shared ETOPO1 point. | [105,205 SRTM elevations](docs/dem.md) at six arcsecond spacing, roughly 147 × 185 m locally. |
| [Cloud motion](https://uwarring82.github.io/earth-twin/#motion) | Compare 8 June and 8 November at 60 minutes. Probe the same cell in all three maps or export both leads. | [Forecasts](data/motion-predictions.json), [satellite masks](data/motion-targets.json) and [all 22 paired comparisons](data/motion-scores.json). |
| [Spatial motion](https://uwarring82.github.io/earth-twin/#spatial) | Compare 20 October with 5 December at one hour. Toggle the local arrows and error colours. | [Input pairs](data/spatial-inputs.json), [three forecasts](data/spatial-predictions.json), [observations](data/spatial-targets.json) and [46 paired cases](data/spatial-scores.json). |
| [Replication](https://uwarring82.github.io/earth-twin/#replication) | Switch the lead and benchmark, inspect a date and hour, or export both leads. | [All 336 paired cases](data/balanced/scores.json) and the [forecast manifest](data/balanced/manifest.json). |
| [Tide test](https://uwarring82.github.io/earth-twin/#forecast) | Compare NOAA's hourly predictions for 20 December 2026 with persistence at +0.444 m NAVD88. | [Protocol](docs/forecast.md) and [issue record](docs/verify-tides.md) frozen before the target day. Verification opens on 1 February 2027 UTC. |

At Chesapeake Bay, a clear patch offshore appears in three sampled scans. The four gauge cells are classified as cloudy or probably cloudy in all seven. The gauge heights have different sampled peak times. Neither observation establishes a causal link. The map shows a binary cloud mask with a Natural Earth coastline for orientation. The gauges are observations at stations, with no interpolation across the bay. The CSV records each gauge's own satellite cell and scan interval, even when a separate offshore location is selected on screen.

At Alamosa the 19 m difference between the global elevation sample and the station header can be traced through two SRTM points. Height references, resolution and coordinate precision all matter. The local terrain view makes no correction to the solar model.

The prospective comparison uses [two preissued baselines](data/forecast.json) for one day at Sewells Point. No verifying observations have been collected. The [manual verification handoff](docs/verify-tides.md) describes the quality criteria, primary score and earliest eligible date. These records are for research. Do not use them for navigation or flood decisions.

## Global explorer and historical records

| Open a view | What to try | What the data support |
|---|---|---|
| [Relief](https://uwarring82.github.io/earth-twin/#relief) | Trace the Andes or the Mid-Atlantic Ridge. Select a longitude in the profile. | [NOAA ETOPO1](docs/terrain.md) with 259,200 signed heights at 0.5° spacing. The mixed-source compilation includes satellite radar, altimetry and surveys. |
| [Water](https://uwarring82.github.io/earth-twin/#water) | Move the clock from 19:00 to 19:59 and inspect observation age. | [Sewells Point](docs/water.md), Virginia, 1 Jan 2016 UTC. The 24 hourly NOAA heights span −0.119 to +0.470 m NAVD88. |
| [Clouds](https://uwarring82.github.io/earth-twin/#clouds) | Compare a Sahara cell with the Southern Ocean. Export an entire latitude row. | [Terra MODIS](docs/clouds.md), March 2026 per the archived source. The monthly 1° field covers 64,079 cells. The remaining 721 are missing. |
| [Solar](https://uwarring82.github.io/earth-twin/#solar) | Change the date, then inspect the local Sun direction at Freiburg or either pole. | [Solar geometry](docs/solar.md), 2000–2030 UTC, plus [three irradiance channels](docs/observations.md) for one day in Colorado. |

These layers are not contemporaneous. Both station records in the global explorer cover 1 January 2016. The cloud composite comes from March 2026. Relief combines observations from several years. The explorer hides the timeline on the two fixed maps. The separate Tide test compares two frozen baselines. These research layers do not use the entrance’s satellite feed.

## How to read the maps

Map colours interpolate between grid centres. The numerical readout and profile use the native grid. Open **Map layers** to disable slope shading on Relief or the zero-metre relief contour on Clouds. That contour helps with orientation. It is too coarse for local shoreline work. The relief grid’s nominal sea level and the gauge’s NAVD88 datum have different meanings. Their difference is unsuitable for calculating depth.

At Alamosa the nearest relief sample is 2,298 m, while the instrument header gives 2,317 m. The 19 m difference compares different positions. It is not a calibrated error estimate. The cloud cell at this location has a March 2026 mean fraction of 42.1%. It cannot explain the earlier radiometer record.

The original three map and gauge products came from pinned archive copies. A direct NOAA API comparison now reproduces all 24 archived water levels, flags, sigma values and time labels. The global monthly cloud file still relies on its mirror. The [0.2.0 global maps](https://uwarring82.github.io/earth-twin/Earth-Twin-0.2.0.zip), [0.3.0 field studies](https://uwarring82.github.io/earth-twin/Earth-Twin-0.3.0.zip) and [0.4.0 rigid cloud motion](https://uwarring82.github.io/earth-twin/Earth-Twin-0.4.0.zip) packages remain available. The [original solar milestone](https://github.com/uwarring82/earth-twin/tree/4705c98dac3ec98447a73fee99b2244004204ded) remains available in the repository history.

## The first experiment

How much of the sunlight recorded by a tracking instrument reaches a horizontal surface? Compare [16:35](https://uwarring82.github.io/earth-twin/#station/16:35) and [21:40 UTC](https://uwarring82.github.io/earth-twin/#station/21:40) in the **Irradiance lab**. The Sun reaches nearly the same elevation twice. The measured total and the sum of the components agree much more closely in the afternoon. [Read the exploratory analysis](docs/first-light.md).

Earth Twin follows [Moon Twin’s roadmap](https://github.com/uwarring82/moon-twin/blob/main/docs/roadmap.md) by separating source evidence, model output and visual interpretation.

## Use the research explorer

- Drag the sphere or use the arrow keys to rotate. Select a point by tapping it or pressing Enter at the centre. Home centres the selected point. Zoom with the buttons or the plus and minus keys. The menu beside the place name accepts coordinates. Freiburg and four other city presets use approximate city positions.
- Choose a date between 2000 and 2030, set UTC as HH:MM or HHMM, scrub the day or press play. A full loop takes 24 seconds. Now reads the device clock once. The sun symbol marks the subsolar point on the visible hemisphere.
- Only the archived station coordinates and date show observed irradiance. Irradiance lab restores that record. Its charts allow minute selection. The daylight detail window spans 15–23 UTC. The residual summary always covers the complete quality mask. Append `#station/16:35` or `#station/21:40` to the explorer URL to open an example directly. This initial link does not track later edits.
- Methods & sources links the selected instant to the Apollo 11 viewpoint in Moon Twin. This is the same clock label at a different observer. The external links require a connection. Calculations, maps, exports and measurements run offline in the research package.
- Links between Earth Twin and Moon Twin follow [`data/links.json`](data/links.json), a copy of Moon Twin’s `docs/links.json` at the commit named in [`data/links.source.json`](data/links.source.json); Moon Twin changes the file first. An address ending `#sun/YYYY-MM-DDTHH:MMZ` opens day and night at that instant.

## Evidence and findings

| Layer | Contents | Limit |
|---|---|---|
| [Ground record](docs/observations.md) | NOAA GML SURFRAD, Alamosa, Colorado, 1 Jan 2016 UTC, 1,440 one-minute averages | Single provisional record. Network timing convention assumed for the mobile station. |
| [Solar geometry](docs/solar.md) | USNO approximation compared with pvlib SPA at 54,351 epochs, maximum sampled separation 0.0086° | Shared UT1 assumption. No refraction, terrain, parallax or eclipse. |
| [Closure](docs/first-light.md) | Measured minus reconstructed irradiance, 444 qualifying minutes, mean −5.26 and RMS 8.07 W m⁻² | Channel consistency only. The exploratory asymmetry has no established cause. |
| [Surface](docs/map.md) | Day and night composites, globe with computed illumination | Static illustration. Colours, ocean glint, limb, lights and a softened transition across about ±5.2° of geometric solar elevation have no radiometric interpretation. |

## Reproduce from a checkout or extracted package

Use Node.js 22+ and Python 3.10+ from the project root. No package installation is needed for routine tests. The full optional external SPA comparison additionally needs NumPy and the pinned source file described in the [solar note](docs/solar.md).

```sh
python3 scripts/check.py
node scripts/obs-benchmark.cjs
node scripts/contrast.cjs
python3 scripts/build.py
python3 scripts/release.py
```

The check replays the cloud forecasts and scores in JavaScript and Python, reproduces the prospective tide issue record offline, runs the tests, hashes the bundled raw source, repeats the station extraction, validates the maps and evidence catalogue and checks the generated script. The build writes a self-contained HTML file. The release step also produces the ZIP package. Run the release step before serving a new checkout to include the download link target. The package already contains the explorer at `dist/index.html`.

[Evidence catalogue](data/catalogue.json) · [Raw mirrored instrument file](data/raw/slv16001.dat) · [Machine-readable metadata](metadata.jsonld) · [Research handoff](docs/handoff.md)

The [regional handoff](docs/field-handoff.md) links the acquisition runs, remaining source checks and replay commands. The [manual acquisition workflow](.github/workflows/acquire.yml) downloads fresh copies of the 2024 records, static terrain and reference coast. It checks them against the frozen data before offering an artifact. It never issues a new prediction or requests target measurements. The packaged research views and routine tests require no network data access.

The earlier [0.5.0 spatial motion](https://uwarring82.github.io/earth-twin/Earth-Twin-0.5.0.zip), [0.6.0 four-hour replication](https://uwarring82.github.io/earth-twin/Earth-Twin-0.6.0.zip), [0.7.0 live globe](https://uwarring82.github.io/earth-twin/Earth-Twin-0.7.0.zip) [0.8.0 Point Nemo](https://uwarring82.github.io/earth-twin/Earth-Twin-0.8.0.zip), [0.9.0 regional relief](https://uwarring82.github.io/earth-twin/Earth-Twin-0.9.0.zip), [0.10.0 Ibiza at 10 m](https://uwarring82.github.io/earth-twin/Earth-Twin-0.10.0.zip), [0.11.0 terrain on demand](https://uwarring82.github.io/earth-twin/Earth-Twin-0.11.0.zip), [0.11.1 transfer measurements](https://uwarring82.github.io/earth-twin/Earth-Twin-0.11.1.zip) and [0.12.0 seafloor relief](https://uwarring82.github.io/earth-twin/Earth-Twin-0.12.0.zip) packages remain available. The [release history](docs/release-history.md) identifies the original 0.7.0 snapshot and two later builds that shared its filename.

## Reuse and citation

For an internal reference use **Earth Twin contributors (2026), Earth Twin 0.13.0, Telescope view from a fixed observer, research snapshot, 31 December 2026**. Cite the source data separately. No public licence for original code or notes has been assigned. No project DOI has been minted. No endorsement is implied.

### Point Nemo

- The [media register](data/places/point-nemo-media.json) lists the credits, processing and terms for each image. Retain the ©ESA credit and named creators for educational, editorial or informational use under [ESA’s terms](https://www.esa.int/terms-and-conditions/terms-and-conditions-for-images-and-videos). Other uses require separate permission. Credit NASA and the named contributors under [NASA’s media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/). The deck photograph is by Jacques Grelet / Ifremer, PIRATA FR22, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The International Argo Program and contributing national programs make the data freely available. Argo is part of the Global Ocean Observing System. Cite [Argo GDAC](https://doi.org/10.17882/42182), float 5903961, cycle 125. Credit US Argo, Stephen Riser, NOAA AOML and Ifremer. See [Argo’s acknowledgement guidance](https://argo.ucsd.edu/data/acknowledging-argo/).
- Credit NOAA NCEI for [ETOPO 2022](https://doi.org/10.25921/fd45-gt74) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) for the coastline data under ODbL 1.0. The 3D views use Three.js r170 under the [MIT licence](src/vendor/three-license.md).

### Globe and research studies

NOAA GML SURFRAD data are CC0 1.0. The [observation guide](docs/observations.md) lists both network publications and usage guidance. Solar System Scope / INOVE Earth Day and Earth Night maps are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), NASA-based, downsampled and converted by Earth Phases, projected and relit here. See [attribution](docs/map.md) for reproduction.

[Live globe sources](docs/entrance.md) include NOAA ETOPO 2022, [Mapterhorn and its providers](https://mapterhorn.com/attribution/), [Mapzen and its providers](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), Natural Earth and the IHO-IOC GEBCO Gazetteer of Undersea Feature Names, www.gebco.net. [EUMETSAT infrared imagery](docs/live-weather.md) is retrieved separately when available.

Credit NOAA NCEI and its survey providers for the [Global DEM Mosaic](https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer) and the [EMODnet Bathymetry Consortium (2024)](https://doi.org/10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1) for the European DTM under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The globe reprojects, shades and contours these grids.

Credit NOAA NCEI for ETOPO1 and NOAA CO-OPS for gauge 8638610. Credit NASA Earth Observations and the MODIS Atmosphere Science Team at NASA Goddard for the cloud retrievals. For the regional studies also credit NOAA GOES-R Series, NASA JPL SRTMGL1 via ESA STEP and Natural Earth. See the layer notes for reuse terms and exact acquisitions.
