"""ET-CM-6. Acquire one archive partition at one of four fixed origins.

Target access requires the digest of the published forecast manifest.
The caller independently verifies the forecasts before invoking this CLI.
"""
import argparse
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import re

from motion_acquire import ANCHOR, DATA, acquire

HOURS = ('04', '10', '16', '22')
OFFSETS = {'inputs': (-30, 0), 'targets': (30, 60)}


def collect(partition, hour, half, ref, abi):
    if any(ref[k] != v for k, v in abi.GRID.items()):
        raise ValueError('Grid changed')
    series = dict(id='et-cm6-' + partition, hour=hour, half=half,
                  product=ref['product'], doi=ref['doi'], **abi.GRID,
                  sourceProjection=ref['sourceProjection'], sourceFlags=ref['sourceFlags'],
                  codes=ref['codes'], anchorSHA256=ANCHOR, days=[], exclusions=[])
    for month in range(6 * half - 5, 6 * half + 1):
        for day in (3, 10, 17, 24):
            origin = datetime(2024, month, day, hour, tzinfo=timezone.utc)
            label = origin.date().isoformat()
            frames = []
            for minutes in OFFSETS[partition]:
                slot = origin + timedelta(minutes=minutes)
                try:
                    frame = acquire(slot, ref, abi)
                except ValueError as exc:
                    # Only complete-listing absence is a recoverable reader error.
                    # Discard partial pairs and never substitute an adjacent scan.
                    if str(exc) != f'Missing GOES-16 CONUS Mode 6 scan for {slot}':
                        raise
                    series['exclusions'].append(dict(date=label, reason=str(exc)))
                    print('Excluded', hour, label, str(exc), flush=True)
                    break
                # Preserve an entirely unclassified grid for auditing. Even
                # one valid cell keeps the frame subject to the usual checks.
                if frame['mask'] == '9' * (176 * 128):
                    reason = f'Empty GOES-16 CONUS Mode 6 scan for {slot}'
                    series['exclusions'].append(dict(date=label, reason=reason, frame=frame))
                    print('Excluded', hour, label, reason, flush=True)
                    break
                frames.append(frame)
            else:
                series['days'].append(dict(date=label, frames=frames))
    return series


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('partition', choices=OFFSETS)
    parser.add_argument('hour', choices=HOURS)
    parser.add_argument('--sealed', action='store_true')
    parser.add_argument('--manifest-sha256')
    args = parser.parse_args(argv)
    folder = DATA / 'multihour'
    paths = [folder / f'{args.partition}-{args.hour}-{half}.json' for half in (1, 2)]
    for dest in paths:
        if dest.exists() or dest.is_symlink():
            raise SystemExit(f'Will not overwrite {dest.name}')
    if args.partition == 'targets':
        if not args.sealed or not re.fullmatch('[0-9a-f]{64}', args.manifest_sha256 or ''):
            parser.error('Targets require --sealed and --manifest-sha256 DIGEST')
        manifest = (folder / 'manifest.json').read_bytes()
        if sha256(manifest).hexdigest() != args.manifest_sha256:
            raise ValueError('Manifest bytes differ from the committed digest')
    elif args.sealed or args.manifest_sha256 is not None:
        parser.error('Input collection takes no seal or digest')
    original = (DATA / 'sky.json').read_bytes()
    if sha256(original).hexdigest() != ANCHOR:
        raise ValueError('Original grid anchor changed')
    ref = json.loads(original)
    import acquire_clouds
    # Finish both halves before writing either one. A transport/metadata
    # error must not leave a partial archive that could enter the test.
    payloads = []
    for half in (1, 2):
        series = collect(args.partition, int(args.hour), half, ref, acquire_clouds)
        payloads.append((json.dumps(series, indent=2, allow_nan=False) + '\n').encode())
    folder.mkdir(exist_ok=True)
    for dest, content in zip(paths, payloads, strict=True):
        with dest.open('xb') as f:
            f.write(content)
        print(dest.name, len(content), sha256(content).hexdigest())


if __name__ == '__main__':
    main()
