"""ET-CM-2 uses the original scene reader, with a new calendar and fixed gap handling."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from motion_acquire import ANCHOR, DATA, SLOTS, acquire


def collect(partition, ref, abi):
    if any(ref[k] != v for k, v in abi.GRID.items()):
        raise ValueError('Grid changed')
    series = dict(id='et-cm2-' + partition, product=ref['product'], doi=ref['doi'],
                  **abi.GRID, sourceProjection=ref['sourceProjection'], sourceFlags=ref['sourceFlags'],
                  codes=ref['codes'], anchorSHA256=ANCHOR, days=[], exclusions=[])
    for month in range(1, 13):
        day = datetime(2024, month, 8, tzinfo=timezone.utc)
        date = day.date().isoformat()
        try:
            frames = [acquire(day.replace(hour=h, minute=m), ref, abi) for h, m in SLOTS[partition]]
        except ValueError as exc:
            # Empty, nontruncated matching slot only. Never skip transport or registration failures.
            if not str(exc).startswith('Missing GOES-16 CONUS Mode 6 scan for '):
                raise
            print('Excluded', date, str(exc), flush=True)
            series['exclusions'].append(dict(date=date, reason=str(exc)))
            continue
        series['days'].append(dict(date=date, frames=frames))
    return series


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('partition', choices=SLOTS)
    parser.add_argument('--sealed', action='store_true')
    args = parser.parse_args()
    if args.sealed != (args.partition == 'targets'):
        parser.error('Use inputs alone, or targets --sealed after the external confirmation.')
    target = DATA / ('motion-' + args.partition + '.json')
    if target.exists():
        raise SystemExit('Refusing to overwrite an existing partition')
    original = (DATA / 'sky.json').read_bytes()
    if sha256(original).hexdigest() != ANCHOR:
        raise ValueError('Original grid anchor changed')
    import acquire_clouds
    series = collect(args.partition, json.loads(original), acquire_clouds)
    content = (json.dumps(series, indent=2, allow_nan=False) + '\n').encode()
    with target.open('xb') as f:
        f.write(content)
    print(target.name, len(content), sha256(content).hexdigest())


if __name__ == '__main__':
    main()
