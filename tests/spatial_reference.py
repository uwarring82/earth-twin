"""Standard-library independent ET-CM-3 fit, advection, and score audit.

With --predictions, read only the inputs and forecast archive. The default
mode compares the complete archived evaluation. No network or data writes.
"""
import argparse
from datetime import datetime
from fractions import Fraction
from math import cos, fsum, isclose, radians
from pathlib import Path
import json

DATA = Path(__file__).resolve().parents[1] / 'data'
DATES = [f'2023-{month:02}-{day:02}' for month in range(1, 13) for day in (5, 20)]
W, H = 176, 128
LEADS = [30, 60]
NODES = [(x, y) for y in (32, 64, 96) for x in (40, 72, 104, 136)]


def check(ok, label):
    if not ok:
        raise AssertionError(label)


def compare(expected, actual, label):
    for key, v in expected.items():
        w = actual[key]
        if isinstance(v, dict):
            compare(v, w, label + " " + key)
            continue
        match = isclose(v, w, rel_tol=1e-13, abs_tol=1e-11) if isinstance(v, float) else v == w
        check(match, f'{label} {key} mismatch: expected {v}, got {w}')


def planes(mask):
    """Integer bitsets, least significant bit at the northwestern corner."""
    check(len(mask) == W*H and set(mask) <= set('019'), 'bad grid')
    return (int(mask[::-1].replace('9', '0'), 2),
            int(mask[::-1].translate(str.maketrans('019', '110')), 2))


def window(x0, y0, width, height):
    return sum(((1 << width) - 1) << (W*y+x0) for y in range(y0, y0+height))


def translated_pairs(first, second):
    """All windows are inset by at least 12, so no selected bit can wrap."""
    a, av = planes(first)
    b, bv = planes(second)
    for dx in range(-12, 13):
        for dy in range(-12, 13):
            d = W*dy + dx
            valid = bv & (av << d if d >= 0 else av >> -d)
            mismatch = valid & (b ^ (a << d if d >= 0 else a >> -d))
            yield dx, dy, valid, mismatch


def estimate(pairs, region, rigid=None):
    n = region.bit_count()
    options = []
    for dx, dy, present, wrong in pairs:
        valid = (present & region).bit_count()
        if 20*valid < 19*n:
            continue
        errors = (wrong & region).bit_count()
        distance = 0 if rigid is None else (dx-rigid['dx'])**2 + (dy-rigid['dy'])**2
        objective = Fraction(errors, valid) + Fraction(distance, 6400)
        options.append((objective, distance, dx*dx+dy*dy, dy, dx, errors, valid))
    if not options:
        check(rigid is not None, 'inadequate rigid coverage')
        return dict(dx=rigid['dx'], dy=rigid['dy'], eligible=0, fallback=True,
                    valid=None, errors=None)
    _, _, _, dy, dx, errors, valid = min(options)
    result = dict(dx=dx, dy=dy, eligible=len(options), valid=valid, errors=errors)
    result.update(boundary=max(abs(dx), abs(dy)) == 12)
    if rigid is not None:
        result.update(fallback=False)
    return result


def axis(p, base, last):
    # All interpolation coefficients are dyadic rationals with denominator 64.
    offset = min(max(2*p+1-2*base, 0), 2*(last-base))
    index, f = divmod(offset, 64)
    return [(index, 64-f), (index+1, f)] if f else [(index, 64)]


def stencil(x, y):
    return [(4*j+i, a*b) for i, a in axis(x, 40, 136) for j, b in axis(y, 32, 96)]


def nearest(total):
    return (1 if total >= 0 else -1) * ((abs(total) + 2048) // 4096)


def upstream(nodes, x, y):
    sx = sy = 0
    for i, weight in stencil(x, y):
        sx += nodes[i]['dx']*weight
        sy += nodes[i]['dy']*weight
    a, b = x-nearest(sx), y-nearest(sy)
    check(0 <= a < W and 0 <= b < H, 'backtrace outside input')
    return a, b


def crop(mask, dx=0, dy=0):
    return ''.join(mask[(y-dy)*W+x-dx] for y in range(24, 104) for x in range(24, 152))


def spatial_masks(nodes, origin):
    first, second = [], []
    for y in range(24, 104):
        for x in range(24, 152):
            a, b = upstream(nodes, x, y)
            c, d = upstream(nodes, a, b)
            first.append(origin[b*W+a])
            second.append(origin[d*W+c])
    return ''.join(first), ''.join(second)


def forecast(first, origin):
    pairs = list(translated_pairs(first, origin))
    rigid = estimate(pairs, window(12, 12, 152, 104))
    nodes = [dict(cx=x, cy=y, **estimate(pairs, window(x-20, y-20, 40, 40), rigid))
             for x, y in NODES]
    spatial = spatial_masks(nodes, origin)
    translated = [crop(origin, k*rigid['dx'], k*rigid['dy']) for k in (1, 2)]
    return rigid, nodes, crop(origin), translated, spatial


def losses(persistence, rigid, spatial, truth):
    """Direct weighted losses on a single intersection of valid pixels."""
    check(all(len(x) == 10240 for x in (persistence, rigid, spatial, truth)), 'bad core')
    cells = [(cos(radians(39 - (24.5 + i//128)/32)), p != t, r != t, s != t, t == '1')
             for i, (p, r, s, t) in enumerate(zip(persistence, rigid, spatial, truth))
             if '9' not in (p, r, s, t)]
    check(len(cells) >= 9728, 'inadequate joint support')
    weight = fsum(c[0] for c in cells)
    p_err, r_err, s_err, cloudy = (fsum(c[0] for c in cells if c[i]) / weight
                                    for i in range(1, 5))

    def contrast(index, other):
        return dict(deltaPP=100*(s_err-other),
                    corrected=fsum(c[0] for c in cells if c[index] and not c[3]) / weight,
                    spoiled=fsum(c[0] for c in cells if not c[index] and c[3]) / weight)

    return dict(valid=len(cells), missing=10240-len(cells), weight=weight,
                cloudyFraction=cloudy, persistenceLoss=p_err, rigidLoss=r_err,
                spatialLoss=s_err, vsPersistence=contrast(1, p_err), vsRigid=contrast(2, r_err))


def aggregate(rows):
    n = len(rows)
    means = {key: fsum(r[key] for r in rows)/n for key in
             ('spatialLoss', 'rigidLoss', 'persistenceLoss')}
    means.update(valid=sum(r['valid'] for r in rows), possible=n*10240, days=n)
    for name in ('vsPersistence', 'vsRigid'):
        metrics = [r[name] for r in rows]
        m = {key: fsum(r[key] for r in metrics)/n for key in ('deltaPP', 'corrected', 'spoiled')}
        m.update(wins=sum(r['deltaPP'] < -1e-10 for r in metrics),
                 ties=sum(abs(r['deltaPP']) <= 1e-10 for r in metrics),
                 losses=sum(r['deltaPP'] > 1e-10 for r in metrics))
        means[name] = m
    return means


def load(part):
    record = json.loads((DATA / f'spatial-{part}.json').read_bytes())
    check(record['id'] == 'et-cm3-'+part, part + ' ID')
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
        rigid, nodes, p, fixed, spatial = forecast(a['mask'], b['mask'])
        compare(rigid, stored['fit'], date + ' global')
        for node, archived in zip(nodes, stored['nodes'], strict=True):
            compare(node, archived, f"{date} ({node['cx']}, {node['cy']})")
        check(p == stored['persistence'], date + ' persistence')
        check([s['minutes'] for s in stored['leads']] == LEADS, date + ' leads')
        for j, item in enumerate(stored['leads']):
            check(fixed[j] == item['mask'], f'{date} rigid {j}')
            check(spatial[j] == item['spatial'], f'{date} spatial {j}')
        expected[date] = p, fixed, spatial
    print(f'Independent forecast audit passed for {len(inputs)} dates, {5*len(inputs)} maps.')
    if predictions_only:
        return
    _, targets = load('targets')
    scores, days = load('scores')
    paired = sorted(inputs.keys() & targets.keys())
    check(len(paired) >= 20 and list(days) == paired, 'eligible dates')
    check(scores['primaryMinutes'] == 60, 'primary lead')
    check([r['minutes'] for r in scores['summary']] == LEADS, 'summary leads')
    by_lead = {30: [], 60: []}
    for date in paired:
        p, fixed, spatial = expected[date]
        check([r['minutes'] for r in days[date]['leads']] == LEADS, date + ' score leads')
        for j, minutes in enumerate(LEADS):
            target = targets[date]['frames'][j]
            planes(target['mask'])
            r = losses(p, fixed[j], spatial[j], crop(target['mask']))
            origin = inputs[date]['frames'][1]
            t, b = (datetime.fromisoformat(f['start'].replace('Z', '+00:00'))
                    for f in (target, origin))
            r.update(minutes=minutes, leadSeconds=(t-b).total_seconds())
            compare(r, days[date]['leads'][j], f'{date} +{minutes}')
            by_lead[minutes].append(r)
    for summary in scores['summary']:
        lead = summary['minutes']
        means = aggregate(by_lead[lead])
        compare(means, summary, f'{lead} minutes')
        print(f"Independent {lead} min spatial minus rigid {means['vsRigid']['deltaPP']:+.9f} pp"
              f", minus persistence {means['vsPersistence']['deltaPP']:+.9f} pp.")


def synthetic():
    import random
    rng = random.Random(7731)
    first = ''.join(rng.choices('01', k=W*H))
    for dx, dy in [(0, 0), (-12, 12), (12, -12), (4, -3)]:
        second = ''.join(first[(y-dy)*W+x-dx] if 0 <= x-dx < W and 0 <= y-dy < H else '0'
                         for y in range(H) for x in range(W))
        g, nodes, _, translated, spatial = forecast(first, second)
        check((g['dx'], g['dy'], g['errors']) == (dx, dy, 0), 'known displacement')
        check(all((m['dx'], m['dy']) == (dx, dy) for m in nodes), 'uniform flow')
        check(list(spatial) == translated, 'two-step advection')
    check((nearest(-2048), nearest(2048), nearest(2047)) == (-1, 1, 0), 'rounding')
    field = [dict(dx=(x-40)//4, dy=(y-32)//4) for x, y in NODES]
    check(upstream(field, 64, 56) == (58, 50), 'bilinear interpolation')
    check(upstream(field, 58, 50) == (53, 45), 'upstream resampling')
    zero, one = '0'*10240, '1'*10240
    r = losses(zero, one, one, one)
    check(r['vsPersistence']['deltaPP'] == -100 and r['vsRigid']['deltaPP'] == 0,
          'signed comparisons')
    print('Independent synthetic spatial checks passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--predictions', action='store_true')
    modes.add_argument('--synthetic', action='store_true')
    args = parser.parse_args()
    if args.synthetic:
        synthetic()
    else:
        audit(args.predictions)
