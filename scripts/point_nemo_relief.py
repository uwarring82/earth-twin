"""Reproduce the Point Nemo window from a pinned NOAA ETOPO 2022 TIFF tile.

Run with an optional path to the *compressed tile* (not the whole GeoTIFF).
Uses only the Python standard library. The byte range is from the file's
TileOffsets / TileByteCounts, tile index 32 * ceil(21600 / 256) + 13.
"""
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys
from urllib.request import Request, urlopen
import zlib

URL = ('https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/'
       '60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif')
SPAN = '279183708-279288210'
SHA = 'cc672b5db32a57dadf89a10936117dc2e4dcac94394292902135d492b3ac99fb'


def extract(raw):
    if sha256(raw).hexdigest() != SHA:
        raise ValueError('Unexpected TIFF tile. Inspect NOAA version before updating.')
    data = bytearray(zlib.decompress(raw))
    assert len(data) == 256 * 256 * 4
    rows = []
    # Adobe TIFF Predictor 3. Undo horizontal differencing across a whole row,
    # then interleave the four byte planes, most significant byte first.
    for y in range(108, 189):
        line = data[1024*y:1024*(y+1)]
        for i in range(1, len(line)):
            line[i] = (line[i-1] + line[i]) % 256
        row = [-struct.unpack('>f', line[x::256])[0] for x in range(8, 129)]
        if not all(0 < depth < 11000 for depth in row):
            raise ValueError('Unexpected depth or nodata')
        rows.append([round(depth) for depth in row])
    assert (rows[40][60], rows[32][60]) == (3528, 3524)
    return dict(provider='NOAA NCEI · ETOPO 2022', url=URL, doi='https://doi.org/10.25921/fd45-gt74',
                byte_range=SPAN, tile_sha256=SHA, units='m below EGM2008, rounded to nearest metre',
                first_col=3336, first_row=8300, step_arcsec=60, width=121, height=81,
                order='Pixel centres. Columns east from 180° W, rows south from 90° N, zero-based.',
                depth=rows)


if __name__ == '__main__':
    if len(sys.argv) > 1:
        tile = Path(sys.argv[1]).read_bytes()
    else:
        with urlopen(Request(URL, headers={'Range': 'bytes=' + SPAN}),timeout=60) as response:
            if response.status != 206:
                raise ValueError('Server did not return a byte range')
            tile = response.read(104504)
    print(json.dumps(extract(tile), ensure_ascii=False, separators=(',', ':')))
