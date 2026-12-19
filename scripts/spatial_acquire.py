"""ET-CM-3. Use the existing GOES reader for two independent archive partitions.

The forecast digest binds the target run to the separately published prediction
bytes. The workflow must obtain that digest from the prior public commitment.
"""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import re

from motion_acquire import ANCHOR, DATA, SLOTS, acquire


def _collect(partition, ref, abi):
    if any(ref[k] != v for k, v in abi.GRID.items()):
        raise ValueError('Grid changed')
    series = dict(id='et-cm3-' + partition, product=ref['product'], doi=ref['doi'],
                  **abi.GRID, sourceProjection=ref['sourceProjection'], sourceFlags=ref['sourceFlags'],
                  codes=ref['codes'], anchorSHA256=ANCHOR, days=[], exclusions=[])
    for month in range(1, 13):
        for day in (5, 20):
            date = datetime(2023, month, day, tzinfo=timezone.utc)
            label = date.date().isoformat()
            frames = []
            for h, m in SLOTS[partition]:
                slot = date.replace(hour=h, minute=m)
                try:
                    frames.append(acquire(slot, ref, abi))
                except ValueError as exc:
                    # Only an absent scan in a complete listing excludes this date.
                    # Retain no partial pair. All other failures abort the partition.
                    if str(exc) != f'Missing GOES-16 CONUS Mode 6 scan for {slot}':
                        raise
                    series['exclusions'].append(dict(date=label, reason=str(exc)))
                    print('Excluded', label, str(exc), flush=True)
                    break
            else:
                series['days'].append(dict(date=label, frames=frames))
    return series


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('partition', choices=SLOTS)
    parser.add_argument('--sealed', action='store_true')
    parser.add_argument('--predictions-sha256')
    args = parser.parse_args(argv)
    dest = DATA / f'spatial-{args.partition}.json'
    if dest.exists():
        raise SystemExit(f'Will not overwrite {dest.name}')
    if args.partition == 'targets':
        if not args.sealed or not re.fullmatch('[0-9a-f]{64}', args.predictions_sha256 or ''):
            parser.error('Targets require --sealed and --predictions-sha256 DIGEST')
        predictions = (DATA / 'spatial-predictions.json').read_bytes()
        if sha256(predictions).hexdigest() != args.predictions_sha256:
            raise ValueError('Prediction bytes differ from the committed digest')
    elif args.sealed or args.predictions_sha256 is not None:
        parser.error('Input collection takes no seal or digest')
    original = (DATA / 'sky.json').read_bytes()
    if sha256(original).hexdigest() != ANCHOR:
        raise ValueError('Original grid anchor changed')
    import acquire_clouds
    series = _collect(args.partition, json.loads(original), acquire_clouds)
    content = (json.dumps(series, indent=2, allow_nan=False) + '\n').encode()
    with dest.open('xb') as f:
        f.write(content)
    print(dest.name, len(content), sha256(content).hexdigest())


if __name__ == '__main__':
    main()
