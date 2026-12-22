# Point Nemo

[Open the place](https://uwarring82.github.io/earth-twin/#place/point-nemo) · [data with sources and rights](../data/places/point-nemo.json)

Point Nemo is the first place a visitor can go to. Every value on its card comes from the data file and is marked computed, modelled, published or drawn.

## Two positions

The often quoted 48°52.6′S 123°23.6′W is Hrvoje Lukatela's 2002 result from the Digital Chart of the World. His 2022 result from OpenStreetMap coastlines, 49.0026°S 123.3919°W, lies about 14 km south and 13 km farther from land. Both are in [his account](https://www.lukatela.com/pointNemoRevisited/).

## Reproduce the coast distances

Download [coastlines-split-4326.zip](https://osmdata.openstreetmap.de/data/coastlines.html) (about 930 MB, © OpenStreetMap contributors, ODbL) and unpack it outside this repository. With numpy installed:

```sh
python3 -P scripts/point_nemo_coasts.py /path/to/coastlines-split-4326/lines.shp
```

The run of 22 December 2026 used the file of 16 December (SHA-256 `e7f0a675f35299cd7aeef6a4f8a5f127721433e5da8cacf34bcb2e361e5ded32`). Segments within 2900 km of the area were compared on WGS 84. The search for the farthest point ended at -49.00258, -123.39186, 2701.066 km. A newer coastline file can give other figures.

`tests/point-nemo.test.cjs` checks the stored positions against the three stored coast points without that download. It does not show that no other coast is nearer; the script above does.

## Limits

Coastline data are uncertain, the Antarctic coast most. Depth, water temperature and current are gridded products, not measurements made at the point. The current mean covers December 2011 to September 2014. No count of spacecraft brought down in the region is given.

Built with AI assistance: data and checks by Claude Sonnet 5.6, view and tests drafted by Codex.
