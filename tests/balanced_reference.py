"""Offline, independent ET-CM-7 audit using the frozen ET-CM-3 Python model.

--synthetic uses no files. --predictions checks every available input pair,
including origins on incomplete dates, without reading any targets or scores.
The default mode also reconstructs each score and each aggregation level.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path

from spatial_reference import LEADS, check, compare, crop, forecast, losses
from replication_reference import HOURS, check_frame, combine, nominal, stamp

DATA = Path(__file__).resolve().parents[1] / 'data' / 'balanced'
DATES = [f'2023-{m:02}-{d:02}' for m in range(1, 13) for d in (3, 10, 17, 24)]
EMPTY = '9' * (176 * 128)


def gap(item, hour, phase):
    for slot in nominal(item['date'], hour, phase):
        if item['reason'] == f'Missing GOES-16 CONUS Mode 6 scan for {slot}':
            check('frame' not in item, 'absent key with a frame')
            return
        if item['reason'] == f'Incomplete GOES-16 CONUS Mode 6 scan for {slot}':
            check('frame' in item, 'incomplete frame must be archived')
            frame = item['frame']
            check_frame(frame, slot)
            check('9' in frame['mask'], 'complete frame incorrectly excluded')
            return
    raise AssertionError('unexpected exclusion')


def load(phase, hour, half):
    raw = (DATA / f'{phase}-{hour:02}-{half}.json').read_bytes()
    record = json.loads(raw)
    compare(dict(id='et-cm7-'+phase, hour=hour, half=half), record, phase)
    present = [r['date'] for r in record['days']]
    absent = [r['date'] for r in record['exclusions']]
    check(present == sorted(present) and
          sorted(present + absent) == DATES[24*(half-1):24*half], f'{phase} coverage')
    if phase != 'predictions':
        for item in record['exclusions']:
            gap(item, hour, phase)
        for row in record['days']:
            for frame, slot in zip(row['frames'], nominal(row['date'], hour, phase), strict=True):
                check_frame(frame, slot)
                check('9' not in frame['mask'], 'incomplete frame in a retained pair')
    return record, sha256(raw).hexdigest()


def forecasts(gaps):
    regenerated = {}
    for hour in HOURS:
        for half in (1, 2):
            data, digest = load('inputs', hour, half)
            predictions, _ = load('predictions', hour, half)
            compare(dict(inputSHA256=digest, exclusions=data['exclusions'],
                         core=dict(left=24, top=24, width=128, height=80)), predictions, 'origin')
            for g in data['exclusions']:
                gaps[g['date']].append(dict(hour=hour, phase='inputs', reason=g['reason']))
            for source, stored in zip(data['days'], predictions['days'], strict=True):
                date = source['date']
                earlier, origin = source['frames']
                label = f'{date} {hour:02} UTC'
                compare(dict(date=date, originStart=origin['start'],
                             inputHashes=[earlier['maskSHA256'], origin['maskSHA256']]), stored, label)
                rigid, nodes, p, fixed, spatial = forecast(earlier['mask'], origin['mask'])
                compare(rigid, stored['fit'], label + ' global')
                for i, (n, actual) in enumerate(zip(nodes, stored['nodes'], strict=True)):
                    if n['fallback']:
                        n['boundary'] = rigid['boundary']
                    compare(n, actual, label + f' node {i}')
                check(stored['persistence'] == p, label + ' persistence')
                check([l['minutes'] for l in stored['leads']] == LEADS, label + ' leads')
                for j, lead in enumerate(stored['leads']):
                    check(lead['mask'] == fixed[j], label + ' rigid mask')
                    check(lead['spatial'] == spatial[j], label + ' spatial mask')
                regenerated[date, hour] = stamp(origin['start']), p, fixed, spatial
    return regenerated


def complete(gaps):
    retained = [d for d in DATES if not gaps[d]]
    check(len(retained) >= 36, 'too few dates with all four hours')
    return retained


def replay(predictions_only):
    gaps = {d: [] for d in DATES}
    rebuilt = forecasts(gaps)
    count = len(complete(gaps))
    print(f'Independent ET-CM-7 audit passed for {len(rebuilt)} origins, '
          f'{len(rebuilt)*5} maps and {count} complete input dates.')
    if predictions_only:
        return
    targets = {}
    for hour in HOURS:
        for half in (1, 2):
            data, _ = load('targets', hour, half)
            for g in data['exclusions']:
                gaps[g['date']].append(dict(hour=hour, phase='targets', reason=g['reason']))
            for day in data['days']:
                targets[day['date'], hour] = day['frames']
    retained = complete(gaps)
    scores = json.loads((DATA / 'scores.json').read_bytes())
    compare(dict(id='et-cm7-scores', primaryMinutes=60, primaryComparator='rigid'), scores, 'scores')
    check([d['date'] for d in scores['days']] == retained, 'paired dates')
    check([d['date'] for d in scores['exclusions']] == [d for d in DATES if gaps[d]], 'excluded dates')
    for day in scores['exclusions']:
        order = lambda gap: (gap['hour'], gap['phase'])
        check(sorted(day['gaps'], key=order) == sorted(gaps[day['date']], key=order), 'gap reasons')
    by_hour = {(h, m): [] for h in HOURS for m in LEADS}
    by_date = {m: [] for m in LEADS}
    for day in scores['days']:
        date = day['date']
        for hour, archived in zip(HOURS, day['origins'], strict=True):
            check(archived['hour'] == hour, 'origin hour')
            t0, p, fixed, spatial = rebuilt[date, hour]
            for j, (m, actual) in enumerate(zip(LEADS, archived['leads'], strict=True)):
                scene = targets[date, hour][j]
                row = losses(p, fixed[j], spatial[j], crop(scene['mask']))
                row.update(minutes=m, leadSeconds=(stamp(scene['start'])-t0).total_seconds())
                compare(row, actual, f'{date} {hour:02} +{m}')
                by_hour[hour, m].append(row)
        for m, actual in zip(LEADS, day['leads'], strict=True):
            mean = combine([by_hour[h, m][-1] for h in HOURS], m, daily=True)
            compare(mean, actual, f'{date} mean +{m}')
            by_date[m].append(mean)
    for hour, group in zip(HOURS, scores['hourly'], strict=True):
        check(group['hour'] == hour, 'summary hour')
        for m, actual in zip(LEADS, group['summary'], strict=True):
            compare(combine(by_hour[hour, m], m), actual, f'hour {hour} +{m}')
    for m, actual in zip(LEADS, scores['summary'], strict=True):
        overall = combine(by_date[m], m)
        compare(overall, actual, f'overall +{m}')
        print(f"Independent {m} min ET-CM-7 over {len(retained)} dates, "
              f"spatial minus rigid {overall['vsRigid']['deltaPP']:+.9f} pp, "
              f"minus persistence {overall['vsPersistence']['deltaPP']:+.9f} pp.")


def synthetic():
    times = {t for d in DATES for h in HOURS for phase in ('inputs', 'targets')
             for t in nominal(d, h, phase)}
    check(len(times) == 768 and len({t.date() for t in times}) == 48, 'calendar collision')
    gaps = {d: i < 12 for i, d in enumerate(DATES)}
    check(complete(gaps) == DATES[12:], 'date floor')
    gaps[DATES[12]] = True
    try:
        complete(gaps)
    except AssertionError:
        pass
    else:
        raise AssertionError('35 days should withhold scores')
    a, b = '0'*10240, '1'*10240
    zero = losses(a, a, a, a)
    win = losses(b, b, a, a)
    loss = losses(a, a, b, a)
    dates = [combine(rows, 60, daily=True) for rows in
             ([win]*4, [zero]*4, [loss, zero, zero, zero], [zero, win, win, zero])]
    x = combine(dates, 60)
    compare(dict(days=4, possible=16*10240, valid=16*10240,
                 vsRigid=dict(wins=2, ties=1, losses=1, deltaPP=-31.25, medianPP=-25.0)),
            x, 'synthetic date-level check')
    check(combine(dates[:3], 60)['vsPersistence']['medianPP'] == 0, 'odd median')
    slot = nominal(DATES[0], HOURS[0], 'targets')[1]
    frame = dict(nominal='05:00', start='2023-01-03T05:01:00Z', end='2023-01-03T05:03:00Z',
                 url='https://noaa-goes16.s3.amazonaws.com/ABI-L2-ACMC/2023/003/05/'
                     'OR_ABI-L2-ACMC-M6_G16_s20230030501000_e20230030503000_c20230030504000.nc',
                 sha256='0'*64, mask=EMPTY, maskSHA256=sha256(EMPTY.encode()).hexdigest(),
                 cloudy=0, missing=len(EMPTY), dqfCounts={'3': len(EMPTY)})
    absent = dict(date=DATES[0], reason=f'Missing GOES-16 CONUS Mode 6 scan for {slot}')
    empty = dict(date=DATES[0], reason=f'Incomplete GOES-16 CONUS Mode 6 scan for {slot}')
    gap(absent, 4, 'targets')
    gap(dict(empty, frame=frame), 4, 'targets')
    partial = '0' + EMPTY[1:]
    changed = dict(frame, mask=partial, maskSHA256=sha256(partial.encode()).hexdigest(),
                   missing=len(EMPTY)-1, dqfCounts={'0': 1, '3': len(EMPTY)-1})
    check_frame(changed, slot)
    gap(dict(empty, frame=changed), 4, 'targets')
    full = '0' * len(EMPTY)
    complete_frame = dict(frame, mask=full, missing=0, dqfCounts={'0': len(full)},
                          maskSHA256=sha256(full.encode()).hexdigest())
    for invalid in [empty, dict(absent, frame=frame), dict(empty, frame=complete_frame)]:
        try:
            gap(invalid, 4, 'targets')
        except AssertionError:
            continue
        raise AssertionError('incorrect frame exclusion accepted')
    print('Independent ET-CM-7 synthetic checks passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--predictions', action='store_true')
    modes.add_argument('--synthetic', action='store_true')
    args = parser.parse_args()
    if args.synthetic:
        synthetic()
    else:
        replay(args.predictions)
