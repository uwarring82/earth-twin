"""Fetch the Virginia gauge case and compare the preserved 2016 record.

Default writes data/gauges.json. Use --output PATH for a fresh comparison and
--replay PATH to repeat extraction offline from the retained raw responses.
"""
import argparse
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
NETWORK = ('8638610', '8632200', '8637689', '8636580', '8638863')
DAY = '2024-01-01'
BASE = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?'


def source(station, date, archive):
    day = date.replace('-', '')
    url = BASE + urlencode(dict(product='hourly_height', application='EarthTwin',
                                 begin_date=day, end_date=day, datum='NAVD',
                                 station=station, time_zone='gmt', units='metric', format='json'))
    if archive is not None:
        record = archive[url]
        if hashlib.sha256(record['raw'].encode()).hexdigest() != record['sha256']:
            raise ValueError(f'Invalid response digest for {station}')
        return record
    for attempt in range(3):
        try:
            request = Request(url, headers={'User-Agent': 'EarthTwin/0.3 (research data acquisition)'})
            try:
                with urlopen(request, timeout=25) as response:
                    raw = response.read(50000)
                    status = response.status
            except HTTPError as exc:
                if station != '8638863' or exc.code != 400:
                    raise
                # Bridge Tunnel has no published NAVD88 tie. Keep the
                # server response, without silently switching datum.
                with exc:
                    raw = exc.read(50000)
                    status = exc.code
            text = raw.decode('utf-8')
            if status == 200 and 'error' in json.loads(text) and attempt < 2:
                raise ValueError(json.loads(text)['error'])
            return dict(url=url, httpStatus=status, retrieved=dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
                        sha256=hashlib.sha256(raw).hexdigest(), raw=text)
        except (OSError, ValueError) as err:
            if attempt == 2:
                raise
            print(f'Retrying {station} ({date}): {err}')
            time.sleep(2**attempt)


def number(value):
    if value in (None, ''):
        return None
    if isinstance(value, bool):
        raise ValueError(value)
    x = float(value)
    if not math.isfinite(x) or abs(x) > 20:
        raise ValueError(f'Unexpected gauge value {value}')
    return x


def extract(station, date, record):
    body = json.loads(record['raw'])
    if 'error' in body:
        raise ValueError(body['error'])
    info = body['metadata']
    lat, lon = float(info['lat']), float(info['lon'])
    if info['id'] != station or not (36 < lat < 39 and -78 < lon < -75):
        raise ValueError(f'Wrong station metadata {info}')
    samples = [dict(hour=h, level=None, sigma=None, flags=None, valid=False) for h in range(24)]
    seen = set()
    for row in body['data']:
        match = re.fullmatch(date + r' ([01][0-9]|2[0-3]):00', row['t'])
        if not match or row['t'] in seen:
            raise ValueError(f'Unexpected UTC label {row["t"]}')
        seen.add(row['t'])
        hour = int(match[1])
        level, sigma = number(row['v']), number(row['s'])
        if sigma is not None and sigma < 0:
            raise ValueError('Negative sigma')
        flags = row['f']
        if flags and not re.fullmatch('[01],[01]', flags):
            raise ValueError(f'Unexpected hourly flags {flags}')
        pair = [int(x) for x in flags.split(',')] if flags else None
        valid = level is not None and sigma is not None and pair == [0, 0]
        samples[hour] = dict(hour=hour, level=level, sigma=sigma, flags=pair, valid=valid)
    print(date, station, info['name'], sum(s['valid'] for s in samples), 'accepted hours')
    return dict(id=station, name=info['name'], lat=lat, lon=lon, samples=samples, **record)


def compute(archive):
    stations, excluded = [], []
    for station in NETWORK:
        record = source(station, DAY, archive)
        if record['httpStatus'] == 400:
            excluded.append(dict(id=station, reason='NOAA HTTP 400 for NAVD request', **record))
            print('Excluded', station, record['raw'][:300])
            continue
        body = json.loads(record['raw'])
        if 'error' in body:
            if station == NETWORK[0]:
                raise ValueError(body['error'])
            print(f'No usable response from {station}: {body["error"]}')
            excluded.append(dict(id=station, reason=body['error'], **record))
        else:
            stations.append(extract(station, DAY, record))
    if len(stations) < 3 or any(not any(s['valid'] for s in st['samples']) for st in stations):
        raise ValueError('Insufficient coverage for the network')
    old = json.loads((ROOT / 'data/water.json').read_text())
    previous = old['stations'][0]
    if (previous['code'], old['date'], previous['units'], previous['datum']) != ('8638610', '2016-01-01', 'm', 'NAVD88'):
        raise ValueError('Unexpected baseline')
    key = previous['code']
    response = source(key, old['date'], archive)
    historical = extract(key, old['date'], response)
    if max(abs(historical[k] - previous[k]) for k in ('lat', 'lon')) > 0.001:
        raise ValueError('Station coordinates differ from the 2016 archive by more than 0.001 degree')
    changed = []
    for s, row in zip(historical['samples'], previous['rows'], strict=True):
        if [s['hour']*60, s['level'], s['flags'], s['sigma']] != row:
            changed.append(s['hour'])
    status = 'different' if changed else 'match'
    print('2016 comparison', status, 'differing UTC hours', changed)
    comparison = dict(id=key, date=old['date'], status=status, changedHours=changed,
                      referenceSHA256=old['excerpt_sha256'], **response)
    return dict(id='noaa-chesapeake-20240101', provider='NOAA CO-OPS', product='hourly_height',
                date=DAY, units='m', datum='NAVD88', timeZone='UTC', intervalMinutes=60,
                flags=['inferred', 'height limit exceeded'],
                stations=stations, excluded=excluded, comparison=comparison)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'data/gauges.json')
    parser.add_argument('--replay', type=Path)
    args = parser.parse_args()
    archive = None
    if args.replay:
        old = json.loads(args.replay.read_text())
        archive = {row['url']: {k: row[k] for k in ('url', 'httpStatus', 'retrieved', 'sha256', 'raw')}
                   for row in old['stations'] + old['excluded'] + [old['comparison']]}
    content = json.dumps(compute(archive), ensure_ascii=True, allow_nan=False, separators=(',', ':'))
    args.output.write_text(content + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
