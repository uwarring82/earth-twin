"""Preserve Natural Earth's 1:10m coast strokes in and around our map window."""
from pathlib import Path
import hashlib
import json
from urllib.request import urlopen

src = ('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/'
       'ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_coastline.geojson')
dest = Path(__file__).resolve().parents[1] / 'data/coast.json'


def crop(points):
    # Keep both ends of all segments whose bounding boxes touch the window.
    # Canvas clips extra edge segments. Never connect separated strokes.
    line = []
    for (x, y), (a, b) in zip(points, points[1:]):
        if max(x,a) >= -79 and min(x,a) <= -73.5 and max(y,b) >= 35 and min(y,b) <= 39:
            if not line:
                line.append([round(x,4),round(y,4)])
            line.append([round(a,4),round(b,4)])
        elif line:
            yield line
            line = []
    if line:
        yield line


if __name__ == '__main__':
    with urlopen(src, timeout=60) as response:
        raw = response.read()
    paths = []
    for f in json.loads(raw)['features']:
        g = f['geometry']
        assert g['type'] in ['LineString', 'MultiLineString']
        for line in ([g['coordinates']] if g['type']=='LineString' else g['coordinates']):
            paths.extend(crop(line))
    assert 400 < sum(map(len,paths)) < 30000
    record = dict(id='natural-earth-chesapeake', source=src, sourceSHA256=hashlib.sha256(raw).hexdigest(),
                  credit='Natural Earth 1:10m coastline, public domain. Orientation only.', lines=paths)
    result = json.dumps(record, separators=(',',':')).encode()+b'\n'
    if dest.exists() and dest.read_bytes() != result:
        raise ValueError('Different coastline. Review before replacing.')
    dest.write_bytes(result)
    print(len(paths), 'strokes', len(result), hashlib.sha256(result).hexdigest())
