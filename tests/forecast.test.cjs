'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const run = code => execFileSync('python3', ['-B', '-c', code], {
  cwd: path.join(__dirname, '../scripts'), encoding: 'utf8'
});

// Synthetic records exercise the entire acceptance logic without any HTTP request.
const fixture = `
import copy, json
from freeze_tides import *
from score_tides import score, MATURITY, VERIFY
def record(url, data, when=OPEN):
    raw = json.dumps(data)
    return dict(url=url, raw=raw, sha256=sha(raw.encode()), retrieved=when.isoformat())
def rejected(fn):
    try:
        fn()
    except ValueError:
        return
    raise AssertionError('Expected rejection')
series = dict(predictions=[dict(t=label, v='0.400') for label in LABELS])
latest = dict(metadata=dict(id=STATION), data=[dict(t='2026-12-19 07:54', q='p', f='1,0,0,0', v='0.100', s='0.002')])
pred, last = record(PRED, series), record(LAST, latest)
frozen = freeze(pred, last)
target = dict(metadata=dict(id=STATION), data=[dict(t=label, f='0,0', v='0.300', s='0.002') for label in LABELS])
`;

test('tide registration requires fresh observations, all 24 predictions and unaltered bytes', () => {
  run(fixture + `
assert frozen['ageSeconds'] == 360
assert len(frozen['hours']) == 24
assert all(x['persistence'] == .1 and x['tide'] == .4 for x in frozen['hours'])
rejected(lambda: freeze(pred, dict(last, sha256='bad')))
rejected(lambda: freeze(dict(pred, url=LAST), last))
rejected(lambda: freeze(record(PRED, series, CLOSE), record(LAST, latest, CLOSE)))
rejected(lambda: freeze(pred, record(LAST, latest, OPEN+dt.timedelta(seconds=121))))
for field, value in [('t','2026-12-19 07:36'),('t','2026-12-19 08:06'),('t','2026-12-19 07:58'),
                     ('f','0,0,1,0'),('q','v'),('s','-0.1'),('v','NaN')]:
    bad = copy.deepcopy(latest)
    bad['data'][0][field] = value
    rejected(lambda: freeze(pred,record(LAST,bad)))
series['predictions'][0]['t'] = LABELS[1]
rejected(lambda: freeze(record(PRED, series), last))
`);
});

test('synthetic tide comparison uses common support, residual sign and exact arithmetic', () => {
  run(fixture + `
from decimal import Decimal
def calculate(rows):
    return score(frozen, record(VERIFY, rows, MATURITY))
a = calculate(target)
assert a['tideMinusPersistenceMAE']['decimal'] == Decimal('-0.100')
assert a['lowerMAE'] == 'tide'
assert a['persistence']['meanError'] == Decimal('-0.200')
assert a['tide']['rmse'] == Decimal('0.100')
assert len(a['tide']['residualsByUTCHour']) == 24
for row in target['data']:
    row['v'] = '0.250'
assert calculate(target)['lowerMAE'] == 'tie'
target['data'][0]['v'] = '0.100'
assert calculate(target)['lowerMAE'] == 'persistence'
rejected(lambda: score(frozen, record(VERIFY, target, OPEN)))
for field, value in [('t', LABELS[1]), ('s','-1'), ('v',''), ('f','1,0'), ('f','0,1')]:
    bad = copy.deepcopy(target)
    bad['data'][0][field] = value
    rejected(lambda: calculate(bad))
target['data'].pop()
rejected(lambda: calculate(target))
`);
});

test('ET-TIDE-1 matches the artifact digest from Actions run 50468092529 and replays offline', () => {
  const snapshot = JSON.parse(run(`
import json
from freeze_tides import OUT, replay, sha
from score_tides import PIN
if sha(OUT.read_bytes()) != PIN:
    raise ValueError('Altered record')
print(json.dumps(replay(OUT)))
`));
  assert.equal(snapshot.issued, '2026-12-19T08:59:18+00:00');
  assert.equal(snapshot.observation, '2026-12-19T08:48:00+00:00');
  assert.equal(snapshot.ageSeconds, 678);
  assert.equal(snapshot.hours.length, 24);
  for (const [hour, row] of snapshot.hours.entries()) {
    assert.equal(row.hour, hour);
    assert.equal(row.persistence, .444);
  }
  assert.equal(snapshot.hours[0].tide, -.125);
  assert.equal(snapshot.target, '2026-12-20');
});

test('manual verifier blocks all requests before the fixed maturity date', () => {
  run(`
import score_tides as s
import datetime as dt
import sys
sys.argv = ['score_tides.py']
def forbidden(*args):
    raise AssertionError('Network request before maturity')
s.fetch = forbidden
s.now = lambda: dt.datetime(2027, 1, 31, 23, 59, 59, tzinfo=s.UTC)
try:
    s.main()
except SystemExit as exc:
    assert '2027-02-01' in str(exc)
else:
    raise AssertionError('Premature verification')
`);
});
