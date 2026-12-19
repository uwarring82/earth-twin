"""Manually evaluate ET-TIDE-1 after 2027-02-01 UTC.

Run python3 scripts/score_tides.py from a directory for preserving attempts.
No argument or date override. Keep the first accepted result and every attempt.
"""
import datetime as dt
from decimal import Decimal
import json
from pathlib import Path
import sys
from urllib.error import HTTPError

from freeze_tides import (LABELS, OUT, STATION, UTC, endpoint, fetch, metres,
                          now, replay, sha, unpack)

# Logged and archived in GitHub Actions run 50468092529 before target day.
PIN = '0a173208153b7f06e01e1a6af7f9095fa9c51fbbfd3ddf2e387ab74bf029c295'
MATURITY = dt.datetime(2027, 2, 1, tzinfo=UTC)
VERIFY = endpoint('hourly_height', begin_date='20261220', end_date='20261220')


def checked(value):
    metres(value)
    return Decimal(value)


def score(snapshot, response):
    if dt.datetime.fromisoformat(response['retrieved']) < MATURITY:
        raise ValueError('Verification record too early')
    body = unpack(response, VERIFY)
    if body['metadata']['id'] != STATION:
        raise ValueError('Wrong station')
    rows = body['data']
    if sorted(row['t'] for row in rows) != LABELS:
        raise ValueError('Incomplete or ambiguous target coverage')
    rows = sorted(rows, key=lambda row: row['t'])
    if any(row['f'] != '0,0' or checked(row['s']) < 0 for row in rows):
        raise ValueError('Rejected target quality')
    actual = [checked(row['v']) for row in rows]
    predictions = json.loads(snapshot['predictions']['raw'])['predictions']
    latest = json.loads(snapshot['latest']['raw'])['data'][0]
    # Original decimals avoid introducing binary floating-point residuals.
    errors = {
        'tide': [checked(p['v']) - y for p, y in zip(predictions, actual, strict=True)],
        'persistence': [checked(latest['v']) - y for y in actual]
    }
    n = len(rows)
    totals = {key: sum(map(abs, values)) for key, values in errors.items()}
    difference = totals['tide'] - totals['persistence']
    # Preserve the ratio, since the decimal expansion may not terminate.
    summary = dict(units='m', error='prediction minus observation',
                   tideMinusPersistenceMAE=dict(numerator=difference, denominator=n,
                                               decimal=difference / n),
                   lowerMAE='tide' if difference < 0 else 'persistence' if difference > 0 else 'tie')
    for key, values in errors.items():
        summary[key] = dict(mae=totals[key] / n, meanError=sum(values) / n,
                            rmse=(sum(x*x for x in values) / n).sqrt(),
                            residualsByUTCHour=values)
    return summary


def main():
    when = now()
    if sys.argv[1:] or when < MATURITY:
        raise SystemExit('Manual verification opens on 2027-02-01 UTC. No arguments.')
    if not OUT.exists() or sha(OUT.read_bytes()) != PIN:
        raise SystemExit('Missing or altered forecast')
    frozen = replay(OUT)
    path = Path(when.strftime('verify-tide-%Y%m%dT%H%M%SZ.json'))
    result = dict(started=when.isoformat(), forecastSHA256=sha(OUT.read_bytes()),
                  scorerSHA256=sha(Path(__file__).read_bytes()), url=VERIFY, status='withheld')
    with path.open('x', encoding='utf-8') as file:
        try:
            result['record'] = fetch(VERIFY)
            result['score'] = score(frozen, result['record'])
            result['status'] = 'accepted'
        except HTTPError as err:
            with err:
                raw = err.read(50001)
                result['failure'] = dict(status=err.code, retrieved=now().isoformat(),
                                         body=raw.decode(errors='replace'), sha256=sha(raw))
            result['reason'] = str(err)
        except (OSError, TypeError, KeyError, ValueError, ArithmeticError) as err:
            result['reason'] = str(err)
        json.dump(result, file, indent=2, default=str)
        file.write('\n')
    print(path, sha(path.read_bytes()), result['status'])
    if result['status'] != 'accepted':
        raise SystemExit('Score withheld. See saved attempt.')


if __name__ == '__main__':
    main()
