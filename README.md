# Earth Twin 0.1.0

**[Open Earth Twin](https://uwarring82.github.io/earth-twin/)** · [Morning measurement](https://uwarring82.github.io/earth-twin/#station/16:35) · [Afternoon measurement](https://uwarring82.github.io/earth-twin/#station/21:40) · [Research package](https://uwarring82.github.io/earth-twin/Earth-Twin-0.1.0.zip)

**How much of the sunlight recorded by a tracking instrument reaches a horizontal surface?** Open the bundled explorer in a browser. Choose **Station data**, then jump between **16:35** and **21:40 UTC**. The Sun reaches nearly the same elevation twice. The measured total and the sum of the components agree much more closely in the afternoon.

Earth Twin starts with a global solar model and one local observation record. This is a public research prototype. It follows [Moon Twin’s roadmap](https://github.com/uwarring82/moon-twin/blob/main/docs/roadmap.md) by separating source evidence, model output and visual interpretation. It covers neither global environmental observations nor weather forecasts.

## Use the instrument

- Drag the sphere or use the arrow keys to rotate. Select a point by tapping it or pressing Enter at the centre. Home centres the selected point. Zoom with the buttons or the plus and minus keys. The menu beside the place name accepts coordinates. Freiburg and four other city presets use approximate city positions.
- Choose a date between 2000 and 2030, set UTC as HH:MM or HHMM, scrub the day or press play. A full loop takes 24 seconds. Now reads the device clock once. The sun symbol marks the subsolar point on the visible hemisphere.
- Only the archived station coordinates and date show observed irradiance. Station data restores that record. Its charts allow minute selection. The daylight detail window spans 15–23 UTC. The residual summary always covers the complete quality mask. Append `#station/16:35` or `#station/21:40` to the explorer URL to open an example directly. This initial link does not track later edits.
- Methods & sources links the selected instant to the Apollo 11 viewpoint in Moon Twin. This is the same clock label at a different observer. The external links require a connection. Calculations, maps, exports and measurements run offline.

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

The check runs the tests, hashes the bundled raw source, repeats the station extraction, validates the maps and evidence catalogue and checks the generated script. The build writes a self-contained HTML file. The release step also produces the ZIP package. A clean checkout needs the build step before opening the explorer. The package already contains the explorer.

[Evidence catalogue](data/catalogue.json) · [Raw mirrored instrument file](data/raw/slv16001.dat) · [Machine-readable metadata](metadata.jsonld) · [Research handoff](docs/handoff.md)

## Reuse and citation

For an internal reference use **Earth Twin contributors (2026), Earth Twin 0.1.0, Alamosa solar observatory, research snapshot, 18 December 2026**. Cite the source data separately. NOAA GML SURFRAD data are CC0 1.0. The [observation guide](docs/observations.md) lists both network publications and usage guidance. Solar System Scope / INOVE Earth Day and Earth Night maps are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), NASA-based, downsampled and converted by Earth Phases, projected and relit here. See [attribution](docs/map.md) for reproduction. No endorsement is implied. No public licence for original code or notes has been assigned. No DOI has been minted.
