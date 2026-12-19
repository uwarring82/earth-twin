"""Independent, standard-library ET-CM-2 audit from docs/cloud-protocol-2.md.

Run with --predictions to read only inputs and committed forecasts.
The default audit additionally reads the archived holdout and its scores.
No network access or file writes.
"""
import argparse
from datetime import datetime
from fractions import Fraction
import json
from math import cos, fsum, isclose, radians
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / 'data'
DATES = [f'2024-{i:02}-08' for i in range(1, 13)]
LEADS = [30, 60]
# Flatten into integers, with bit zero at the NW corner. The inset makes
# all selected source points in bounds even for diagonal shifts of 12.
WIDTH = 176
FIT_WINDOW = sum(((1 << 152) - 1) << (WIDTH*y + 12) for y in range(12, 116))


def check(ok, label):
    if not ok:
        raise AssertionError(label)


def planes(mask):
    check(len(mask) == WIDTH*128 and set(mask) <= set('019'), 'bad grid')
    cloudy = int(mask[::-1].replace('9', '0'), 2)
    valid = int(mask[::-1].translate(str.maketrans('019', '110')), 2)
    return cloudy, valid


def fit(first, second):
    a, av = planes(first)
    b, bv = planes(second)
    support = bv & FIT_WINDOW
    choices = []
    for dx in range(-12, 13):
        for dy in range(-12, 13):
            d = WIDTH*dy + dx
            joint = support & (av << d if d >= 0 else av >> -d)
            n = joint.bit_count()
            if n*20 < 19*15808:
                continue
            mismatch = ((b ^ (a << d if d >= 0 else a >> -d)) & joint).bit_count()
            choices.append((Fraction(mismatch, n), dx*dx + dy*dy, dy, dx, mismatch, n))
    check(choices, 'no eligible motion estimate')
    _, _, dy, dx, errors, n = min(choices)
    return dict(dx=dx, dy=dy, eligible=len(choices), valid=n, errors=errors,
                boundary=12 in (abs(dx), abs(dy)))


def crop(mask, dx=0, dy=0):
    return ''.join(mask[(y-dy)*WIDTH + x-dx] for y in range(24, 104)
                   for x in range(24, 152))


def loss(persistence, motion, truth):
    # Accumulate direct weighted pixel errors for each method separately.
    check(len(persistence) == len(motion) == len(truth) == 10240, 'bad core')
    cells = [(cos(radians(39 - (24.5 + i//128)/32)), p != t, m != t, t == '1')
             for i, (p, m, t) in enumerate(zip(persistence, motion, truth))
             if '9' not in (p, m, t)]
    check(len(cells) >= 9728, 'inadequate joint support')
    weight = fsum(w for w, _, _, _ in cells)
    p_err = fsum(w for w, p, _, _ in cells if p) / weight
    m_err = fsum(w for w, _, m, _ in cells if m) / weight
    return dict(valid=len(cells), missing=10240-len(cells), weight=weight,
                cloudyFraction=fsum(w for w, _, _, c in cells if c) / weight,
                persistenceLoss=p_err, motionLoss=m_err, deltaPP=100*(m_err-p_err),
                corrected=fsum(w for w, p, m, _ in cells if p and not m) / weight,
                spoiled=fsum(w for w, p, m, _ in cells if m and not p) / weight)


def compare(expected, actual, label):
    for key, v in expected.items():
        w = actual[key]
        match = isclose(v, w, rel_tol=1e-13, abs_tol=1e-11) if isinstance(v, float) else v == w
        check(match, f'{label} {key} mismatch')


def load(part):
    record = json.loads((DATA / f'motion-{part}.json').read_bytes())
    dates = [d['date'] for d in record['days']]
    check(dates == sorted(set(dates)) and set(dates) <= set(DATES), part + ' dates')
    absent = [d['date'] for d in record['exclusions']]
    check(sorted(absent + dates) == DATES, part + ' partition coverage')
    return record, {d['date']: d for d in record['days']}


def audit(predictions_only):
    _, inputs = load('inputs')
    _, forecasts = load('predictions')
    check(inputs.keys() == forecasts.keys(), 'forecast coverage')
    expected = {}
    for date, original in inputs.items():
        stored = forecasts[date]
        a, b = original['frames']
        result = fit(a['mask'], b['mask'])
        compare(result, stored['fit'], date)
        persistence = crop(b['mask'])
        check(persistence == stored['persistence'], date + ' persistence')
        check([s['minutes'] for s in stored['leads']] == LEADS, date + ' leads')
        predicted = []
        for k, item in enumerate(stored['leads'], 1):
            motion = crop(b['mask'], k*result['dx'], k*result['dy'])
            check(motion == item['mask'], f'{date} forecast {k}')
            predicted.append(motion)
        expected[date] = result, persistence, predicted
    print(f'Independent forecast audit passed for {len(inputs)} dates, {3*len(inputs)} maps.')
    if predictions_only:
        return
    _, targets = load('targets')
    scores, days = load('scores')
    paired = sorted(inputs.keys() & targets.keys())
    check(len(paired) >= 10 and list(days) == paired, 'eligible dates')
    check(scores['primaryMinutes'] == 60, 'primary lead')
    check([r['minutes'] for r in scores['summary']] == LEADS, 'summary leads')
    by_lead = {30: [], 60: []}
    for date in paired:
        day = days[date]
        result, p, predicted = expected[date]
        compare({key: result[key] for key in ('dx', 'dy', 'boundary')}, day, date)
        check([r['minutes'] for r in day['leads']] == LEADS, date + ' score leads')
        for k, m in enumerate(predicted, 1):
            target = targets[date]['frames'][k-1]
            planes(target['mask'])
            r = loss(p, m, crop(target['mask']))
            origin = inputs[date]['frames'][1]
            t, b = (datetime.fromisoformat(f['start'].replace('Z', '+00:00'))
                    for f in (target, origin))
            r.update(minutes=30*k, leadSeconds=(t-b).total_seconds())
            compare(r, day['leads'][k-1], f'{date} +{30*k}')
            by_lead[30*k].append(r)
    for summary in scores['summary']:
        lead = summary['minutes']
        rows = by_lead[lead]
        n = len(paired)
        check(len(rows) == n, 'incomplete comparison')
        means = {key: fsum(r[key] for r in rows)/n for key in
                 ('motionLoss', 'persistenceLoss', 'deltaPP', 'corrected', 'spoiled')}
        means.update(valid=sum(r['valid'] for r in rows), possible=n*10240, days=n,
                     wins=sum(r['deltaPP'] < -1e-10 for r in rows),
                     ties=sum(abs(r['deltaPP']) <= 1e-10 for r in rows),
                     losses=sum(r['deltaPP'] > 1e-10 for r in rows))
        compare(means, summary, f'{lead} minutes')
        print(f"Independent {lead} min paired contrast {means['deltaPP']:+.9f} pp.")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--predictions', action='store_true')
    audit(parser.parse_args().predictions)
