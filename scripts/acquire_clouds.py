"""Reproject seven archived NOAA GOES-16 CONUS cloud masks over Chesapeake Bay."""

import hashlib
import json
from datetime import datetime
from pathlib import Path
import re
import time
from urllib.error import URLError
from urllib.request import urlopen
import xml.etree.ElementTree as ET

import netCDF4
import numpy as np
from pyproj import Proj


ROOT = 'https://noaa-goes16.s3.amazonaws.com/'
TARGET = Path(__file__).resolve().parents[1] / 'data' / 'sky.json'
GRID = dict(west=-79, east=-73.5, south=35, north=39, width=176, height=128)
HOURS = range(15, 22)


def fetch(url):
    for attempt in range(3):
        try:
            with urlopen(url, timeout=40) as response:
                return response.read()
        except (URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                raise
            time.sleep(2**attempt)


def source(hour):
    prefix = f'ABI-L2-ACMC/2024/001/{hour:02}/OR_ABI-L2-ACMC-M6_G16_s2024001{hour:02}'
    root = ET.fromstring(fetch(ROOT + '?list-type=2&prefix=' + prefix))
    keys = sorted(e.text for e in root.findall('.//{*}Key')
                  if re.fullmatch(prefix + r'\d{5}_e\d{14}_c\d{14}\.nc', e.text))
    if not keys or root.findtext('{*}IsTruncated') != 'false':
        raise ValueError(f'No complete GOES-16 listing for {prefix}')
    return ROOT + keys[0]


def nearest(axis, angles):
    # Work in unpacked scan radians. Avoid assuming an exact step size.
    direction = np.sign(axis[-1] - axis[0])
    axis, angles = axis * direction, angles * direction
    if not (np.all(np.diff(axis) > 0) and np.all((axis[0] <= angles) & (angles <= axis[-1]))):
        raise ValueError('Grid does not cover the requested region')
    return np.searchsorted((axis[1:] + axis[:-1]) / 2, angles, side='right')


def coordinates(nc):
    p = nc['goes_imager_projection']
    if p.sweep_angle_axis != 'x' or abs(float(p.longitude_of_projection_origin) + 75) > 1:
        raise ValueError('Unexpected satellite projection')
    h = float(p.perspective_point_height)
    params = dict(proj='geos', sweep='x', h=h, a=float(p.semi_major_axis),
                  b=float(p.semi_minor_axis), lon_0=float(p.longitude_of_projection_origin))
    # Centres of north-up 1/32-degree bins, east-positive longitude.
    lon = GRID['west'] + (np.arange(GRID['width']) + 0.5) / 32
    lat = GRID['north'] - (np.arange(GRID['height']) + 0.5) / 32
    x, y = Proj(**params)(*np.meshgrid(lon, lat), errcheck=True)
    axes = {}
    for key in ('x', 'y'):
        coord = nc[key]
        axes[key] = np.asarray(coord[:], dtype=float)
        # Preserve enough to check every source index independently.
        params[key] = dict(size=len(coord), scale=float(coord.scale_factor),
                           offset=float(coord.add_offset), dtype=str(coord[:].dtype))
    col = nearest(axes['x'], x / h)
    row = nearest(axes['y'], y / h)
    # Pin the complete native pixel selection, in (row, column) pairs.
    pairs = np.stack((row, col), axis=-1).astype('<u4').tobytes()
    params['indexSHA256'] = hashlib.sha256(pairs).hexdigest()
    return row, col, params


def sample(nc, name, rows, cols):
    var = nc[name]
    if var.dimensions != ('y', 'x'):
        raise ValueError(f'Unexpected dimensions for {name}')
    r, c = rows.min(), cols.min()
    box = var[r:rows.max()+1, c:cols.max()+1].astype(np.int32)
    return np.ma.filled(box, -1)[rows-r, cols-c]


def acquire(hour):
    url = source(hour)
    content = fetch(url)
    with netCDF4.Dataset('scene.nc', memory=content) as nc:
        start, end = nc.time_coverage_start, nc.time_coverage_end
        if not (start.startswith(f'2024-01-01T{hour:02}:') and start.endswith('Z')
                and end.endswith('Z') and datetime.fromisoformat(start) < datetime.fromisoformat(end)):
            raise ValueError('Unexpected scene time')
        rows, cols, projection = coordinates(nc)
        bcm, dqf = (sample(nc, name, rows, cols) for name in ('BCM', 'DQF'))
        flags = {key: str(getattr(nc[key], 'flag_meanings', '')) for key in ('BCM', 'DQF')}
        valid = (dqf == 0) & ((bcm == 0) | (bcm == 1))
        if not valid.any():
            raise ValueError(f'No valid samples. Flags {flags}')
        mask = (48 + np.where(valid, bcm, 9)).astype('u1').tobytes().decode('ascii')
        hist = {str(k): int(n) for k, n in zip(*np.unique(dqf, return_counts=True))}
        print(url, start, end, flags, hist, 'cloudy', mask.count('1'), flush=True)
        return dict(hour=hour, start=start, end=end, url=url, sha256=hashlib.sha256(content).hexdigest(),
                    dqfCounts=hist, missing=mask.count('9'), cloudy=mask.count('1'),
                    maskSHA256=hashlib.sha256(mask.encode('ascii')).hexdigest(), mask=mask), projection, flags


def main():
    scenes = [acquire(hour) for hour in HOURS]
    _, geometry, flags = scenes[0]
    if not all(p == geometry and f == flags for _, p, f in scenes):
        raise ValueError('Projection, pixel registration or flags differ between scenes')
    series = dict(id='goes16-chesapeake-20240101', product='GOES-16 ABI-L2-ACMC', doi='10.7289/V5SF2TGP', date='2024-01-01',
                  **GRID, sourceProjection=geometry, sourceFlags=flags,
                  codes={'0': 'clear', '1': 'cloudy', '9': 'unavailable'},
                  frames=[scene for scene, _, _ in scenes])
    payload = (json.dumps(series, indent=2) + '\n').encode()
    if TARGET.exists() and TARGET.read_bytes() != payload:
        raise ValueError('Archive differs from pinned sky.json. Investigate before replacing.')
    TARGET.parent.mkdir(exist_ok=True, parents=True)
    TARGET.write_bytes(payload)
    print('sky.json', len(payload), hashlib.sha256(payload).hexdigest())


if __name__ == '__main__':
    main()
