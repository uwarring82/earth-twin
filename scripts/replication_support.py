"""Offline ET-CM-4 coverage audit. This script never computes forecast errors.

The original manifest pins the registration, input and prediction files. The
eight subsequent digests below identify the initial verification downloads.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / 'data' / 'replication'
HOURS = (4, 10, 16, 22)
DATES = [f'2022-{m:02}-{d:02}' for m in range(1, 13) for d in (3, 10, 17, 24)]
CELLS, MINIMUM = 10240, 9728
MANIFEST = '8fbdc18c120ee7e9a5db7c2a51c6dff846f3d1d8d2d955a4cddec829dd21d34a'
TARGETS = {
    'targets-04-1.json': 'b532a285c045b4dd45bcfd0e600909208cbf295b30ae776e01c19e32462d3012',
    'targets-04-2.json': 'a8560158e02839a698a34b240c94a0207e9d621dcfaa77034fd5b4506bd912fe',
    'targets-10-1.json': '30b6f91706b0943a35f7b0c537b483d24ab0b5acfaa7dba6c5f42058dc3cab87',
    'targets-10-2.json': 'd368b40c919dffe5cae95507541732dbd98bc6aa5b0e40dc46474fb4170d2de0',
    'targets-16-1.json': '73abb9048e34f6d53f2b7e49a6cccf49609ae8d94c228e860632eef428b8f67e',
    'targets-16-2.json': 'fe19f6d7151f973a55df6963ce59313b9494011c81dc596d591512d1be8b5853',
    'targets-22-1.json': '60eb3a8861c02da6f78d3fe7c9496e0008d5d14e1f4ce5087ac72c4811006035',
    'targets-22-2.json': 'b92a5b6de9ad980ba02ebc9a384578aa0aafff5dfce200cf7f925f4c644fbb8f',
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def verified(path, digest):
    raw = path.read_bytes()
    require(sha256(raw).hexdigest() == digest, f'Digest mismatch for {path}')
    return raw


def check_mask(mask, size):
    require(len(mask) == size and set(mask) <= set('019'), 'Unexpected mask encoding')


def joint_support(forecast, frame, j):
    # Crop only the target. All three prediction masks are already interior.
    target = frame['mask']
    core = ''.join(target[y*176+24:y*176+152] for y in range(24, 104))
    lead = forecast['leads'][j]
    planes = (core, forecast['persistence'], lead['mask'], lead['spatial'])
    for mask in planes:
        check_mask(mask, CELLS)
    return sum('9' not in group for group in zip(*planes, strict=True))


def audit():
    scores = FOLDER / 'scores.json'
    require(not scores.exists() and not scores.is_symlink(), 'ET-CM-4 must remain unscored')
    manifest = json.loads(verified(FOLDER / 'manifest.json', MANIFEST))
    for path, digest in manifest['registration'].items():
        verified(ROOT / path, digest)
    target_hashes = {'data/replication/' + k: v for k, v in TARGETS.items()}
    digests = {**manifest['files'], **target_hashes}
    records = {}
    gaps = {date: [] for date in DATES}
    for hour in HOURS:
        for half in (1, 2):
            for phase in ('inputs', 'predictions', 'targets'):
                name = f'data/replication/{phase}-{hour:02}-{half}.json'
                obj = json.loads(verified(ROOT / name, digests[name]))
                require((obj['id'], obj['hour'], obj['half']) == ('et-cm4-'+phase, hour, half), name)
                days = obj['days']
                missing = obj['exclusions']
                require(sorted(d['date'] for d in days + missing) == DATES[24*half-24:24*half], name)
                if phase == 'inputs':
                    source_sha = digests[name]
                    origins = {d['date']: d for d in days}
                    input_gaps = missing
                if phase == 'predictions':
                    require(obj['inputSHA256'] == source_sha and missing == input_gaps, name)
                    for day in days:
                        frames = origins[day['date']]['frames']
                        require(day['inputHashes'] == [f['maskSHA256'] for f in frames], name)
                        require([l['minutes'] for l in day['leads']] == [30, 60], name)
                else:
                    for day in days:
                        require(len(day['frames']) == 2, name)
                        for frame in day['frames']:
                            mask = frame['mask']
                            check_mask(mask, 176*128)
                            require(frame['maskSHA256'] == sha256(mask.encode()).hexdigest(), name)
                            require(frame['missing'] == mask.count('9'), name)
                    for gap in missing:
                        gaps[gap['date']].append(dict(hour=hour, phase=phase, reason=gap['reason']))
                if phase != 'inputs':
                    for day in days:
                        records[phase, day['date'], hour] = day

    exclusions = [dict(date=date, gaps=gaps[date]) for date in DATES if gaps[date]]
    complete = len(DATES) - len(exclusions)
    require(complete >= 36, 'Date availability precondition failed')
    cases = []
    for date in DATES:
        for hour in HOURS:
            forecast = records.get(('predictions', date, hour))
            obs = records.get(('targets', date, hour))
            for j, minutes in enumerate((30, 60)):
                # A missing pair is distinct from a measured support count of zero.
                valid = None
                if forecast is not None and obs is not None:
                    valid = joint_support(forecast, obs['frames'][j], j)
                require(valid is not None or gaps[date], 'Incomplete pair on complete date')
                cases.append(dict(date=date, hour=hour, minutes=minutes, completeDate=not gaps[date],
                                  valid=valid, possible=CELLS))
    failures = [r for r in cases if r['completeDate'] and r['valid'] < MINIMUM]
    require([(r['date'], r['hour'], r['minutes'], r['valid']) for r in failures]
            == [('2022-04-10', 4, 60, 0)], 'Original zero-support failure did not reproduce')
    return dict(id='et-cm4-support', status='withheld', manifestSHA256=MANIFEST,
                targetSHA256=target_hashes, minimumValid=MINIMUM, completeDates=complete,
                exclusions=exclusions, failures=failures, cases=cases)


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('--write', action='store_true', help='Create the audit record once')
    args = parser.parse_args()
    record = audit()
    data = (json.dumps(record, indent=2, allow_nan=False) + '\n').encode()
    path = FOLDER / 'support.json'
    if args.write:
        with path.open('xb') as f:
            f.write(data)
    require(path.read_bytes() == data, 'Coverage audit differs from the archived record')
    print(f"ET-CM-4 withheld. {record['completeDates']} complete dates. "
          f"10 April 2022 at 04 UTC +60 min had 0/{CELLS} valid cells. "
          f"support.json SHA-256 {sha256(data).hexdigest()}")


if __name__ == '__main__':
    main()
