"""One prospective NOAA baseline pair. No target observations are requested."""
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import re
import sys
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/forecast.json'
PROTOCOL = ROOT / 'docs/forecast.md'
STATION = '8638610'
TARGET = '2026-12-20'
LABELS = [f'{TARGET} {h:02d}:00' for h in range(24)]
UTC = dt.timezone.utc
OPEN = dt.datetime(2026, 12, 19, 8, tzinfo=UTC)
CLOSE = OPEN + dt.timedelta(hours=4)


def endpoint(product, **opts):
    return 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?' + urlencode(dict(
        product=product, station=STATION, datum='NAVD', time_zone='gmt',
        units='metric', format='json', application='EarthTwin', **opts))


PRED = endpoint('predictions', begin_date='20261220', end_date='20261220', interval='h')
LAST = endpoint('water_level', date='latest')


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def now():
    return dt.datetime.now(UTC).replace(microsecond=0)


def fetch(url):
    with urlopen(Request(url, headers={'User-Agent': 'EarthTwin/0.3'}), timeout=30) as f:
        raw = f.read(50001)
        if f.status != 200 or len(raw) > 50000:
            raise ValueError('Unexpected HTTP response')
    return dict(url=url, retrieved=now().isoformat(), raw=raw.decode(), sha256=sha(raw))


def unpack(record, url):
    if record['url'] != url or sha(record['raw'].encode()) != record['sha256']:
        raise ValueError('Wrong request or payload digest')
    body = json.loads(record['raw'])
    if 'error' in body:
        raise ValueError(body['error'])
    return body


def metres(value):
    if not isinstance(value, str) or not re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)', value):
        raise ValueError('Expected NOAA decimal string')
    v = float(value)
    if not math.isfinite(v) or abs(v) > 20:
        raise ValueError('Implausible height')
    return v


def freeze(pred, last):
    tp, issued = [dt.datetime.fromisoformat(r['retrieved']) for r in (pred, last)]
    if not OPEN <= tp <= issued < CLOSE or (issued - tp).total_seconds() > 120:
        raise ValueError('Outside preregistered issue window')
    series = unpack(pred, PRED)['predictions']
    if [row['t'] for row in series] != LABELS:
        raise ValueError('Missing, duplicate or out-of-order prediction')
    body = unpack(last, LAST)
    if body['metadata']['id'] != STATION or len(body['data']) != 1:
        raise ValueError('Expected one Sewells Point record')
    row = body['data'][0]
    sample = dt.datetime.strptime(row['t'], '%Y-%m-%d %H:%M').replace(tzinfo=UTC)
    age = (issued - sample).total_seconds()
    if sample.minute % 6 or not 0 <= age <= 1080:
        raise ValueError(f'Stale or invalid sample, age {age} s')
    level = metres(row['v'])
    if row['q'] != 'p' or not re.fullmatch('[0-9]+,0,0,0', row['f']) or metres(row['s']) < 0:
        raise ValueError('Rejected preliminary measurement')
    return dict(id='et-tide-20261220', station=STATION, units='m', datum='NAVD88',
                issued=issued.isoformat(), target=TARGET, timeZone='UTC',
                protocolSHA256=sha(PROTOCOL.read_bytes()), sourceSHA256=sha(Path(__file__).read_bytes()),
                observation=sample.isoformat(), ageSeconds=int(age),
                hours=[dict(hour=i, tide=metres(p['v']), persistence=level) for i, p in enumerate(series)],
                predictions=pred, latest=last)


def replay(path):
    saved = json.loads(path.read_bytes())
    if freeze(saved['predictions'], saved['latest']) != saved:
        raise ValueError('Frozen record, script or protocol differs')
    return saved


if __name__ == '__main__':
    if sys.argv[1:] == ['--verify']:
        replay(OUT)
    elif sys.argv[1:] or OUT.exists() or not OPEN <= now() < CLOSE:
        raise SystemExit('Issuance closed or invalid arguments. Use --verify on a frozen snapshot.')
    else:
        snapshot = freeze(fetch(PRED), fetch(LAST))
        with OUT.open('x', encoding='utf-8', newline='\n') as f:
            json.dump(snapshot, f, indent=2, allow_nan=False)
            f.write('\n')
        print('Issued UTC', snapshot['issued'], 'sample age in seconds', snapshot['ageSeconds'])
    print(OUT.name, sha(OUT.read_bytes()))
