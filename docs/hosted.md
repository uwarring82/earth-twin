# Website and offline copies

Use a clean checkout and build the research package **before** assembling the site. The package includes a self-contained `dist/index.html`. The [release script](../scripts/release.py) rebuilds that file from source, even if a hosted version is already present. The list of packaged inputs excludes any files left under `dist/records/`.

```sh
python3 scripts/release.py
# Run the three single-file browser checks against dist/index.html here.
python3 scripts/build.py --hosted
CHROMIUM_PATH="$(command -v google-chrome)" node scripts/check-hosted.cjs
```

The [builder](../scripts/build.py) replaces the index in `dist/` for the website. Serve that directory over HTTP or HTTPS. Publish the index and `records/*.json` together, and include both in the deployment checksums. The package ZIP keeps its embedded data. Running the builder without `--hosted` restores the single-file index. The `--point-nemo` and `--paired` field copies always contain their own data.

## When data loads

The website keeps the globe maps, global layers, solar geometry, navigation and small geographic summaries in the index. Opening a Point Nemo record loads the six photographs, profile and relief grid as one group. Opening a field study loads a shared group with the bay, valley and tide data. The motion, spatial and replication analyses each have their own additional group. A deep link follows the same rules as navigation from the globe.

The [loader](../src/records.js) requests the files from the same directory tree. Each filename contains a prefix of its SHA-256, and the index specifies the full digest as fetch integrity metadata. A missing or mismatched response offers retry and cancellation. Changing route abandons any pending view. Successfully fetched groups stay available for the lifetime of the page. Downloading **Evidence JSON** loads the remaining groups first, so that a partial visit still exports a complete dataset.

The same build writes `dist/scope/` with the [telescope module](scope.md)
and the five files it pins. Publish that folder with the index.
[Its check](../scripts/check-scope.cjs) loads the module from a second page.

The [browser test](../scripts/check-hosted.cjs) uses a loopback server and Playwright. It verifies demand loading, navigation, evidence export, rejection of damaged data, cancellation and retry. A separate [weather service](live-weather.md) can supply current cloud imagery when enabled.

## Continuous checks

Each pull request fetches the Moon Twin commit recorded in [the pair register](../data/twin-layers.source.json). The solar and comparison registers must pin the same revision. Set `MOON_TWIN_DIR` to a checkout containing it before running `python3 scripts/check.py` locally. CI runs all three standalone browser checks and the hosted test with Playwright 1.62.1 and the runner's Google Chrome. The separate weekly workflow compares current Moon Twin files and lunar passages with this release. It cannot deploy or change the pins.
