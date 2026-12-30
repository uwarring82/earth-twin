"""Rebuild the optional Mapterhorn source hints, never the DEM itself.

Requires NumPy and pmtiles==3.8.2, only for this one-off import.
Run python3 scripts/terrain-coverage.py --download /tmp/mapterhorn
or omit --download to reuse the three pinned inputs in that directory.
"""

import argparse
import base64
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.request import urlopen
import zlib

import numpy as np
from pmtiles.reader import MemorySource, Reader
from pmtiles.tile import Compression, deserialize_directory, zxy_to_tileid


OUT = Path(__file__).resolve().parents[1] / 'data' / 'terrain-coverage.json'
HOST = 'https://download.mapterhorn.com/'
INPUTS = {
    'coverage-index.pmtiles': 'b21777a5dd56af562fae1bc9fc965dd87f8b9aea081f16ee92e8849ea4163061',
    'download_urls.json': '6824004ca43c0e15f7476fafa8b9bf5b96fe15a954b58f41a6649f4e3d458aff',
    'attribution.json': '09f9a9db46bd55a38b4612f0f76a771bd321ed5a75f6e9f3e1170f73eec312c2',
}
Z = 12
N = 1 << Z


def fetch(folder, name, download):
    path = folder / name
    if download and not path.exists():
        with urlopen(HOST + name, timeout=90) as response:
            data = response.read()
    else:
        data = path.read_bytes()
    if sha256(data).hexdigest() != INPUTS[name]:
        raise ValueError(f'Unexpected bytes in {name}. Review the upstream revision first.')
    if not path.exists():
        folder.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return data


def availability(items):
    # The catalog describes regional PMTiles archives by their XYZ z6 parent.
    # An archive does not guarantee every possible child tile is present.
    regions = ['0'] * 4096
    for item in items:
        if not item['min_zoom'] <= 13 <= item['max_zoom']:
            continue
        match = re.fullmatch(r'6-(\d+)-(\d+)\.pmtiles', item['name'])
        if not match:
            raise ValueError(item['name'])
        x, y = map(int, match.groups())
        if not (x < 64 and y < 64) or regions[y*64+x] == '1':
            raise ValueError(item['name'])
        regions[y*64+x] = '1'
    return ''.join(regions)


def classify(raw, catalog):
    sources = json.loads(raw)
    if not sources:
        return 0
    fine = 0
    for key, metadata in sources.items():
        resolution = metadata.get('resolution')
        if key in catalog and catalog[key] != resolution:
            raise ValueError(f'Conflicting nominal resolution for {key}')
        if resolution is not None and 0 < resolution <= 10:
            fine += 1
    return 3 if fine == len(sources) else 2 if fine else 1


def coverage(index, catalog):
    read = MemorySource(index)
    header = Reader(read).header()
    if (header['max_zoom'] != Z or header['tile_compression'] != Compression.NONE
            or header['internal_compression'] != Compression.GZIP):
        raise ValueError('Unexpected coverage index format')

    def entries(offset, length):
        for entry in deserialize_directory(read(offset, length)):
            if entry.run_length:
                yield entry
            else:
                yield from entries(header['leaf_directory_offset'] + entry.offset, entry.length)

    @lru_cache(maxsize=None)
    def category(offset, length):
        return classify(read(header['tile_data_offset'] + offset, length), catalog)

    # Fill the PMTiles Hilbert runs once. Reading each z12 tile separately
    # would repeat millions of directory lookups for the same source lists.
    linear = np.zeros(N*N, dtype=np.uint8)
    start = zxy_to_tileid(Z, 0, 0)
    for entry in entries(header['root_offset'], header['root_length']):
        left = entry.tile_id - start
        right = left + entry.run_length
        if right > 0:
            linear[max(0, left):right] = category(entry.offset, entry.length)

    # The Hilbert curve enters the top-left quadrant transposed and exits
    # the top-right one reflected. Expand to the ordinary XYZ row order.
    order = np.zeros((1, 1), dtype=np.uint32)
    for _ in range(Z):
        n = order.size
        order = np.block([[order.T, order.T[::-1, ::-1] + 3*n],
                          [order + n, order + 2*n]])
    for y in range(0, N, 53):
        for x in range(0, N, 47):
            if int(order[y, x]) + start != zxy_to_tileid(Z, x, y):
                raise ValueError('Unexpected PMTiles ordering')
    return linear[order]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    files = {name: fetch(args.folder, name, args.download) for name in INPUTS}
    catalog = json.loads(files['attribution.json'])
    downloads = json.loads(files['download_urls.json'])
    regions = availability(downloads['items'])
    cells = coverage(files['coverage-index.pmtiles'],
                     {item['source']: item.get('resolution') for item in catalog})
    counts = np.bincount(cells.ravel(), minlength=4).tolist()
    packed = (cells[:, 0::4] | cells[:, 1::4] << 2 |
              cells[:, 2::4] << 4 | cells[:, 3::4] << 6).tobytes()
    compressed = zlib.compress(packed, 9)
    # Give every hinted cell full fine coverage for a conservative
    # storage scenario, including mixed sources and coastal water.
    sine = np.tanh(np.pi * (1 - 2*np.arange(N+1)/N))
    area = 510072000 * (sine[:-1] - sine[1:]) / (2*N)
    fine_km2 = round((cells >= 2).sum(axis=1) @ area)
    result = {
        'version': 1,
        'release': downloads['version'],
        'accessed': '2026-12-30',
        'attribution': 'https://mapterhorn.com/attribution/',
        'example': 'https://mapterhorn.com/examples/attribute-visible-sources/example.html',
        'sources': [{'url': HOST + name, 'sha256': digest} for name, digest in INPUTS.items()],
        'sourceAccessYears': sorted(set(item['access_year'] for item in catalog)),
        'zoom': Z,
        'encoding': 'XYZ z12 row-major. Four 2-bit cells per byte, low pair first. zlib then base64.',
        'classes': [
            'No entry. This can include land, ocean and ice.',
            'No source at 10 m or finer listed.',
            'At least one source at 10 m or finer, alongside coarser or unknown sources.',
            'Listed sources all at 10 m or finer.',
        ],
        'limits': ('The index describes sources intersecting a tile. It does not establish '
                   'the source used at a given pixel, survey accuracy or land area covered.'),
        'counts': counts,
        'fineCellFootprintKm2': fine_km2,
        'planetArchiveBytes': next(i['size'] for i in downloads['items'] if i['name'] == 'planet.pmtiles'),
        'allTerrainArchiveBytes': sum(i['size'] for i in downloads['items']),
        'regionEncoding': 'XYZ z6 row-major. 1 means an archive including z13 is listed.',
        'regionCount': regions.count('1'),
        'regions': regions,
        'packedSHA256': sha256(packed).hexdigest(),
        'cells': base64.b64encode(compressed).decode('ascii'),
    }
    OUT.write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
    print(counts, result['regionCount'], 'regions,', OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
