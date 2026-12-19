"""ET-CM1. Acquire one archive partition after its independent workflow gate.

No network request on import. The --sealed switch acknowledges the external
forecast check; it cannot by itself prove a prior public commitment.
"""
import argparse
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

DATA = Path(__file__).resolve().parents[1] / 'data'
ANCHOR = 'be52fbcf60edd9e9c8b7967718b92eeac2990333875daad6eeb053d766492462'
SLOTS = {'inputs': ((15, 30), (16, 0)), 'targets': ((16, 30), (17, 0))}
WINDOW = timedelta(minutes=5)


def select_key(slot, fetch, root):
    # The tens digit of the minute keeps the 16:00 listing disjoint from
    # the withheld 16:30 slot. Both nominal minutes are multiples of ten.
    prefix = (f'ABI-L2-ACMC/{slot:%Y/%j/%H}/OR_ABI-L2-ACMC-M6_G16_s'
              f'{slot:%Y%j%H}{slot.minute // 10}')
    listing = ET.fromstring(fetch(root + '?list-type=2&prefix=' + prefix))
    if listing.findtext('{*}IsTruncated') != 'false':
        raise ValueError(f'Incomplete listing for {slot}')
    pattern = re.compile(re.escape(prefix) + r'[0-4][0-5][0-9]{2}_e[0-9]{14}_c[0-9]{14}\.nc')
    keys = sorted(e.text for e in listing.findall('.//{*}Key') if pattern.fullmatch(e.text or ''))
    if not keys:
        raise ValueError(f'Missing GOES-16 CONUS Mode 6 scan for {slot}')
    return keys[0]


def validate_clock(slot, key, start, end):
    times = [datetime.fromisoformat(s.replace('Z', '+00:00')) for s in (start, end)]
    if not (start.endswith('Z') and end.endswith('Z')
            and slot <= times[0] < slot + WINDOW and times[0] < times[1] < slot + 2 * WINDOW):
        raise ValueError(f'Unexpected scene time for {slot}: {start}, {end}')
    # NetCDF start and end labels must agree with the object key to tenths.
    s, e = (t.strftime('%Y%j%H%M%S%f')[:14] for t in times)
    if f'_s{s}_e{e}_c' not in key:
        raise ValueError(f'Object key and scene times differ for {slot}')


def acquire(slot, ref, abi):
    key = select_key(slot, abi.fetch, abi.ROOT)
    url = abi.ROOT + key
    raw = abi.fetch(url)
    with abi.netCDF4.Dataset('scene.nc', memory=raw) as nc:
        start, end = nc.time_coverage_start, nc.time_coverage_end
        validate_clock(slot, key, start, end)
        rows, cols, geometry = abi.coordinates(nc)
        flags = {v: str(getattr(nc[v], 'flag_meanings', '')) for v in ('BCM', 'DQF')}
        if geometry != ref['sourceProjection'] or flags != ref['sourceFlags']:
            raise ValueError(f'Unexpected source grid, detector indices or flag definitions for {slot}')
        bcm, dqf = (abi.sample(nc, name, rows, cols) for name in ('BCM', 'DQF'))
        valid = (dqf == 0) & ((bcm == 0) | (bcm == 1))
        codes = abi.np.where(valid, bcm, 9)
        encoded = (48 + codes).astype('u1').tobytes()
        mask = encoded.decode('ascii')
        hist = {str(k): int(n) for k, n in zip(*abi.np.unique(dqf, return_counts=True))}
    print(slot.isoformat(), key, sha256(raw).hexdigest(), flush=True)
    return dict(nominal=slot.strftime('%H:%M'), start=start, end=end, url=url,
                sha256=sha256(raw).hexdigest(), maskSHA256=sha256(encoded).hexdigest(),
                dqfCounts=hist, cloudy=mask.count('1'), missing=mask.count('9'), mask=mask)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('partition', choices=SLOTS)
    parser.add_argument('--sealed', action='store_true')
    args = parser.parse_args()
    if args.sealed != (args.partition == 'targets'):
        parser.error('Use inputs alone, or targets --sealed after committing the forecasts.')
    dest = DATA / f'motion-{args.partition}.json'
    if dest.exists():
        raise SystemExit(f'Will not overwrite {dest.name}')
    anchor = (DATA / 'sky.json').read_bytes()
    if sha256(anchor).hexdigest() != ANCHOR:
        raise ValueError('The original Chesapeake grid anchor has changed')
    ref = json.loads(anchor)
    import acquire_clouds as abi
    if any(ref[k] != v for k, v in abi.GRID.items()):
        raise ValueError('The sampling window changed')
    series = dict(id='et-cm1-' + args.partition, product=ref['product'], doi=ref['doi'],
                  **abi.GRID, sourceProjection=ref['sourceProjection'], sourceFlags=ref['sourceFlags'],
                  codes=ref['codes'], anchorSHA256=ANCHOR, days=[])
    for month in range(1, 13):
        day = datetime(2024, month, 15, tzinfo=timezone.utc)
        frames = [acquire(day.replace(hour=h, minute=m), ref, abi) for h, m in SLOTS[args.partition]]
        series['days'].append(dict(date=day.date().isoformat(), frames=frames))
    payload = (json.dumps(series, indent=2, allow_nan=False) + '\n').encode()
    with dest.open('xb') as f:
        f.write(payload)
    print(dest.name, len(payload), sha256(payload).hexdigest(), flush=True)


if __name__ == '__main__':
    main()
